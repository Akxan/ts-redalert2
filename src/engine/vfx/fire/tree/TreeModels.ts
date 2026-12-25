import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import type { Cover } from "@/engine/view3d/things/Cover";
import type { PieceLook } from "../../core/pieces/LoosePiece";
import type { VfxContext } from "../../core/VfxContext";
import { tipOver } from "../../wreck/pieces/Toppling";
import { cutTree, type CutTree } from "../../wreck/skin/cutTree";
import type { TreeFigure } from "./TreeFires";
/** Shares of the burning time in which the fire eats the leaves, and after which what is left of the wood shows instead of the tree. */
const LEAVES: readonly [number, number] = [0.08, 0.72];
const BLACK_FROM = 0.42;
/** Soot comes faster on leaves than on wood, and never hides everything. */
const LEAF_SOOT = 2.6;
const MOST_SOOT = 0.94;
/** Glow of the wood while it burns, and when only embers are left. */
const BURNING = 0.5;
const EMBERS = 0.62;
/** Trees whose own wood reaches this share of their height look right without their leaves. */
const OWN_WOOD = 0.8;
/** From this share on they have branches like a broad crown, the others grow like firs. */
const BROAD = 0.5;
/** Skeletons, `BROAD` ones and those of firs. */
const BLACK_WOOD: Record<"broad" | "fir", readonly string[]> = { broad: ["BURNT_1", "BURNT_2"], fir: ["PC_FIR_BURNT1", "PC_FIR_BURNT2"] };
/** They have lost their thin tips. */
const SHORTER = 0.94;
/** Wood that burns, as a figure of its own. */
interface Wood {
    tree: CutTree;
    scale: number;
    figure?: Figure;
}
/** All that stands for one tree. */
interface Dress {
    /** Of the view. */
    version: number;
    standing: Figure;
    leaves?: Figure;
    own: Wood;
    /** What is seen of trees that lose their shape with their leaves. */
    black?: Wood;
    cover?: Cover;
}
const place = new THREE.Vector3(), turn = new THREE.Quaternion();
/** Burning trees in the 3D view: the fire eats the leaves, black wood stays, falls over its stump and goes to dust. */
export class TreeModels {
    private readonly dresses = new Map<TreeFigure, Dress>();
    constructor(private readonly ctx: VfxContext) { }
    /** Is this tree shown as a model? */
    has(figure: TreeFigure): boolean {
        return this.dresses.get(figure)?.version === this.ctx.models.version;
    }
    /** Call it once per frame with all trees that fire has touched. @param isSeen Others are not under the shroud */
    update(figures: Iterable<TreeFigure>, dt: number, isSeen: (figure: TreeFigure) => boolean): void {
        const left = new Set(this.dresses.keys());
        for (const figure of figures) {
            if (figure.isElsewhere || figure.tree.isStump) {
                continue;
            }
            const dress = this.has(figure) ? this.dresses.get(figure) : this.dress(figure);
            if (dress) {
                left.delete(figure);
                this.show(figure, dress, dt, isSeen(figure));
            }
        }
        left.forEach((figure) => this.undress(figure));
    }
    /** What stays in the ground when it falls. */
    findStump(figure: TreeFigure): { look: PieceLook; angle: number } | undefined {
        const dress = this.has(figure) ? this.dresses.get(figure) : this.dress(figure);
        if (!dress) {
            return undefined;
        }
        const { tree: { charred, burnt } } = figure, { standing, own, black } = dress, wood = black && burnt > BLACK_FROM ? black : own;
        return wood.tree.breaksAt ? {
            look: { model: wood.tree.model, state: "stump", size: wood.scale, rust: 0, soot: wood === black ? 0 : Math.min(MOST_SOOT, Math.max(0.5, charred)), isExact: true, cover: dress.cover },
            angle: standing.angle,
        } : undefined;
    }
    clear(): void {
        [...this.dresses.keys()].forEach((figure) => this.undress(figure));
    }
    /** The model that stood there has become another one. */
    renew(figure: TreeFigure): void {
        this.undress(figure);
    }
    /** Undefined in the classic view and for trees without a model. */
    private dress(figure: TreeFigure): Dress | undefined {
        const { models } = this.ctx;
        this.dresses.delete(figure);
        if (!models.isShown) {
            return undefined;
        }
        // After a change of the view it has another one, as long as it stands.
        const standing = (figure.isTorn ? undefined : models.find(figure.object)) ?? (figure.version === models.version ? figure.standing : undefined);
        if (!standing) {
            return undefined;
        }
        const own: Wood = { tree: cutTree(standing.model), scale: standing.scale }, cover = models.expose();
        cover?.take(standing);
        standing.isReplaced = true;
        const dress: Dress = { version: models.version, standing, own, black: this.findBlack(own, figure.phase), cover };
        this.dresses.set(figure, dress);
        return dress;
    }
    private findBlack({ tree: { wood, height, crown }, scale }: Wood, phase: number): Wood | undefined {
        if (wood >= OWN_WOOD || crown.height < 1) {
            return undefined;
        }
        const names = BLACK_WOOD[wood > BROAD ? "broad" : "fir"], model = this.ctx.models.get(names[Math.floor(phase * names.length)]);
        const tree = model && cutTree(model);
        return tree && { tree, scale: (scale * SHORTER * height) / tree.height };
    }
    private undress(figure: TreeFigure): void {
        const dress = this.dresses.get(figure);
        this.dresses.delete(figure);
        if (dress) {
            const { models } = this.ctx, { version, standing, leaves, own, black } = dress;
            for (const shown of [leaves, own.figure, black?.figure]) {
                shown && models.remove(shown, version);
            }
            standing.isReplaced = false;
        }
    }
    private show({ tree, heat: left = 0 }: TreeFigure, dress: Dress, dt: number, isSeen: boolean): void {
        const { burnt, charred, burning, glow, crumbled } = tree, { own, black, cover } = dress;
        const eaten = THREE.MathUtils.clamp((burnt - LEAVES[0]) / (LEAVES[1] - LEAVES[0]), 0, 1), isBlack = !!black && burnt > BLACK_FROM;
        const heat = Math.max(burning * BURNING, glow * EMBERS, left);
        cover?.update(dt, { warmth: Math.max(burning, glow * 0.4) });
        dress.leaves = this.put(dress, dress.leaves, own, tree.lean ? "crown" : "leaves", isSeen && eaten < 1, Math.min(MOST_SOOT, burnt * LEAF_SOOT), heat * 0.6, Math.max(eaten, crumbled), tree);
        const state = tree.lean ? "trunk" : "wood";
        own.figure = this.put(dress, own.figure, own, state, isSeen && !isBlack, Math.min(MOST_SOOT, charred), heat, crumbled, tree);
        if (black) {
            black.figure = this.put(dress, black.figure, black, state, isSeen && isBlack, 0, heat, crumbled, tree);
        }
    }
    /** Shows a part of a tree, or takes it away. */
    private put({ standing, cover, version }: Dress, figure: Figure | undefined, { tree: cut, scale }: Wood, state: string, isSeen: boolean, soot: number, heat: number, eaten: number,
        { lean, fallX, fallZ }: TreeFigure["tree"]): Figure | undefined {
        const { models } = this.ctx;
        if (!isSeen || !cut.model.range(state, 'detail')[1]) {
            figure && models.remove(figure, version);
            return undefined;
        }
        const shown = figure ?? models.show(cut.model);
        if (shown) {
            if (lean) {
                tipOver(standing, cut, scale, fallX, fallZ, lean, place, turn);
                shown.place.copy(place);
                shown.turn.copy(turn);
            }
            else {
                shown.place.copy(standing.place);
                shown.turn.copy(standing.turn);
            }
            // The wind goes on bending it as long as it stands.
            shown.sway = lean ? undefined : standing.sway;
            shown.state = state;
            shown.scale = scale;
            shown.soot = soot;
            shown.heat = heat;
            shown.eaten = eaten;
            cover?.apply(shown);
        }
        return shown;
    }
}
