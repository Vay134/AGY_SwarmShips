import test from 'node:test';
import assert from 'node:assert/strict';
import { SwarmEngine } from '../src/core/engine.mjs';

test('SwarmEngine renders Capital Carrier and syncs live fleet transitions', () => {
    const engine = new SwarmEngine({ cols: 80, rows: 28, aspect: 2.0, demo: false });

    engine.syncFleet({
        repo: 'demo-repo',
        wave: 1,
        ships: [
            { id: 'pi:w1:auth', callsign: 'auth', fleet: 'pi', hull: 'interceptor', state: 'circling', action: 'thinking...' },
            { id: 'oc:w1:api', callsign: 'api', fleet: 'oc', hull: 'corvette', state: 'engaging', action: 'edit: routes.ts' }
        ]
    });

    assert.equal(engine.getShips().length, 2);
    const apiShip = engine.getShips().find((s) => s.callsign === 'api');
    assert.ok(apiShip.target, 'engaging ship should have a 3D target octahedron');

    engine.step(0.03);
    const frame = engine.render(1000);
    let nonEmptyCells = 0;
    for (let i = 0; i < frame.chBuf.length; i++) {
        if (frame.chBuf[i] !== 0) nonEmptyCells++;
    }
    assert.ok(nonEmptyCells > 100, `expected >100 shaded ASCII cells, got ${nonEmptyCells}`);

    engine.syncFleet({
        repo: 'demo-repo',
        wave: 1,
        ships: [
            { id: 'pi:w1:auth', callsign: 'auth', fleet: 'pi', hull: 'interceptor', state: 'docking', action: 'docked · ready' }
        ]
    });
    const departingApi = engine.getShips().find((s) => s.callsign === 'api');
    assert.ok(departingApi && departingApi.mode === 'docking' && departingApi.despawnAfterDock);

    for (let i = 0; i < 240; i++) engine.step(0.04);
    assert.equal(engine.getShips().length, 1);
    assert.equal(engine.getShips()[0].mode, 'docking');
    assert.equal(engine.getShips()[0].hidden, true);
});

test('SwarmEngine demo mode supports launch, engage, fallback, and dock', () => {
    const engine = new SwarmEngine({ cols: 80, rows: 28, demo: true });
    assert.equal(engine.getShips().length, 4);
    engine.engageAll();
    assert.ok(engine.getShips().every((s) => s.mode === 'engaging' && s.target));
    engine.dockAll();
    assert.ok(engine.getShips().every((s) => s.mode === 'docking'));
});
