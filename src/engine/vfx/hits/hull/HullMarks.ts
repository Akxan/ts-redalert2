import { RAMPS } from "../../core/VfxPalette";
import { VOXEL } from "../../wreck/art/WreckArt";
import { getGlow, isFlat, MarkKind, Part, type FlatKind, type HitMark, type TargetState } from "../HitState";
import type { Struck } from "../HitSurfaces";
import { lightUp, type MarkLayer } from "../MarkLayer";
import { HullFrame, type DrawnHull } from "./HullFrame";
import type { HullModel, Shell } from "./HullModel";
import { paintMark, type Dot } from "./hullPatterns";
/** Directions in the world: to the viewer and to the light that falls from the upper left. */
const TO_VIEWER = { x: 0.612, y: 0.5, z: 0.612 };
const TO_LIGHT = { x: -0.26, y: 0.88, z: 0.39 };
/** A voxel that faces the viewer less than this is hidden behind the edge of the hull. */
const VISIBLE = 0.04;
const SHADE = { dark: 0.5, light: 0.72 };
/** Pixels in front of the voxel that it paints over. */
const NEARER = 1.1;
const NEUTRAL = 0x808080;
/** Voxels of a hanging hose, how far it swings, and pixels in front of the hull. */
const HOSE_LENGTH = 4;
const HOSE_SWING = 0.22;
const HOSE_NEARER = 4;
const PARTS = [Part.Body, Part.Turret];
/** Draws marks voxel by voxel, so that they lie on the hull from every side and turn with it. */
export class HullMarks {
    private dots = new WeakMap<HitMark, readonly Dot[]>();
    private frame = new HullFrame();
    private view = { x: 0, y: 0, z: 0 };
    private sun = { x: 0, y: 0, z: 0 };
    private place = { x: 0, y: 0, z: 0 };
    constructor(private layer: MarkLayer) { }
    /**
     * @param light Tint of the map where the unit is
     * @param paint Its colours
     */
    draw(drawn: DrawnHull, model: HullModel, { marks }: TargetState, now: number, light: number, paint: ArrayLike<number>): void {
        const { frame, view, sun } = this;
        for (const part of PARTS) {
            const shell = model.getShell(part);
            if (!shell || !marks.some((mark) => mark.part === part) || !frame.read(drawn, part)) {
                continue;
            }
            frame.toLocal(TO_VIEWER, view);
            frame.toLocal(TO_LIGHT, sun);
            for (const mark of marks) {
                if (mark.part !== part) {
                    continue;
                }
                if (isFlat(mark)) {
                    this.drawMark(shell, mark, getGlow(mark, now), light, paint);
                }
                else if (mark.kind === MarkKind.Cable && mark.nx * view.x + mark.ny * view.y + mark.nz * view.z >= VISIBLE) {
                    this.drawHose(mark, frame.toWorld(mark, this.place), now, light, paint[shell.colors[0]]);
                }
            }
        }
    }
    /**
     * A torn hose or strip of metal: it hangs down from the hull and swings, whichever way that leans.
     * @param place Where it hangs in the world
     */
    drawHose({ seed }: HitMark, place: Pick<Struck, "x" | "y" | "z">, now: number, light: number, paint: number = RAMPS.steel[2]): void {
        const { layer } = this;
        const swing = Math.sin(now * (5 + (seed % 3)) + seed) * HOSE_SWING;
        const isStrip = seed % 2 === 0;
        for (let i = 0; i < HOSE_LENGTH + (seed % 3); i++) {
            const aside = swing * i * i;
            const color = isStrip ? (i % 3 ? paint : RAMPS.steel[1]) : RAMPS.ink[i % 4 ? 1 : 3];
            layer.addDot(place.x + aside, place.y - i * VOXEL, place.z - aside, lightUp(color, light, SHADE.dark + SHADE.light * 0.5), HOSE_NEARER);
            if (isStrip) {
                layer.addDot(place.x + aside + VOXEL * 0.7, place.y - i * VOXEL, place.z - aside - VOXEL * 0.7, lightUp(color, light, SHADE.dark), HOSE_NEARER);
            }
        }
    }
    private drawMark(shell: Shell, mark: HitMark<FlatKind>, glow: number, light: number, paint: ArrayLike<number>): void {
        const { layer, frame, view, sun, place } = this;
        const { positions, normals } = shell;
        const embers = mark.kind === MarkKind.Arc ? RAMPS.blue : RAMPS.fire;
        let dots = this.dots.get(mark);
        if (!dots) {
            dots = paintMark(shell, mark, paint);
            this.dots.set(mark, dots);
        }
        for (const { voxel, color, reach } of dots) {
            const i = voxel * 3;
            const nx = normals[i];
            const ny = normals[i + 1];
            const nz = normals[i + 2];
            if (nx * view.x + ny * view.y + nz * view.z < VISIBLE) {
                continue;
            }
            place.x = positions[i];
            place.y = positions[i + 1];
            place.z = positions[i + 2];
            frame.toWorld(place, place);
            const heat = Math.floor((glow * 1.35 - reach) * embers.length);
            const tint = heat > 0 ? lightUp(embers[Math.min(embers.length - 1, heat)], NEUTRAL)
                : lightUp(color, light, SHADE.dark + SHADE.light * Math.max(0, nx * sun.x + ny * sun.y + nz * sun.z));
            layer.addDot(place.x, place.y, place.z, tint, NEARER);
        }
    }
}
