import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const entryPath = path.join(rootDir, 'src', 'desktop', 'app.mjs');
const outDir = path.join(rootDir, 'dist');
const outHtmlPath = path.join(outDir, 'swarm-hud.html');

const result = await esbuild.build({
    entryPoints: [entryPath],
    bundle: true,
    format: 'iife',
    minify: true,
    write: false,
    target: ['es2022']
});

const jsBundle = result.outputFiles[0].text;

const html = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Swarm Ships</title>
    <style>
        * { box-sizing: border-box; }
        html, body {
            margin: 0;
            padding: 0;
            width: 100%;
            height: 100%;
            overflow: hidden;
            background: #050810;
            color: #e2e8f0;
            font-family: var(--font-sans, 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif);
            -webkit-font-smoothing: antialiased;
            user-select: none;
        }
        #arena-wrap {
            position: fixed;
            inset: 0;
            background: #050810;
            cursor: grab;
        }
        #arena-wrap:active { cursor: grabbing; }
        #arena {
            display: block;
            width: 100%;
            height: 100%;
        }
        .bottom-fade {
            position: absolute;
            left: 0;
            right: 0;
            bottom: 0;
            height: 74px;
            background: linear-gradient(to top, rgba(5, 8, 16, 0.78), transparent);
            pointer-events: none;
            z-index: 1;
        }
        #telemetry {
            position: absolute;
            left: 12px;
            right: 170px;
            bottom: 10px;
            display: flex;
            flex-direction: column;
            gap: 3px;
            pointer-events: none;
            z-index: 2;
            text-shadow: 0 1px 4px rgba(5, 8, 16, 0.95);
        }
        .ship-row {
            display: flex;
            align-items: center;
            gap: 7px;
            overflow: hidden;
            white-space: nowrap;
        }
        .dot {
            width: 6px;
            height: 6px;
            border-radius: 999px;
            flex: 0 0 auto;
        }
        .callsign {
            font-size: 12px;
            font-weight: 500;
            color: #f1f5f9;
            flex: 0 0 auto;
        }
        .fleet {
            font-size: 10px;
            font-weight: 500;
            padding: 0 5px;
            border-radius: 999px;
            background: rgba(148, 163, 184, 0.14);
            color: #94a3b8;
            flex: 0 0 auto;
        }
        .action {
            font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
            font-size: 11px;
            color: #94a3b8;
            overflow: hidden;
            text-overflow: ellipsis;
            flex: 0 1 auto;
        }
        .dur {
            font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
            font-size: 11px;
            font-variant-numeric: tabular-nums;
            color: #64748b;
            flex: 0 0 auto;
        }
        .empty-row {
            font-size: 12px;
            color: rgba(148, 163, 184, 0.6);
        }
        #hint {
            position: absolute;
            right: 12px;
            bottom: 10px;
            font-size: 11px;
            color: rgba(148, 163, 184, 0.45);
            pointer-events: none;
            transition: opacity 400ms ease;
            z-index: 2;
        }
    </style>
</head>
<body>
    <div id="arena-wrap">
        <canvas id="arena"></canvas>
        <div class="bottom-fade"></div>
        <div id="telemetry"></div>
        <div id="hint">Drag to orbit · Scroll to zoom</div>
    </div>
    <script>${jsBundle}</script>
</body>
</html>`;

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outHtmlPath, html, 'utf8');
console.log(`Built ${outHtmlPath} (${(Buffer.byteLength(html, 'utf8') / 1024).toFixed(1)} KiB)`);
