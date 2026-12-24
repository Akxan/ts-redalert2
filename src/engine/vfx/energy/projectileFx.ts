import type * as THREE from "three";
import { LaserFx } from "@/engine/renderable/fx/LaserFx";
import { LineTrailFx } from "@/engine/renderable/fx/LineTrailFx";
import { RadBeamFx } from "@/engine/renderable/fx/RadBeamFx";
import { SparkFx } from "@/engine/renderable/fx/SparkFx";
import { TeslaFx } from "@/engine/renderable/fx/TeslaFx";
import { GameSpeed } from "@/game/GameSpeed";
import { toDrawn, toDrawnGround, toDrawnMuzzle, type DrawnWorld } from "../core/drawnPlace";
import { beamView } from "../beams/Beams";
import { viewFrame } from "../core/ViewFrame";
import { SonicFx } from "./SonicFx";
import type { StrokeFx } from "./StrokeFx";
import {
    EnergyKind, getBeamEnds, getBoltColor, getElectricPower, getEnergyKind, getLaserColor, getLaserPower, type BoltPalette,
} from "./weaponEnergy";
/** A match that stands still must not leave a beam on the screen forever. */
const MAX_SECONDS = 2;
const SPARK_SECONDS = 20 / GameSpeed.BASE_TICKS_PER_SECOND;
interface FxRules {
    general: { prism: { type: string } };
    audioVisual: { chronoBeamColor: readonly number[] };
    radiation: { radColor: readonly number[] };
}
/** Effect that stays with a projectile until it hits. */
export interface TravelFx extends StrokeFx {
    finish(): void;
}
/** The beam, bolt or sparks of a weapon. A beam connects the units as `world` shows them, or the ground in a crater. */
export function createWeaponFx(projectile: any, rules: FxRules, palette: BoltPalette, speed: number, world: DrawnWorld = {}): StrokeFx | undefined {
    const { fromWeapon, fromPlayer, fromObject } = projectile;
    const weapon = fromWeapon.rules;
    const kind = getEnergyKind(weapon, fromWeapon.warhead?.rules);
    if (kind === undefined || kind === EnergyKind.Sonic) {
        return undefined;
    }
    // `Shots` makes them of light in the air.
    if (beamView.isOn && (kind === EnergyKind.Laser || kind === EnergyKind.Electric || kind === EnergyKind.Chrono)) {
        return undefined;
    }
    const seconds = Math.min(MAX_SECONDS, 1 / speed);
    if (kind === EnergyKind.Weld) {
        const { x, y, z } = projectile.position.worldPosition;
        return new SparkFx({ x, y, z }, Math.min(MAX_SECONDS, SPARK_SECONDS / speed));
    }
    const { source, target, isFeeding } = getBeamEnds(projectile, rules.general.prism.type);
    const { obj } = projectile.target;
    if (fromObject) {
        toDrawnMuzzle(world, fromObject, source);
    }
    else {
        toDrawnGround(world, source);
    }
    if (isFeeding) {
        toDrawnMuzzle(world, obj, target);
    }
    else if (obj?.isUnit?.()) {
        toDrawn(world, obj, target);
    }
    else if (!obj) {
        toDrawnGround(world, target);
    }
    switch (kind) {
        case EnergyKind.Laser:
            return new LaserFx(source, target, getLaserColor(weapon, fromPlayer),
                Math.min(MAX_SECONDS, weapon.laserDuration / GameSpeed.BASE_TICKS_PER_SECOND / speed), getLaserPower(projectile));
        case EnergyKind.Electric:
            return new TeslaFx(source, target, getBoltColor(weapon, palette), seconds, getElectricPower(projectile));
        case EnergyKind.Radiation:
            return new RadBeamFx(source, target, toHex(rules.radiation.radColor), seconds, false);
        case EnergyKind.Chrono:
            return new RadBeamFx(source, target, toHex(rules.audioVisual.chronoBeamColor), seconds, true);
    }
}
/** The front of a wave of sound, or the line behind a missile. In the 3D view it leaves nothing but fire and smoke. */
export function createTravelFx(projectile: any, getObject: () => THREE.Object3D | undefined, speed: number): TravelFx | undefined {
    const { fromWeapon, art } = projectile;
    if (fromWeapon.rules.isSonic) {
        if (beamView.isOn) {
            return undefined;
        }
        const { x, y, z } = projectile.position.worldPosition;
        return new SonicFx({ x, y, z }, getObject);
    }
    return art.useLineTrail && !viewFrame.isSolid ? new LineTrailFx(getObject, toHex(art.lineTrailColor), art.lineTrailColorDecrement, speed) : undefined;
}
function toHex([r = 255, g = 255, b = 255]: readonly number[]): number {
    return (r << 16) | (g << 8) | b;
}
