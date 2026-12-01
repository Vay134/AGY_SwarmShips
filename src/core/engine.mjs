import { CARRIER_ENGINES, CARRIER_MESH, MESHES } from './meshes.mjs';

export const SHADE = ' .,-~:;=!*#$@';

export const FLEET_PALETTE = {
    pi: ['#38bdf8', '#fbbf24', '#22d3ee', '#f59e0b'],
    oc: ['#a78bfa', '#c084fc', '#e879f9'],
    agy: ['#34d399', '#4ade80', '#2dd4bf']
};

const DEMO_TOOL_POOL = {
    auth: ['edit: src/auth/jwt.ts', 'bash: vitest run auth', 'read: PLAN.md', 'edit: guard.ts'],
    ui: ['edit: Header.tsx', 'edit: SwarmPane.tsx', 'bash: tsc --noEmit', 'write: styles.css'],
    api: ['edit: routes/wave.ts', 'bash: vitest run api', 'read: schema.ts', 'edit: client.ts'],
    rev: ['read: git diff --stat', 'bash: npm test', 'inspect: worktrees', 'verify: contracts']
};

const DEFAULT_CAM = { yaw: -0.62, pitch: 0.34, dist: 29 };

function norm3(x, y, z) {
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
}

function cross3(ax, ay, az, bx, by, bz) {
    return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
}

const LIGHT = norm3(0.62, -0.74, 0.58);
const RIM = norm3(-0.65, 0.35, -0.68);

function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

export class SwarmEngine {
    constructor(options = {}) {
        this.cols = Math.max(40, Math.floor(options.cols ?? 120));
        this.rows = Math.max(16, Math.floor(options.rows ?? 36));
        this.aspect = options.aspect ?? (8.0 / 4.9);

        this.zBuf = new Float32Array(this.cols * this.rows);
        this.chBuf = new Uint8Array(this.cols * this.rows);
        this.colBuf = new Array(this.cols * this.rows);

        this.camYaw = DEFAULT_CAM.yaw;
        this.camPitch = DEFAULT_CAM.pitch;
        this.camDist = DEFAULT_CAM.dist;
        this.autoOrbit = true;

        this.cyaw = 1;
        this.syaw = 0;
        this.cpitch = 1;
        this.spitch = 0;
        this.projK = 1;

        // Cruising 3D starfield
        this.stars = [];
        for (let i = 0; i < 170; i++) {
            this.stars.push({
                x: (Math.random() - 0.5) * 90,
                y: (Math.random() - 0.5) * 56,
                z: (Math.random() - 0.5) * 90,
                speed: 6 + Math.random() * 14,
                glyph: Math.random() < 0.72 ? '.' : (Math.random() < 0.7 ? '+' : '*')
            });
        }

        // Dynamic galactic bodies
        this.gasGiant = {
            x: -24,
            y: -9,
            z: 28,
            r: 5.8,
            vz: -0.75,
            ringTilt: 0.48,
            spin: 0
        };
        this.moon = {
            orbitR: 12.2,
            angle: 0.8,
            speed: 0.28,
            incl: 0.35,
            r: 2.0
        };
        this.farPlanet = {
            x: 26,
            y: 11,
            z: 36,
            r: 4.0,
            vz: -0.45,
            spin: 0
        };

        this.asteroids = [];
        for (let i = 0; i < 5; i++) {
            this.asteroids.push(this._makeAsteroid(true));
        }

        this.comets = [];
        this.cometCooldown = 3.5 + Math.random() * 4.0;

        // Experimental ambient deep-space ecosystem
        this.nebulaWisps = [];
        const nebulaCenters = [
            { x: -30, y: 12, z: 34, color: '#312e81' },
            { x: 28, y: -13, z: 30, color: '#1e3a5f' },
            { x: -6, y: 16, z: 40, color: '#3b0764' }
        ];
        for (const c of nebulaCenters) {
            for (let i = 0; i < 16; i++) {
                this.nebulaWisps.push({
                    x: c.x + (Math.random() - 0.5) * 18,
                    y: c.y + (Math.random() - 0.5) * 10,
                    z: c.z + (Math.random() - 0.5) * 14,
                    vz: -(0.35 + Math.random() * 0.3),
                    glyph: Math.random() < 0.5 ? '.' : (Math.random() < 0.65 ? ':' : '~'),
                    color: c.color
                });
            }
        }

        this.warpFlashes = [];
        this.warpCooldown = 5.0 + Math.random() * 5.0;
        this.meteorCooldown = 8.0 + Math.random() * 6.0;

        this.buoys = [];
        for (let i = 0; i < 3; i++) {
            this.buoys.push(this._makeBuoy(true, i));
        }

        // Continuous non-event deep-space presence
        this.dustBand = [];
        const bandTilt = 0.48;
        const ct = Math.cos(bandTilt);
        const st = Math.sin(bandTilt);
        for (let i = 0; i < 56; i++) {
            const ang = (i / 56) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
            const rad = 45 + (Math.random() - 0.5) * 6;
            const bx = Math.cos(ang) * rad;
            const by0 = (Math.random() - 0.5) * 7;
            const bz0 = Math.sin(ang) * rad;
            this.dustBand.push({
                x: bx,
                y: by0 * ct - bz0 * st,
                z: by0 * st + bz0 * ct,
                glyph: Math.random() < 0.65 ? '.' : ',',
                color: Math.random() < 0.6 ? '#1e293b' : '#334155'
            });
        }

        this.station = {
            x: 24,
            y: -12,
            z: 32,
            r: 3.1,
            vz: -0.55,
            spin: 0,
            tilt: 0.65
        };

        this.pulsar = {
            x: -32,
            y: 16,
            z: 42,
            spin: 0
        };

        // Passing foreign swarm convoys
        this.passingSwarms = [];
        this.swarmCooldown = 5.5;

        this.shipMap = new Map();
        this.particles = [];
        this.lasers = [];
        this.frameTick = 0;
        this.simTime = 0;
        this.simStart = Date.now();
        this.demoMode = false;

        if (options.demo) {
            this.setDemoMode(true);
        }
    }

    _makeAsteroid(randomZ = false) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 19 + Math.random() * 16;
        return {
            x: Math.cos(ang) * dist,
            y: (Math.random() - 0.5) * 20,
            z: randomZ ? ((Math.random() - 0.5) * 76) : (40 + Math.random() * 12),
            r: 0.75 + Math.random() * 0.7,
            speed: 2.5 + Math.random() * 3.0,
            rotX: Math.random() * 6,
            rotY: Math.random() * 6,
            vRotX: (Math.random() - 0.5) * 1.4,
            vRotY: (Math.random() - 0.5) * 1.8,
            color: Math.random() < 0.5 ? '#64748b' : '#475569'
        };
    }

    _makeBuoy(randomZ = false, idx = 0) {
        const side = idx % 2 === 0 ? -1 : 1;
        return {
            x: side * (24 + Math.random() * 10),
            y: (Math.random() - 0.5) * 18,
            z: randomZ ? ((Math.random() - 0.5) * 70) : (42 + Math.random() * 10),
            vz: -(1.1 + Math.random() * 0.7),
            phase: Math.random() * Math.PI * 2,
            beaconColor: idx % 2 === 0 ? '#f59e0b' : '#38bdf8'
        };
    }

    _spawnWarpFlash() {
        const side = Math.random() < 0.5 ? -1 : 1;
        this.warpFlashes.push({
            x: side * (18 + Math.random() * 18),
            y: (Math.random() - 0.5) * 28,
            z: 24 + Math.random() * 18,
            age: 0,
            maxLife: 1.15
        });
    }

    _spawnMeteorShower() {
        const side = Math.random() < 0.5 ? -1 : 1;
        const baseX = side * (30 + Math.random() * 10);
        const baseY = (Math.random() - 0.5) * 20;
        const baseZ = 22 + Math.random() * 16;
        const vx = -side * (28 + Math.random() * 10);
        const vy = -6 + (Math.random() - 0.5) * 8;
        const vz = -(10 + Math.random() * 6);
        const count = 4 + Math.floor(Math.random() * 3);
        const color = Math.random() < 0.5 ? '#fde68a' : '#7dd3fc';

        for (let i = 0; i < count; i++) {
            this.comets.push({
                x: baseX + (Math.random() - 0.5) * 10,
                y: baseY + (Math.random() - 0.5) * 8,
                z: baseZ + (Math.random() - 0.5) * 8,
                vx: vx + (Math.random() - 0.5) * 3,
                vy: vy + (Math.random() - 0.5) * 2,
                vz: vz + (Math.random() - 0.5) * 2,
                life: 1.4 + Math.random() * 0.7,
                color,
                trail: []
            });
        }
    }

    _spawnPassingSwarm() {
        const oppositeCourse = Math.random() < 0.55;
        const side = Math.random() < 0.5 ? -1 : 1;
        const count = 4 + Math.floor(Math.random() * 3);

        let lx;
        let ly;
        let lz;
        let vx;
        let vy;
        let vz;

        if (oppositeCourse) {
            lx = side * (18 + Math.random() * 10);
            ly = (Math.random() - 0.5) * 20;
            lz = 46;
            vx = (Math.random() - 0.5) * 3;
            vy = (Math.random() - 0.5) * 2;
            vz = -(22 + Math.random() * 6);
        } else {
            lx = side * 38;
            ly = (Math.random() - 0.5) * 24;
            lz = 16 + Math.random() * 18;
            vx = -side * (22 + Math.random() * 6);
            vy = (Math.random() - 0.5) * 6;
            vz = -(6 + Math.random() * 6);
        }

        const [fx, fy, fz] = norm3(vx, vy, vz);
        let [rx, ry, rz] = cross3(0, 1, 0, fx, fy, fz);
        if (Math.hypot(rx, ry, rz) < 0.01) [rx, ry, rz] = [1, 0, 0];
        else [rx, ry, rz] = norm3(rx, ry, rz);

        const ships = [];
        for (let i = 0; i < count; i++) {
            const rank = Math.ceil(i / 2);
            const wing = i === 0 ? 0 : (i % 2 === 1 ? -1 : 1);
            const lat = wing * rank * 2.4;
            const back = -rank * 2.2;
            const elev = (i % 2 === 0 ? 0.5 : -0.5) * rank * 0.4;
            ships.push({
                x: lx + rx * lat + fx * back,
                y: ly + ry * lat + fy * back + elev,
                z: lz + rz * lat + fz * back,
                vx,
                vy,
                vz,
                trail: []
            });
        }

        this.passingSwarms.push({
            ships,
            life: oppositeCourse ? 4.4 : 3.8,
            hullColor: '#94a3b8',
            trailColor: Math.random() < 0.5 ? '#f59e0b' : '#64748b'
        });
    }

    _spawnComet() {
        const side = Math.random() < 0.5 ? -1 : 1;
        this.comets.push({
            x: side * (32 + Math.random() * 12),
            y: (Math.random() - 0.5) * 26,
            z: 24 + Math.random() * 20,
            vx: -side * (24 + Math.random() * 14),
            vy: (Math.random() - 0.5) * 10,
            vz: -(8 + Math.random() * 10),
            life: 2.2 + Math.random() * 1.2,
            trail: []
        });
    }

    _pickPatrolGoal(ship) {
        const rollType = Math.random();
        let gx;
        let gy;
        let gz;

        if (rollType < 0.25) {
            // High/low swooping fly-by near Carrier flanks
            const side = Math.random() < 0.5 ? -1 : 1;
            gx = side * (9.5 + Math.random() * 6.5);
            gy = (Math.random() < 0.5 ? 1 : -1) * (4.5 + Math.random() * 4.5);
            gz = (Math.random() - 0.5) * 18;
        } else {
            // Wide randomized 3D patrol waypoint
            const ang = Math.random() * Math.PI * 2;
            const r = 12.0 + Math.random() * 8.5;
            gx = Math.cos(ang) * r;
            gy = (Math.random() - 0.5) * 14.0;
            gz = Math.sin(ang) * r;
        }

        ship.patrolGoal = { x: gx, y: gy, z: gz };
        ship.patrolTimer = 2.0 + Math.random() * 3.5;
        if (Math.random() < 0.35) ship.orbitDir = -ship.orbitDir;
    }

    _initFlightPersonality(ship) {
        ship.weaveFreq = 0.7 + Math.random() * 0.9;
        ship.weaveSeed = Math.random() * Math.PI * 2;
        ship.speedMult = 0.85 + Math.random() * 0.4;
        ship.attackR = 4.2 + Math.random() * 2.2;
        this._pickPatrolGoal(ship);
    }

    resize(cols, rows, aspect = this.aspect) {
        const nextCols = Math.max(40, Math.floor(cols));
        const nextRows = Math.max(16, Math.floor(rows));
        this.aspect = aspect;
        if (nextCols !== this.cols || nextRows !== this.rows) {
            this.cols = nextCols;
            this.rows = nextRows;
            this.zBuf = new Float32Array(this.cols * this.rows);
            this.chBuf = new Uint8Array(this.cols * this.rows);
            this.colBuf = new Array(this.cols * this.rows);
        }
    }

    orbitBy(dYaw, dPitch) {
        this.camYaw += dYaw;
        this.camPitch = Math.max(-1.1, Math.min(1.1, this.camPitch + dPitch));
    }

    zoomBy(dDist) {
        this.camDist = Math.max(16, Math.min(48, this.camDist + dDist));
    }

    resetCamera() {
        this.camYaw = DEFAULT_CAM.yaw;
        this.camPitch = DEFAULT_CAM.pitch;
        this.camDist = DEFAULT_CAM.dist;
    }

    getShips() {
        return Array.from(this.shipMap.values());
    }

    setDemoMode(enabled) {
        this.demoMode = Boolean(enabled);
        this.shipMap.clear();
        this.lasers.length = 0;
        this.particles.length = 0;
        this.simStart = Date.now();

        if (!this.demoMode) return;

        const now = Date.now();
        const demoSpecs = [
            {
                id: 'demo:auth', callsign: 'auth', fleet: 'pi', hull: 'interceptor', color: '#38bdf8',
                baySide: -1, dockSlot: [-8.5, 0.5, 2.0], orbitR: 14.0, incl: 0.36, orbitDir: 1, phase: 0.3,
                mode: 'circling', action: 'thinking...', model: 'deepseek-v4.1-flash',
                startedAt: now - 28000, modeTimer: 3.4
            },
            {
                id: 'demo:ui', callsign: 'ui', fleet: 'pi', hull: 'interceptor', color: '#fbbf24',
                baySide: 1, dockSlot: [8.5, 0.5, 2.0], orbitR: 15.8, incl: -0.45, orbitDir: -1, phase: 2.1,
                mode: 'engaging', action: 'edit: Header.tsx', model: 'glm-5.3-flash',
                startedAt: now - 41000, modeTimer: 5.2
            },
            {
                id: 'demo:api', callsign: 'api', fleet: 'oc', hull: 'corvette', color: '#a78bfa',
                baySide: -1, dockSlot: [-9.2, -1.2, -3.0], orbitR: 17.2, incl: 0.58, orbitDir: 1, phase: 4.0,
                mode: 'circling', action: 'thinking...', model: 'deepseek-v4.1-flash',
                startedAt: now - 34000, modeTimer: 4.1
            },
            {
                id: 'demo:rev', callsign: 'rev', fleet: 'agy', hull: 'cruiser', color: '#34d399',
                baySide: 1, dockSlot: [9.2, 1.4, -3.0], orbitR: 12.8, incl: -0.26, orbitDir: -1, phase: 5.4,
                mode: 'circling', action: 'monitoring fleet...', model: 'gemini-4-neon',
                startedAt: now - 52000, modeTimer: 6.2
            }
        ];

        for (const spec of demoSpecs) {
            const ship = {
                ...spec,
                scale: spec.hull === 'cruiser' ? 1.12 : 1.15,
                x: spec.baySide * 6,
                y: spec.baySide > 0 ? 0.5 : -0.5,
                z: -1.5,
                vx: spec.baySide * 12,
                vy: spec.baySide > 0 ? 1 : -1,
                vz: 6,
                roll: 0,
                target: null,
                trail: [],
                errorTimer: 0,
                fireCooldown: 0,
                dockPhase: null,
                dockScale: 1,
                hidden: false,
                despawnAfterDock: false
            };
            this._initFlightPersonality(ship);
            if (ship.mode === 'engaging') {
                this._spawnTargetFor(ship, spec.action);
            }
            this.shipMap.set(ship.id, ship);
        }
    }

    syncFleet(snapshot) {
        if (this.demoMode) return;
        const incoming = Array.isArray(snapshot?.ships) ? snapshot.ships : [];
        const seen = new Set();

        incoming.forEach((info, idx) => {
            const id = info.id || `${info.fleet || 'pi'}:${info.callsign || idx}`;
            seen.add(id);
            let ship = this.shipMap.get(id);

            if (!ship) {
                const h = hashString(id);
                const fleet = info.fleet || 'pi';
                const palette = FLEET_PALETTE[fleet] || FLEET_PALETTE.pi;
                const baySide = (idx % 2 === 0) ? -1 : 1;
                const slotRow = Math.floor(idx / 2);
                const dockSlot = [
                    baySide * (8.5 + slotRow * 1.1),
                    (slotRow % 2 === 0 ? 0.6 : -1.1),
                    2.0 - slotRow * 4.5
                ];
                ship = {
                    id,
                    callsign: info.callsign || id,
                    fleet,
                    hull: info.hull || (fleet === 'oc' ? 'corvette' : (fleet === 'agy' ? 'cruiser' : 'interceptor')),
                    color: palette[h % palette.length],
                    model: info.model || '',
                    scale: info.hull === 'cruiser' ? 1.12 : 1.15,
                    baySide,
                    dockSlot,
                    x: baySide * 4.4,
                    y: 0.1 + (slotRow % 2 === 0 ? 0.3 : -0.3),
                    z: -1.2 - slotRow * 0.7,
                    vx: baySide * 18,
                    vy: baySide > 0 ? 2.5 : -2.5,
                    vz: 9 + (idx % 3) * 1.5,
                    orbitR: 13.0 + (h % 50) * 0.1,
                    incl: (((h % 100) / 100) - 0.5) * 1.1,
                    orbitDir: baySide,
                    phase: (h % 628) / 100,
                    roll: 0,
                    mode: 'circling',
                    action: info.action || 'launching from bay...',
                    target: null,
                    trail: [],
                    modeTimer: 999,
                    startedAt: info.startedAt || Date.now(),
                    errorTimer: 0,
                    fireCooldown: 0,
                    dockPhase: null,
                    dockScale: 1,
                    hidden: false,
                    despawnAfterDock: false
                };
                this._initFlightPersonality(ship);
                this._spawnBurst3D(ship.x, ship.y, ship.z, '#38bdf8', 9, ['*', '+', ':']);
                this.shipMap.set(id, ship);
            }

            const prevMode = ship.mode;
            const nextMode = info.state === 'engaging'
                ? 'engaging'
                : info.state === 'fallback'
                    ? 'fallback'
                    : info.state === 'docking'
                        ? 'docking'
                        : 'circling';

            ship.callsign = info.callsign || ship.callsign;
            ship.model = info.model || ship.model;
            ship.action = info.action || ship.action;
            ship.startedAt = info.startedAt || ship.startedAt;
            ship.mode = nextMode;
            ship.despawnAfterDock = false;

            if (nextMode === 'docking') {
                ship.target = null;
                if (!ship.dockPhase) ship.dockPhase = 'approach';
            } else {
                ship.dockPhase = null;
                ship.dockScale = 1;
                ship.hidden = false;
                if (nextMode === 'engaging') {
                    if (!ship.target) {
                        this._spawnTargetFor(ship, ship.action);
                    }
                } else {
                    ship.target = null;
                }
            }

            if (nextMode === 'fallback' && prevMode !== 'fallback') {
                ship.errorTimer = 2.5;
                this._spawnBurst3D(ship.x, ship.y, ship.z, '#f87171', 16, ['!', '*', '#']);
            }
        });

        for (const [id, ship] of this.shipMap.entries()) {
            if (!seen.has(id)) {
                if (ship.hidden) {
                    this.shipMap.delete(id);
                } else {
                    ship.mode = 'docking';
                    ship.target = null;
                    ship.dockPhase = ship.dockPhase || 'approach';
                    ship.despawnAfterDock = true;
                    ship.action = 'docking...';
                }
            }
        }
    }

    launchAll() {
        let idx = 0;
        for (const s of this.shipMap.values()) {
            s.x = s.baySide * 4.4;
            s.y = 0.1 + (idx >= 2 ? -0.3 : 0.3);
            s.z = -1.2 - (idx >= 2 ? 0.9 : 0);
            s.vx = s.baySide * 18;
            s.vy = idx % 2 === 0 ? 3.5 : -2.5;
            s.vz = 9 + idx * 1.5;
            s.mode = 'circling';
            s.target = null;
            s.errorTimer = 0;
            s.dockPhase = null;
            s.dockScale = 1;
            s.hidden = false;
            s.despawnAfterDock = false;
            s.action = 'launching from bay...';
            s.modeTimer = 2.4 + idx * 0.9;
            s.trail = [];
            this._pickPatrolGoal(s);
            this._spawnBurst3D(s.x, s.y, s.z, '#38bdf8', 9, ['*', '+', ':']);
            idx++;
        }
        this.simStart = Date.now();
    }

    engageAll() {
        for (const s of this.shipMap.values()) {
            s.errorTimer = 0;
            this._spawnTargetFor(s);
        }
    }

    triggerFallback() {
        const list = this.getShips();
        if (list.length === 0) return;
        const v = list[Math.floor(Math.random() * Math.min(3, list.length))];
        v.mode = 'fallback';
        v.target = null;
        v.errorTimer = 2.5;
        v.action = 'rate limited → glm-5.3';
        this._spawnBurst3D(v.x, v.y, v.z, '#f87171', 18, ['!', '*', '#']);
    }

    dockAll() {
        for (const s of this.shipMap.values()) {
            s.mode = 'docking';
            s.target = null;
            s.errorTimer = 0;
            s.dockPhase = s.dockPhase || 'approach';
            s.hidden = false;
            s.action = 'docked · ready';
            s.modeTimer = 999;
        }
    }

    _spawnBurst3D(x, y, z, color, count, glyphs) {
        for (let i = 0; i < count; i++) {
            const a = Math.random() * Math.PI * 2;
            const b = (Math.random() - 0.5) * Math.PI;
            const sp = 5 + Math.random() * 10;
            this.particles.push({
                x, y, z,
                vx: Math.cos(a) * Math.cos(b) * sp,
                vy: Math.sin(b) * sp,
                vz: Math.sin(a) * Math.cos(b) * sp,
                life: 0.4 + Math.random() * 0.4,
                color,
                glyph: glyphs[Math.floor(Math.random() * glyphs.length)]
            });
        }
    }

    _spawnTargetFor(ship, explicitAction = null) {
        const ang = Math.random() * Math.PI * 2;
        const r = 13.5 + Math.random() * 6.0;
        const pool = DEMO_TOOL_POOL[ship.callsign] || ['running tool...'];
        ship.target = {
            x: Math.cos(ang) * r,
            y: (Math.random() - 0.5) * 9,
            z: Math.sin(ang) * r,
            spin: Math.random() * 6
        };
        ship.attackR = 4.2 + Math.random() * 2.2;
        ship.mode = 'engaging';
        ship.action = explicitAction || pool[Math.floor(Math.random() * pool.length)];
        ship.modeTimer = 5.0 + Math.random() * 3.5;
    }

    step(dt) {
        const clampedDt = Math.min(0.05, Math.max(0.001, dt));
        this.frameTick++;
        this.simTime += clampedDt;

        if (this.autoOrbit) {
            this.camYaw += 0.11 * clampedDt;
        }

        // Stream stars backward along -Z
        for (const st of this.stars) {
            st.z -= st.speed * clampedDt;
            if (st.z < -45) {
                st.z = 45;
                st.x = (Math.random() - 0.5) * 90;
                st.y = (Math.random() - 0.5) * 56;
            }
        }

        // Update drifting Ringed Gas Giant & Orbiting Moon
        this.gasGiant.z += this.gasGiant.vz * clampedDt;
        this.gasGiant.spin += 0.12 * clampedDt;
        if (this.gasGiant.z < -42) {
            this.gasGiant.z = 44;
            this.gasGiant.x = (Math.random() < 0.5 ? -1 : 1) * (20 + Math.random() * 10);
            this.gasGiant.y = (Math.random() - 0.5) * 18;
        }
        this.moon.angle += this.moon.speed * clampedDt;

        // Update distant Dwarf Planet
        this.farPlanet.z += this.farPlanet.vz * clampedDt;
        this.farPlanet.spin += 0.18 * clampedDt;
        if (this.farPlanet.z < -44) {
            this.farPlanet.z = 46;
            this.farPlanet.x = (this.gasGiant.x > 0 ? -1 : 1) * (22 + Math.random() * 10);
            this.farPlanet.y = (Math.random() - 0.5) * 20;
        }

        // Update tumbling 3D asteroids
        for (let i = 0; i < this.asteroids.length; i++) {
            const ast = this.asteroids[i];
            ast.z -= ast.speed * clampedDt;
            ast.rotX += ast.vRotX * clampedDt;
            ast.rotY += ast.vRotY * clampedDt;
            if (ast.z < -42) {
                this.asteroids[i] = this._makeAsteroid(false);
            }
        }

        // Update occasional shooting comets & micro-meteor showers
        this.cometCooldown -= clampedDt;
        if (this.cometCooldown <= 0) {
            this._spawnComet();
            this.cometCooldown = 4.5 + Math.random() * 5.0;
        }
        this.meteorCooldown -= clampedDt;
        if (this.meteorCooldown <= 0) {
            this._spawnMeteorShower();
            this.meteorCooldown = 9.0 + Math.random() * 6.0;
        }
        for (let i = this.comets.length - 1; i >= 0; i--) {
            const c = this.comets[i];
            c.x += c.vx * clampedDt;
            c.y += c.vy * clampedDt;
            c.z += c.vz * clampedDt;
            c.life -= clampedDt;
            c.trail.unshift({ x: c.x, y: c.y, z: c.z });
            if (c.trail.length > 7) c.trail.pop();
            if (c.life <= 0) this.comets.splice(i, 1);
        }

        // Update drifting nebula wisps
        for (const w of this.nebulaWisps) {
            w.z += w.vz * clampedDt;
            if (w.z < -40) {
                w.z = 44;
                w.x = (Math.random() - 0.5) * 76;
                w.y = (Math.random() - 0.5) * 38;
            }
        }

        // Update distant hyperspace / warp flashes
        this.warpCooldown -= clampedDt;
        if (this.warpCooldown <= 0) {
            this._spawnWarpFlash();
            this.warpCooldown = 7.0 + Math.random() * 6.0;
        }
        for (let i = this.warpFlashes.length - 1; i >= 0; i--) {
            const wf = this.warpFlashes[i];
            wf.age += clampedDt;
            if (wf.age >= wf.maxLife) this.warpFlashes.splice(i, 1);
        }

        // Update outer-rim relay buoys
        for (let i = 0; i < this.buoys.length; i++) {
            const b = this.buoys[i];
            b.z += b.vz * clampedDt;
            if (b.z < -42) {
                this.buoys[i] = this._makeBuoy(false, i);
            }
        }

        // Update distant orbital ring station & pulsar
        this.station.z += this.station.vz * clampedDt;
        this.station.spin += 0.32 * clampedDt;
        if (this.station.z < -42) {
            this.station.z = 44;
            this.station.x = (this.station.x > 0 ? -1 : 1) * (20 + Math.random() * 10);
            this.station.y = (Math.random() - 0.5) * 20;
        }
        this.pulsar.spin += 0.85 * clampedDt;

        // Update passing foreign swarm convoys
        this.swarmCooldown -= clampedDt;
        if (this.swarmCooldown <= 0) {
            this._spawnPassingSwarm();
            this.swarmCooldown = 14.0 + Math.random() * 8.0;
        }
        for (let i = this.passingSwarms.length - 1; i >= 0; i--) {
            const sw = this.passingSwarms[i];
            sw.life -= clampedDt;
            for (const fs of sw.ships) {
                fs.x += fs.vx * clampedDt;
                fs.y += fs.vy * clampedDt;
                fs.z += fs.vz * clampedDt;
                if (this.frameTick % 2 === 0) {
                    fs.trail.unshift({ x: fs.x, y: fs.y, z: fs.z });
                    if (fs.trail.length > 6) fs.trail.pop();
                }
            }
            if (sw.life <= 0) this.passingSwarms.splice(i, 1);
        }

        const ships = this.getShips();

        for (const s of ships) {
            if (s.mode === 'docking' && s.dockPhase === 'stowed') {
                if (s.despawnAfterDock) this.shipMap.delete(s.id);
                continue;
            }

            if (this.demoMode) {
                s.modeTimer -= clampedDt;
                if (s.mode === 'fallback') {
                    s.errorTimer -= clampedDt;
                    s.roll += clampedDt * 7.5;
                    if (Math.random() < 0.4) {
                        this._spawnBurst3D(s.x, s.y, s.z, '#f87171', 1, ['!', '*']);
                    }
                    if (s.errorTimer <= 0) {
                        s.mode = 'circling';
                        s.action = 'resumed on fallback';
                        s.modeTimer = 3.6;
                        this._pickPatrolGoal(s);
                        this._spawnBurst3D(s.x, s.y, s.z, '#38bdf8', 12, ['*', '#', '+']);
                    }
                } else if (s.modeTimer <= 0 && s.mode !== 'docking') {
                    if (s.mode === 'circling') {
                        this._spawnTargetFor(s);
                    } else {
                        s.mode = 'circling';
                        s.target = null;
                        s.action = 'thinking...';
                        s.modeTimer = 3.2 + Math.random() * 2.8;
                        this._pickPatrolGoal(s);
                    }
                }
            } else if (s.mode === 'fallback') {
                s.roll += clampedDt * 7.5;
                if (Math.random() < 0.3) {
                    this._spawnBurst3D(s.x, s.y, s.z, '#f87171', 1, ['!', '*']);
                }
            }

            let gx = 0;
            let gy = 0;
            let gz = 0;
            let maxSp = 15;

            if (s.mode === 'engaging' && s.target) {
                s.target.spin += clampedDt * 2.8;
                s.phase += clampedDt * (2.1 + (s.speedMult - 1) * 0.8) * s.orbitDir;
                const r = s.attackR || 5.2;
                gx = s.target.x + Math.cos(s.phase) * r;
                gy = s.target.y + Math.sin(s.phase * 1.7 + s.weaveSeed) * 2.8;
                gz = s.target.z + Math.sin(s.phase) * r;
                maxSp = 18 * s.speedMult;
                s.fireCooldown -= clampedDt;
                if (s.fireCooldown <= 0) {
                    s.fireCooldown = 0.25 + Math.random() * 0.25;
                    this.lasers.push({
                        x: s.x, y: s.y, z: s.z,
                        tx: s.target.x, ty: s.target.y, tz: s.target.z,
                        color: s.color, life: 0.22
                    });
                    this._spawnBurst3D(s.target.x, s.target.y, s.target.z, s.color, 3, ['*', ':']);
                }
            } else if (s.mode === 'docking') {
                if (!s.dockPhase) s.dockPhase = 'approach';
                if (s.dockPhase === 'approach') {
                    gx = s.baySide * 2.2;
                    gy = -4.8;
                    gz = -6.2;
                    maxSp = 12;
                    const distApp = Math.hypot(gx - s.x, gy - s.y, gz - s.z);
                    if (distApp < 2.6) {
                        s.dockPhase = 'enter';
                    }
                } else if (s.dockPhase === 'enter') {
                    gx = 0;
                    gy = -0.85;
                    gz = -1.6;
                    maxSp = 6.5;
                    const distBay = Math.hypot(gx - s.x, gy - s.y, gz - s.z);
                    s.dockScale = Math.max(0.12, Math.min(1, distBay / 4.2));
                    if (distBay < 1.1 || s.dockScale <= 0.18) {
                        this._spawnBurst3D(0, -0.9, -1.6, '#34d399', 6, ['*', '+', ':']);
                        s.dockPhase = 'stowed';
                        s.hidden = true;
                        s.trail = [];
                        if (s.despawnAfterDock) this.shipMap.delete(s.id);
                        continue;
                    }
                }
            } else {
                // Randomized organic 3D patrol waypoints with sinusoidal weave
                if (!s.patrolGoal) this._pickPatrolGoal(s);
                s.patrolTimer -= clampedDt;
                const distToGoal = Math.hypot(
                    s.patrolGoal.x - s.x,
                    s.patrolGoal.y - s.y,
                    s.patrolGoal.z - s.z
                );
                if (s.patrolTimer <= 0 || distToGoal < 3.4) {
                    this._pickPatrolGoal(s);
                }
                const weave = Math.sin(this.simTime * s.weaveFreq + s.weaveSeed) * 2.4;
                const weaveY = Math.cos(this.simTime * (s.weaveFreq * 0.8) + s.weaveSeed) * 1.8;
                gx = s.patrolGoal.x + weave;
                gy = s.patrolGoal.y + weaveY;
                gz = s.patrolGoal.z - weave * 0.6;
                maxSp = (s.hull === 'interceptor' ? 16.5 : 13.5) * s.speedMult;
            }

            const dx = gx - s.x;
            const dy = gy - s.y;
            const dz = gz - s.z;
            const d = Math.hypot(dx, dy, dz) || 1;
            let dvx = (dx / d) * maxSp;
            let dvy = (dy / d) * maxSp;
            let dvz = (dz / d) * maxSp;

            // Boids-style 3D separation & Carrier hull avoidance
            if (s.mode !== 'docking') {
                for (const other of ships) {
                    if (other === s) continue;
                    const ox = s.x - other.x;
                    const oy = s.y - other.y;
                    const oz = s.z - other.z;
                    const od = Math.hypot(ox, oy, oz);
                    if (od > 0.01 && od < 4.8) {
                        const push = ((4.8 - od) / 4.8) * 12;
                        dvx += (ox / od) * push;
                        dvy += (oy / od) * push;
                        dvz += (oz / od) * push;
                    }
                }
                const cd = Math.hypot(s.x, s.y * 1.4, s.z * 0.85);
                if (cd > 0.01 && cd < 7.5) {
                    const push = ((7.5 - cd) / 7.5) * 16;
                    dvx += (s.x / cd) * push;
                    dvy += (s.y / cd) * push;
                    dvz += (s.z / cd) * push;
                }
            }

            const prevVx = s.vx;
            const prevVz = s.vz;
            const steerRate = s.mode === 'docking' ? 3.2 : 2.8;
            s.vx += (dvx - s.vx) * steerRate * clampedDt;
            s.vy += (dvy - s.vy) * steerRate * clampedDt;
            s.vz += (dvz - s.vz) * steerRate * clampedDt;

            if (s.mode === 'docking') {
                s.roll += (0 - s.roll) * 4.5 * clampedDt;
            } else if (s.mode !== 'fallback') {
                const turn = (s.vx * prevVz - s.vz * prevVx) * 0.045;
                s.roll += (Math.max(-1.05, Math.min(1.05, turn)) - s.roll) * 4.5 * clampedDt;
            }

            s.x += s.vx * clampedDt;
            s.y += s.vy * clampedDt;
            s.z += s.vz * clampedDt;

            if (this.frameTick % 2 === 0) {
                s.trail.unshift({ x: s.x, y: s.y, z: s.z });
                if (s.trail.length > 10) s.trail.pop();
            }
        }

        for (let i = this.lasers.length - 1; i >= 0; i--) {
            this.lasers[i].life -= clampedDt;
            if (this.lasers[i].life <= 0) this.lasers.splice(i, 1);
        }

        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.x += p.vx * clampedDt;
            p.y += p.vy * clampedDt;
            p.z += p.vz * clampedDt;
            p.life -= clampedDt;
            if (p.life <= 0) this.particles.splice(i, 1);
        }
    }

    _updateCameraTrig() {
        this.cyaw = Math.cos(this.camYaw);
        this.syaw = Math.sin(this.camYaw);
        this.cpitch = Math.cos(this.camPitch);
        this.spitch = Math.sin(this.camPitch);
        this.projK = Math.min(this.cols / this.aspect, this.rows) * 0.96;
    }

    _worldToCam(wx, wy, wz) {
        const x1 = wx * this.cyaw + wz * this.syaw;
        const z1 = -wx * this.syaw + wz * this.cyaw;
        const y2 = wy * this.cpitch - z1 * this.spitch;
        const z2 = wy * this.spitch + z1 * this.cpitch;
        return [x1, y2, z2];
    }

    _plot3D(wx, wy, wz, chCode, color) {
        const x1 = wx * this.cyaw + wz * this.syaw;
        const z1 = -wx * this.syaw + wz * this.cyaw;
        const y2 = wy * this.cpitch - z1 * this.spitch;
        const z2 = wy * this.spitch + z1 * this.cpitch;
        const depth = this.camDist + z2;
        if (depth <= 2) return;
        const ooz = 1 / depth;
        const sx = Math.floor(this.cols * 0.5 + x1 * this.projK * this.aspect * ooz);
        const sy = Math.floor(this.rows * 0.5 + y2 * this.projK * ooz);
        if (sx < 0 || sx >= this.cols || sy < 0 || sy >= this.rows) return;
        const idx = sy * this.cols + sx;
        if (ooz > this.zBuf[idx]) {
            this.zBuf[idx] = ooz;
            this.chBuf[idx] = chCode;
            this.colBuf[idx] = color;
        }
    }

    _project2D(wx, wy, wz) {
        const [x1, y2, z2] = this._worldToCam(wx, wy, wz);
        const depth = this.camDist + z2;
        if (depth <= 2) return null;
        const ooz = 1 / depth;
        return {
            sx: Math.floor(this.cols * 0.5 + x1 * this.projK * this.aspect * ooz),
            sy: Math.floor(this.rows * 0.5 + y2 * this.projK * ooz),
            ooz
        };
    }

    _shadeCharCode(nx, ny, nz, boost = 0) {
        let lum = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2];
        const rim = Math.max(0, nx * RIM[0] + ny * RIM[1] + nz * RIM[2]) * 0.32;
        lum = Math.max(0.08, Math.min(1, lum * 0.74 + 0.30 + rim + boost));
        const idx = Math.min(SHADE.length - 1, Math.max(1, Math.floor(lum * (SHADE.length - 1))));
        return SHADE.charCodeAt(idx);
    }

    _drawPlanet(px, py, pz, R, color = '#334155', step = 0.17) {
        for (let lat = -Math.PI / 2; lat <= Math.PI / 2; lat += step) {
            const cl = Math.cos(lat);
            const sl = Math.sin(lat);
            for (let lon = 0; lon < Math.PI * 2; lon += step) {
                const nx = cl * Math.cos(lon);
                const ny = sl;
                const nz = cl * Math.sin(lon);
                const lum = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2];
                if (lum < -0.15) continue;
                const idx = Math.min(SHADE.length - 1, Math.max(1, Math.floor((lum + 0.15) * 0.85 * (SHADE.length - 1))));
                this._plot3D(px + nx * R, py + ny * R, pz + nz * R, SHADE.charCodeAt(idx), color);
            }
        }
    }

    _drawPlanetRings(px, py, pz, rInner, rOuter, tilt, spin, t = 0) {
        const ct = Math.cos(tilt);
        const st = Math.sin(tilt);
        for (let r = rInner; r <= rOuter; r += 0.9) {
            const isInner = r < (rInner + rOuter) * 0.5;
            for (let a = 0; a < Math.PI * 2; a += 0.14) {
                const shimmer = Math.sin(a * 3 - t * 1.4) > 0.72;
                const chCode = shimmer ? 42 : (isInner ? 126 : 45);
                const color = shimmer ? '#94a3b8' : (isInner ? '#64748b' : '#475569');
                const rx = Math.cos(a + spin) * r;
                const rz = Math.sin(a + spin) * r;
                const wy = rz * st;
                const wz = rz * ct;
                this._plot3D(px + rx, py + wy, pz + wz, chCode, color);
            }
        }
    }

    _drawStation(st) {
        const ct = Math.cos(st.tilt);
        const stSin = Math.sin(st.tilt);
        for (let a = 0; a < Math.PI * 2; a += 0.24) {
            const rx = Math.cos(a + st.spin) * st.r;
            const rz = Math.sin(a + st.spin) * st.r;
            const wy = rz * stSin;
            const wz = rz * ct;
            this._plot3D(st.x + rx, st.y + wy, st.z + wz, 61, '#64748b');
        }
        // Central hub spire & warm window pips
        for (let dy = -1.4; dy <= 1.4; dy += 0.7) {
            this._plot3D(st.x, st.y + dy, st.z, 124, '#475569');
        }
        for (let k = 0; k < 4; k++) {
            const a = st.spin + (k * Math.PI) / 2;
            const rx = Math.cos(a) * st.r;
            const rz = Math.sin(a) * st.r;
            this._plot3D(st.x + rx, st.y + rz * stSin, st.z + rz * ct, 42, '#f59e0b');
        }
    }

    _drawPulsar(p, t) {
        const pulse = Math.sin(t * 3.4) > 0.2;
        this._plot3D(p.x, p.y, p.z, pulse ? 42 : 43, '#e0f2fe');
        const ca = Math.cos(p.spin);
        const sa = Math.sin(p.spin);
        for (let d = 1.1; d <= 4.4; d += 1.1) {
            const code = d < 2.5 ? 58 : 46;
            this._plot3D(p.x + ca * d, p.y + sa * d, p.z, code, '#38bdf8');
            this._plot3D(p.x - ca * d, p.y - sa * d, p.z, code, '#38bdf8');
        }
    }

    _drawMiniShip3D(ship, color) {
        const mesh = MESHES.interceptor;
        const [fx, fy, fz] = norm3(ship.vx, ship.vy, ship.vz);
        let [rx, ry, rz] = cross3(0, 1, 0, fx, fy, fz);
        if (Math.hypot(rx, ry, rz) < 0.01) [rx, ry, rz] = [1, 0, 0];
        else [rx, ry, rz] = norm3(rx, ry, rz);
        const [ux, uy, uz] = cross3(fx, fy, fz, rx, ry, rz);

        const sc = 0.48;
        const toWorld = (p) => [
            ship.x + (p[0] * rx + p[1] * ux + p[2] * fx) * sc,
            ship.y + (p[0] * ry + p[1] * uy + p[2] * fy) * sc,
            ship.z + (p[0] * rz + p[1] * uz + p[2] * fz) * sc
        ];

        for (const tri of mesh) {
            const a = toWorld(tri[0]);
            const b = toWorld(tri[1]);
            const c = toWorld(tri[2]);
            const [nx, ny, nz] = norm3(...cross3(
                b[0] - a[0], b[1] - a[1], b[2] - a[2],
                c[0] - a[0], c[1] - a[1], c[2] - a[2]
            ));
            const code = this._shadeCharCode(nx, ny, nz, 0.05);
            const steps = 3;
            for (let i = 0; i <= steps; i++) {
                for (let j = 0; j <= steps - i; j++) {
                    const u = i / steps;
                    const v = j / steps;
                    const w = 1 - u - v;
                    this._plot3D(
                        a[0] * u + b[0] * v + c[0] * w,
                        a[1] * u + b[1] * v + c[1] * w,
                        a[2] * u + b[2] * v + c[2] * w,
                        code, color
                    );
                }
            }
        }
    }

    _drawAsteroid(ast) {
        const cx = ast.x;
        const cy = ast.y;
        const cz = ast.z;
        const R = ast.r;
        const ca = Math.cos(ast.rotY);
        const sa = Math.sin(ast.rotY);
        const cb = Math.cos(ast.rotX);
        const sb = Math.sin(ast.rotX);

        const xform = (v) => {
            const x1 = v[0] * ca + v[2] * sa;
            const z1 = -v[0] * sa + v[2] * ca;
            const y2 = v[1] * cb - z1 * sb;
            const z2 = v[1] * sb + z1 * cb;
            return [cx + x1, cy + y2, cz + z2];
        };

        const rawVerts = [
            [0, R * 1.15, 0], [0, -R * 0.95, 0],
            [R * 1.1, 0.1 * R, 0], [0, -0.1 * R, R * 1.05],
            [-R * 0.9, 0.15 * R, 0], [0, 0, -R * 1.1]
        ];
        const verts = rawVerts.map(xform);
        const faces = [
            [0, 2, 3], [0, 3, 4], [0, 4, 5], [0, 5, 2],
            [1, 3, 2], [1, 4, 3], [1, 5, 4], [1, 2, 5]
        ];
        for (const [ia, ib, ic] of faces) {
            const a = verts[ia];
            const b = verts[ib];
            const c = verts[ic];
            const [nx, ny, nz] = norm3(...cross3(
                b[0] - a[0], b[1] - a[1], b[2] - a[2],
                c[0] - a[0], c[1] - a[1], c[2] - a[2]
            ));
            const code = this._shadeCharCode(nx, ny, nz, -0.05);
            const steps = 3;
            for (let i = 0; i <= steps; i++) {
                for (let j = 0; j <= steps - i; j++) {
                    const u = i / steps;
                    const v = j / steps;
                    const w = 1 - u - v;
                    this._plot3D(
                        a[0] * u + b[0] * v + c[0] * w,
                        a[1] * u + b[1] * v + c[1] * w,
                        a[2] * u + b[2] * v + c[2] * w,
                        code, ast.color
                    );
                }
            }
        }
    }

    _drawCarrier(t) {
        const roll = Math.sin(t * 0.55) * 0.06;
        const pitch = Math.cos(t * 0.4) * 0.04;
        const cr = Math.cos(roll);
        const sr = Math.sin(roll);
        const cp = Math.cos(pitch);
        const sp = Math.sin(pitch);

        const xform = (p) => {
            const x1 = p[0] * cr - p[1] * sr;
            const y1 = p[0] * sr + p[1] * cr;
            const y2 = y1 * cp - p[2] * sp;
            const z2 = y1 * sp + p[2] * cp;
            return [x1, y2, z2];
        };

        for (const tri of CARRIER_MESH) {
            const a = xform(tri.a);
            const b = xform(tri.b);
            const c = xform(tri.c);
            const [nx, ny, nz] = norm3(...cross3(
                b[0] - a[0], b[1] - a[1], b[2] - a[2],
                c[0] - a[0], c[1] - a[1], c[2] - a[2]
            ));
            const code = this._shadeCharCode(nx, ny, nz, tri.boost);
            const steps = 9;
            for (let i = 0; i <= steps; i++) {
                for (let j = 0; j <= steps - i; j++) {
                    const u = i / steps;
                    const v = j / steps;
                    const w = 1 - u - v;
                    this._plot3D(
                        a[0] * u + b[0] * v + c[0] * w,
                        a[1] * u + b[1] * v + c[1] * w,
                        a[2] * u + b[2] * v + c[2] * w,
                        code, tri.color
                    );
                }
            }
        }

        for (const e of CARRIER_ENGINES) {
            const p = xform(e);
            for (let dy = -0.35; dy <= 0.35; dy += 0.35) {
                for (let dx = -0.35; dx <= 0.35; dx += 0.35) {
                    this._plot3D(p[0] + dx, p[1] + dy, p[2], 64, '#7dd3fc');
                }
            }
            if (this.frameTick % 2 === 0) {
                this.particles.push({
                    x: p[0] + (Math.random() - 0.5) * 0.4,
                    y: p[1] + (Math.random() - 0.5) * 0.3,
                    z: p[2] - 0.4,
                    vx: (Math.random() - 0.5) * 0.8,
                    vy: (Math.random() - 0.5) * 0.8,
                    vz: -11 - Math.random() * 5,
                    life: 0.38,
                    color: '#38bdf8',
                    glyph: Math.random() < 0.5 ? '*' : ':'
                });
            }
        }
    }

    _drawOctahedron(cx, cy, cz, R, spin, color) {
        const cs = Math.cos(spin);
        const ss = Math.sin(spin);
        const verts = [
            [0, R, 0], [0, -R, 0],
            [R * cs, 0, R * ss], [-R * ss, 0, R * cs],
            [-R * cs, 0, -R * ss], [R * ss, 0, -R * cs]
        ];
        const faces = [
            [0, 2, 3], [0, 3, 4], [0, 4, 5], [0, 5, 2],
            [1, 3, 2], [1, 4, 3], [1, 5, 4], [1, 2, 5]
        ];
        for (const [ia, ib, ic] of faces) {
            const a = verts[ia];
            const b = verts[ib];
            const c = verts[ic];
            const [nx, ny, nz] = norm3(...cross3(
                b[0] - a[0], b[1] - a[1], b[2] - a[2],
                c[0] - a[0], c[1] - a[1], c[2] - a[2]
            ));
            const code = this._shadeCharCode(nx, ny, nz, 0.16);
            const steps = 6;
            for (let i = 0; i <= steps; i++) {
                for (let j = 0; j <= steps - i; j++) {
                    const u = i / steps;
                    const v = j / steps;
                    const w = 1 - u - v;
                    this._plot3D(
                        cx + a[0] * u + b[0] * v + c[0] * w,
                        cy + a[1] * u + b[1] * v + c[1] * w,
                        cz + a[2] * u + b[2] * v + c[2] * w,
                        code, color
                    );
                }
            }
        }
    }

    _drawShip3D(ship) {
        const mesh = MESHES[ship.hull] || MESHES.interceptor;
        const [fx, fy, fz] = norm3(ship.vx, ship.vy, ship.vz);
        let [rx, ry, rz] = cross3(0, 1, 0, fx, fy, fz);
        if (Math.hypot(rx, ry, rz) < 0.01) {
            [rx, ry, rz] = [1, 0, 0];
        } else {
            [rx, ry, rz] = norm3(rx, ry, rz);
        }
        const [ux, uy, uz] = cross3(fx, fy, fz, rx, ry, rz);

        const cr = Math.cos(ship.roll);
        const sr = Math.sin(ship.roll);
        const brx = rx * cr + ux * sr;
        const bry = ry * cr + uy * sr;
        const brz = rz * cr + uz * sr;
        const bux = ux * cr - rx * sr;
        const buy = uy * cr - ry * sr;
        const buz = uz * cr - rz * sr;

        const sc = ship.scale * (ship.dockScale ?? 1);
        const color = ship.mode === 'fallback'
            ? '#f87171'
            : (ship.mode === 'docking' ? '#34d399' : ship.color);

        const toWorld = (p) => [
            ship.x + (p[0] * brx + p[1] * bux + p[2] * fx) * sc,
            ship.y + (p[0] * bry + p[1] * buy + p[2] * fy) * sc,
            ship.z + (p[0] * brz + p[1] * buz + p[2] * fz) * sc
        ];

        for (const tri of mesh) {
            const a = toWorld(tri[0]);
            const b = toWorld(tri[1]);
            const c = toWorld(tri[2]);
            const [nx, ny, nz] = norm3(...cross3(
                b[0] - a[0], b[1] - a[1], b[2] - a[2],
                c[0] - a[0], c[1] - a[1], c[2] - a[2]
            ));
            const code = this._shadeCharCode(nx, ny, nz, 0.14);
            const steps = 7;
            for (let i = 0; i <= steps; i++) {
                for (let j = 0; j <= steps - i; j++) {
                    const u = i / steps;
                    const v = j / steps;
                    const w = 1 - u - v;
                    this._plot3D(
                        a[0] * u + b[0] * v + c[0] * w,
                        a[1] * u + b[1] * v + c[1] * w,
                        a[2] * u + b[2] * v + c[2] * w,
                        code, color
                    );
                }
            }
        }

        const eng = toWorld([0, 0, -1.85]);
        this._plot3D(eng[0], eng[1], eng[2], 64, '#ffffff');
    }

    render(nowMs = Date.now()) {
        const t = nowMs * 0.001;
        this._updateCameraTrig();

        this.zBuf.fill(-1e9);
        this.chBuf.fill(0);

        // 1. Cruising Starfield & Moving Galactic Bodies
        for (const db of this.dustBand) {
            this._plot3D(db.x, db.y, db.z, db.glyph.charCodeAt(0), db.color);
        }
        for (const w of this.nebulaWisps) {
            this._plot3D(w.x, w.y, w.z, w.glyph.charCodeAt(0), w.color);
        }
        for (const st of this.stars) {
            this._plot3D(st.x, st.y, st.z, st.glyph.charCodeAt(0), '#334155');
        }

        // Distant Pulsar & Rotating Orbital Ring Station
        this._drawPulsar(this.pulsar, t);
        this._drawStation(this.station);

        // Passing Foreign Swarm Convoys
        const foreignTrailCodes = [42, 58, 46, 46, 46, 46];
        for (const sw of this.passingSwarms) {
            for (const fs of sw.ships) {
                for (let i = 1; i < fs.trail.length; i++) {
                    const tr = fs.trail[i];
                    this._plot3D(tr.x, tr.y, tr.z, foreignTrailCodes[i] || 46, sw.trailColor);
                }
                this._drawMiniShip3D(fs, sw.hullColor);
            }
        }

        // Ringed Gas Giant + Orbiting Moon
        const gg = this.gasGiant;
        this._drawPlanet(gg.x, gg.y, gg.z, gg.r, '#475569', 0.17);
        this._drawPlanetRings(gg.x, gg.y, gg.z, gg.r + 1.8, gg.r + 4.8, gg.ringTilt + Math.sin(t * 0.15) * 0.06, gg.spin, t);

        const mx = gg.x + Math.cos(this.moon.angle) * this.moon.orbitR;
        const my = gg.y + Math.sin(this.moon.angle) * this.moon.orbitR * Math.sin(this.moon.incl);
        const mz = gg.z + Math.sin(this.moon.angle) * this.moon.orbitR * Math.cos(this.moon.incl);
        this._drawPlanet(mx, my, mz, this.moon.r, '#64748b', 0.28);

        // Distant Dwarf Planet
        const fp = this.farPlanet;
        this._drawPlanet(fp.x, fp.y, fp.z, fp.r, '#5b21b6', 0.22);

        // Tumbling 3D Asteroids
        for (const ast of this.asteroids) {
            this._drawAsteroid(ast);
        }

        // Outer-rim Relay Buoys with blinking navigation beacons
        for (const b of this.buoys) {
            this._plot3D(b.x, b.y, b.z, 111, '#475569');
            this._plot3D(b.x - 0.6, b.y, b.z, 45, '#334155');
            this._plot3D(b.x + 0.6, b.y, b.z, 45, '#334155');
            if (Math.sin(t * 2.6 + b.phase) > 0.65) {
                this._plot3D(b.x, b.y + 0.7, b.z, 42, b.beaconColor);
            }
        }

        // Distant Hyperspace / Warp Flashes
        for (const wf of this.warpFlashes) {
            const p = wf.age / wf.maxLife;
            const spread = 0.6 + p * 3.8;
            const col = p < 0.35 ? '#e0f2fe' : '#38bdf8';
            const coreCode = p < 0.25 ? 64 : (p < 0.6 ? 42 : 43);
            this._plot3D(wf.x, wf.y, wf.z, coreCode, col);
            this._plot3D(wf.x - spread, wf.y, wf.z, 45, col);
            this._plot3D(wf.x + spread, wf.y, wf.z, 45, col);
            this._plot3D(wf.x, wf.y - spread * 0.7, wf.z, 124, col);
            this._plot3D(wf.x, wf.y + spread * 0.7, wf.z, 124, col);
        }

        // Streaking Comets & Micro-Meteor Showers
        const cometCodes = [64, 42, 126, 58, 46, 46, 46];
        for (const c of this.comets) {
            for (let i = 0; i < c.trail.length; i++) {
                const pt = c.trail[i];
                const col = c.color || (i < 2 ? '#bae6fd' : '#38bdf8');
                this._plot3D(pt.x, pt.y, pt.z, cometCodes[i] || 46, col);
            }
        }

        // 2. Sculpted 3D Capital Carrier Centerpiece
        this._drawCarrier(t);

        // 3. Tool Target Octahedrons
        for (const s of this.shipMap.values()) {
            if (s.mode === 'engaging' && s.target) {
                this._drawOctahedron(s.target.x, s.target.y, s.target.z, 1.45, s.target.spin, s.color);
            }
        }

        // 4. 3D Laser Beams
        for (const l of this.lasers) {
            for (let i = 1; i < 14; i++) {
                const f = i / 14;
                this._plot3D(
                    l.x + (l.tx - l.x) * f,
                    l.y + (l.ty - l.y) * f,
                    l.z + (l.tz - l.z) * f,
                    i % 2 === 0 ? 42 : 61,
                    l.color
                );
            }
        }

        // 5. 3D Escort Ships & Thruster Trails
        const trailCodes = [64, 42, 42, 111, 58, 58, 46, 46, 46, 46];
        const labels = [];

        for (const s of this.shipMap.values()) {
            if (s.hidden) continue;
            const c = s.mode === 'fallback'
                ? '#f87171'
                : (s.mode === 'docking' ? '#34d399' : s.color);
            for (let i = 1; i < s.trail.length; i++) {
                const tr = s.trail[i];
                this._plot3D(tr.x, tr.y, tr.z, trailCodes[i] || 46, c);
            }
            this._drawShip3D(s);

            const proj = this._project2D(s.x, s.y + 1.9, s.z);
            if (proj && proj.sx >= 1 && proj.sx < this.cols - 8 && proj.sy >= 1 && proj.sy < this.rows - 1) {
                labels.push({
                    sx: proj.sx,
                    sy: proj.sy,
                    text: `[${s.callsign}]`,
                    color: c,
                    ooz: proj.ooz
                });
            }
        }

        // 6. 3D Particles
        for (const p of this.particles) {
            this._plot3D(p.x, p.y, p.z, p.glyph.charCodeAt(0), p.color);
        }

        return {
            cols: this.cols,
            rows: this.rows,
            chBuf: this.chBuf,
            colBuf: this.colBuf,
            labels
        };
    }
}
