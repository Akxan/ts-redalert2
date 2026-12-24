import { Coords } from '@/game/Coords';
import { BridgeOverlayTypes } from '@/game/map/BridgeOverlayTypes';
import { landPoison } from '@/engine/vfx/terrain/paint/LandPoison';
import type { Figure } from '../model/Figure';
import { Bedding } from './Bedding';
import type { Cover } from './Cover';
import { hash } from './hash';
import { TREE_SCALE } from './proportions';
import { FigureSkin, type Moment, type Wardrobe } from './Skin';
const HALF_TILE = Coords.LEPTONS_PER_TILE / 2;
const QUARTER = Math.PI / 2;
const RICHEST = 10;
/** World units from the middle of a heap of ore almost to its edge. */
const HEAP_REACH = 90;
/** World units a crater must be deep to throw all but the last nuggets out. */
const EMPTIED = 110;
/** World units that the last nuggets look out of the earth in a crater. */
const LAID_BARE = 14;
/** Seconds in which the leaves of a tree on dead land have fallen, and in which new ones grow when the land has healed. */
const WITHERING = 9;
const GROWING = 50;
/** How dead the land has to be for the first leaf to turn brown, and for the last one to fall. */
const WEAK = 0.15;
const DEAD = 0.75;
/** A few shreds never let go. */
const BARE = [0.88, 0.99] as const;
/** Numbers of a high bridge along one direction: whole, then more and more broken. */
const BRIDGE_STATES = 9;
/** The layer of the classic view in which many things of the map share one mesh. */
export interface PictureLayer {
    hasObject(thing: any): boolean;
    setObjectVisible(thing: any, isVisible: boolean): void;
}
/** Things of the map that stay where they are: they are set up once and then only looked after when something has changed. */
abstract class ScenerySkin extends FigureSkin {
    protected readonly rx: number;
    protected readonly ry: number;
    /** Middle of its tile. */
    protected readonly x: number;
    protected readonly z: number;
    private readonly wasVisible = new Map<any, boolean>();
    constructor(wardrobe: Wardrobe, protected readonly thing: any, protected readonly drawn: any, private readonly layer?: PictureLayer) {
        super(wardrobe);
        ({ rx: this.rx, ry: this.ry } = thing.tile);
        this.x = this.rx * Coords.LEPTONS_PER_TILE + HALF_TILE;
        this.z = this.ry * Coords.LEPTONS_PER_TILE + HALF_TILE;
    }
    protected showPicture(isShown: boolean): void {
        if (this.layer?.hasObject(this.thing)) {
            this.layer.setObjectVisible(this.thing, isShown);
            return;
        }
        // The mouse still has to meet it, so only what one can see is hidden.
        const picture = (this.drawn.mainObj ?? this.drawn.mainRenderable)?.get3DObject();
        if (picture) {
            this.wasVisible.set(picture, this.wasVisible.get(picture) ?? picture.visible);
            picture.visible = isShown && this.wasVisible.get(picture)!;
        }
    }
}
/** Trees and rocks. Each one looks to another side, and none is exactly as tall as the next. */
export class TreeSkin extends ScenerySkin {
    private isPlaced = false;
    private readonly bedding = new Bedding(this.wardrobe.terrain, this.x, this.z);
    protected findName(): string | undefined {
        const name = this.thing.art.imageName.toUpperCase();
        return this.wardrobe.has(name) ? name : undefined;
    }
    protected dress(figure: Figure, { time, dt }: Moment): void {
        if (!this.isPlaced) {
            this.isPlaced = true;
            const { rx, ry } = this;
            figure.place.copy(this.drawn.getPosition());
            figure.place.x += HALF_TILE;
            figure.place.z += HALF_TILE;
            // Signs and traffic lights stand along the streets.
            const isGrown = /^(TREE|TIBTRE|TROCK)/.test(figure.model.name);
            figure.face(isGrown ? hash(rx, ry) * Math.PI * 2 : 0);
            figure.scale = isGrown ? TREE_SCALE * (0.9 + hash(rx, ry, 1) * 0.22) : 1;
        }
        if (this.bedding.look(dt)) {
            figure.place.y = this.drawn.getPosition().y + this.bedding.level;
        }
        figure.isVisible = this.drawn.get3DObject().visible;
        this.wither(figure, dt);
        const { anims } = figure.model.def;
        if (anims && (figure.isInView || figure.slot < 0)) {
            figure.pose.reset();
            figure.pose.animate({ time: time + hash(this.rx, this.ry, 2) * 20, way: 0 });
            figure.pose.compute();
        }
    }
    /** On land that radiation has killed every tree dies at its own pace. */
    private wither(figure: Figure, dt: number): void {
        const { x, z, rx, ry } = this, dead = landPoison.deadAt(x, z);
        if (dead <= 0 && figure.withered <= 0) {
            return;
        }
        const pace = 0.6 + 0.8 * hash(rx, ry, 5), most = BARE[0] + (BARE[1] - BARE[0]) * hash(rx, ry, 6);
        const way = most * Math.min(1, Math.max(0, (dead - WEAK) / (DEAD - WEAK))) - figure.withered;
        figure.isPlant = true;
        figure.withered += way > 0 ? Math.min(way, dt * pace / WITHERING) : Math.max(way, -dt * pace / GROWING);
        figure.taint = 0.6 * landPoison.glowAt(x, z);
    }
}
/** Ore, walls, fences, bridges, crates and everything else that lies on the ground. */
export class OverlaySkin extends ScenerySkin {
    private shown = NaN;
    /** Ore lies loose on the ground, everything else stands on it. */
    private readonly isLoose: boolean;
    /** What it lies on. Bridges have nothing below them. */
    private readonly bedding?: Bedding;
    /** Walls somebody has built during the match are clean at first. Everything else looks like the land around it. */
    private readonly cover?: Cover;
    constructor(wardrobe: Wardrobe, thing: any, drawn: any, layer?: PictureLayer) {
        super(wardrobe, thing, drawn, layer);
        this.cover = thing.wallTrait && !wardrobe.isBeginning ? wardrobe.expose(thing, false) : undefined;
        this.isLoose = thing.isTiberium();
        this.bedding = thing.isBridge() ? undefined : new Bedding(wardrobe.terrain, this.x, this.z, this.isLoose ? HEAP_REACH : 0);
    }
    override dispose(): void {
        if (this.cover) {
            this.wardrobe.forget(this.thing, this.cover);
        }
        super.dispose();
    }
    protected findName(): string | undefined {
        const { thing } = this, name = this.nameModel(thing.art.imageName.toUpperCase());
        return this.wardrobe.has(name) ? name : undefined;
    }
    protected dress(figure: Figure, { dt }: Moment): void {
        const { thing, cover, bedding } = this, { overlayId, value } = thing, isDamaged = thing.healthTrait?.health <= 50;
        figure.isVisible = this.drawn.get3DObject().visible;
        figure.taint = landPoison.isHot ? -1 : 0;
        if (cover) {
            cover.update(dt);
            cover.apply(figure);
        }
        const key = overlayId * 1000 + value * 2 + (isDamaged ? 1 : 0);
        const hasMoved = bedding?.look(dt);
        if (key === this.shown && !hasMoved) {
            return;
        }
        this.shown = key;
        figure.place.copy(this.drawn.getPosition());
        if (!figure.model.def.foundation) {
            figure.place.x += HALF_TILE;
            figure.place.z += HALF_TILE;
        }
        const level = bedding?.level ?? 0;
        if (bedding && this.isLoose) {
            const left = Math.max(0, 1 + level / EMPTIED);
            figure.state = String(Math.ceil(Math.min(RICHEST, value) * left));
            figure.face(Math.floor(hash(this.rx, this.ry) * 4) * QUARTER);
            figure.turn.premultiply(bedding.lean);
            figure.place.y += Math.min(0, level + LAID_BARE);
            return;
        }
        figure.place.y += level;
        if (thing.isHighBridge()) {
            figure.state = value % BRIDGE_STATES ? String(value % BRIDGE_STATES) : '';
        }
        else {
            figure.state = isDamaged ? 'damaged' : '';
        }
    }
    private nameModel(image: string): string {
        const { thing } = this, { overlayId } = thing;
        if (thing.isLowBridge()) {
            const isWood = overlayId <= BridgeOverlayTypes.maxLowBridgeWoodId;
            const number = overlayId - (isWood ? BridgeOverlayTypes.minLowBridgeWoodId : BridgeOverlayTypes.minLowBridgeConcreteId) + 1;
            return `${isWood ? 'LOBRDG' : 'LOBRDB'}${String(number).padStart(2, '0')}`;
        }
        if (thing.isHighBridge()) {
            const isWood = overlayId >= BridgeOverlayTypes.minHighBridgeWoodId;
            return `${isWood ? 'BRIDGB' : 'BRIDGE'}_${thing.isXBridge() ? 'X' : 'Y'}`;
        }
        if (thing.wallTrait) {
            return `${image}_${thing.value & 15}`;
        }
        return image;
    }
}
