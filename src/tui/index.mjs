#!/usr/bin/env node
import { loadConfig } from '../core/config.mjs';
import { SwarmEngine } from '../core/engine.mjs';
import { TelemetryCollector } from '../telemetry/collector.mjs';

const ESC = '\x1b';
const RESET = `${ESC}[0m`;
const colorCache = new Map();

function hexToAnsi(hex) {
    if (!hex) return '';
    let seq = colorCache.get(hex);
    if (seq) return seq;
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return '';
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    seq = `${ESC}[38;2;${r};${g};${b}m`;
    colorCache.set(hex, seq);
    return seq;
}

function parseArgs(argv) {
    const opts = { demo: false, fps: 18, fleet: 'all', frames: 0 };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a === '--demo') opts.demo = true;
        else if (a === '--fps' && argv[i + 1]) opts.fps = Math.max(4, Math.min(60, Number(argv[++i]) || 18));
        else if (a === '--fleet' && argv[i + 1]) opts.fleet = argv[++i];
        else if (a === '--frames' && argv[i + 1]) opts.frames = Math.max(1, Number(argv[++i]) || 1);
    }
    return opts;
}

function formatDuration(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const s = String(totalSec % 60).padStart(2, '0');
    return `${m}:${s}`;
}

function truncate(str, maxLen) {
    if (str.length <= maxLen) return str;
    return maxLen > 3 ? `${str.slice(0, maxLen - 3)}...` : str.slice(0, maxLen);
}

const opts = parseArgs(process.argv.slice(2));
const headless = opts.frames > 0;
const collector = new TelemetryCollector();

function getTermSize() {
    const cols = Math.max(48, process.stdout.columns || 100);
    const rows = Math.max(20, process.stdout.rows || 34);
    return { cols, rows };
}

const initialSize = getTermSize();
const engine = new SwarmEngine({
    cols: initialSize.cols,
    rows: Math.max(16, initialSize.rows - 1),
    aspect: 2.0,
    demo: opts.demo
});

let lastSnapshot = opts.demo ? null : collector.poll({ fleetFilter: opts.fleet });
if (lastSnapshot) engine.syncFleet(lastSnapshot);

let cleanedUp = false;
function cleanup() {
    if (cleanedUp) return;
    cleanedUp = true;
    if (!headless) {
        if (process.stdin.isTTY) {
            try { process.stdin.setRawMode(false); } catch {}
        }
        process.stdout.write(`${RESET}${ESC}[?25h${ESC}[?1049l`);
    }
}

if (!headless) {
    process.stdout.write(`${ESC}[?1049h${ESC}[?25l`);
    process.on('SIGINT', () => { cleanup(); process.exit(0); });
    process.on('SIGTERM', () => { cleanup(); process.exit(0); });
    process.on('exit', cleanup);

    process.stdout.on('resize', () => {
        const { cols, rows } = getTermSize();
        engine.resize(cols, Math.max(16, rows - 1), 2.0);
    });

    if (process.stdin.isTTY) {
        process.stdin.setRawMode(true);
        process.stdin.resume();
        process.stdin.setEncoding('utf8');
        process.stdin.on('data', (key) => {
            const dir = loadConfig().invertOrbit ? 1 : -1;
            if (key === '\u0003' || key === 'q' || key === 'Q') {
                cleanup();
                process.exit(0);
            } else if (key === '\x1b[D' || key === 'h') {
                engine.autoOrbit = false;
                engine.orbitBy(-0.12 * dir, 0);
            } else if (key === '\x1b[C' || key === 'l') {
                engine.autoOrbit = false;
                engine.orbitBy(0.12 * dir, 0);
            } else if (key === '\x1b[A' || key === 'k') {
                engine.autoOrbit = false;
                engine.orbitBy(0, 0.09 * dir);
            } else if (key === '\x1b[B' || key === 'j') {
                engine.autoOrbit = false;
                engine.orbitBy(0, -0.09 * dir);
            } else if (key === '+' || key === '=') {
                engine.zoomBy(-2);
            } else if (key === '-' || key === '_') {
                engine.zoomBy(2);
            } else if (key === 'r' || key === 'R') {
                engine.resetCamera();
                engine.autoOrbit = true;
            } else if (key === 'm' || key === 'M') {
                engine.setDemoMode(!engine.demoMode);
                if (!engine.demoMode) {
                    lastSnapshot = collector.poll({ fleetFilter: opts.fleet });
                    engine.syncFleet(lastSnapshot);
                }
            } else if (engine.demoMode) {
                if (key === 'L') engine.launchAll();
                else if (key === 'E' || key === 'e') engine.engageAll();
                else if (key === 'F' || key === 'f') engine.triggerFallback();
                else if (key === 'D' || key === 'd') engine.dockAll();
            }
        });
    }
}

let lastFrameMs = Date.now();
let lastPollMs = 0;
let renderedFrames = 0;

function drawFrame() {
    const now = Date.now();
    const dt = (now - lastFrameMs) / 1000;
    lastFrameMs = now;

    if (!engine.demoMode && now - lastPollMs >= 750) {
        lastPollMs = now;
        lastSnapshot = collector.poll({ fleetFilter: opts.fleet });
        engine.syncFleet(lastSnapshot);
    }

    engine.step(dt);
    const frame = engine.render(now);
    const { cols, rows, chBuf, colBuf, labels } = frame;

    // Overlay callsign labels and in-canvas bottom telemetry
    const labelMap = new Map();
    const putOverlayText = (row, startCol, text, color) => {
        if (row < 0 || row >= rows) return;
        for (let i = 0; i < text.length; i++) {
            const x = startCol + i;
            if (x >= 0 && x < cols) {
                labelMap.set(row * cols + x, { ch: text[i], color });
            }
        }
    };

    for (const lbl of labels) {
        putOverlayText(lbl.sy, lbl.sx, lbl.text, lbl.color);
    }

    const ships = engine.getShips().filter((s) => !s.hidden).slice(0, 4);
    if (ships.length === 0) {
        putOverlayText(rows - 1, 1, 'Idle · waiting for subagents', '#64748b');
    } else {
        const startRow = Math.max(0, rows - ships.length);
        const maxAct = Math.max(10, Math.floor(cols * 0.42));
        ships.forEach((s, idx) => {
            const r = startRow + idx;
            const c = s.mode === 'fallback' ? '#f87171' : (s.mode === 'docking' ? '#34d399' : s.color);
            const dur = formatDuration(now - (s.startedAt || now));
            const name = s.callsign.slice(0, 10).padEnd(10);
            const fleet = s.fleet.padEnd(4);
            const act = truncate(s.action || s.mode, maxAct);
            putOverlayText(r, 1, '●', c);
            putOverlayText(r, 3, name, '#e2e8f0');
            putOverlayText(r, 14, fleet, '#64748b');
            putOverlayText(r, 19, `${act}  ${dur}`, '#94a3b8');
        });
    }

    const hint = 'arrows · +/- · q:quit';
    if (cols > hint.length + 4) {
        putOverlayText(rows - 1, cols - hint.length - 1, hint, '#475569');
    }

    const out = [headless ? '' : `${ESC}[H`];
    for (let y = 0; y < rows; y++) {
        const rowOff = y * cols;
        let line = '';
        let curColor = '';
        for (let x = 0; x < cols; x++) {
            const idx = rowOff + x;
            const ov = labelMap.get(idx);
            if (ov) {
                if (ov.color !== curColor) {
                    line += hexToAnsi(ov.color);
                    curColor = ov.color;
                }
                line += ov.ch;
                continue;
            }
            const code = chBuf[idx];
            if (code === 0) {
                if (curColor !== '') {
                    line += RESET;
                    curColor = '';
                }
                line += ' ';
            } else {
                const c = colBuf[idx] || '#cbd5e1';
                if (c !== curColor) {
                    line += hexToAnsi(c);
                    curColor = c;
                }
                line += String.fromCharCode(code);
            }
        }
        if (curColor !== '') line += RESET;
        out.push(line);
    }

    process.stdout.write(out.join('\n') + (headless ? '\n' : ''));
    renderedFrames++;

    if (headless && renderedFrames >= opts.frames) {
        clearInterval(timer);
        cleanup();
        process.exit(0);
    }
}

const intervalMs = Math.round(1000 / opts.fps);
const timer = setInterval(drawFrame, intervalMs);
drawFrame();
