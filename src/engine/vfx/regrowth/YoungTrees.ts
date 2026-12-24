import * as THREE from "three";
import { EventType } from "@/game/event/EventType";
import type { Figure } from "@/engine/view3d/model/Figure";
import { TREE_SCALE } from "@/engine/view3d/things/proportions";
import type { OccupationChange } from "../core/GroundModel";
import type { VfxContext, VfxWorld } from "../core/VfxContext";
import type { Blast } from "../core/VfxSignals";
import { SAPLING_GROWN, SAPLING_NEEDS, SAPLING_PEACE, SAPLING_REST, SAPLING_SECONDS, SNOWED_IN } from "../terrain/turf/turfRules";
const TILE = 256;
const TREE = /^TREE/i;
/** World units from the stump to what comes up beside it. */
const BESIDE = [24, 44] as const;
/** Every other tree that comes up at a stump is that much smaller, and stands further away. */
const YOUNGER = 0.55;
const FURTHER = 2.1;
/** Share of its final size that a shoot has as soon as one sees it. */
const SHOOT = 0.1;
/** Seconds between two looks at one that is seen, at one that is not, and while a vehicle is on its tile. */
const SEEN = 0.35;
const UNSEEN = 3;
const HURRIED = 0.12;
/** A vehicle whose middle is closer than this runs it over. */
const CRUSHED = 118;
/** An explosion of power 0 and every step more tear it out from so far away. */
const TORN = 70;
const TORN_BY_POWER = 170;
/** Seconds until it lies, until it is gone, and how flat it lies. */
const FALLING = 0.45;
const LYING = 34;
const FADING = 7;
const FLAT = 1.42;
/** Water deeper than this is the pond of a crater, where only rushes grow. They count as turf. */
const POND = 5;
const axis = new THREE.Vector3();
const lean = new THREE.Quaternion();
/** The objects of the match that matter here. */
interface Thing {
    isTerrain(): boolean;
    isVehicle(): boolean;
    name: string;
    art: { imageName: string };
    position: { worldPosition: { x: number; z: number } };
}
interface Shoot {
    readonly x: number;
    readonly z: number;
    /** Of the tree that has stood there. */
    readonly model: string;
    readonly size: number;
    readonly angle: number;
    /** Compared with others, also shifts its swaying in the wind. */
    readonly speed: number;
    /** Seconds without a fight close by, and how far it has grown since, 0 to 1. */
    rest: number;
    grown: number;
    seenAt: number;
    dueAt: number;
    /** Something has thrown it over: seconds since then, and the direction. */
    fallen: number;
    fallX: number;
    fallZ: number;
    /** @see ModelPlaces.version */
    version: number;
    figure?: Figure;
}
/**
 * Where trees have fallen or burnt down young ones come up beside the stump, far away from all fights, and at last they are as
 * tall as two men. They are only a picture: the match knows nothing of them, and whoever drives there breaks them.
 */
export class YoungTrees {
    private most = 0;
    private perStump = 1;
    private readonly shoots = new Set<Shoot>();
    private time = 0;
    private world?: VfxWorld;
    constructor(private readonly ctx: VfxContext) {
        ctx.signals.blast.on((blast) => this.feel(blast));
        ctx.zeros.onClear.on(({ x, z, radius }) => this.sweep(x, z, radius));
        ctx.source.map.tileOccupation.onChange.subscribe(this.handleOccupation);
    }
    get count(): number {
        return this.shoots.size;
    }
    /** @param most How many there are at most @param perStump And at one stump */
    limit(most: number, perStump: number): void {
        this.most = most;
        this.perStump = perStump;
        [...this.shoots].slice(most).forEach((shoot) => this.remove(shoot));
    }
    connect(world: VfxWorld): void {
        this.world = world;
        world.on(EventType.ObjectDestroy, ({ target }: { target: Thing }) => {
            if (target.isTerrain?.() && TREE.test(target.name ?? "")) {
                this.plant(target);
            }
        });
    }
    update(dt: number): void {
        this.time += dt;
        const { time } = this, { models } = this.ctx;
        for (const shoot of this.shoots) {
            if (shoot.figure && shoot.version !== models.version) {
                shoot.figure = undefined;
            }
            if (time >= shoot.dueAt) {
                this.look(shoot, time - shoot.seenAt);
            }
            if (shoot.fallen >= 0 && !this.fall(shoot, dt)) {
                continue;
            }
            const { figure } = shoot;
            if (figure?.isInView && figure.model.def.anims && dt > 0) {
                figure.pose.reset();
                figure.pose.animate({ time: time + shoot.speed * 90, way: 0 });
                figure.pose.compute();
            }
        }
    }
    dispose(): void {
        this.ctx.source.map.tileOccupation.onChange.unsubscribe(this.handleOccupation);
        this.shoots.forEach((shoot) => this.hide(shoot));
        this.shoots.clear();
    }
    private plant({ art, position: { worldPosition: { x, z } } }: Thing): void {
        const { random } = this.ctx;
        let turn = random.next() * Math.PI * 2;
        for (let i = 0; i < this.perStump && this.shoots.size < this.most; i++) {
            const far = random.range(...BESIDE) * (i ? FURTHER : 1);
            this.shoots.add({
                x: x + Math.cos(turn) * far, z: z + Math.sin(turn) * far, model: art.imageName.toUpperCase(),
                size: random.range(0.85, 1.15) * (i ? YOUNGER : 1), angle: random.next() * Math.PI * 2, speed: random.range(0.8, 1.25) * (i ? 0.85 : 1),
                rest: 0, grown: 0, seenAt: this.time, dueAt: this.time + UNSEEN, fallen: -1, fallX: 0, fallZ: 0, version: -1,
            });
            turn += random.range(1.8, 3.4);
        }
    }
    /** What has happened at its place since the last look. */
    private look(shoot: Shoot, dt: number): void {
        const { ctx: { ground, terrain, weather, view, random }, time } = this, { x, z } = shoot, y = ground.groundY(x, z);
        const isSeen = view.contains(x, y, z, TILE);
        shoot.seenAt = time;
        shoot.dueAt = time + (isSeen ? SEEN : UNSEEN) * random.range(0.8, 1.2);
        if (ground.hasRoof(x, z)) {
            this.remove(shoot);
            return;
        }
        if (shoot.fallen >= 0) {
            return;
        }
        const wheels = this.findVehicle(x, z);
        if (wheels) {
            shoot.dueAt = time + HURRIED;
            if (Math.hypot(x - wheels.x, z - wheels.z) < CRUSHED) {
                this.topple(shoot, x - wheels.x, z - wheels.z);
                return;
            }
        }
        const turf = terrain.turfAt(x, z);
        if (shoot.grown > 0 && turf < SAPLING_NEEDS / 2) {
            // Whatever has killed the grass around it, a fire, poison or a shell, has killed it too.
            this.topple(shoot, random.spread(1), random.spread(1));
            return;
        }
        shoot.rest += dt;
        if (shoot.rest > SAPLING_REST && turf > SAPLING_NEEDS && weather.snow < SNOWED_IN && !ground.isSnowy && terrain.waterAt(x, z) < POND) {
            shoot.grown = Math.min(1, shoot.grown + (dt * shoot.speed) / SAPLING_SECONDS);
        }
        if (shoot.grown > 0) {
            this.show(shoot, y);
        }
    }
    private show(shoot: Shoot, y: number): void {
        const { models } = this.ctx, { x, z, grown } = shoot;
        if (!shoot.figure) {
            const figure = shoot.figure = models.make(shoot.model);
            if (!figure) {
                return;
            }
            shoot.version = models.version;
            figure.face(shoot.angle);
        }
        // Fast in its youth, then slower and slower.
        const tall = SHOOT + (1 - SHOOT) * grown * (2 - grown);
        shoot.figure.place.set(x, y, z);
        shoot.figure.scale = TREE_SCALE * SAPLING_GROWN * shoot.size * tall;
        shoot.figure.isVisible = this.world?.isRevealed(x, z) ?? true;
    }
    private feel({ x, z, power }: Blast): void {
        for (const shoot of this.shoots) {
            const dx = shoot.x - x, dz = shoot.z - z, away = Math.hypot(dx, dz);
            if (away > SAPLING_PEACE * (0.5 + 0.5 * power)) {
                continue;
            }
            if (shoot.grown > 0 && shoot.fallen < 0 && away < TORN + TORN_BY_POWER * power) {
                this.topple(shoot, dx, dz);
            }
            shoot.rest = 0;
        }
    }
    /** In the hole of one of the strongest explosions not even the stumps are left. */
    private sweep(x: number, z: number, radius: number): void {
        for (const shoot of this.shoots) {
            if (Math.hypot(shoot.x - x, shoot.z - z) < radius) {
                this.remove(shoot);
            }
        }
    }
    /** @returns Where the vehicle is that drives on the tile of a place */
    private findVehicle(x: number, z: number): { x: number; z: number } | undefined {
        const map = this.world?.game.map, tile = map?.tiles.getByMapCoords(Math.floor(x / TILE), Math.floor(z / TILE));
        const things: Thing[] = tile ? map.tileOccupation.getObjectsOnTile(tile) : [];
        return things.find((thing) => thing.isVehicle?.())?.position.worldPosition;
    }
    /** Whoever comes onto the tile of a young tree is watched. */
    private handleOccupation = ({ type, tiles }: OccupationChange): void => {
        if (type !== "added" || !this.shoots.size) {
            return;
        }
        for (const shoot of this.shoots) {
            const rx = Math.floor(shoot.x / TILE), ry = Math.floor(shoot.z / TILE);
            if (tiles.some((tile) => tile.rx === rx && tile.ry === ry)) {
                shoot.dueAt = this.time;
            }
        }
    };
    /** It breaks and falls over, away from what has hit it. Another one comes up later. */
    private topple(shoot: Shoot, dx: number, dz: number): void {
        const way = Math.hypot(dx, dz) || 1;
        shoot.rest = 0;
        if (!shoot.figure) {
            shoot.grown = 0;
            return;
        }
        shoot.fallen = 0;
        shoot.fallX = dx / way;
        shoot.fallZ = dz / way;
    }
    /** @returns Whether it is still there */
    private fall(shoot: Shoot, dt: number): boolean {
        const { figure } = shoot;
        shoot.fallen += dt;
        if (!figure || shoot.fallen > LYING + FADING) {
            this.hide(shoot);
            shoot.fallen = -1;
            shoot.grown = 0;
            return false;
        }
        const share = Math.min(1, shoot.fallen / FALLING);
        figure.face(shoot.angle);
        figure.turn.premultiply(lean.setFromAxisAngle(axis.set(shoot.fallZ, 0, -shoot.fallX), FLAT * share * share));
        figure.opacity = Math.min(1, (LYING + FADING - shoot.fallen) / FADING);
        return true;
    }
    private hide(shoot: Shoot): void {
        if (shoot.figure) {
            this.ctx.models.remove(shoot.figure, shoot.version);
            shoot.figure = undefined;
        }
    }
    private remove(shoot: Shoot): void {
        this.hide(shoot);
        this.shoots.delete(shoot);
    }
}
