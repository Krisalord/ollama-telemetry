import { DatabaseSync } from 'node:sqlite';
import type { UsageLog } from './types.js';

const db = new DatabaseSync('telemetry.db');
db.exec('PRAGMA journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS usage_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    model TEXT NOT NULL,
    triggerType TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'proxy',
    startTime TEXT NOT NULL,
    endTime TEXT NOT NULL,
    durationMs INTEGER NOT NULL,
    avgOllamaCpuPct REAL NOT NULL,
    peakOllamaCpuPct REAL NOT NULL DEFAULT 0,
    peakVramMb REAL NOT NULL,
    avgGpuUtilPct REAL NOT NULL,
    peakGpuWatts REAL NOT NULL,
    peakGpuTempC REAL NOT NULL DEFAULT 0,
    evalTokens INTEGER,
    tokensPerSec REAL,
    ttftMs INTEGER,
    loadDurationMs INTEGER,
    prefillTokensPerSec REAL,
    promptTokens INTEGER,
    contextLength INTEGER,
    modelContextWindow INTEGER,
    vramSpillMb REAL
  )
`);

const columns = db.prepare('PRAGMA table_info(usage_logs)').all() as Array<{ name: string }>;
const existingColumns = new Set(columns.map((column) => column.name));
const migrations: Array<[string, string]> = [
    ['source', "TEXT NOT NULL DEFAULT 'proxy'"],
    ['promptTokens', 'INTEGER'],
    ['contextLength', 'INTEGER'],
    ['modelContextWindow', 'INTEGER'],
    ['vramSpillMb', 'REAL'],
    ['ttftMs', 'INTEGER'],
    ['loadDurationMs', 'INTEGER'],
    ['prefillTokensPerSec', 'REAL'],
    ['peakGpuTempC', 'REAL NOT NULL DEFAULT 0'],
];

for (const [name, definition] of migrations) {
    if (!existingColumns.has(name)) {
        db.exec(`ALTER TABLE usage_logs ADD COLUMN ${name} ${definition}`);
    }
}

db.exec("UPDATE usage_logs SET source = 'passive' WHERE triggerType = 'passive_spike' AND source = 'proxy'");

const insertStmt = db.prepare(`
  INSERT INTO usage_logs (
    model, triggerType, source, startTime, endTime, durationMs,
    avgOllamaCpuPct, peakOllamaCpuPct, peakVramMb, avgGpuUtilPct, peakGpuWatts, peakGpuTempC,
    promptTokens, evalTokens, tokensPerSec, ttftMs, loadDurationMs,
    prefillTokensPerSec, contextLength, modelContextWindow, vramSpillMb
  ) VALUES (
    ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
  )
`);

export function saveUsageLog(log: UsageLog) {
    return insertStmt.run(
        log.model,
        log.triggerType,
        log.source,
        log.startTime,
        log.endTime,
        log.durationMs,
        log.avgOllamaCpuPct,
        0,
        log.peakVramMb,
        log.avgGpuUtilPct,
        log.peakGpuWatts,
        log.peakGpuTempC,
        log.promptTokens,
        log.evalTokens,
        log.tokensPerSec,
        log.ttftMs,
        log.loadDurationMs,
        log.prefillTokensPerSec,
        log.contextLength,
        log.modelContextWindow,
        log.vramSpillMb
    );
}

export function getRecentLogs(limit = 50): UsageLog[] {
    return db.prepare(`
      SELECT id, model, triggerType, source, startTime, endTime, durationMs,
        avgOllamaCpuPct, peakVramMb, avgGpuUtilPct, peakGpuWatts, peakGpuTempC,
        promptTokens, evalTokens, tokensPerSec, ttftMs, loadDurationMs,
        prefillTokensPerSec, contextLength, modelContextWindow, vramSpillMb
      FROM usage_logs ORDER BY id DESC LIMIT ?
    `).all(limit) as unknown as UsageLog[];
}

export function hasRecentProxyLog(model: string, lookbackMs: number): boolean {
    const cutoff = new Date(Date.now() - lookbackMs).toISOString();
    const row = db.prepare(
        `SELECT 1 FROM usage_logs WHERE model = ? AND triggerType = 'proxy' AND startTime >= ? LIMIT 1`
    ).get(model, cutoff) as { 1: number } | undefined;
    return !!row;
}

export function clearAllLogs() {
    return db.prepare(`DELETE FROM usage_logs`).run();
}