import { Vector3 } from "three";
import { EventType } from "@/game/event/EventType";
import { SuperWeaponType } from "@/game/type/SuperWeaponType";
import type { LampSink } from "../core/LampLight";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { Device } from "./Device";
import { ironHum } from "./ironHum";
import { TILE, type IronContext } from "./IronContext";
import { IronStage } from "./IronStage";
import { halfOf } from "./middleOf";
import { Orbits } from "./Orbits";
import { Ricochets } from "./Ricochets";
import { SHEDDING, Shells, type Guard } from "./Shells";
import { petrified } from "./petrified";
import { pickPlace } from "./skinPlaces";
import { Statues } from "./Statues";
import { SLAM_SECONDS, Strike } from "./Strike";
/** The iron begins to close a moment before all of it is there. */
const CLOSING_BEGINS = SLAM_SECONDS - 0.06;
/** Seconds between two looks at which buildings there are. */
const LOOK_SECONDS = 0.5;
/** Plates that a large tank loses, by quality level from Auto to Ultra. */
const PLATES = [0, 0, 12, 26, 44, 70];
/** Ticks after the shot in which the match kills everybody who stands there. */
const KILLING = 3;
const place = new Vector3();
const out = new Vector3();
/**
 * The iron curtain in the 3D view, all of it one force: the coils of the building gather it, a magnetic field tears iron out
 * of the ground and slams it onto everything in its reach, and lets go of it at the end. The classic view keeps the threads
 * and rings of `energy/ironCurtain.ts`.
 */
export class IronModule implements VfxModule {
    readonly name = "iron";
    readonly comesLate = true;
    private ctx!: IronContext;
    private stage!: IronStage;
    private world?: VfxWorld;
    private shells?: Shells;
    private orbits?: Orbits;
    private statues?: Statues;
    /** Where and when it struck last. */
    private last = { rx: 0, ry: 0, tick: -Infinity };
    private strikes: Strike[] = [];
    private readonly devices = new Map<object, Device>();
    private clock = 0;
    /** Is there anybody who can use the curtain? */
    private isWanted = false;
    init(ctx: VfxContext): void {
        this.ctx = ctx as IronContext;
        this.stage = new IronStage(ctx);
        this.ctx.lamps.add({ light: (lamps: LampSink) => this.light(lamps) } as never);
    }
    connect(world: VfxWorld): void {
        this.world = world;
        const shells = this.shells = new Shells(this.ctx, world);
        this.orbits = new Orbits(this.ctx, shells);
        this.statues = new Statues(this.ctx, world, () => this.stage.plates);
        shells.onShed = (guard) => this.shed(guard);
        new Ricochets(shells);
        // Whoever has such a building will use it: the shaders are built long before that.
        const objects = world.game.getWorld(), look = world.guard((thing: any) => {
            // The weapon itself comes a moment after the building.
            this.isWanted ||= isDevice(thing) || /IronCurtain/i.test(thing.rules?.superWeapon ?? "");
        });
        objects.getAllObjects().forEach(look);
        objects.onObjectSpawned.subscribe(look);
        world.onDispose(() => objects.onObjectSpawned.unsubscribe(look));
        world.on(EventType.SuperWeaponActivate, ({ target: type, atTile }: { target: SuperWeaponType; atTile: any }) => {
            if (type === SuperWeaponType.IronCurtain && atTile) {
                this.last = { rx: atTile.rx, ry: atTile.ry, tick: world.game.currentTick };
                this.strike(atTile);
            }
        });
        // This module comes before the one that shows how people die.
        world.on(EventType.ObjectDestroy, ({ target, attackerInfo }: { target: any; attackerInfo?: any }) => this.freeze(target, attackerInfo));
    }
    update(frame: VfxFrame): void {
        const { stage, shells, orbits, strikes, devices } = this, { dt } = frame;
        ironHum.begin();
        const isShown = stage.follow();
        shells?.update(frame);
        this.statues?.update(dt);
        if (!isShown) {
            strikes.length = 0;
            return;
        }
        if (this.isWanted) {
            stage.prepare();
        }
        this.clock -= frame.realDt;
        if (this.clock <= 0) {
            this.clock = LOOK_SECONDS;
            this.findDevices();
        }
        // The first ones in the picture get the fields that there are.
        let taken = 0;
        for (const [thing, device] of devices) {
            if (device.isSpawned) {
                taken += device.update(dt, stage.getCoils(taken)) ? 1 : 0;
            }
            else {
                device.dispose();
                devices.delete(thing);
            }
        }
        for (let i = strikes.length - 1; i >= 0; i--) {
            strikes[i].update(dt);
            if (strikes[i].isOver) {
                strikes.splice(i, 1);
            }
        }
        if (stage.orbit) {
            orbits?.update(stage.orbit);
        }
        stage.plates?.update(dt);
    }
    rehearse(): void {
        if (this.stage.follow()) {
            this.stage.prepare();
        }
    }
    onQualityChange(): void {
        this.stage.applyQuality();
    }
    dispose(): void {
        this.shells?.dispose();
        this.statues?.clear();
        this.devices.forEach((device) => device.dispose());
        this.devices.clear();
        this.stage.dispose();
        ironHum.begin();
    }
    private light(lamps: LampSink): void {
        this.shells?.light(lamps);
        for (const strike of this.strikes) {
            strike.light(lamps);
        }
        for (const device of this.devices.values()) {
            device.light(lamps);
        }
    }
    private findDevices(): void {
        const { devices, world, ctx } = this;
        for (const building of world?.scan.buildings ?? []) {
            if (!devices.has(building) && building.isSpawned && isDevice(building)) {
                devices.set(building, new Device(ctx, world!, building));
                this.isWanted = true;
            }
        }
    }
    private strike(tile: any): void {
        const { ctx, world, stage, strikes, shells } = this, { map } = world!.game;
        const guards: Guard[] = [];
        const x = (tile.rx + 0.5) * TILE, z = (tile.ry + 0.5) * TILE;
        let height = -Infinity;
        for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
                const near = map.tiles.getByMapCoords(tile.rx + dx, tile.ry + dy);
                for (const thing of near ? map.getGroundObjectsOnTile(near) : []) {
                    if (thing.isTechno() && !thing.isDestroyed && !thing.rules.organic) {
                        const guard = shells!.cover(thing, CLOSING_BEGINS);
                        height = Math.max(height, thing.position.worldPosition.y);
                        if (!guards.includes(guard)) {
                            guards.push(guard);
                        }
                    }
                }
            }
        }
        if (!viewFrame.isSolid || !world!.isRevealed(x, z)) {
            return;
        }
        stage.follow();
        const y = ctx.ground.floorY(x, z, Math.max(height, ctx.ground.groundY(x, z)));
        if (!ctx.view.contains(x, y, z, 700)) {
            return;
        }
        if (strikes.length > 1) {
            strikes.shift()!.stop();
        }
        strikes.push(new Strike(ctx, x, y, z, guards, stage.takeStrike()));
    }
    /** Whoever is made of flesh and dies in the field turns into iron. */
    private freeze(target: any, attacker: any): void {
        const { last, world, statues, strikes } = this, { tile } = target, isSwimming = target.isVehicle?.() && target.rules?.organic;
        if (!(target.isInfantry?.() || isSwimming) || attacker?.weapon || attacker?.obj || !tile || world!.game.currentTick - last.tick > KILLING ||
            Math.max(Math.abs(tile.rx - last.rx), Math.abs(tile.ry - last.ry)) > 1) {
            return;
        }
        const drawn = world!.renderableManager?.getRenderableByGameObject(target) as { isDeathTaken?: boolean } | undefined;
        const figure = drawn && statues!.freeze(target, (last.rx + 0.5) * TILE, (last.ry + 0.5) * TILE);
        if (figure) {
            drawn!.isDeathTaken = true;
            petrified.add(target);
            strikes[strikes.length - 1]?.bodies.push(figure);
        }
    }
    /** The iron cracks and falls off. */
    private shed({ figure, shell, isInView, thing }: Guard): void {
        const { stage: { plates }, ctx } = this, { random } = ctx;
        if (figure && isInView) {
            const { x, y, z } = figure.place;
            ctx.signals.iron.emit({ x, y, z, kind: "crack", strength: 1 });
        }
        if (!plates || !figure || !shell || !isInView) {
            return;
        }
        const { side } = halfOf(figure), count = Math.min(180, Math.round(PLATES[ctx.quality.tier] * (0.35 + side / 210)));
        for (let i = 0; i < count; i++) {
            if (!pickPlace(figure, random, place, out)) {
                return;
            }
            const speed = random.range(50, 210), size = shell.plate * (0.2 + 0.46 * random.next() ** 1.6);
            plates.drop(ctx, place.x + out.x * 4, place.y + out.y * 4, place.z + out.z * 4, out.x * speed + random.spread(40), Math.max(0, out.y) * 150 + random.range(20, 160), out.z * speed + random.spread(40),
                size, (i + random.next()) / count * SHEDDING, random.range(2.2, 4.8), random.next());
        }
        ctx.signals.clatter.emit({ ...thing.position.worldPosition, speed: 300, material: "metal", surface: ctx.ground.surfaceAt(figure.place.x, figure.place.z, figure.place.y) });
    }
}
function isDevice(thing: any): boolean {
    return !!thing.isBuilding?.() && thing.superWeaponTrait?.getSuperWeapon(thing)?.rules.type === SuperWeaponType.IronCurtain;
}
