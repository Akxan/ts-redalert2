import { ObjectType } from "@/engine/type/ObjectType";
import { EventType } from "@/game/event/EventType";
import type { VfxContext, VfxWorld } from "../../core/VfxContext";
import { VfxRandom } from "../../core/VfxRandom";
import { PIXEL_RISE } from "../../core/SpriteBatch";
import { PIXEL_STEP, type Point } from "../../life/Facade";
import type { ImageOutline } from "../../life/ImageOutline";
import { LeafKind } from "../../life/lifeSprites";
import { judgeCrown } from "../../life/nature/Trees";
import type { LifePlayer } from "../../life/matchTypes";
import type { PictureFile, Pictures } from "../../life/Pictures";
import { Viewer } from "../../life/Viewer";
import { isPosing } from "../../weather/places";
import { findBulbs } from "./findBulbs";
export enum LandmarkKind {
    Tree,
    /** Something thin: signs, traffic lights. */
    Pole,
    /** Carries wires. */
    Mast,
    /** A street lamp. */
    Lamp,
    /** Fences and walls of one tile. */
    Fence,
    /** Boxes with goods. */
    Crate
}
/** Something small that stands on the map for the whole match, unless somebody destroys it or takes it away. */
export interface Landmark extends Readonly<Point> {
    readonly kind: LandmarkKind;
    /** The object of the match, which may also be a vehicle that poses as a tree. The 3D view knows its model. */
    readonly thing: object;
    /** The same number for the same thing, from 0 to 1. */
    readonly chance: number;
    /** Undefined for fences and without a picture. */
    readonly figure?: Figure;
}
/** What the picture of a landmark shows, in pixels of its canvas. */
export interface Figure {
    readonly outline: ImageOutline;
    /** The pixel that lies on the ground in the middle of the tile. */
    readonly centerX: number;
    readonly centerY: number;
    /** Undefined for a bare tree and everything that is none. */
    readonly leaf?: LeafKind;
    /** Middle of every lamp. */
    readonly bulbs: readonly { readonly x: number; readonly y: number }[];
}
interface MapThing {
    readonly rules: { readonly name: string; readonly wall?: boolean };
    readonly art: { imageName: string; useTheaterExtension: boolean; paletteType: number; customPaletteName?: string };
    readonly tile?: { readonly rx: number; readonly ry: number };
    isTerrain?(): boolean;
    isOverlay?(): boolean;
    isBuilding?(): boolean;
}
/** A vehicle that can look like a tree. */
interface Poser {
    readonly owner: LifePlayer;
    readonly tile: MapThing["tile"];
    readonly disguiseTrait: { getDisguise(): { readonly rules: MapThing["rules"] } | undefined };
}
const TILE = 256;
const HALF_TILE = 15;
/** The first pattern that fits counts. */
const KINDS: readonly (readonly [pattern: RegExp, kind: LandmarkKind])[] = [
    [/^TREE/i, LandmarkKind.Tree],
    [/^(POLE|CAPOL\d)/i, LandmarkKind.Mast],
    [/^(LT_(GEN|EUR)|CALIT)/i, LandmarkKind.Lamp],
    [/^(TRFF|SIGN|LT_SGN|CASIN|CATS|CASTRT)/i, LandmarkKind.Pole],
    [/^(W?CRATE|CRAT0|BOXES)/i, LandmarkKind.Crate],
];
const CHECK_SECONDS = 0.25;
const MARGIN = 90;
/** Part of a tree that has leaves, from its top. */
const CROWN = 0.62;
/** Trees, poles, lamps, crates and fences, and which of them are on the screen. */
export class Landmarks {
    readonly visible: Landmark[] = [];
    /** Everything that carries wires, on the whole map. A new list after every change. */
    masts: readonly Landmark[] = [];
    /** By the thing in the match, which may also be a vehicle that poses as a tree. */
    private readonly all = new Map<object, Landmark>();
    private readonly figures = new Map<string, Figure | undefined>();
    private clock = 0;
    constructor(private readonly ctx: VfxContext, private readonly pictures: Pictures) { }
    connect(match: VfxWorld): void {
        const { game, guard, onDispose } = match;
        const world = game.getWorld?.();
        if (!world) {
            return;
        }
        const viewer = new Viewer(match);
        // The weather treats it like the trees around it, or the enemy would see that it is none.
        match.on(EventType.ObjectDisguiseChange, ({ target }: { target: Poser }) => {
            this.remove(target);
            if (isPosing(target) && !viewer.isFriend(target.owner)) {
                const { rules } = target.disguiseTrait.getDisguise()!;
                this.add({ rules, tile: target.tile, art: game.art.getObject(rules.name, ObjectType.Terrain), isTerrain: () => true }, target);
            }
        });
        const add = guard((object: MapThing) => this.add(object)), remove = guard((object: MapThing) => this.remove(object));
        world.getAllObjects().forEach((object: MapThing) => this.add(object));
        world.onObjectSpawned.subscribe(add);
        world.onObjectRemoved.subscribe(remove);
        onDispose(() => {
            world.onObjectSpawned.unsubscribe(add);
            world.onObjectRemoved.unsubscribe(remove);
        });
    }
    update(dt: number): void {
        const { all, visible, ctx: { view, ground } } = this;
        if (ground.motion.touched.length) {
            all.forEach((landmark) => ground.carry(landmark));
        }
        this.clock -= dt;
        if (this.clock <= 0) {
            this.clock = CHECK_SECONDS;
            visible.length = 0;
            for (const landmark of all.values()) {
                if (view.contains(landmark.x, landmark.y, landmark.z, MARGIN)) {
                    visible.push(landmark);
                }
            }
        }
    }
    private add(thing: MapThing, owner: object = thing): void {
        const { tile, rules: { name, wall } } = thing;
        const kind = thing.isOverlay?.() && wall ? LandmarkKind.Fence
            : thing.isTerrain?.() || thing.isOverlay?.() || thing.isBuilding?.() ? getLandmarkKind(name) : undefined;
        if (!tile || kind === undefined) {
            return;
        }
        const x = (tile.rx + 0.5) * TILE, z = (tile.ry + 0.5) * TILE;
        const chance = new VfxRandom(tile.rx * 911 + tile.ry * 7 + 1).next();
        const landmark = { kind, thing: owner, x, y: this.ctx.ground.groundY(x, z), z, chance, figure: kind === LandmarkKind.Fence ? undefined : this.getFigure(thing, kind) };
        this.all.set(owner, landmark);
        if (kind === LandmarkKind.Mast) {
            this.masts = [...this.masts, landmark];
        }
    }
    private remove(thing: object): void {
        const landmark = this.all.get(thing);
        if (landmark) {
            this.all.delete(thing);
            if (landmark.kind === LandmarkKind.Mast) {
                this.masts = this.masts.filter((mast) => mast !== landmark);
            }
        }
    }
    private getFigure(thing: MapThing, kind: LandmarkKind): Figure | undefined {
        const { rules: { name }, art } = thing;
        if (!this.figures.has(name)) {
            const file = this.pictures.find(art.imageName, art.useTheaterExtension);
            const outline = this.pictures.getOutline(art.imageName, art.useTheaterExtension, 0);
            const palette = this.pictures.getPalette(art.paletteType, art.customPaletteName);
            this.figures.set(name, file && outline && palette && {
                // The canvas of a building is drawn around the back corner of its tile.
                outline, centerX: Math.floor(file.width / 2), centerY: Math.floor(file.height / 2) + (thing.isBuilding?.() ? HALF_TILE : 0),
                ...readDetails(kind, file, (index) => palette.getColorAsHex(index)),
            });
        }
        return this.figures.get(name);
    }
}
function readDetails(kind: LandmarkKind, file: PictureFile, getColor: (index: number) => number): Pick<Figure, "leaf" | "bulbs"> {
    return {
        leaf: kind === LandmarkKind.Tree ? judgeCrown(file, getColor).leaf : undefined,
        bulbs: kind === LandmarkKind.Lamp ? findBulbs(file.getImage(0), getColor) : [],
    };
}
/** @returns `undefined` for everything that is no landmark. Some of them are buildings for the match. */
export function getLandmarkKind(name: string): LandmarkKind | undefined {
    return KINDS.find(([pattern]) => pattern.test(name))?.[1];
}
/** Where a pixel of the picture is, as if it were painted on a board that faces the viewer. */
export function placeOnFigure({ x, y, z }: Landmark, { centerX, centerY }: Figure, column: number, row: number, target: Point): Point {
    const side = ((column - centerX) * PIXEL_STEP) / 2;
    target.x = x + side;
    target.y = y + (centerY - row) * PIXEL_RISE;
    target.z = z - side;
    return target;
}
/** Somewhere in the crown of a tree, on the side towards the viewer. False where there is a gap. */
export function placeInCrown({ x, y, z }: Landmark, { outline, centerX, centerY }: Figure, random: VfxRandom, target: Point): boolean {
    const column = random.int(outline.left, outline.right);
    if (!outline.has(column)) {
        return false;
    }
    const top = outline.topAt(column);
    const row = top + random.next() * (outline.bottomAt(column) - top) * CROWN;
    const side = column - centerX;
    const radius = Math.max(centerX - outline.left, outline.right - centerX);
    const front = random.range(0, 0.9) * Math.sqrt(Math.max(0, radius * radius - side * side));
    target.x = x + ((front + side) * PIXEL_STEP) / 2;
    target.z = z + ((front - side) * PIXEL_STEP) / 2;
    target.y = y + Math.max(4, centerY - row + front / 2) * PIXEL_RISE;
    return true;
}
