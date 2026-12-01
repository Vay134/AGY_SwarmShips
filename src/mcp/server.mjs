import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { loadConfig } from '../core/config.mjs';
import { TelemetryCollector } from '../telemetry/collector.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');
const defaultHtmlPath = path.join(rootDir, 'dist', 'swarm-hud.html');
const APP_URI = 'ui://swarm-ships/hud.html';

const collector = new TelemetryCollector();

const server = new McpServer({
    name: 'swarm-ships',
    version: '0.1.0'
});

server.registerResource(
    'swarm-ships-hud',
    APP_URI,
    {
        title: 'Swarm Ships 3D ASCII HUD',
        description: 'Live 3D Z-buffered ASCII Capital Carrier & multi-fleet swarm visualizer.',
        mimeType: 'text/html;profile=mcp-app',
        _meta: {
            ui: {
                prefersBorder: false
            }
        }
    },
    async () => {
        const htmlPath = process.env.SWARM_SHIPS_HTML || defaultHtmlPath;
        const html = fs.existsSync(htmlPath)
            ? fs.readFileSync(htmlPath, 'utf8')
            : '<!DOCTYPE html><html><body style="font-family:monospace;padding:16px;color:#e2e8f0;background:#0b0f17;">Run <code>npm run build:desktop</code> in AGY_SwarmShips to generate dist/swarm-hud.html.</body></html>';
        return {
            contents: [
                {
                    uri: APP_URI,
                    mimeType: 'text/html;profile=mcp-app',
                    text: html
                }
            ]
        };
    }
);

server.registerTool(
    'open_swarm_hud',
    {
        title: 'Swarm Ships',
        description: 'Open the 3D ASCII Swarm Ships HUD side pane to monitor pi-subagents, opencode-subagents, and native AGY orchestration.',
        _meta: {
            ui: {
                resourceUri: APP_URI
            },
            'com.google.antigravity/ui': {
                entrypoints: [
                    { type: 'aux_pane', title: 'Swarm Ships' },
                    { type: 'global', title: 'Swarm Ships' }
                ]
            }
        }
    },
    async () => {
        const snapshot = collector.poll();
        const summary = snapshot.ships.length > 0
            ? `Swarm Ships HUD opened: ${snapshot.ships.length} ship(s) tracked (${snapshot.activeCount} active) in ${snapshot.repo}.`
            : 'Swarm Ships HUD opened: Carrier cruising on autopilot (no active waves detected).';
        return {
            content: [{ type: 'text', text: summary }],
            structuredContent: { ...snapshot, config: loadConfig() }
        };
    }
);

server.registerTool(
    'poll_swarm_state',
    {
        title: 'Poll Swarm State',
        description: 'App-only telemetry poll for the Swarm Ships HUD.',
        _meta: {
            ui: {
                visibility: ['app']
            }
        }
    },
    async () => {
        const snapshot = collector.poll();
        return {
            content: [{ type: 'text', text: `${snapshot.ships.length} ships` }],
            structuredContent: { ...snapshot, config: loadConfig() }
        };
    }
);

const transport = new StdioServerTransport();
await server.connect(transport);
