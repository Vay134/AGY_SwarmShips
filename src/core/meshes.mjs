// Sculpted 3D Capital Carrier & multi-fleet escort ship meshes
// Coordinate system: bow +Z, stern -Z, up +Y, starboard +X

export function makeCarrierMesh() {
    const tris = [];
    const add = (a, b, c, color = '#cbd5e1', boost = 0) => tris.push({ a, b, c, color, boost });
    const addQuad = (a, b, c, d, color = '#cbd5e1', boost = 0) => {
        add(a, b, c, color, boost);
        add(a, c, d, color, boost);
    };

    // Main armored wedge hull
    const bow = [0, 0.05, 8.6];
    const bowTop = [0, 0.55, 6.2];
    const bowBot = [0, -0.45, 6.2];
    const spineMid = [0, 1.35, -1.2];
    const spineAft = [0, 1.35, -6.5];
    const keelMid = [0, -1.05, -1.2];
    const keelAft = [0, -0.9, -6.5];

    const portFwd = [-2.2, 0.15, 2.8];
    const stbdFwd = [2.2, 0.15, 2.8];
    const portMid = [-5.4, 0.2, -3.6];
    const stbdMid = [5.4, 0.2, -3.6];
    const portAft = [-4.0, 0.25, -6.6];
    const stbdAft = [4.0, 0.25, -6.6];

    // Dorsal armored deck (upper wedge)
    add(bow, stbdFwd, bowTop, '#e2e8f0');
    add(bow, bowTop, portFwd, '#e2e8f0');
    add(bowTop, stbdFwd, spineMid, '#cbd5e1');
    add(bowTop, spineMid, portFwd, '#cbd5e1');
    add(spineMid, stbdFwd, stbdMid, '#cbd5e1');
    add(spineMid, portMid, portFwd, '#cbd5e1');
    add(spineMid, stbdMid, stbdAft, '#94a3b8');
    add(spineMid, portAft, portMid, '#94a3b8');
    add(spineMid, stbdAft, spineAft, '#94a3b8');
    add(spineMid, spineAft, portAft, '#94a3b8');

    // Ventral armored hull (lower wedge)
    add(bow, bowBot, stbdFwd, '#64748b');
    add(bow, portFwd, bowBot, '#64748b');
    add(bowBot, keelMid, stbdFwd, '#64748b');
    add(bowBot, portFwd, keelMid, '#64748b');
    add(keelMid, stbdMid, stbdFwd, '#475569');
    add(keelMid, portFwd, portMid, '#475569');
    add(keelMid, stbdAft, stbdMid, '#475569');
    add(keelMid, portMid, portAft, '#475569');
    add(keelMid, keelAft, stbdAft, '#475569');
    add(keelMid, portAft, keelAft, '#475569');

    // Stern transom plate
    addQuad(portAft, spineAft, stbdAft, keelAft, '#475569');

    // Glowing port & starboard hangar bay launch strips
    addQuad([-3.8, 0.35, -0.4], [-4.5, 0.35, -2.5], [-4.5, -0.1, -2.5], [-3.8, -0.1, -0.4], '#38bdf8', 0.35);
    addQuad([3.8, 0.35, -0.4], [3.8, -0.1, -0.4], [4.5, -0.1, -2.5], [4.5, 0.35, -2.5], '#38bdf8', 0.35);

    // Tiered Command Bridge Tower (pedestal)
    const pedFL = [-0.95, 1.3, -2.2];
    const pedFR = [0.95, 1.3, -2.2];
    const pedBL = [-1.15, 1.3, -5.0];
    const pedBR = [1.15, 1.3, -5.0];
    const topFL = [-0.75, 2.75, -2.8];
    const topFR = [0.75, 2.75, -2.8];
    const topBL = [-0.9, 2.75, -4.8];
    const topBR = [0.9, 2.75, -4.8];
    addQuad(pedFL, pedFR, topFR, topFL, '#cbd5e1');
    addQuad(pedFR, pedBR, topBR, topFR, '#94a3b8');
    addQuad(pedBL, pedFL, topFL, topBL, '#94a3b8');
    addQuad(pedBR, pedBL, topBL, topBR, '#64748b');

    // Wide Hammerhead Bridge Deck
    const brFL = [-2.2, 2.75, -2.5];
    const brFR = [2.2, 2.75, -2.5];
    const brBL = [-2.0, 2.75, -4.7];
    const brBR = [2.0, 2.75, -4.7];
    const brTFL = [-2.0, 3.45, -2.7];
    const brTFR = [2.0, 3.45, -2.7];
    const brTBL = [-1.8, 3.45, -4.6];
    const brTBR = [1.8, 3.45, -4.6];
    addQuad(brTFL, brTFR, brTBR, brTBL, '#e2e8f0', 0.08);
    addQuad(brFL, brFR, brTFR, brTFL, '#38bdf8', 0.32);
    addQuad(brFR, brBR, brTBR, brTFR, '#94a3b8');
    addQuad(brBL, brFL, brTFL, brTBL, '#94a3b8');
    addQuad(brBR, brBL, brTBL, brTBR, '#64748b');

    return tris;
}

// Delta-wing Interceptor (pi-subagents)
export function makeInterceptorMesh() {
    const nose = [0, 0, 2.7];
    const topMid = [0, 0.58, 0.1];
    const botMid = [0, -0.34, 0.1];
    const leftWing = [-2.5, -0.15, -1.5];
    const rightWing = [2.5, -0.15, -1.5];
    const rearL = [-0.75, 0.12, -1.65];
    const rearR = [0.75, 0.12, -1.65];
    const finTop = [0, 1.1, -1.4];
    const rearMid = [0, -0.1, -1.6];
    return [
        [nose, rightWing, topMid], [nose, topMid, leftWing],
        [nose, botMid, rightWing], [nose, leftWing, botMid],
        [topMid, rightWing, rearR], [topMid, rearL, leftWing],
        [topMid, rearR, rearL], [botMid, rearR, rightWing],
        [botMid, leftWing, rearL], [botMid, rearL, rearR],
        [topMid, finTop, rearMid], [topMid, rearMid, finTop]
    ];
}

// Twin-boom Corvette (opencode-subagents)
export function makeCorvetteMesh() {
    const nose = [0, 0, 2.4];
    const top = [0, 0.58, 0.3];
    const bot = [0, -0.42, 0.3];
    const podL1 = [-2.1, 0.25, 0.95];
    const podL2 = [-2.1, 0.25, -1.75];
    const podL3 = [-1.6, -0.35, -1.55];
    const podR1 = [2.1, 0.25, 0.95];
    const podR2 = [2.1, 0.25, -1.75];
    const podR3 = [1.6, -0.35, -1.55];
    const rear = [0, 0, -1.5];
    return [
        [nose, podR1, top], [nose, top, podL1],
        [nose, bot, podR1], [nose, podL1, bot],
        [top, podR1, podR2], [top, podL2, podL1],
        [top, podR2, rear], [top, rear, podL2],
        [bot, podR2, podR1], [bot, podL1, podL2],
        [podL1, podL2, podL3], [podR1, podR3, podR2],
        [rear, podR2, podR3], [rear, podL3, podL2]
    ];
}

// Heavy Cruiser (native AGY subagents / /swarm)
export function makeCruiserMesh() {
    const nose = [0, 0.1, 2.9];
    const bridge = [0, 1.0, -0.2];
    const keel = [0, -0.58, 0.0];
    const wingL = [-3.0, 0.0, -0.7];
    const wingR = [3.0, 0.0, -0.7];
    const tailL = [-1.3, 0.22, -2.0];
    const tailR = [1.3, 0.22, -2.0];
    const tailBot = [0, -0.32, -1.95];
    return [
        [nose, wingR, bridge], [nose, bridge, wingL],
        [nose, keel, wingR], [nose, wingL, keel],
        [bridge, wingR, tailR], [bridge, tailL, wingL], [bridge, tailR, tailL],
        [keel, tailR, wingR], [keel, wingL, tailL],
        [keel, tailBot, tailR], [keel, tailL, tailBot]
    ];
}

export const CARRIER_MESH = makeCarrierMesh();

export const CARRIER_ENGINES = [
    [-2.0, 0.1, -6.75],
    [0, 0.15, -6.85],
    [2.0, 0.1, -6.75]
];

export const MESHES = {
    interceptor: makeInterceptorMesh(),
    corvette: makeCorvetteMesh(),
    cruiser: makeCruiserMesh()
};
