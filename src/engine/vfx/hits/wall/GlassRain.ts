import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { MarkKind, type TargetState } from "../HitState";
import type { Struck } from "../HitSurfaces";
import type { HitTools } from "../HitTools";
import type { HitTarget } from "../matchTypes";
import type { MatterHits } from "../MatterHits";
/** Panes that the heaviest hit breaks beside its own place, and the most broken ones of a house: more would leave no room for other traces. */
const PANES = 7;
const MOST_BROKEN = 9;
/** World units around a hit in which panes break: to the sides, up and down. */
const ASIDE = 330;
const ABOVE = 170;
/** World units per second at which the blow runs through the walls, and the pull on the glass that falls from floor to floor. */
const SHOCK = 1700;
const FALL = 1300;
/** Two breaks closer together than this are in the same pane. */
const SAME_PANE = 24;
/** World units above the ground of the lowest window. */
const LOWEST = 26;
interface Point {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}
/** The panes around a heavy hit burst one after the other, down to the street: a blow goes through a house faster than its glass falls. */
export class GlassRain {
    constructor(private readonly tools: HitTools, private readonly matter: MatterHits) { }
    /** @param push 0 to 1, how hard the house was shaken */
    start(target: HitTarget, state: TargetState, struck: Struck, push: number, delay: number): void {
        const { ctx: { random, amount }, timeline, surfaces } = this.tools, { x, y, z, outX, outZ } = struck, figure = surfaces.getFigure(target), across = Math.hypot(outX, outZ);
        const broken = state.marks.filter(({ matter, kind }) => matter === "glass" && kind === MarkKind.Hole).length, count = Math.min(amount(PANES * push), MOST_BROKEN - broken);
        if (!figure || across < 0.3 || count <= 0) {
            return;
        }
        // Against the wall, so that a window on another side of the house is never the one that breaks.
        const dx = -outX / across, dz = -outZ / across, windows = this.findWindows(figure, struck);
        for (let i = 0; i < count; i++) {
            const place = windows[i] ?? this.guess(target, struck), falls = Math.max(0, y - place.y), side = Math.hypot(place.x - x, place.z - z);
            const later = place.y > y - 20 ? Math.hypot(side, place.y - y) / SHOCK : side / SHOCK + Math.sqrt(2 * falls / FALL);
            timeline.after(delay + 0.04 + later + random.range(0, 0.1), () => this.burst(target, state, place, dx, dz));
        }
    }
    private burst(target: HitTarget, { marks }: TargetState, place: Point, dx: number, dz: number): void {
        const { surfaces } = this.tools, shot = {};
        if (!target.isSpawned) {
            return;
        }
        surfaces.remember(shot, place);
        const struck = surfaces.find(target, { dx, dz, fromAbove: false, shot });
        if (struck?.point.matter !== "glass" || marks.some(({ matter, x, y, z }) => matter === "glass" && Math.hypot(x - struck.point.x, y - struck.point.y, z - struck.point.z) < SAME_PANE)) {
            return;
        }
        this.matter.breakPane(target, struck);
    }
    /** Windows that the model knows, the nearest ones first. */
    private findWindows(figure: Figure, { x, y, z }: Struck): Point[] {
        const places: { place: THREE.Vector3; far: number }[] = [];
        for (let i = figure.count("window") - 1; i >= 0; i--) {
            const place = figure.locate("window", new THREE.Vector3(), i);
            if (place && Math.hypot(place.x - x, place.z - z) < ASIDE && place.y - y < ABOVE) {
                places.push({ place, far: place.distanceTo({ x, y, z } as THREE.Vector3) });
            }
        }
        return places.sort((a, b) => a.far - b.far).map(({ place }) => place);
    }
    /** Somewhere on the same wall. */
    private guess(target: HitTarget, { x, y, z, outX, outZ }: Struck): Point {
        const { ctx: { random } } = this.tools, side = random.spread(ASIDE * 0.7), lowest = target.position.worldPosition.y + LOWEST;
        return { x: x + outZ * side, y: Math.max(lowest, y + random.range(-(y - lowest), ABOVE * 0.6)), z: z - outX * side };
    }
}
