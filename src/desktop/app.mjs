import {
    App,
    applyDocumentTheme,
    applyHostStyleVariables
} from '@modelcontextprotocol/ext-apps';
import { SwarmEngine } from '../core/engine.mjs';

const FONT_SIZE = 8;
const CELL_W = 4.9;
const CELL_H = 8.0;
const ASPECT = CELL_H / CELL_W;

const canvas = document.getElementById('arena');
const wrap = document.getElementById('arena-wrap');
const telemetryEl = document.getElementById('telemetry');
const demoControlsEl = document.getElementById('demo-controls');
const btnLive = document.getElementById('btn-live');
const btnDemo = document.getElementById('btn-demo');
const ctx = canvas.getContext('2d');

let dpr = window.devicePixelRatio || 1;
const engine = new SwarmEngine({ cols: 140, rows: 40, aspect: ASPECT, demo: false });

let liveMode = true;
let connected = false;
let pollInFlight = false;
let latestSnapshot = null;

function formatDuration(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const s = String(totalSec % 60).padStart(2, '0');
    return `${m}:${s}`;
}

function resize() {
    const rect = wrap.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    const cols = Math.max(56, Math.floor(rect.width / CELL_W));
    const rows = Math.max(20, Math.floor(rect.height / CELL_H));
    engine.resize(cols, rows, ASPECT);
}

// Drag-to-orbit + scroll-wheel zoom
let dragging = false;
let dragLastX = 0;
let dragLastY = 0;

wrap.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.floating-controls')) return;
    dragging = true;
    engine.autoOrbit = false;
    dragLastX = e.clientX;
    dragLastY = e.clientY;
    try { wrap.setPointerCapture(e.pointerId); } catch {}
});
wrap.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - dragLastX;
    const dy = e.clientY - dragLastY;
    dragLastX = e.clientX;
    dragLastY = e.clientY;
    engine.orbitBy(dx * 0.008, dy * 0.008);
});
wrap.addEventListener('pointerup', (e) => {
    dragging = false;
    try { wrap.releasePointerCapture(e.pointerId); } catch {}
});
wrap.addEventListener('wheel', (e) => {
    e.preventDefault();
    engine.zoomBy(e.deltaY > 0 ? 1.8 : -1.8);
}, { passive: false });

function setMode(isLive) {
    liveMode = isLive;
    btnLive.classList.toggle('active', liveMode);
    btnDemo.classList.toggle('active', !liveMode);
    demoControlsEl.style.display = liveMode ? 'none' : 'flex';
    engine.setDemoMode(!liveMode);
    if (liveMode && latestSnapshot) {
        engine.syncFleet(latestSnapshot);
    }
}

btnLive.addEventListener('click', () => setMode(true));
btnDemo.addEventListener('click', () => setMode(false));
document.getElementById('btn-launch').addEventListener('click', () => engine.launchAll());
document.getElementById('btn-engage').addEventListener('click', () => engine.engageAll());
document.getElementById('btn-fallback').addEventListener('click', () => engine.triggerFallback());
document.getElementById('btn-dock').addEventListener('click', () => engine.dockAll());

// MCP App SDK connection
const app = new App({ name: 'Swarm Ships', version: '0.1.0' }, {});

app.ontoolresult = (result) => {
    if (result?.structuredContent) {
        latestSnapshot = result.structuredContent;
        if (liveMode) engine.syncFleet(latestSnapshot);
    }
};

app.onhostcontextchanged = (hostCtx) => {
    if (hostCtx?.theme) applyDocumentTheme(hostCtx.theme);
    if (hostCtx?.styles?.variables) applyHostStyleVariables(hostCtx.styles.variables);
};

async function initMcp() {
    try {
        await app.connect();
        connected = true;
        const hostCtx = app.getHostContext();
        if (hostCtx?.theme) applyDocumentTheme(hostCtx.theme);
        if (hostCtx?.styles?.variables) applyHostStyleVariables(hostCtx.styles.variables);
        setMode(true);
        pollLive();
    } catch {
        // Standalone browser preview fallback
        connected = false;
        setMode(false);
    }
}

async function pollLive() {
    if (!connected || !liveMode || pollInFlight) return;
    pollInFlight = true;
    try {
        const res = await app.callServerTool({ name: 'poll_swarm_state', arguments: {} });
        if (res?.structuredContent) {
            latestSnapshot = res.structuredContent;
            if (liveMode) engine.syncFleet(latestSnapshot);
        }
    } catch {
        // Ignore transient poll errors
    } finally {
        pollInFlight = false;
    }
}

setInterval(pollLive, 750);

function updateTelemetry(now) {
    const ships = engine.getShips();
    if (ships.length === 0) {
        telemetryEl.innerHTML = '<div class="empty-row">Idle · waiting for subagents</div>';
        return;
    }

    telemetryEl.innerHTML = ships.slice(0, 5).map((s) => {
        const dotColor = s.mode === 'fallback' ? '#f87171' : (s.mode === 'docking' ? '#34d399' : s.color);
        const dur = formatDuration(now - (s.startedAt || now));
        return `<div class="ship-row">
            <span class="dot" style="background:${dotColor}"></span>
            <span class="callsign">${s.callsign}</span>
            <span class="fleet">${s.fleet}</span>
            <span class="action">${s.action || s.mode}</span>
            <span class="dur">${dur}</span>
        </div>`;
    }).join('');
}

function drawFrame(now) {
    const frame = engine.render(now);
    const { cols, rows, chBuf, colBuf, labels } = frame;

    ctx.save();
    ctx.scale(dpr, dpr);
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    ctx.fillStyle = '#050810';
    ctx.fillRect(0, 0, w, h);

    ctx.font = `${FONT_SIZE}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.textBaseline = 'top';

    let lastCol = '';
    for (let y = 0; y < rows; y++) {
        const rowOff = y * cols;
        const py = y * CELL_H + 2;
        for (let x = 0; x < cols; x++) {
            const code = chBuf[rowOff + x];
            if (code === 0) continue;
            const c = colBuf[rowOff + x] || '#cbd5e1';
            if (c !== lastCol) {
                ctx.fillStyle = c;
                lastCol = c;
            }
            ctx.fillText(String.fromCharCode(code), x * CELL_W + 2, py);
        }
    }

    ctx.font = 'bold 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    for (const lbl of labels) {
        ctx.fillStyle = lbl.color;
        ctx.fillText(lbl.text, lbl.sx * CELL_W + 2, lbl.sy * CELL_H + 2);
    }

    ctx.restore();
}

let lastTime = performance.now();
let lastUiUpdate = 0;

function loop(now) {
    const dt = (now - lastTime) / 1000;
    lastTime = now;

    engine.step(dt);
    drawFrame(now);

    if (now - lastUiUpdate > 250) {
        lastUiUpdate = now;
        updateTelemetry(Date.now());
    }
    requestAnimationFrame(loop);
}

new ResizeObserver(resize).observe(wrap);
resize();
initMcp();
requestAnimationFrame(loop);
