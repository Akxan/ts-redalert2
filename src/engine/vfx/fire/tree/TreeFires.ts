import type { Figure } from "@/engine/view3d/model/Figure";
import { PACE } from "@/engine/view3d/things/proportions";
import type { VfxContext } from "../../core/VfxContext";
import { getLook, getPlace } from "../../wreck/match/describe";
import type { MatchObject } from "../../wreck/match/matchTypes";
import { BurningTree } from "./BurningTree";
import type { TreePicture, TreePictures } from "./TreePictures";
const TILE = 256;
/** Cells per row of the biggest map. */
const ROW = 1024;
/** Trees that have a state at the same time. The oldest stump is forgotten first. */
const MAX_TREES = 160;
/** Of a tree without a picture, in pixels. */
const USUAL_HEIGHT = 50;
/** Radians per second with which a burnt tree gives way and with which a shell pushes it over, meant as `PACE` says. */
const PUSH = { weak: [0.4, 0.8], hard: [0.9, 1.6], blasted: [4, 6.5] } as const;
/** Share of the fire that is over when an explosion of fire kills a tree at once, and when one of the strongest does it. */
const FLARE = 0.3;
const BLASTED = 0.62;
/** Seconds that its black wood lies there then: it was no fire that has gone through it. */
const LYING_SECONDS = [130, 190] as const;
/** Seconds until the fire of an explosion has run up the tree, and when a bolt has torn it apart: then it burns from the broken wood on. */
const FLARES = 0.6;
const CREEPS = 1.9;
/** Seconds until wood that a bolt has gone through is not hotter than the fire. */
const COOLS = 5;
/** A tree that fire has touched or that was felled, with what is needed to draw it. */
export interface TreeFigure {
    /** In the match. */
    readonly object: MatchObject;
    readonly tree: BurningTree;
    readonly picture?: TreePicture;
    /** 0 to 1, so that no two trees move alike. */
    readonly phase: number;
    /** Flames that have flared up already. */
    flared: number;
    /** Scorched rings around the foot. */
    rings: number;
    /** Another effect draws it. */
    readonly isElsewhere: boolean;
    /** The model that stood there when it began, and the view that it belongs to. */
    readonly standing?: Figure;
    readonly version: number;
    /** The half of a tree that lost its stump when a bolt tore it apart. It has only its model, no picture of its own. */
    readonly isTorn?: boolean;
    /** What the bolt has left in the broken wood, 1 to 0. */
    heat?: number;
}
/** What tells the drawing that something has happened. */
export interface TreeFireEvents {
    caughtFire(figure: TreeFigure): void;
    broke(figure: TreeFigure): void;
    landed(figure: TreeFigure): void;
}
/** How a tree dies. */
export interface TreeFall {
    /** Unit vector along the ground, the way it falls. */
    dirX: number;
    dirZ: number;
    /** Killed by fire. */
    isHot?: boolean;
    /** Another effect draws the fall. */
    isElsewhere?: boolean;
    /** Its model in the 3D view. */
    figure?: Figure;
    /** One of the strongest explosions has pressed it down. */
    isBlasted?: boolean;
}
/** All trees of a match that burn, fall or have left a stump. */
export class TreeFires {
    private figures = new Map<number, TreeFigure>();
    constructor(private ctx: VfxContext, private events: TreeFireEvents) { }
    get all(): Iterable<TreeFigure> {
        return this.figures.values();
    }
    get count(): number {
        return this.figures.size;
    }
    at(rx: number, ry: number): TreeFigure | undefined {
        return this.figures.get(rx + ry * ROW);
    }
    /** Nothing but a half of a tree that falls, the other one falls to the other side. @param standing Its model as it stood, with the place of the whole tree */
    tear(half: TreeFigure, standing: Figure): void {
        const { random } = this.ctx, { object, picture, version, tree: { rx, ry, x, y, z, height, fallX, fallZ, burnt } } = half, tree = new BurningTree(rx, ry, x, y, z, height);
        tree.burnt = burnt;
        [half.tree, tree].forEach((one) => one.flareUp(FLARE, CREEPS));
        tree.topple(-fallX, -fallZ, PACE * random.range(...PUSH.hard));
        half.heat = 1;
        // The whole tree has the number of its cell.
        this.figures.set(-1 - rx - ry * ROW, { object, tree, picture, phase: random.next(), flared: half.flared, rings: Infinity, isElsewhere: false, standing, version, isTorn: true, heat: 1 });
    }
    /** Tells how far a standing tree has burnt in the match. @param pictures Leave out if nobody looks */
    burn(object: MatchObject, share: number, pictures?: TreePictures): void {
        const known = this.find(object);
        const figure = known ?? this.add(object, false, pictures);
        figure.tree.burnTo(share);
        if (!known) {
            // Seen for the first time in the middle of a recording, it is as black as it should be.
            figure.tree.flareUp(share);
            this.events.caughtFire(figure);
        }
    }
    /** Rain or snow has put a standing tree out. */
    douse(object: MatchObject): void {
        this.find(object)?.tree.douse();
    }
    /** Nothing is left of it. */
    forget(object: MatchObject): void {
        const { x, z } = getPlace(object);
        this.figures.delete(Math.floor(x / TILE) + Math.floor(z / TILE) * ROW);
    }
    fell(object: MatchObject, { dirX, dirZ, isHot = false, isElsewhere = false, figure: standing, isBlasted = false }: TreeFall, pictures?: TreePictures): void {
        const { random } = this.ctx;
        const known = this.find(object);
        const figure = known ?? this.add(object, isElsewhere, pictures, standing);
        const [weakest, strongest] = isBlasted ? PUSH.blasted : figure.tree.burnt > 0.9 ? PUSH.weak : PUSH.hard;
        if (isHot) {
            // The light of the strongest ones chars the whole tree in one moment, no flames have to run up.
            figure.tree.flareUp(isBlasted ? BLASTED : FLARE, isBlasted ? 0 : FLARES);
        }
        if (isHot && !known) {
            this.events.caughtFire(figure);
        }
        figure.tree.topple(dirX, dirZ, PACE * random.range(weakest, strongest), isBlasted ? random.range(...LYING_SECONDS) : undefined);
        if (!figure.isElsewhere) {
            this.events.broke(figure);
        }
    }
    update(dt: number): void {
        for (const [key, figure] of this.figures) {
            figure.heat = figure.heat && Math.max(0, figure.heat - dt / COOLS);
            if (figure.tree.update(dt) && !figure.isElsewhere) {
                this.events.landed(figure);
            }
            if (figure.tree.isGone) {
                this.figures.delete(key);
            }
        }
    }
    /** What lies within a radius is gone, and stumps with it. */
    sweep(x: number, z: number, radius: number): void {
        for (const [key, { tree }] of this.figures) {
            if (tree.lean && Math.hypot(tree.x - x, tree.z - z) < radius) {
                this.figures.delete(key);
            }
        }
    }
    clear(): void {
        this.figures.clear();
    }
    private find(object: MatchObject): TreeFigure | undefined {
        const { x, z } = getPlace(object);
        return this.at(Math.floor(x / TILE), Math.floor(z / TILE));
    }
    private add(object: MatchObject, isElsewhere: boolean, pictures: TreePictures | undefined, standing?: Figure): TreeFigure {
        const { models, random } = this.ctx;
        if (this.figures.size >= MAX_TREES) {
            this.forgetOldest();
        }
        const look = getLook(object);
        const picture = isElsewhere ? undefined : look && pictures?.get(look);
        const { x, y, z } = getPlace(object);
        const rx = Math.floor(x / TILE);
        const ry = Math.floor(z / TILE);
        const figure: TreeFigure = {
            object, tree: new BurningTree(rx, ry, x, y, z, picture?.height ?? USUAL_HEIGHT),
            picture, phase: random.next(), flared: 0, rings: 0, isElsewhere, standing: standing ?? models.find(object), version: models.version,
        };
        this.figures.set(rx + ry * ROW, figure);
        return figure;
    }
    private forgetOldest(): void {
        let oldest = this.figures.keys().next().value!;
        for (const [key, { tree }] of this.figures) {
            if (tree.isStump) {
                oldest = key;
                break;
            }
        }
        this.figures.delete(oldest);
    }
}
