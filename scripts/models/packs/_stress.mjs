// A structure as large as they get, to measure how long the tools take. Never part of the game.
import { K, M, S } from '../lib/kit.mjs';

const WALL = M.concrete('stone:5', { surface: 'plaster' }), FRAME = S.white, GLASS = S.glass;
function windowIn(m, along, x, z, w, h, out) {
    // A real hole in the wall would be cut by the wall itself; here the frame stands in front of a dark niche.
    m.push().move(x, 0, z);
    m.box(0, out * 0 - 1, 0, w, -0.9, h, S.dark);
    m.detail(() => {
        m.box(-0.4, -0.2, -0.5, w + 0.4, 0.6, 0, S.concreteLight);
        m.box(-0.3, -0.2, h, w + 0.3, 0.3, h + 0.7, S.concreteLight);
        m.box(0, -0.8, 0, 0.5, -0.4, h, FRAME); m.box(w - 0.5, -0.8, 0, w, -0.4, h, FRAME);
        m.box(0, -0.8, 0, w, -0.4, 0.5, FRAME); m.box(0, -0.8, h - 0.5, w, -0.4, h, FRAME);
        m.box(w / 2 - 0.2, -0.78, 0, w / 2 + 0.2, -0.42, h, FRAME);
        m.box(0.4, -0.7, 0.4, w - 0.4, -0.65, h - 0.4, GLASS);
    });
    m.fine(() => {
        for (let i = 1; i < 4; i++) m.box(0.5, -0.76, (h * i) / 4 - 0.1, w - 0.5, -0.46, (h * i) / 4 + 0.1, FRAME);
        m.cyl(w / 2 + 0.5, -0.36, h * 0.45, h * 0.45 + 0.8, 0.12, 0.12, S.steel, { n: 6 });
        for (let i = 0; i < 6; i++) m.box(0.6 + i * (w - 1.2) / 6, -2.2, 0.4, 0.6 + (i + 0.7) * (w - 1.2) / 6, -2, h - 0.4, S.red);
        
    });
    m.pop();
}
function hall(m) {
    const X = 76, Y = 76, H = 26, STOREYS = 3;
    m.group('base');
    m.box(0, 0, -2, 80, 80, 0.6, S.apron);
    for (let s = 0; s < STOREYS; s++) {
        m.group(`floor${s}`, s * 0.25);
        const z = 0.6 + s * H;
        m.box(4, 4, z, X, Y, z + H, WALL, { bevel: 0.2 });
        for (const [k, turn] of [[0, 0], [1, 1], [2, 2], [3, 3]]) {
            m.push().move(40, 40, z).rotZ((turn * Math.PI) / 2).move(-36, 39.4, 0);
            for (let i = 0; i < 6; i++) windowIn(m, k, 3 + i * 11.4, 7.2, 9.6, 11.2, 1);
            m.detail(() => m.box(0, -0.2, H - 1.4, 72, 0.7, H, S.concreteLight));
            m.fine(() => { for (let i = 0; i < 24; i++) m.box(i * 3 + 0.4, 0, H - 2.4, i * 3 + 1.4, 0.6, H - 1.4, S.concreteLight); });
            m.pop();
        }
    }
    m.group('roof', 0.8);
    const top = 0.6 + STOREYS * H;
    K.parapet(m, 4, 4, X, Y, top);
    m.detail(() => {
        K.rail(m, [[8, 8], [72, 8], [72, 72], [8, 72], [8, 8]], top, 8.4, S.steel);
        for (let i = 0; i < 6; i++) K.aircon(m, 12 + (i % 3) * 20, 14 + Math.floor(i / 3) * 24, top, 10, 8, 6);
        K.antenna(m, 40, 62, top, 30, { guys: 9 });
        for (let i = 0; i < 4; i++) K.run(m, [[10, 30 + i * 3, top + 2], [70, 30 + i * 3, top + 2]], 0.6);
    });
    m.fine(() => {
        for (let i = 0; i < 26; i++) for (let j = 0; j < 26; j++) m.cyl(8 + i * 2.5, 8 + j * 2.5, top, top + 0.3, 0.2, 0.2, S.steel, { n: 7 });
        for (let i = 0; i < 40; i++) m.pipe([[9 + i * 1.55, 9, top + 0.4], [9 + i * 1.55, 20, top + 1], [9 + i * 1.55, 40, top + 0.4], [9 + i * 1.55, 70, top + 0.6]], 0.2, S.black, { n: 7 });
        for (let i = 0; i < 60; i++) m.torus(10 + (i % 10) * 6, 10 + Math.floor(i / 10) * 10, top + 1.4, 1.2, 0.2, S.steel);
    });
}
export const models = { STRESS: { kind: 'building', real: true, texels: 6, foundation: [2, 2], states: ['damaged'], build: hall } };
