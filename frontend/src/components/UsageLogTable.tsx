import { useState } from 'react';
import { Clock, Download, Trash2, FileText } from 'lucide-react';
import type { UsageLog, TelemetryTick } from '../types';
import { downloadAllRunsMarkdownReport, downloadSingleRunMarkdownReport } from '../utils/reportGenerator';

interface UsageLogTableProps {
  logs: UsageLog[];
  systemTelemetry?: TelemetryTick | null;
  onClearLogs?: () => void;
}

function getLogSource(log: UsageLog): UsageLog['source'] {
  return log.source ?? (log.triggerType === 'passive_spike' ? 'passive' : 'proxy');
}

export function UsageLogTable({ logs, systemTelemetry, onClearLogs }: UsageLogTableProps) {
  const [isClearing, setIsClearing] = useState(false);

  const handleDownloadAll = () => {
    if (logs.length === 0) return;
    downloadAllRunsMarkdownReport(logs, systemTelemetry);
  };

  const handleDownloadSingle = (log: UsageLog) => {
    downloadSingleRunMarkdownReport(log, systemTelemetry);
  };

  const handleClear = async () => {
    if (logs.length === 0) return;
    const confirmClear = window.confirm('Are you sure you want to clear all inference history logs? This action cannot be undone.');
    if (!confirmClear) return;

    setIsClearing(true);
    try {
      if (onClearLogs) {
        onClearLogs();
      } else {
        await fetch('http://localhost:11435/api/telemetry/logs', { method: 'DELETE' });
      }
    } catch (err) {
      console.error('Failed to clear logs:', err);
    } finally {
      setIsClearing(false);
    }
  };

  return (
    <div style={{ background: '#0f172a', padding: '16px', borderRadius: '12px', border: '1px solid #1e293b' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Clock size={18} color="#38bdf8" />
          <h3 style={{ margin: 0, fontSize: '16px' }}>Inference History</h3>
          <span style={{ fontSize: '12px', color: '#94a3b8', background: '#334155', padding: '2px 8px', borderRadius: '999px' }}>
            {logs.length} {logs.length === 1 ? 'run' : 'runs'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            onClick={handleClear}
            disabled={logs.length === 0 || isClearing}
            title={logs.length === 0 ? 'No logs to clear' : 'Clear all previous inference logs'}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              background: logs.length === 0 ? '#33415550' : '#ef444415',
              color: logs.length === 0 ? '#64748b' : '#f87171',
              border: `1px solid ${logs.length === 0 ? '#334155' : '#ef444440'}`,
              borderRadius: '6px',
              padding: '6px 12px',
              fontSize: '12px',
              fontWeight: 500,
              cursor: logs.length === 0 || isClearing ? 'not-allowed' : 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            <Trash2 size={14} />
            <span>{isClearing ? 'Clearing...' : 'Clear History'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadAll}
            disabled={logs.length === 0}
            title={logs.length === 0 ? 'No inference runs to export' : 'Download formatted Markdown (.md) benchmark report'}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              background: logs.length === 0 ? '#33415550' : '#0284c720',
              color: logs.length === 0 ? '#64748b' : '#38bdf8',
              border: `1px solid ${logs.length === 0 ? '#334155' : '#0284c7'}`,
              borderRadius: '6px',
              padding: '6px 12px',
              fontSize: '12px',
              fontWeight: 500,
              cursor: logs.length === 0 ? 'not-allowed' : 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            <Download size={14} />
            <span>Export All (.md)</span>
          </button>
        </div>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table className="inference-history-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #334155', color: '#94a3b8' }}>
              <th style={{ padding: '10px' }}>TIME</th>
              <th style={{ padding: '10px' }}>MODEL</th>
              <th style={{ padding: '10px' }}>SOURCE</th>
              <th style={{ padding: '10px' }}>DURATION / LOAD</th>
              <th style={{ padding: '10px' }}>OLLAMA VRAM</th>
              <th style={{ padding: '10px' }}>VRAM SPILL</th>
              <th style={{ padding: '10px' }}>TOKENS (IN / OUT)</th>
              <th style={{ padding: '10px' }}>CONTEXT</th>
              <th style={{ padding: '10px' }}>GPU (AVG / PEAK)</th>
              <th style={{ padding: '10px' }}>SPEED (DECODE / TTFT)</th>
              <th style={{ padding: '10px', textAlign: 'right' }}>REPORT</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => {
              const source = getLogSource(log);
              const isPassive = source === 'passive';
              const hasTokenMetrics = log.promptTokens != null && log.evalTokens != null;
              const speedDetails = [
                log.ttftMs != null ? `TTFT ${(log.ttftMs / 1000).toFixed(2)}s` : null,
                log.prefillTokensPerSec != null ? `${log.prefillTokensPerSec.toFixed(1)} p/s` : null,
              ].filter((value): value is string => value !== null).join(' · ');

              return (
                <tr key={log.id} style={{ borderBottom: '1px solid #1e293b80' }}>
                  <td style={{ padding: '10px', whiteSpace: 'nowrap' }}>{new Date(log.startTime).toLocaleTimeString()}</td>
                  <td style={{ padding: '10px', fontWeight: 600, color: '#38bdf8' }}>{log.model}</td>
                  <td style={{ padding: '10px' }}>
                    <span style={{
                      padding: '3px 8px',
                      borderRadius: '999px',
                      fontSize: '10px',
                      fontWeight: 600,
                      background: source === 'dashboard' ? '#0ea5e922' : source === 'proxy' ? '#6366f122' : '#f59e0b20',
                      color: source === 'dashboard' ? '#7dd3fc' : source === 'proxy' ? '#a5b4fc' : '#fcd34d',
                    }}>
                      {source === 'dashboard' ? 'Dashboard' : source === 'proxy' ? 'Proxy' : 'Passive'}
                    </span>
                  </td>
                  <td style={{ padding: '10px', whiteSpace: 'nowrap' }}>
                    <div>{(log.durationMs / 1000).toFixed(2)}s</div>
                    {log.loadDurationMs != null && <div style={{ color: '#94a3b8', fontSize: '10px', marginTop: '3px' }}>load {(log.loadDurationMs / 1000).toFixed(2)}s</div>}
                  </td>
                  <td style={{ padding: '10px', whiteSpace: 'nowrap' }}>{log.peakVramMb.toLocaleString()} MB</td>
                  <td style={{ padding: '10px', color: log.vramSpillMb != null && log.vramSpillMb > 0 ? '#fb923c' : '#4ade80', whiteSpace: 'nowrap' }}>
                    {log.vramSpillMb != null && log.vramSpillMb > 0 ? `${log.vramSpillMb.toLocaleString()} MB` : 'None'}
                  </td>
                  <td style={{ padding: '10px', minWidth: '180px' }}>
                    {hasTokenMetrics ? (
                      <>
                        <span style={{ color: '#fbbf24' }}>{log.promptTokens!.toLocaleString()}</span>
                        <span style={{ color: '#64748b', margin: '0 4px' }}>/</span>
                        <span style={{ color: '#4ade80' }}>{log.evalTokens!.toLocaleString()}</span>
                      </>
                    ) : isPassive ? (
                      <span style={{ color: '#94a3b8', fontSize: '10px' }}>External Ollama run (API token metrics unexposed)</span>
                    ) : <span style={{ color: '#94a3b8', fontSize: '10px' }}>Token metrics unavailable</span>}
                  </td>
                  <td style={{ padding: '10px', color: '#38bdf8', whiteSpace: 'nowrap' }}>
                    {isPassive
                      ? `${(log.modelContextWindow ?? 0).toLocaleString()} tok window`
                      : log.contextLength != null && log.modelContextWindow != null
                        ? `${log.contextLength.toLocaleString()} / ${log.modelContextWindow.toLocaleString()} (${Math.round((log.contextLength / log.modelContextWindow) * 100)}%)`
                        : log.contextLength != null
                          ? `${log.contextLength.toLocaleString()} tok`
                          : log.modelContextWindow != null ? `${log.modelContextWindow.toLocaleString()} tok window` : 'Context unavailable'}
                  </td>
                  <td style={{ padding: '10px', whiteSpace: 'nowrap' }}>
                    <div>{Math.round(log.avgGpuUtilPct)}% / {Math.round(log.peakGpuWatts)}W</div>
                    <div style={{ color: '#94a3b8', fontSize: '10px', marginTop: '3px' }}>{log.peakGpuTempC}°C peak</div>
                  </td>
                  <td style={{ padding: '10px', whiteSpace: 'nowrap' }}>
                    {isPassive ? (
                      <>
                        <div style={{ color: '#cbd5e1' }}>Hardware-only capture</div>
                        <div style={{ color: '#94a3b8', fontSize: '10px', marginTop: '3px' }}>{log.avgOllamaCpuPct}% avg LLM CPU</div>
                      </>
                    ) : log.tokensPerSec != null ? (
                      <>
                        <div style={{ color: '#4ade80', fontWeight: 700 }}>{log.tokensPerSec.toFixed(1)} tok/s</div>
                        {speedDetails && <div style={{ color: '#94a3b8', fontSize: '10px', marginTop: '3px' }}>{speedDetails}</div>}
                      </>
                    ) : <span style={{ color: '#94a3b8' }}>Speed metrics unavailable</span>}
                  </td>
                <td style={{ padding: '10px', textAlign: 'right' }}>
                  <button
                    type="button"
                    onClick={() => handleDownloadSingle(log)}
                    title={`Download report for this ${log.model} run`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      background: '#33415580',
                      color: '#cbd5e1',
                      border: '1px solid #475569',
                      borderRadius: '4px',
                      padding: '4px 8px',
                      fontSize: '11px',
                      fontWeight: 500,
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <FileText size={12} color="#38bdf8" />
                    <span>Report</span>
                  </button>
                </td>
                </tr>
              );
            })}
            {logs.length === 0 && (
              <tr>
                <td colSpan={11} style={{ padding: '20px', textAlign: 'center', color: '#64748b' }}>
                  No LLM sessions recorded yet. Run a prompt in Ollama or use the chat above to see telemetry logs appear!
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
