import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DEFAULT_STALE_MS = 15 * 60 * 1000;
const AGY_STALE_MS = 10 * 60 * 1000;
const DOCK_GRACE_MS = 15 * 1000;
const TAILER_GC_MS = 30 * 60 * 1000;

function safeReadJson(filePath) {
    try {
        if (!fs.existsSync(filePath)) return null;
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch {
        return null;
    }
}

function safeReaddir(dirPath) {
    try {
        return fs.readdirSync(dirPath, { withFileTypes: true });
    } catch {
        return [];
    }
}

function safeStat(filePath) {
    try {
        return fs.statSync(filePath);
    } catch {
        return null;
    }
}

function shortTarget(args) {
    if (!args || typeof args !== 'object') return '';
    const candidate = args.path || args.file_path || args.Path || args.filePath || args.command || args.CommandLine || args.cmd || '';
    if (!candidate) return '';
    const str = String(candidate).replace(/\s+/g, ' ').trim();
    if (str.includes('\\') || str.includes('/')) {
        const parts = str.split(/[/\\]/).filter(Boolean);
        if (parts.length >= 2 && !str.includes(' ')) {
            return parts.slice(-2).join('/');
        }
    }
    return str.length > 34 ? `${str.slice(0, 31)}...` : str;
}

function parseWaveLogName(fileName) {
    const m = fileName.match(/^([a-f0-9]+)-w(\d+)-(.+?)-(\d{8}-\d{6})\.out\.jsonl$/i);
    if (!m) return null;
    return {
        repoHash: m[1],
        wave: Number(m[2]),
        role: m[3],
        stamp: m[4]
    };
}

class IncrementalJsonlTailer {
    constructor() {
        this.files = new Map();
    }

    readNewObjects(filePath) {
        const st = safeStat(filePath);
        if (!st || !st.isFile()) return [];

        let entry = this.files.get(filePath);
        if (!entry || st.size < entry.offset) {
            entry = { offset: 0, remainder: '', lastTouch: Date.now() };
            this.files.set(filePath, entry);
        }

        if (st.size === entry.offset) {
            entry.lastTouch = Date.now();
            return [];
        }

        const bytesToRead = st.size - entry.offset;
        const buf = Buffer.allocUnsafe(bytesToRead);
        let fd = null;
        try {
            fd = fs.openSync(filePath, 'r');
            const read = fs.readSync(fd, buf, 0, bytesToRead, entry.offset);
            entry.offset += read;
            entry.lastTouch = Date.now();
            const chunk = entry.remainder + buf.subarray(0, read).toString('utf8');
            const lines = chunk.split(/\r?\n/);
            entry.remainder = lines.pop() ?? '';
            const objects = [];
            for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed.startsWith('{')) continue;
                try {
                    objects.push(JSON.parse(trimmed));
                } catch {
                    // Ignore partial/malformed JSON lines
                }
            }
            return objects;
        } catch {
            return [];
        } finally {
            if (fd !== null) {
                try { fs.closeSync(fd); } catch {}
            }
        }
    }

    gc(now = Date.now()) {
        for (const [k, v] of this.files.entries()) {
            if (now - v.lastTouch > TAILER_GC_MS) {
                this.files.delete(k);
            }
        }
    }
}

export class TelemetryCollector {
    constructor(options = {}) {
        this.piLogsDir = options.piLogsDir ?? path.join(os.tmpdir(), 'pi-logs');
        this.ocLogsDir = options.ocLogsDir ?? path.join(os.tmpdir(), 'oc-logs');
        this.agyBrainDir = options.agyBrainDir ?? path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
        this.staleMs = options.staleMs ?? DEFAULT_STALE_MS;
        this.agyStaleMs = options.agyStaleMs ?? AGY_STALE_MS;

        this.tailer = new IncrementalJsonlTailer();
        this.logStates = new Map();
    }

    _updatePiLogState(filePath, fallbackMeta = {}) {
        let st = this.logStates.get(filePath);
        if (!st) {
            const stat = safeStat(filePath);
            st = {
                state: 'circling',
                action: 'thinking...',
                toolCount: 0,
                startedAt: fallbackMeta.startedAt || (stat ? stat.birthtimeMs || stat.mtimeMs : Date.now()),
                lastActiveAt: stat ? stat.mtimeMs : Date.now(),
                hadError: false
            };
            this.logStates.set(filePath, st);
        }

        const events = this.tailer.readNewObjects(filePath);
        for (const e of events) {
            st.lastActiveAt = Date.now();
            if (e.type === 'tool_execution_start') {
                st.state = 'engaging';
                st.toolCount++;
                const tName = e.toolName || e.tool || 'tool';
                const target = shortTarget(e.args || e.input);
                st.action = target ? `${tName}: ${target}` : `${tName}...`;
            } else if (e.type === 'tool_execution_end') {
                if (e.isError) {
                    st.state = 'fallback';
                    st.action = `${e.toolName || 'tool'} error`;
                    st.hadError = true;
                } else {
                    st.state = 'circling';
                    st.action = 'thinking...';
                }
            } else if (e.type === 'message_update' || e.type === 'turn_start') {
                if (st.state !== 'engaging') {
                    st.state = 'circling';
                    st.action = 'thinking...';
                }
            } else if (e.type === 'message_end' && e.message) {
                const m = e.message;
                if (m.role === 'assistant' && (m.stopReason === 'error' || m.stopReason === 'aborted' || m.errorMessage)) {
                    st.state = 'fallback';
                    st.action = String(m.errorMessage || m.stopReason).slice(0, 42);
                    st.hadError = true;
                } else if (m.role === 'toolResult' && m.isError) {
                    st.state = 'fallback';
                    st.action = `${m.toolName || 'tool'} error`;
                    st.hadError = true;
                }
            }
        }
        return st;
    }

    _updateOcLogState(filePath, fallbackMeta = {}) {
        let st = this.logStates.get(filePath);
        if (!st) {
            const stat = safeStat(filePath);
            st = {
                state: 'circling',
                action: 'thinking...',
                toolCount: 0,
                startedAt: fallbackMeta.startedAt || (stat ? stat.birthtimeMs || stat.mtimeMs : Date.now()),
                lastActiveAt: stat ? stat.mtimeMs : Date.now(),
                hadError: false
            };
            this.logStates.set(filePath, st);
        }

        const events = this.tailer.readNewObjects(filePath);
        for (const e of events) {
            st.lastActiveAt = Date.now();
            if (e.type === 'tool_use' && e.part) {
                const toolName = e.part.tool || 'tool';
                const status = e.part.state?.status;
                if (status === 'error') {
                    st.state = 'fallback';
                    st.action = `${toolName}: error`;
                    st.hadError = true;
                } else if (status === 'completed') {
                    st.state = 'circling';
                    st.action = 'thinking...';
                } else {
                    st.state = 'engaging';
                    st.toolCount++;
                    const target = shortTarget(e.part.state?.input || e.part.input);
                    st.action = target ? `${toolName}: ${target}` : `${toolName}...`;
                }
            } else if (e.type === 'text') {
                if (st.state !== 'engaging') {
                    st.state = 'circling';
                    st.action = 'thinking...';
                }
            } else if (e.type === 'error') {
                st.state = 'fallback';
                st.action = String(e.error?.message || e.message || 'error').slice(0, 42);
                st.hadError = true;
            }
        }
        return st;
    }

    _collectWaveFleet(logsDir, fleet, hull, now) {
        const ships = [];
        let repo = '';
        let wave = null;
        const trackedLogs = new Set();

        const statePath = path.join(logsDir, 'swarm-state.json');
        const stateDoc = safeReadJson(statePath);
        const stateStat = safeStat(statePath);
        const stateFresh = stateDoc && stateStat && (now - stateStat.mtimeMs <= this.staleMs);

        if (stateFresh && Array.isArray(stateDoc.workers)) {
            repo = stateDoc.repo || '';
            wave = typeof stateDoc.wave === 'number' ? stateDoc.wave : null;

            for (const w of stateDoc.workers) {
                const outLog = w.outLog || '';
                if (outLog) trackedLogs.add(path.resolve(outLog));

                const startedAt = w.startedAt ? Date.parse(w.startedAt) || now : now;
                const logState = outLog
                    ? (fleet === 'pi' ? this._updatePiLogState(outLog, { startedAt }) : this._updateOcLogState(outLog, { startedAt }))
                    : { state: 'circling', action: 'thinking...', toolCount: 0, startedAt, lastActiveAt: now };

                const status = String(w.status || 'RUNNING').toUpperCase();
                let shipState = logState.state;
                let action = logState.action;

                if (status === 'OK') {
                    shipState = 'docking';
                    action = 'docked · ready';
                } else if (status === 'RATE_LIMITED' || status === 'FAILED' || status === 'FROZEN' || status === 'MAX_TIMEOUT') {
                    shipState = 'fallback';
                    const labels = {
                        RATE_LIMITED: 'rate limited',
                        FROZEN: 'frozen',
                        MAX_TIMEOUT: 'timed out',
                        FAILED: 'failed'
                    };
                    action = labels[status] || status.toLowerCase();
                }

                ships.push({
                    id: `${fleet}:w${wave ?? 1}:${w.role}`,
                    callsign: w.role || 'worker',
                    fleet,
                    hull,
                    model: w.model || '',
                    state: shipState,
                    status,
                    action,
                    startedAt,
                    lastActiveAt: logState.lastActiveAt,
                    toolCount: logState.toolCount
                });
            }
        }

        // Passive fallback: discover recent .out.jsonl logs even if swarm-state.json is absent
        const entries = safeReaddir(logsDir);
        const latestByRole = new Map();
        for (const ent of entries) {
            if (!ent.isFile() || !ent.name.endsWith('.out.jsonl')) continue;
            const fullPath = path.resolve(logsDir, ent.name);
            if (trackedLogs.has(fullPath)) continue;
            const st = safeStat(fullPath);
            if (!st || now - st.mtimeMs > this.staleMs) continue;
            const parsed = parseWaveLogName(ent.name);
            if (!parsed) continue;
            const key = `${parsed.repoHash}:w${parsed.wave}:${parsed.role}`;
            const prev = latestByRole.get(key);
            if (!prev || st.mtimeMs > prev.mtimeMs) {
                latestByRole.set(key, { fullPath, parsed, mtimeMs: st.mtimeMs });
            }
        }

        for (const { fullPath, parsed } of latestByRole.values()) {
            const logState = fleet === 'pi'
                ? this._updatePiLogState(fullPath)
                : this._updateOcLogState(fullPath);
            if (wave === null) wave = parsed.wave;
            ships.push({
                id: `${fleet}:w${parsed.wave}:${parsed.role}`,
                callsign: parsed.role,
                fleet,
                hull,
                model: '',
                state: logState.state,
                status: 'RUNNING',
                action: logState.action,
                startedAt: logState.startedAt,
                lastActiveAt: logState.lastActiveAt,
                toolCount: logState.toolCount
            });
        }

        return { ships, repo, wave };
    }

    _collectAgyFleet(now) {
        const ships = [];
        let repo = '';
        const dirs = safeReaddir(this.agyBrainDir);

        for (const ent of dirs) {
            if (!ent.isDirectory()) continue;
            const convDir = path.join(this.agyBrainDir, ent.name);
            const planPath = path.join(convDir, '.system_generated', 'swarm', 'plan.json');
            const transcriptPath = path.join(convDir, '.system_generated', 'logs', 'transcript.jsonl');

            const planStat = safeStat(planPath);
            const trStat = safeStat(transcriptPath);
            const newestMtime = Math.max(planStat ? planStat.mtimeMs : 0, trStat ? trStat.mtimeMs : 0);
            if (!newestMtime || now - newestMtime > this.agyStaleMs) continue;

            if (planStat) {
                const plan = safeReadJson(planPath);
                if (plan && plan.tasks && typeof plan.tasks === 'object') {
                    if (!repo && plan.goal?.title) repo = plan.goal.title;
                    for (const [role, desc] of Object.entries(plan.tasks)) {
                        ships.push({
                            id: `agy:swarm:${ent.name.slice(0, 8)}:${role}`,
                            callsign: role,
                            fleet: 'agy',
                            hull: 'cruiser',
                            model: 'agy-swarm',
                            state: 'circling',
                            status: 'RUNNING',
                            action: String(desc).slice(0, 38),
                            startedAt: planStat.birthtimeMs || planStat.mtimeMs,
                            lastActiveAt: planStat.mtimeMs,
                            toolCount: 0
                        });
                    }
                }
            }

            if (trStat) {
                let st = this.logStates.get(transcriptPath);
                if (!st) {
                    st = {
                        subagents: new Map(),
                        convToRole: new Map(),
                        pendingRoles: [],
                        lastActiveAt: trStat.mtimeMs
                    };
                    this.logStates.set(transcriptPath, st);
                }
                const events = this.tailer.readNewObjects(transcriptPath);
                for (const e of events) {
                    const eventTime = Date.parse(e.created_at) || now;
                    if (Array.isArray(e.tool_calls)) {
                        for (const tc of e.tool_calls) {
                            if (tc.name === 'invoke_subagent') {
                                const role = String(tc.args?.Role || tc.args?.TypeName || 'subagent').replace(/^"|"$/g, '').slice(0, 14);
                                st.subagents.set(role, {
                                    callsign: role,
                                    convId: null,
                                    state: 'engaging',
                                    status: 'RUNNING',
                                    action: String(tc.args?.TypeName || 'subagent').replace(/^"|"$/g, ''),
                                    startedAt: eventTime,
                                    lastActiveAt: eventTime,
                                    finishedAt: null
                                });
                                st.pendingRoles.push(role);
                            } else if (tc.name === 'manage_subagents') {
                                const act = String(tc.args?.Action || '').replace(/^"|"$/g, '');
                                if (act === 'kill_all') {
                                    st.subagents.clear();
                                    st.convToRole.clear();
                                    st.pendingRoles.length = 0;
                                }
                            }
                        }
                    }

                    if (typeof e.content === 'string') {
                        if (e.content.includes('Created the following subagent:')) {
                            const idMatch = e.content.match(/"conversationId"\s*:\s*"([^"]+)"/);
                            if (idMatch && st.pendingRoles.length > 0) {
                                const convId = idMatch[1];
                                const role = st.pendingRoles.shift();
                                st.convToRole.set(convId, role);
                                const sub = st.subagents.get(role);
                                if (sub) sub.convId = convId;
                            }
                        }

                        const senderMatches = e.content.matchAll(/sender=([a-f0-9-]{8,})/gi);
                        for (const m of senderMatches) {
                            const role = st.convToRole.get(m[1]);
                            if (!role) continue;
                            const sub = st.subagents.get(role);
                            if (sub && sub.status === 'RUNNING') {
                                sub.state = 'docking';
                                sub.status = 'OK';
                                sub.action = 'docked · ready';
                                sub.finishedAt = eventTime;
                                sub.lastActiveAt = eventTime;
                            }
                        }

                        const killMatch = e.content.match(/Killed roles:\s*([^\n]+)/i);
                        if (killMatch) {
                            for (const rawRole of killMatch[1].split(',')) {
                                const role = rawRole.trim();
                                const sub = st.subagents.get(role);
                                if (sub?.convId) st.convToRole.delete(sub.convId);
                                st.subagents.delete(role);
                            }
                        }
                    }
                }

                for (const [role, sub] of st.subagents.entries()) {
                    if (sub.finishedAt && now - sub.finishedAt > DOCK_GRACE_MS) {
                        if (sub.convId) st.convToRole.delete(sub.convId);
                        st.subagents.delete(role);
                        continue;
                    }
                    if (sub.status === 'RUNNING' && now - sub.lastActiveAt > this.agyStaleMs) {
                        continue;
                    }
                    ships.push({
                        id: `agy:sub:${ent.name.slice(0, 8)}:${role}`,
                        callsign: sub.callsign,
                        fleet: 'agy',
                        hull: 'cruiser',
                        model: 'agy-subagent',
                        state: sub.state,
                        status: sub.status,
                        action: sub.action,
                        startedAt: sub.startedAt,
                        lastActiveAt: sub.lastActiveAt,
                        toolCount: 1
                    });
                }
            }
        }

        return { ships, repo };
    }

    poll(options = {}) {
        const now = Date.now();
        const fleetFilter = options.fleetFilter || 'all';
        this.tailer.gc(now);

        const allShips = [];
        let repo = '';
        let wave = null;

        if (fleetFilter === 'all' || fleetFilter === 'pi') {
            const pi = this._collectWaveFleet(this.piLogsDir, 'pi', 'interceptor', now);
            allShips.push(...pi.ships);
            if (!repo && pi.repo) repo = pi.repo;
            if (wave === null && pi.wave !== null) wave = pi.wave;
        }

        if (fleetFilter === 'all' || fleetFilter === 'oc') {
            const oc = this._collectWaveFleet(this.ocLogsDir, 'oc', 'corvette', now);
            allShips.push(...oc.ships);
            if (!repo && oc.repo) repo = oc.repo;
            if (wave === null && oc.wave !== null) wave = oc.wave;
        }

        if (fleetFilter === 'all' || fleetFilter === 'agy') {
            const agy = this._collectAgyFleet(now);
            allShips.push(...agy.ships);
            if (!repo && agy.repo) repo = agy.repo;
        }

        const activeCount = allShips.filter((s) => s.status === 'RUNNING').length;

        return {
            updatedAt: now,
            repo: repo || 'fleet',
            wave,
            activeCount,
            ships: allShips
        };
    }
}
