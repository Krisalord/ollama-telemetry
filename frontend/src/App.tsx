import React, { useEffect, useState, useRef } from 'react';
import { Cpu, Gauge, Sparkles } from 'lucide-react';
import type { TelemetryTick, UsageLog, ChatMessage } from './types';
import { MetricCard, TelemetryCharts, UsageLogTable, ChatPlayground } from './components';
import { buildTelemetrySystemPrompt } from './utils/telemetryPrompt';

export default function App() {
  const [history, setHistory] = useState<TelemetryTick[]>([]);
  const [logs, setLogs] = useState<UsageLog[]>([]);
  const latest = history[history.length - 1];

  // Chat State
  const [models, setModels] = useState<string[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [showThinkingMap, setShowThinkingMap] = useState<Record<string, boolean>>({});
  const [enableDiagnosticMode, setEnableDiagnosticMode] = useState<boolean>(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const fetchModels = async () => {
    const parseAndSet = (data: any) => {
      if (data?.models && Array.isArray(data.models)) {
        const names = data.models.map((m: { name: string }) => m.name);
        if (names.length > 0) {
          setModels(names);
          setSelectedModel((prev) => (prev && names.includes(prev) ? prev : names[0]));
          return true;
        }
      }
      return false;
    };

    try {
      const res = await fetch('http://localhost:11435/api/tags');
      if (res.ok) {
        const data = await res.json();
        if (parseAndSet(data)) return;
      }
    } catch {
      // Fallback to direct Ollama port
    }

    try {
      const directRes = await fetch('http://localhost:11434/api/tags');
      if (directRes.ok) {
        const data = await directRes.json();
        parseAndSet(data);
      }
    } catch (err) {
      console.error('Failed to fetch installed models:', err);
    }
  };

  useEffect(() => {
    fetch('http://localhost:11435/api/telemetry/logs')
      .then((r) => r.json())
      .then(setLogs)
      .catch(console.error);

    fetchModels();

    const ws = new WebSocket('ws://localhost:11435');
    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.type === 'TELEMETRY_TICK') {
        const tick: TelemetryTick = {
          ...msg.data,
          timeLabel: new Date(msg.data.timestamp).toLocaleTimeString(),
        };
        setHistory((prev) => [...prev.slice(-59), tick]);
      } else if (msg.type === 'LOGS_UPDATED') {
        setLogs(msg.data);
      }
    };
    return () => ws.close();
  }, []);

  useEffect(() => {
    if (latest?.ollama.activeModels.length) {
      setModels((prev) => Array.from(new Set([...prev, ...latest.ollama.activeModels])));
      if (!selectedModel) {
        setSelectedModel(latest.ollama.activeModels[0] || '');
      }
    }
  }, [latest?.ollama.activeModels, selectedModel]);


  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || isGenerating) return;

    const modelToUse = selectedModel || models[0] || 'qwen3.5:4b';
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };

    const assistantMsgId = `assistant-${Date.now()}`;
    const initialAssistantMessage: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      model: modelToUse,
      thinking: '',
    };

    const newMessages = [...messages, userMessage];
    setMessages([...newMessages, initialAssistantMessage]);
    setPrompt('');
    setIsGenerating(true);

    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    try {
      const apiMessages: Array<{ role: string; content: string }> = [];

      if (enableDiagnosticMode) {
        const systemPrompt = buildTelemetrySystemPrompt(latest, logs, models);
        apiMessages.push({
          role: 'system',
          content: systemPrompt,
        });
      }

      for (const m of newMessages) {
        apiMessages.push({
          role: m.role,
          content: m.content,
        });
      }

      const res = await fetch('http://localhost:11435/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Telemetry-Source': 'dashboard' },
        body: JSON.stringify({
          model: modelToUse,
          messages: apiMessages,
          stream: true,
        }),
        signal: abortController.signal,
      });

      if (!res.ok) {
        throw new Error(`Ollama returned status ${res.status}`);
      }

      if (!res.body) throw new Error('No response body received');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let accumulatedContent = '';
      let accumulatedThinking = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const text = decoder.decode(value, { stream: true });
        const lines = text.split('\n');

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const parsed = JSON.parse(line);

            if (parsed.message?.content) {
              accumulatedContent += parsed.message.content;
            }
            if (parsed.message?.thinking) {
              accumulatedThinking += parsed.message.thinking;
            } else if (parsed.thinking) {
              accumulatedThinking += parsed.thinking;
            }

            let displayContent = accumulatedContent;
            let displayThinking = accumulatedThinking;

            const thinkMatch = displayContent.match(/<think>([\s\S]*?)(?:<\/think>|$)/i);
            if (thinkMatch && thinkMatch[1]) {
              displayThinking = (displayThinking ? displayThinking + '\n' : '') + thinkMatch[1].trim();
              displayContent = displayContent.replace(/<think>[\s\S]*?(?:<\/think>|$)/i, '').trimStart();
            }

            let statsObj: ChatMessage['stats'] | undefined;
            if (parsed.done && parsed.eval_duration) {
              const evalDurationSec = parsed.eval_duration / 1e9;
              const evalTokens = parsed.eval_count || 0;
              const tokensPerSec = evalDurationSec > 0 ? Number((evalTokens / evalDurationSec).toFixed(2)) : undefined;
              statsObj = {
                evalTokens,
                evalDurationSec: Number(evalDurationSec.toFixed(2)),
                tokensPerSec,
              };
            }

            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantMsgId
                  ? {
                      ...msg,
                      content: displayContent,
                      thinking: displayThinking || undefined,
                      stats: statsObj || msg.stats,
                    }
                  : msg
              )
            );
          } catch {
            // Partial JSON chunk
          }
        }
      }
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        console.error('Chat error:', err);
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMsgId
              ? {
                  ...msg,
                  content: msg.content || `❌ Error: ${err.message || 'Failed to generate response'}`,
                }
              : msg
          )
        );
      }
    } finally {
      setIsGenerating(false);
      abortControllerRef.current = null;
    }
  };

  const handleStop = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setIsGenerating(false);
    }
  };

  const handleClearChat = () => {
    if (isGenerating) handleStop();
    setMessages([]);
  };

  const toggleThinking = (id: string) => {
    setShowThinkingMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleClearLogs = async () => {
    try {
      setLogs([]);
      await fetch('http://localhost:11435/api/telemetry/logs', { method: 'DELETE' });
    } catch (err) {
      console.error('Failed to clear logs:', err);
    }
  };

  const latestLog = logs[0];
  const latestLogSource = latestLog?.source ?? (latestLog?.triggerType === 'passive_spike' ? 'passive' : 'proxy');
  const latestLogTimings = latestLog
    ? [
        latestLog.ttftMs != null ? `TTFT: ${(latestLog.ttftMs / 1000).toFixed(2)}s` : null,
        latestLog.prefillTokensPerSec != null ? `Prefill: ${latestLog.prefillTokensPerSec.toFixed(1)} tok/s` : null,
        latestLog.loadDurationMs != null ? `Load: ${(latestLog.loadDurationMs / 1000).toFixed(2)}s` : null,
      ].filter((value): value is string => value !== null)
    : [];

  return (
    <div style={{ background: '#0b1120', color: '#f8fafc', minHeight: '100vh', padding: '28px 32px', fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ maxWidth: '1440px', margin: '0 auto', width: '100%' }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '22px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Sparkles size={22} color="#38bdf8" />
              OllamaPulse
            </h1>
            <p style={{ margin: '5px 0 0', color: '#94a3b8', fontSize: '13px' }}>
              Local Telemetry · VRAM, Spill, GPU Power &amp; Inference Speed
            </p>
          </div>
          <span style={{
            padding: '7px 13px',
            borderRadius: '999px',
            fontSize: '12px',
            fontWeight: 600,
            background: latest?.ollama.isInferencing ? '#22c55e18' : latest?.ollama.activeModels.length ? '#10b98118' : '#1e293b',
            color: latest?.ollama.isInferencing ? '#4ade80' : latest?.ollama.activeModels.length ? '#a7f3d0' : '#cbd5e1',
            border: `1px solid ${latest?.ollama.isInferencing ? '#22c55e55' : latest?.ollama.activeModels.length ? '#10b98145' : '#334155'}`,
          }}>
            {latest?.ollama.isInferencing
              ? `⚡ Inferencing (${latest.ollama.activeModels.join(', ') || selectedModel || 'Active'})`
              : latest?.ollama.activeModels.length
                ? `● Loaded (${latest.ollama.activeModels.join(', ')})`
                : '● Ollama Idle'}
          </span>
        </header>

        <div className="dashboard-kpis" style={{ marginBottom: '20px' }}>
          <MetricCard title="VRAM & RAM Spill" icon={<Cpu size={18} color="#a855f7" />}>
            <div style={{ fontSize: '25px', fontWeight: 700, letterSpacing: '-0.5px' }}>
              {latest ? latest.ollama.vramUsedMb.toLocaleString() : '—'} MB
              <span style={{ fontSize: '13px', fontWeight: 500, color: '#94a3b8', marginLeft: '7px' }}>
                / {latest ? latest.pc.gpuVramTotalMb.toLocaleString() : '—'} MB
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '9px', marginTop: '12px', fontSize: '12px', flexWrap: 'wrap' }}>
              <span style={{ padding: '3px 8px', borderRadius: '999px', color: latest && latest.ollama.vramSpillMb > 0 ? '#fdba74' : '#86efac', background: latest && latest.ollama.vramSpillMb > 0 ? '#f973161c' : '#22c55e18' }}>
                Spill: {latest && latest.ollama.vramSpillMb > 0 ? `${latest.ollama.vramSpillMb.toLocaleString()} MB` : 'None'}
              </span>
              <span style={{ color: '#94a3b8' }}>Total GPU: {latest ? latest.pc.gpuVramUsedMb.toLocaleString() : '—'} MB</span>
            </div>
            <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '10px', lineHeight: 1.5 }}>
              Host RAM: {latest ? `${(latest.pc.ramUsedMb / 1024).toFixed(1)} / ${(latest.pc.ramTotalMb / 1024).toFixed(1)} GB (${((latest.pc.ramTotalMb - latest.pc.ramUsedMb) / 1024).toFixed(1)} GB free)` : '—'}
            </div>
          </MetricCard>

          <MetricCard title="GPU Compute & Power" icon={<Cpu size={18} color="#22c55e" />}>
            <div style={{ fontSize: '25px', fontWeight: 700, letterSpacing: '-0.5px' }}>
              {latest ? `${latest.pc.gpuUtilPct.toFixed(1)}%` : '—'}
              <span style={{ fontSize: '16px', color: '#f59e0b', marginLeft: '10px' }}>
                {latest ? `${latest.pc.gpuWatts.toFixed(1)} W` : '—'}
              </span>
            </div>
            <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '12px', lineHeight: 1.7 }}>
              <div>Temp: {latest ? `${latest.pc.gpuTempC}°C` : '—'} <span style={{ color: '#475569' }}>·</span> Loaded: {latest?.ollama.activeModels.join(', ') || 'None'}</div>
              <div style={{ marginTop: '2px' }}>Active Context Window: {latest && latest.ollama.contextLength > 0 ? `${latest.ollama.contextLength.toLocaleString()} tok` : 'None'}</div>
            </div>
          </MetricCard>

          <MetricCard title="Last Run Speed" icon={<Gauge size={18} color="#38bdf8" />}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '9px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '23px', fontWeight: 700, letterSpacing: '-0.5px' }}>
                {latestLog?.tokensPerSec != null
                  ? `${latestLog.tokensPerSec.toFixed(1)} tok/s`
                  : latestLogSource === 'passive' ? 'Passive Run' : 'No speed data'}
              </span>
              {latestLog && (
                <span style={{ padding: '3px 8px', borderRadius: '999px', fontSize: '10px', fontWeight: 600, color: latestLogSource === 'dashboard' ? '#7dd3fc' : latestLogSource === 'proxy' ? '#a5b4fc' : '#fcd34d', background: latestLogSource === 'dashboard' ? '#0ea5e922' : latestLogSource === 'proxy' ? '#6366f122' : '#f59e0b20' }}>
                  {latestLogSource === 'dashboard' ? 'Dashboard' : latestLogSource === 'proxy' ? 'Proxy' : 'Passive'}
                </span>
              )}
            </div>
            <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '11px', minHeight: '17px' }}>
              {latestLogSource === 'passive' && latestLog
                ? `${(latestLog.durationMs / 1000).toFixed(2)}s duration · ${latestLog.peakGpuTempC}°C peak`
                : latestLogTimings.join(' · ')}
            </div>
            <div style={{ fontSize: '11px', color: '#38bdf8', marginTop: '5px' }}>
              Model: {latestLog?.model || '—'}
            </div>
          </MetricCard>
        </div>

        <div style={{ marginBottom: '20px' }}>
          <TelemetryCharts history={history} latest={latest} />
        </div>

        <div style={{ marginBottom: '20px' }}>
          <ChatPlayground
            models={models}
            selectedModel={selectedModel}
            setSelectedModel={setSelectedModel}
            messages={messages}
            prompt={prompt}
            setPrompt={setPrompt}
            isGenerating={isGenerating}
            showThinkingMap={showThinkingMap}
            toggleThinking={toggleThinking}
            fetchModels={fetchModels}
            handleSendMessage={handleSendMessage}
            handleStop={handleStop}
            handleClearChat={handleClearChat}
            enableDiagnosticMode={enableDiagnosticMode}
            setEnableDiagnosticMode={setEnableDiagnosticMode}
          />
        </div>

        <UsageLogTable logs={logs} systemTelemetry={latest} onClearLogs={handleClearLogs} />
      </div>
    </div>
  );
}
