import * as THREE from "three";
import { EventType } from "@/game/event/EventType";
import type { BodyType } from "../../core/BodyPool";
import type { LoosePiece, PieceLook, PieceModel } from "../../core/pieces/LoosePiece";
import type { VfxWorld } from "../../core/VfxContext";
import { HULL_PIECES, type DebrisTypes } from "../pieces/DebrisTypes";
import type { WreckTools } from "../WreckTools";
import type { Point } from "./matchTypes";
/** A piece that the match throws, only read. */
interface FlyingObject {
    readonly name: string;
    readonly isSpawned?: boolean;
    readonly isDestroyed?: boolean;
    readonly position: { readonly worldPosition: Readonly<Point> };
    isDebris(): boolean;
}
/** What shows it in the scene. */
interface DrawnObject {
    /** Missing until it is in the scene. */
    readonly poseObj?: THREE.Object3D;
    getPosition(): Readonly<Point>;
    setReplaced(isReplaced: boolean): void;
}
interface Flight {
    readonly kind: DebrisKind;
    readonly place: THREE.Vector3;
    /** World units per second. */
    readonly speed: THREE.Vector3;
    isSeen: boolean;
    /** What was on the thing that it comes from. */
    worn?: Pick<PieceLook, "mud" | "cover">;
    piece?: LoosePiece;
}
interface DebrisKind {
    models: readonly PieceModel[];
    /** How it sounds and rolls. */
    getType(debris: DebrisTypes): BodyType;
}
const sooty = (soot: number, ...models: string[]): PieceModel[] => models.map((model) => ({ model, soot, rust: 0.7 }));
const LADDER: DebrisKind = { models: ["PC_LADDER"], getType: ({ metal }) => metal[1] };
const SHEET: DebrisKind = { models: sooty(0.4, "PC_SHEET", "DPLATE", "PC_SHEET_RIBBED"), getType: ({ metal }) => metal[0] };
const ENGINE: DebrisKind = { models: sooty(0.35, "DENGINE"), getType: ({ metal }) => metal[2] };
const TYRE: DebrisKind = { models: ["TIRE"], getType: ({ fallenWheel }) => fallenWheel };
const STONE: DebrisKind = { models: ["PC_STONE"], getType: ({ brick }) => brick };
/** Pieces of metal have numbers in the rules: these are the things on their pictures, from 1 on. */
const NUMBERED: readonly DebrisKind[] = [
    { models: sooty(0.3, "PC_TRUSS", "PC_DUCT"), getType: ({ metal }) => metal[1] }, { models: sooty(0.3, "PC_GIRDER", "PC_GIRDER_BENT"), getType: ({ beam }) => beam },
    { models: ["PC_PIPE_BENT", "PC_PIPE"], getType: ({ metal }) => metal[1] }, SHEET, { models: ["PC_GEAR"], getType: ({ metal }) => metal[2] }, LADDER, TYRE, ENGINE,
    { models: sooty(0.4, "PC_DRUM_STEEL"), getType: ({ metal }) => metal[2] }, { models: ["PC_WINDOW"], getType: ({ metal }) => metal[1] },
];
/** Those of wooden houses and farms. */
const HOMELY: readonly DebrisKind[] = [LADDER, SHEET, ENGINE];
const NAMED: Record<string, DebrisKind> = {
    TIRE: TYRE, GASTANK: { models: sooty(0.5, "GASTANK"), getType: ({ metal }) => metal[2] }, PEBBLE: STONE,
    METEOR01: { ...STONE, models: [{ model: "PC_STONE", size: 2.2, soot: 0.8 }] }, METEOR02: { ...STONE, models: [{ model: "PC_STONE", size: 1.6, soot: 0.8 }] },
};
const PLATE: DebrisKind = { models: HULL_PIECES, getType: ({ metal }) => metal[0] };
/** Pictures whose names end like this are half as large as the others. */
const SMALL = /SM$/;
const SMALL_SIZE = 0.55;
export function describeDebris(name: string): DebrisKind {
    const [, homely, number] = /^DBRI?S?(-WM)?(\d+)/.exec(name) ?? [];
    const kind = NAMED[name] ?? (homely ? HOMELY : NUMBERED)[Number(number) - 1] ?? (homely ? SHEET : PLATE);
    return SMALL.test(name) ? { ...kind, models: kind.models.map((model) => (typeof model === "string" ? { model, size: SMALL_SIZE } : { ...model, size: SMALL_SIZE })) } : kind;
}
/** They turn as if they had been thrown with this speed, in world units per second. */
const TOSS = 420;
/** How much of the speed of the last frame counts: the match moves its pieces in steps. */
const NEWEST = 0.4;
/**
 * The match throws pieces of its own when something breaks and takes them away as soon as they touch the ground.
 * In the 3D view they are models: they fly the way the match has them, and then they hop on, roll and stay.
 */
export class MatchDebris {
    private readonly flights = new Map<FlyingObject, Flight>();
    private readonly now = new THREE.Vector3();
    constructor(private readonly world: VfxWorld, private readonly tools: WreckTools) {
        const spawned = world.game.getWorld().onObjectSpawned;
        const add = world.guard((object: FlyingObject) => this.add(object));
        spawned.subscribe(add);
        world.on(EventType.ObjectDestroy, ({ target }: { target: Pick<FlyingObject, "position"> }) => this.dress(target));
        world.onDispose(() => {
            spawned.unsubscribe(add);
            this.clear();
        });
    }
    get count(): number {
        return this.flights.size;
    }
    update(dt: number): void {
        for (const [object, flight] of this.flights) {
            if (object.isSpawned) {
                this.follow(object, flight, dt);
            }
            else {
                this.flights.delete(object);
                this.release(object, flight);
            }
        }
    }
    clear(): void {
        this.flights.forEach(({ piece }, object) => {
            piece?.remove();
            this.find(object)?.setReplaced(false);
        });
        this.flights.clear();
    }
    private add(object: FlyingObject): void {
        const { x, z } = object.position.worldPosition;
        if (object.isDebris?.() && this.world.isRevealed(x, z)) {
            this.flights.set(object, { kind: describeDebris(object.name.toUpperCase()), place: new THREE.Vector3(), speed: new THREE.Vector3(), isSeen: false });
        }
    }
    /** The pieces of a thing come right before the match says that it is gone. Its snow, water, dust and mud are still on them. */
    private dress(target: Pick<FlyingObject, "position">): void {
        const figure = this.flights.size ? this.tools.ctx.models.find(target) : undefined;
        if (figure) {
            const { x, z } = target.position.worldPosition, { snow, ice, wet, dust, mud } = figure;
            for (const [{ position: { worldPosition } }, flight] of this.flights) {
                if (!flight.isSeen && Math.abs(worldPosition.x - x) + Math.abs(worldPosition.z - z) < 1) {
                    flight.worn = { mud, cover: { snow, ice, wet, dust } };
                }
            }
        }
    }
    private follow(object: FlyingObject, flight: Flight, dt: number): void {
        const { ctx: { models, pieces, random } } = this.tools, { kind, place, speed } = flight;
        const drawn = this.find(object);
        if (!drawn?.poseObj) {
            return;
        }
        const { x, y, z } = drawn.getPosition();
        this.now.set(x, y, z);
        if (flight.isSeen && dt > 0) {
            // Nothing is known before its first step.
            const share = speed.lengthSq() ? NEWEST : 1;
            speed.multiplyScalar(1 - share).addScaledVector(place.subVectors(this.now, place), share / dt);
        }
        place.copy(this.now);
        flight.isSeen = true;
        if (!models.isShown) {
            flight.piece?.remove();
            flight.piece = undefined;
        }
        else if (!flight.piece) {
            flight.piece = pieces.pick(kind.models);
            flight.piece?.toss(random, TOSS);
            if (flight.worn) {
                flight.piece?.wear(flight.worn.cover, flight.worn.mud ?? 0);
            }
        }
        const { piece } = flight;
        if (piece) {
            piece.tumbler.fall(dt);
            piece.show(x, y, z);
        }
        drawn.setReplaced(!!piece);
    }
    /** The match has no more use for it. */
    private release(object: FlyingObject, { kind, piece, place: { x, y, z }, speed }: Flight): void {
        const { ctx: { bodies, models }, debris } = this.tools;
        if (!piece) {
            return;
        }
        // It flew off the map or into the dark, or the view has changed in this moment.
        if (!object.isDestroyed || !models.isShown || !this.world.isRevealed(x, z)) {
            piece.remove();
            return;
        }
        bodies.spawn(kind.getType(debris), x, y, z, speed.x, speed.y, speed.z, undefined, undefined, piece);
    }
    private find(object: FlyingObject): DrawnObject | undefined {
        return this.world.renderableManager?.getRenderableByGameObject(object);
    }
}
