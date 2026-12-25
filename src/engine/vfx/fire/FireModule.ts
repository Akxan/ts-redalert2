import type { QualityProfile } from "@/performance/quality/VisualQuality";
import { Coords } from "@/game/Coords";
import { EventType } from "@/game/event/EventType";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import { BurntGround } from "./BurntGround";
import { FireKit } from "./FireKit";
import { FireStage } from "./FireStage";
import { FireState } from "./FireState";
import { GlowSpots } from "./GlowSpots";
import { Footsteps } from "./grass/Footsteps";
import { GrassField } from "./grass/GrassField";
import { GrassFires } from "./grass/GrassFires";
import { GrassFireView } from "./grass/GrassFireView";
import { GrassSignals } from "./grass/GrassSignals";
import { MapPictures } from "./match/MapPictures";
import { Meadows } from "./match/Meadows";
import { TreeWatch } from "./match/TreeWatch";
import { createBurnPainter } from "./tree/burnPainter";
import { SplitTrees } from "./tree/SplitTrees";
import { type TreeFigure, TreeFires } from "./tree/TreeFires";
import { TreeFireView } from "./tree/TreeFireView";
import { TreeModels } from "./tree/TreeModels";
import { TreeRemains } from "./tree/TreeRemains";
const MAX_DRAWN_TREES = 64;
/** Seconds that a burning tree is heard, about as long as it burns in a match of the usual speed. */
const TREE_FIRE_SECONDS = 11;
/** World units per second that make flames lean by about 80 degrees, and steps that keep their pixels calm. */
const LEANING_WIND = 700;
const LEAN_STEPS = 8;
const MOST_LEAN = 0.5;
/** Trees and grass that burn. The trees follow the match, the grass exists only here. */
export class FireModule implements VfxModule {
    readonly name = "fire";
    /** What the fire has done, for others that draw trees and ground. */
    state!: FireState;
    private ctx!: VfxContext;
    private stage!: FireStage;
    private glow!: GlowSpots;
    private burnt!: BurntGround;
    private trees!: TreeFires;
    private treeView!: TreeFireView;
    private treeModels!: TreeModels;
    private splits!: SplitTrees;
    private remains!: TreeRemains;
    private field!: GrassField;
    private grass!: GrassFires;
    private grassView!: GrassFireView;
    private signals!: GrassSignals;
    private pictures = new MapPictures(undefined);
    private watch?: TreeWatch;
    private footsteps?: Footsteps;
    private meadows?: Meadows;
    private isRevealed: VfxWorld["isRevealed"] = () => true;
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        const kit = new FireKit(ctx, (x, z) => this.grass.ignite(x, z, 30, 1));
        this.stage = new FireStage(ctx, createBurnPainter(ctx.palette, kit.smokeRow), MAX_DRAWN_TREES);
        this.glow = new GlowSpots(ctx, kit.remains.glow, kit.emberRow);
        this.burnt = new BurntGround(ctx, kit.remains, kit.masterRow);
        this.field = new GrassField(ctx.ground.width, ctx.ground.height);
        this.treeModels = new TreeModels(ctx);
        this.remains = new TreeRemains(ctx, kit, this.glow, this.burnt, this.field, this.treeModels);
        this.trees = new TreeFires(ctx, {
            caughtFire: (figure) => this.catchFire(figure),
            broke: (figure) => this.whereSeen(figure, () => this.remains.breakOff(figure)),
            landed: (figure) => this.whereSeen(figure, () => this.remains.crash(figure)),
        });
        this.treeView = new TreeFireView(ctx, kit, this.stage, this.treeModels);
        this.splits = new SplitTrees(ctx, this.trees, this.treeModels);
        this.grass = new GrassFires(ctx, this.field, {
            isFree: (x, z) => this.isRevealed(x, z) && !this.footsteps?.has(this.field.cellAt(x, z)),
            hasGrass: (x, z) => this.meadows?.hasGrass(x, z),
        });
        this.grassView = new GrassFireView(ctx, kit, this.stage, this.burnt, this.glow, this.grass);
        this.signals = new GrassSignals(ctx, this.grass);
        this.state = new FireState(this.trees, this.field);
        ctx.zeros.onClear.on(({ x, z, radius }) => this.trees.sweep(x, z, radius));
    }
    connect(world: VfxWorld): void {
        this.isRevealed = world.isRevealed;
        this.pictures = new MapPictures(world.mapRenderable?.terrainLayer);
        this.watch = new TreeWatch(this.ctx, world, this.trees);
        this.footsteps = new Footsteps(this.field, world.scan);
        this.meadows = new Meadows(world);
        world.on(EventType.WarheadDetonate, ({ target, position: { x, z } }) => {
            // On a boulder a bullet is flattened, it does not get into the grass.
            if (target?.rules.bullets && !isOnRock(world, x, z)) {
                this.signals.trace(x, z);
            }
        });
    }
    update({ dt, time }: VfxFrame): void {
        const { wind } = this.ctx;
        const lean = Math.min(MOST_LEAN, Math.max(-MOST_LEAN, (wind.x - wind.z) / LEANING_WIND));
        const tilt = Math.round(lean * LEAN_STEPS) / LEAN_STEPS;
        this.watch?.update(dt);
        const { ground } = this.ctx;
        for (const { tree } of ground.motion.touched.length ? this.trees.all : []) {
            ground.carry(tree);
        }
        if (ground.motion.turned.length) {
            this.grass.breakUp();
        }
        if (dt > 0) {
            this.advance(dt);
        }
        this.stage.begin();
        this.splits.update();
        this.treeModels.update(this.trees.all, dt, ({ tree }) => this.isRevealed(tree.x, tree.z));
        this.treeView.begin(tilt);
        for (const figure of this.trees.all) {
            this.showTree(figure, dt, time);
        }
        this.grassView.draw(dt, time, tilt);
        this.glow.draw(this.stage.flames, time);
        this.stage.end();
    }
    onQualityChange(profile: QualityProfile): void {
        for (const part of [this.stage, this.glow, this.burnt, this.grass, this.grassView.lights]) {
            part.applyQuality(profile);
        }
    }
    dispose(): void {
        this.pictures.restore();
        this.treeModels?.clear();
        this.trees?.clear();
        this.grass?.clear();
        this.stage?.dispose();
        this.burnt?.dispose();
    }
    private advance(dt: number): void {
        const { footsteps } = this;
        this.trees.update(dt);
        this.glow.update(dt);
        this.burnt.update(dt);
        this.field.update(dt);
        if (footsteps?.update(dt)) {
            this.grass.stampOut((cell) => footsteps.has(cell));
        }
        this.grass.update(dt);
        this.signals.update(dt);
    }
    private showTree(figure: TreeFigure, dt: number, time: number): void {
        const { object, tree } = figure;
        if (tree.lean) {
            this.pictures.forget(object);
        }
        else if (tree.isBare) {
            this.pictures.hide(object, "shadow");
        }
        if (figure.isElsewhere || (figure.isTorn && !this.treeModels.has(figure)) || !this.isRevealed(tree.x, tree.z)) {
            return;
        }
        this.treeView.draw(figure, dt, time);
        if (dt > 0) {
            this.remains.singe(figure);
            this.remains.smoulder(figure, dt);
        }
    }
    private catchFire(figure: TreeFigure): void {
        const { object, picture, tree: { x, y, z } } = figure;
        if (picture) {
            this.pictures.hide(object, "main");
        }
        this.whereSeen(figure, () => this.ctx.signals.fire.emit({ x, y, z, seconds: TREE_FIRE_SECONDS, size: 0.8 }));
    }
    private whereSeen({ tree }: TreeFigure, show: () => void): void {
        if (this.isRevealed(tree.x, tree.z)) {
            show();
        }
    }
}
function isOnRock({ game: { map } }: VfxWorld, x: number, z: number): boolean {
    const tile = map.tiles.getByMapCoords(Math.floor(x / Coords.LEPTONS_PER_TILE), Math.floor(z / Coords.LEPTONS_PER_TILE));
    return !!tile && map.tileOccupation.getObjectsOnTile(tile).some((thing: any) => thing.isOverlay() && thing.rules.isARock);
}
