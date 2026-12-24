import type { Blast, BlastKind } from "../core/VfxSignals";
/** World units of the fireball of an explosion with the power 1, a tank that blows up, and how that grows. A grenade (0.3) gets 40, a building (3) 175. */
const FIREBALL = 85;
const GROWTH = 0.66;
/** Of a nuclear missile with the power 12. */
const NUCLEAR = 1500;
const NUCLEAR_POWER = 12;
const LARGEST = 1.15;
/** Share of the pressure of a shell that other explosions have: fire burns more slowly than explosives, gas and sparks hardly push. */
const PRESSURE: Readonly<Record<BlastKind, number>> = { shell: 1, building: 1, fire: 0.7, electric: 0.5, toxic: 0.35, nuke: 1 };
/** World units of the fireball, as `AirField.blast` wants it. */
export function getFireball({ power, kind }: Pick<Blast, "power" | "kind">): number {
    return kind === "nuke" ? NUCLEAR * Math.min(LARGEST, Math.cbrt(power / NUCLEAR_POWER)) : FIREBALL * power ** GROWTH * (PRESSURE[kind] ?? 1);
}
