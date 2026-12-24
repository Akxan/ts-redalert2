import { EventType } from "@/game/event/EventType";
import { DeathType } from "@/game/gameobject/common/DeathType";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
import { SuperWeaponType } from "@/game/type/SuperWeaponType";
import { findNeighbours } from "../beams/Bolt";
import { getDrawnPlace, getWorldPlace, toDrawnGround, toDrawnMuzzle, toWorldPlace } from "../core/drawnPlace";
import type { VfxWorld } from "../core/VfxContext";
import { ELECTRIC, GOLD, TOXIC } from "./beamColors";
import type { Anchor } from "./electricity";
import type { EnergyModule } from "./EnergyModule";
import type { Point } from "./ScreenLine";
import type { Shot } from "./shots";
import { getSurfaceY } from "./surface";
import {
    EnergyKind, findBoltPalette, getBeamEnds, getBoltColor, getElectricPower, getEnergyKind, getLaserColor, getLaserPower, getObjectShape,
    type BoltPalette,
} from "./weaponEnergy";
const TILE = 256;
const TICKS_PER_SECOND = 15;
const RAD_LEVEL_FULL = 500;
/** Turns what happens in a match into effects. It only looks at the objects of the match. */
export class MatchEvents {
    /** Mirage tanks that look like a tree. The match reports the change again and again while they drive. */
    private disguised = new WeakSet<object>();
    private boltPalette?: BoltPalette;
    constructor(private world: VfxWorld, private energy: EnergyModule) {
        const { game } = world;
        this.boltPalette = findBoltPalette(world.palettes);
        const objects = game.getWorld();
        const handleSpawn = world.guard((object: any) => this.handleSpawn(object));
        objects.onObjectSpawned.subscribe(handleSpawn);
        world.onDispose(() => objects.onObjectSpawned.unsubscribe(handleSpawn));
        const radiation = game.mapRadiationTrait;
        if (radiation) {
            const handleRadiation = world.guard((tiles: Iterable<any>) => this.handleRadiation(tiles));
            radiation.onChange.subscribe(handleRadiation);
            world.onDispose(() => radiation.onChange.unsubscribe(handleRadiation));
        }
        world.on(EventType.SuperWeaponActivate, (event) => this.handleSuperWeapon(event));
        world.on(EventType.LightningStormManifest, ({ target }) => {
            const { lightningStorm, flightLevel } = game.rules.general;
            const center = this.getTileCenter(target);
            this.energy.superWeapons.openStorm(center, center.y + flightLevel, lightningStorm.duration + TICKS_PER_SECOND);
        });
        world.on(EventType.WarheadDetonate, ({ position, isLightningStrike }) => {
            if (isLightningStrike && world.isRevealed(position.x, position.z)) {
                this.energy.superWeapons.strike(copy(position));
            }
        });
        world.on(EventType.ObjectTeleport, (event) => this.handleTeleport(event));
        world.on(EventType.ObjectDestroy, ({ target }) => this.handleDestroy(target));
        world.on(EventType.ObjectCloakChange, ({ target }) => this.handleCloak(target));
        world.on(EventType.ObjectDisguiseChange, ({ target }) => this.handleDisguise(target));
        world.on(EventType.InflictDamage, ({ target, attacker }) => this.handleDamage(target, attacker?.obj));
    }
    private handleSpawn(object: any): void {
        if (object.isProjectile?.()) {
            this.handleShot(object);
        }
        else if (object.isInfantry?.() && object.stance === StanceType.Paradrop && this.isSeen(object.position.worldPosition)) {
            this.energy.openParachute(copy(object.position.worldPosition));
        }
    }
    private handleShot(projectile: any): void {
        const { fromWeapon, fromObject, target } = projectile;
        const warhead = fromWeapon?.warhead?.rules;
        const start = projectile.position.worldPosition;
        if (warhead?.nukeMaker && fromObject && this.isSeen(start)) {
            const { imageName, useTheaterExtension } = projectile.art;
            const image = this.world.imageFinder.tryFind(imageName, useTheaterExtension);
            this.energy.superWeapons.launch(copy(fromObject.position.worldPosition), this.follow(projectile), image ? image.height / 2 : 0);
            return;
        }
        const kind = getEnergyKind(fromWeapon?.rules, warhead);
        if (kind === undefined || !target || !(this.isSeen(start) || this.isSeen(target.getWorldCoords()))) {
            return;
        }
        const { shots, stage: { ctx: { ground } } } = this.energy;
        const { obj } = target;
        const { isFeeding, ...ends } = getBeamEnds(projectile, this.world.game.rules.general?.prism?.type);
        if (fromObject) {
            toDrawnMuzzle(this.world, fromObject, ends.source);
        }
        else {
            toDrawnGround(this.world, ends.source);
        }
        if (isFeeding) {
            toDrawnMuzzle(this.world, obj, ends.target);
        }
        else if (obj?.isUnit?.()) {
            toWorldPlace(this.world, ground, obj, ends.target);
        }
        else if (!obj) {
            const { x, y, z } = ends.target;
            ends.target = { x, y: ground.shownY(x, z, y), z };
        }
        const { rules } = fromWeapon, { stage } = this.energy;
        const shot: Shot = {
            ...ends,
            hit: obj && {
                anchor: this.follow(obj), shape: getObjectShape(obj), isMetal: !obj.isInfantry?.() && !obj.rules?.organic,
                isFed: !!obj.overpoweredTrait && obj.owner === projectile.fromPlayer,
            },
        };
        switch (kind) {
            case EnergyKind.Electric:
                shots.electric({ ...shot, power: getElectricPower(projectile), seconds: stage.secondsOf(TICKS_PER_SECOND), others: this.findOthers(obj, shot.target, warhead) },
                    getBoltColor(rules, this.boltPalette));
                break;
            case EnergyKind.Laser:
                shots.laser({ ...shot, power: getLaserPower(projectile), seconds: stage.secondsOf(rules.laserDuration || TICKS_PER_SECOND), isPrism: !!rules.isHouseColor },
                    getLaserColor(rules, projectile.fromPlayer));
                break;
            case EnergyKind.Radiation:
                shots.radiation(shot);
                break;
            case EnergyKind.Chrono:
                shots.chrono(shot);
                break;
            case EnergyKind.Sonic:
                shots.sonic(copy(start), this.follow(projectile));
                break;
            case EnergyKind.Weld:
                shots.weld(copy(start));
        }
    }
    /** People and vehicles so near to the target that they are hit as well. */
    private findOthers(target: any, place: Point, warhead: any): Anchor[] {
        const { scan } = this.world, reach = (warhead?.cellSpread ?? 0) * TILE;
        return reach > 0 && this.energy.stage.beams.isOn ? findNeighbours([scan.infantry, scan.vehicles], target, place, Math.min(330, reach), 4, (object) => this.follow(object)) : [];
    }
    private handleSuperWeapon({ target: type, atTile, atTile2 }: any): void {
        const { superWeapons } = this.energy;
        if (type === SuperWeaponType.IronCurtain) {
            const center = this.getTileCenter(atTile);
            if (this.isSeen(center)) {
                superWeapons.ironCurtain(center);
            }
        }
        else if (type === SuperWeaponType.ChronoSphere) {
            const places = [atTile, atTile2].map((tile) => tile && this.getTileCenter(tile));
            const [from, to] = places.map((place) => place && this.isSeen(place) ? place : undefined);
            superWeapons.chronoshift(from, to, this.world.game.rules.general.chronoDelay);
        }
    }
    private handleTeleport({ target, isChronoshift, prevTile }: any): void {
        if (!isChronoshift || !target?.position || target.submergibleTrait?.isSubmerged()) {
            return;
        }
        const to = target.position.worldPosition;
        const previous = this.getTileCenter(prevTile);
        // It keeps its place within the tile.
        const from = { x: previous.x - TILE / 2 + (to.x % TILE), y: previous.y, z: previous.z - TILE / 2 + (to.z % TILE) };
        this.energy.superWeapons.jump(this.isSeen(from) ? from : undefined, this.isSeen(to) ? copy(to) : undefined,
            getObjectShape(target), this.follow(target));
    }
    private handleDestroy(target: any): void {
        if (target?.deathType === DeathType.Temporal && target.position && this.isSeen(target.position.worldPosition)) {
            this.energy.superWeapons.erase(getDrawnPlace(this.world, target), getObjectShape(target));
        }
    }
    private handleCloak(target: any): void {
        const place = getDrawnPlace(this.world, target);
        if (target.submergibleTrait || !this.isSeen(place)) {
            return;
        }
        const isHiding = target.cloakableTrait.isCloaked();
        // The light stays behind when something hides, it must not show where it goes.
        this.energy.shimmer(isHiding ? () => place : this.follow(target), getObjectShape(target), !isHiding, ELECTRIC);
    }
    private handleDisguise(target: any): void {
        // Spies would be given away.
        if (!target.isVehicle?.()) {
            return;
        }
        const isDisguised = !!target.disguiseTrait?.isDisguised();
        if (isDisguised === this.disguised.has(target)) {
            return;
        }
        if (isDisguised) {
            this.disguised.add(target);
        }
        else {
            this.disguised.delete(target);
        }
        const position = target.position.worldPosition;
        if (this.isSeen(position)) {
            this.energy.shimmer(this.follow(target), { width: 34, height: 34 }, !isDisguised, isDisguised ? TOXIC : GOLD);
        }
    }
    /** A terror drone inside a vehicle cuts through its metal. */
    private handleDamage(target: any, attacker: any): void {
        if (!attacker || attacker.rules?.organic || target?.parasiteableTrait?.getParasite?.() !== attacker) {
            return;
        }
        const place = getWorldPlace(this.world, this.energy.stage.ctx.ground, target, getObjectShape(target).height * 5);
        if (this.isSeen(place)) {
            this.energy.shots.cut(place);
        }
    }
    private handleRadiation(tiles: Iterable<any>): void {
        const { mapRadiationTrait, rules } = this.world.game;
        const full = rules.radiation?.radLevelMax || RAD_LEVEL_FULL;
        for (const tile of tiles) {
            this.energy.radiation.set(tile, (mapRadiationTrait.getRadLevel(tile) ?? 0) / full);
        }
    }
    /** Keeps up with an object of the match for as long as it exists. */
    private follow(object: any): Anchor {
        return () => object.isSpawned ? getDrawnPlace(this.world, object) : undefined;
    }
    private isSeen({ x, z }: Point): boolean {
        return this.world.isRevealed(x, z);
    }
    private getTileCenter({ rx, ry }: { rx: number; ry: number }): Point {
        const x = (rx + 0.5) * TILE;
        const z = (ry + 0.5) * TILE;
        return { x, y: getSurfaceY(this.energy.stage.ctx, x, z), z };
    }
}
function copy({ x, y, z }: Point): Point {
    return { x, y, z };
}
