import { setSpare } from '@/engine/gfx/rehearsal/cues';
import { Coords } from '@/game/Coords';
import { BridgeOverlayTypes } from '@/game/map/BridgeOverlayTypes';
import { landPoison } from '@/engine/vfx/terrain/paint/LandPoison';
import type { Figure } from '../model/Figure';
import { natureOf } from '../plants/plantNature';
import { TreeSway } from '../plants/TreeSway';
import { Bedding } from './Bedding';
import type { Cover } from './Cover';
import { Aging, OLD } from './Aging';
import { hash } from './hash';
import { Scorch } from './look';
import { findTreeScale } from './proportions';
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
/** Percent of health up to which something looks damaged. */
const DAMAGED = 50;
/** Numbers of a high bridge along one direction: whole, then more and more broken. */
const BRIDGE_STATES = 9;
/** The layer of the classic view in which many things of the map share one mesh. */
export interface PictureLayer {
    hasObject(thing: any): boolean;
    setObjectVisible(thing: any, isVisible: boolean): void;
}
/** Things of the map that stay where they are: they are set up once and then only looked after when something has changed. */
export abstract class ScenerySkin extends FigureSkin {
    protected readonly rx: number;
    protected readonly ry: number;
    /** Middle of its tile. */
    protected readonly x: number;
    protected readonly z: number;
    protected readonly scorch: Scorch;
    private readonly wasVisible = new Map<any, boolean>();
    /** The map is old, only what appears during the match is new. */
    protected readonly aging: Aging;
    constructor(wardrobe: Wardrobe, protected readonly thing: any, protected readonly drawn: any, private readonly layer?: PictureLayer) {
        super(wardrobe);
        ({ rx: this.rx, ry: this.ry } = thing.tile);
        this.scorch = new Scorch(thing);
        this.x = this.rx * Coords.LEPTONS_PER_TILE + HALF_TILE;
        this.z = this.ry * Coords.LEPTONS_PER_TILE + HALF_TILE;
        const { rx, ry } = this, age = wardrobe.isBeginning ? OLD * (0.5 + hash(ry, rx)) : 0;
        this.aging = new Aging(wardrobe.surroundings, { rx, ry, width: 1, height: 1 }, age);
    }
    /** Weather, soot and rust change it so slowly that nobody sees the steps, but where the ground moves it moves along. */
    protected override canWait({ isVisible, isInView, model: { def } }: Figure): boolean {
        const { drawn, wardrobe: { ground } } = this;
        return !(def.anims && isInView) && isVisible === drawn.get3DObject().visible && !ground?.motion.stepAt(this.x, this.z);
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
            setSpare(picture, !isShown);
        }
    }
}
/** Each tree looks to another side, and none is exactly as tall as the next. */
export function plant(figure: Figure, rx: number, ry: number): void {
    figure.face(hash(rx, ry) * Math.PI * 2);
    figure.scale = findTreeScale(figure.model) * (0.9 + hash(rx, ry, 1) * 0.22);
}
/** On land that radiation has killed every tree dies at its own pace. */
export function wither(figure: Figure, x: number, z: number, rx: number, ry: number, dt: number): void {
    const dead = landPoison.deadAt(x, z);
    if (dead <= 0 && figure.withered <= 0) {
        return;
    }
    const pace = 0.6 + 0.8 * hash(rx, ry, 5), most = BARE[0] + (BARE[1] - BARE[0]) * hash(rx, ry, 6);
    const way = most * Math.min(1, Math.max(0, (dead - WEAK) / (DEAD - WEAK))) - figure.withered;
    figure.isPlant = true;
    figure.withered += way > 0 ? Math.min(way, dt * pace / WITHERING) : Math.max(way, -dt * pace / GROWING);
    figure.taint = 0.6 * landPoison.glowAt(x, z);
}
/** Trees and rocks. */
export class TreeSkin extends ScenerySkin {
    private isPlaced = false;
    private readonly bedding = new Bedding(this.wardrobe.terrain, this.x, this.z, 0, this.wardrobe.ground);
    private sway?: TreeSway;
    protected findName(): string | undefined {
        const name = this.thing.art.imageName.toUpperCase();
        return this.wardrobe.has(name) ? name : undefined;
    }
    protected dress(figure: Figure, moment: Moment): void {
        const { time, dt } = moment;
        this.aging.update(figure, moment);
        if (!this.isPlaced) {
            this.isPlaced = true;
            const { rx, ry } = this;
            figure.place.copy(this.drawn.getPosition());
            figure.place.x += HALF_TILE;
            figure.place.z += HALF_TILE;
            // Signs and traffic lights stand along the streets.
            if (/^(TREE|TIBTRE|TROCK)/.test(figure.model.name)) {
                plant(figure, rx, ry);
            }
            else {
                figure.face(0);
                figure.scale = 1;
            }
            const nature = natureOf(figure.model);
            this.sway = nature && new TreeSway(figure, nature);
        }
        this.sway?.update(dt);
        if (this.bedding.look(dt)) {
            figure.place.y = this.bedding.mapY(this.drawn.getPosition().y) + this.bedding.level;
        }
        this.scorch.update(figure, dt);
        figure.isVisible = this.drawn.get3DObject().visible;
        wither(figure, this.x, this.z, this.rx, this.ry, dt);
        const { anims } = figure.model.def;
        if (anims && (figure.isInView || figure.slot < 0)) {
            figure.pose.reset();
            figure.pose.animate({ time: time + hash(this.rx, this.ry, 2) * 20, way: 0 });
            figure.pose.compute();
        }
    }
}
/** Ore, walls, fences, bridges, crates and everything else that lies on the ground. */
export class OverlaySkin extends ScenerySkin {
    private shown = NaN;
    /** Ore lies loose on the ground, everything else stands on it. */
    private readonly isLoose: boolean;
    /** What it lies on. Bridges have nothing below them. */
    private readonly bedding?: Bedding;
    /** What comes during the match is clean at first: walls, crates, the piece of a bridge that has been repaired. All else looks like the land around it. */
    private readonly cover?: Cover;
    constructor(wardrobe: Wardrobe, thing: any, drawn: any, layer?: PictureLayer) {
        super(wardrobe, thing, drawn, layer);
        this.isLoose = thing.isTiberium();
        this.cover = wardrobe.isBeginning || this.isLoose ? undefined : wardrobe.expose(thing, false);
        this.bedding = thing.isBridge() ? undefined : new Bedding(wardrobe.terrain, this.x, this.z, this.isLoose ? HEAP_REACH : 0, wardrobe.ground);
    }
    /** A change of its kind, its richness or its health is seen at once. */
    protected override canWait(figure: Figure): boolean {
        return this.look === this.shown && super.canWait(figure);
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
    protected dress(figure: Figure, moment: Moment): void {
        const { dt } = moment, { thing, cover, bedding, look: key } = this, { value } = thing, isDamaged = thing.healthTrait?.health <= DAMAGED;
        this.aging.update(figure, moment, thing.healthTrait?.health);
        figure.isVisible = this.drawn.get3DObject().visible;
        figure.taint = landPoison.isHot ? -1 : 0;
        if (cover) {
            cover.update(dt);
            cover.apply(figure);
        }
        this.scorch.update(figure, dt);
        const hasMoved = bedding?.look(dt);
        if (key === this.shown && !hasMoved) {
            return;
        }
        this.shown = key;
        // Piers stand in the river: snow and earth do not pile up there.
        figure.isAfloat = thing.isBridge();
        figure.place.copy(this.drawn.getPosition());
        if (!figure.model.def.foundation) {
            figure.place.x += HALF_TILE;
            figure.place.z += HALF_TILE;
        }
        figure.place.y = bedding?.mapY(figure.place.y) ?? figure.place.y;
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
    /** Another number for everything that it can look like. */
    private get look(): number {
        const { overlayId, value, healthTrait } = this.thing;
        return overlayId * 1000 + value * 2 + (healthTrait?.health <= DAMAGED ? 1 : 0);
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
