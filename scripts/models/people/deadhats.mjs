// What still sits on the heads of dead soldiers: askew, rusty and with holes.
import { fur } from './fabric.mjs';
import * as H from './hats.mjs';
import { noise3 } from '../lib/noise.mjs';
import { AT, canvas, leather, painted, set } from './fabric.mjs';

const rusty = (c) => painted((o, p) => { const n = noise3(p.x * 0.24, p.y * 0.24, p.z * 0.24); set(o, c); if (n > 0.6) set(o, 'copper:2.6'); else if (n < 0.34) o.tone -= 1.2; if (p.z < AT.neck + 20) o.tone -= 0.6; }, { edge: 0.6, surface: 'plate', kind: 'metal' });
const askew = (roll, pitch, fn) => (q, L) => { q.push().move(0, 0, 20).rotX(roll).rotY(pitch).move(0, 0, -20); fn(q, L); q.pop(); };
export const ALLIES_HELMET = askew(0.24, -0.16, H.helmet(rusty('olive:4.6')));
export const SOVIET_HAT = askew(-0.2, 0.12, H.ushanka(fur('wood:4.6'), { top: canvas('wood:3.4'), star: leather('red:4') }));
