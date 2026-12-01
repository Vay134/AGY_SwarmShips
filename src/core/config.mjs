import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const CONFIG_PATH = path.join(os.homedir(), '.gemini', 'config', 'swarm-ships.json');

function parseBoolEnv(val) {
    if (val == null) return null;
    const norm = String(val).trim().toLowerCase();
    if (norm === '1' || norm === 'true' || norm === 'yes') return true;
    if (norm === '0' || norm === 'false' || norm === 'no') return false;
    return null;
}

export function loadConfig() {
    let invertOrbit = false;

    try {
        if (fs.existsSync(CONFIG_PATH)) {
            const doc = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
            if (doc && typeof doc.invertOrbit === 'boolean') {
                invertOrbit = doc.invertOrbit;
            }
        }
    } catch {
        // Ignore missing or malformed user config
    }

    const envOverride = parseBoolEnv(process.env.SWARM_SHIPS_INVERT_ORBIT);
    if (envOverride !== null) {
        invertOrbit = envOverride;
    }

    return { invertOrbit };
}
