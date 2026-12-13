import { Activity, Database } from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, ComposedChart, Line, XAxis, YAxis, Tooltip, Legend } from 'recharts';
import type { TelemetryTick } from '../types';

interface TelemetryChartsProps {
  history: TelemetryTick[];
  latest?: TelemetryTick;
}

export function TelemetryCharts({ history, latest }: TelemetryChartsProps) {
  const chartData = history.map((tick) => ({
    ...tick,
    timeLabel: tick.timeLabel || new Date(tick.timestamp).toLocaleTimeString(),
  }));

  return (
    <div className="dashboard-charts">
      <div className="dashboard-chart-card">
        <h3 className="dashboard-chart-title">
          <Database size={16} color="#a855f7" />
          VRAM Headroom & Spill to RAM (MB)
        </h3>
        <div className="dashboard-chart-body">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <defs>
                <linearGradient id="vramFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#a855f7" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#a855f7" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="spillFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f43f5e" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <XAxis dataKey="timeLabel" stroke="#64748b" fontSize={10} tickLine={false} />
              <YAxis domain={[0, latest?.pc.gpuVramTotalMb || 'auto']} stroke="#64748b" fontSize={10} tickLine={false} />
              <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '8px' }} />
              <Legend />
              <Area type="monotone" dataKey="ollama.vramUsedMb" name="Ollama VRAM (MB)" stroke="#a855f7" fill="url(#vramFill)" isAnimationActive={false} />
              <Area type="monotone" dataKey="ollama.vramSpillMb" name="RAM Spill (MB)" stroke="#f43f5e" fill="url(#spillFill)" isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="dashboard-chart-card">
        <h3 className="dashboard-chart-title">
          <Activity size={16} color="#22c55e" />
          GPU Compute (%) & Power (W)
        </h3>
        <div className="dashboard-chart-body">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData}>
              <XAxis dataKey="timeLabel" stroke="#64748b" fontSize={10} tickLine={false} />
              <YAxis yAxisId="left" domain={[0, 100]} stroke="#22c55e" fontSize={10} tickLine={false} />
              <YAxis yAxisId="right" orientation="right" domain={[0, 'auto']} stroke="#f59e0b" fontSize={10} tickLine={false} />
              <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '8px' }} />
              <Legend />
              <Area yAxisId="left" type="monotone" dataKey="pc.gpuUtilPct" name="GPU Compute (%)" stroke="#22c55e" fill="#22c55e28" isAnimationActive={false} />
              <Line yAxisId="right" type="monotone" dataKey="pc.gpuWatts" name="GPU Power (W)" stroke="#f59e0b" strokeWidth={2} dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
