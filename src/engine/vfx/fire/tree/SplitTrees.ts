import * as THREE from "three";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import { EffectsQuality } from "@/performance/quality/VisualQuality";
import type { ModelPlaces } from "../../core/ModelPlaces";
import type { VfxContext } from "../../core/VfxContext";
import { getPlace } from "../../wreck/match/describe";
import type { MatchObject } from "../../wreck/match/matchTypes";
import { splitTree } from "../../wreck/skin/splitTree";
import type { TreeFires } from "./TreeFires";
import type { TreeModels } from "./TreeModels";
const TILE = 256;
/** What has burnt for longer than this share of its time is not torn apart, only branches are left of it. */
const HARDLY_BURNT = 0.36;
const way = new THREE.Vector3(), spot = new THREE.Vector3(), back = new THREE.Quaternion();
/** Trees that a bolt of lightning has torn apart from the top to the stump: both halves fall, each to its own side, and burn there. */
export class SplitTrees {
    private readonly struck: { tree: object; x: number; z: number }[] = [];
    private readonly places: ModelPlaces;
    constructor(private readonly ctx: VfxContext, private readonly trees: TreeFires, private readonly models: TreeModels) {
        this.places = (ctx as VfxContext & { readonly models: ModelPlaces }).models;
        ctx.signals.cleave.on((bolt) => this.struck.push({ ...bolt }));
    }
    /** Call it once per frame, when the trees of the match know which way they fall and before they are shown. */
    update(): void {
        // A model takes some milliseconds: never two of them in one frame, a tree hardly moves in the first moments of its fall.
        const bolt = this.struck.shift();
        if (bolt && this.ctx.quality.tier >= EffectsQuality.Medium) {
            this.split(bolt);
        }
    }
    private split({ tree, x, z }: SplitTrees["struck"][number]): void {
        const { places, trees } = this, foot = getPlace(tree as MatchObject), half = trees.at(Math.floor(foot.x / TILE), Math.floor(foot.z / TILE)), figure = half?.standing;
        // Only one that has just begun to fall.
        if (!half || !figure || !places.isShown || half.version !== places.version || half.object !== tree || half.isElsewhere || !half.tree.isFalling || half.tree.burnt > HARDLY_BURNT || figure.slot >= 0) {
            return;
        }
        back.copy(figure.turn).invert();
        way.set(half.tree.fallX, 0, half.tree.fallZ).applyQuaternion(back);
        spot.set(x - figure.place.x, 0, z - figure.place.z).applyQuaternion(back).divideScalar(figure.scale);
        const halves = splitTree(figure.model, way.x, way.z, spot.x, spot.z), other = halves && places.show(halves.torn);
        if (other) {
            const { place, turn, scale, rust, soot, snow, ice, wet, dust } = figure;
            other.place.copy(place);
            other.turn.copy(turn);
            Object.assign(other, { scale, rust, soot, snow, ice, wet, dust });
            // It only tells what stood there, the fire makes figures of its own.
            places.remove(other);
            (figure as { model: LoadedModel }).model = halves.rest;
            this.models.renew(half);
            trees.tear(half, other);
        }
    }
}
