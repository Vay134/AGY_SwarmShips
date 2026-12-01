import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TelemetryCollector } from '../src/telemetry/collector.mjs';

test('TelemetryCollector normalizes pi, opencode, and native AGY telemetry', () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'swarm-ships-test-'));
    try {
        const piDir = path.join(tmpRoot, 'pi-logs');
        const ocDir = path.join(tmpRoot, 'oc-logs');
        const agyDir = path.join(tmpRoot, 'agy-brain');
        fs.mkdirSync(piDir, { recursive: true });
        fs.mkdirSync(ocDir, { recursive: true });
        fs.mkdirSync(path.join(agyDir, 'conv-1234', '.system_generated', 'swarm'), { recursive: true });

        const piLog = path.join(piDir, 'abcd1234-w2-auth-20261201-210000.out.jsonl');
        fs.writeFileSync(piLog, JSON.stringify({
            type: 'tool_execution_start',
            toolName: 'edit',
            args: { path: 'src/auth/jwt.ts' }
        }) + '\n', 'utf8');

        fs.writeFileSync(path.join(piDir, 'swarm-state.json'), JSON.stringify({
            updatedAt: new Date().toISOString(),
            repo: 'my-app',
            wave: 2,
            workers: [{ role: 'auth', model: 'deepseek-v4.1-flash', status: 'RUNNING', startedAt: new Date().toISOString(), outLog: piLog }]
        }), 'utf8');

        const ocLog = path.join(ocDir, 'abcd1234-w2-api-20261201-210000.out.jsonl');
        fs.writeFileSync(ocLog, JSON.stringify({
            type: 'tool_use',
            part: { tool: 'bash', state: { status: 'running', input: { command: 'npm test' } } }
        }) + '\n', 'utf8');

        fs.writeFileSync(path.join(agyDir, 'conv-1234', '.system_generated', 'swarm', 'plan.json'), JSON.stringify({
            goal: { title: 'Audit UI' },
            tasks: { rev: 'Review diff' }
        }), 'utf8');

        const collector = new TelemetryCollector({ piLogsDir: piDir, ocLogsDir: ocDir, agyBrainDir: agyDir });
        const snap = collector.poll();

        assert.equal(snap.repo, 'my-app');
        assert.equal(snap.wave, 2);
        assert.equal(snap.ships.length, 3);

        const piShip = snap.ships.find((s) => s.fleet === 'pi');
        const ocShip = snap.ships.find((s) => s.fleet === 'oc');
        const agyShip = snap.ships.find((s) => s.fleet === 'agy');

        assert.equal(piShip.state, 'engaging');
        assert.match(piShip.action, /edit:.*jwt\.ts/);
        assert.equal(ocShip.state, 'engaging');
        assert.match(ocShip.action, /bash: npm test/);
        assert.equal(agyShip.callsign, 'rev');
        assert.equal(agyShip.hull, 'cruiser');
    } finally {
        fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
});

test('TelemetryCollector docks finished native AGY subagents and clears killed ones', () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'swarm-ships-agy-'));
    try {
        const agyDir = path.join(tmpRoot, 'agy-brain');
        const logsDir = path.join(agyDir, 'conv-9999', '.system_generated', 'logs');
        fs.mkdirSync(logsDir, { recursive: true });
        const trPath = path.join(logsDir, 'transcript.jsonl');
        const nowIso = new Date().toISOString();

        fs.writeFileSync(trPath, [
            JSON.stringify({
                created_at: nowIso,
                tool_calls: [{ name: 'invoke_subagent', args: { Role: '"scout"', TypeName: '"research"' } }]
            }),
            JSON.stringify({
                created_at: nowIso,
                content: 'Created the following subagent:\n{"conversationId": "11111111-2222-3333-4444-555555555555"}'
            })
        ].join('\n') + '\n', 'utf8');

        const collector = new TelemetryCollector({
            piLogsDir: path.join(tmpRoot, 'none1'),
            ocLogsDir: path.join(tmpRoot, 'none2'),
            agyBrainDir: agyDir
        });

        let snap = collector.poll({ fleetFilter: 'agy' });
        assert.equal(snap.ships.length, 1);
        assert.equal(snap.ships[0].state, 'engaging');
        assert.equal(snap.ships[0].status, 'RUNNING');

        fs.appendFileSync(trPath, JSON.stringify({
            created_at: new Date().toISOString(),
            content: '[Message] timestamp=2026-12-01T13:19:42Z sender=11111111-2222-3333-4444-555555555555 content=Done'
        }) + '\n', 'utf8');

        snap = collector.poll({ fleetFilter: 'agy' });
        assert.equal(snap.ships.length, 1);
        assert.equal(snap.ships[0].state, 'docking');
        assert.equal(snap.ships[0].status, 'OK');
        assert.equal(snap.ships[0].action, 'docked · ready');

        fs.appendFileSync(trPath, JSON.stringify({
            created_at: new Date().toISOString(),
            content: 'Successfully killed 1 subagent(s).\nKilled roles: scout'
        }) + '\n', 'utf8');

        snap = collector.poll({ fleetFilter: 'agy' });
        assert.equal(snap.ships.length, 0);
    } finally {
        fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
});
