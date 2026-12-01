import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const serverPath = path.join(rootDir, 'src', 'mcp', 'server.mjs').replace(/\\/g, '/');
const logoSrc = path.join(rootDir, 'assets', 'logo.svg');

const pluginDir = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'swarm-ships');
const assetsDir = path.join(pluginDir, 'assets');

fs.mkdirSync(assetsDir, { recursive: true });

fs.writeFileSync(
    path.join(pluginDir, 'plugin.json'),
    JSON.stringify({
        name: 'swarm-ships',
        displayName: 'Swarm Ships',
        description: '3D ASCII Capital Carrier & multi-fleet space-swarm visualizer for pi-subagents, opencode-subagents, and native Antigravity orchestration.',
        logo: 'assets/logo.svg'
    }, null, 2) + '\n',
    'utf8'
);

fs.writeFileSync(
    path.join(pluginDir, 'mcp_config.json'),
    JSON.stringify({
        mcpServers: {
            hud: {
                command: 'node',
                args: [serverPath]
            }
        }
    }, null, 2) + '\n',
    'utf8'
);

if (fs.existsSync(logoSrc)) {
    fs.copyFileSync(logoSrc, path.join(assetsDir, 'logo.svg'));
}

console.log(`Installed Swarm Ships plugin to ${pluginDir}`);
