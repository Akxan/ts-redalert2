import type { Bitmap } from "./Bitmap";
import { paintHelicopter, paintJet, paintParatrooper, paintTransport, type HelicopterArt } from "./sprites/Aircraft";
import { paintGibs, paintSmallSoldiers, paintSoldiers, type SoldierArt } from "./sprites/Soldiers";
import { paintHowitzer, type HowitzerArt } from "./sprites/Structures";
import { paintVehicles, type Side, type VehicleSet } from "./sprites/Vehicles";
import { AMBER, GREEN } from "./Palette";
/** Pictures and colours of one army. The blue one comes from the left, the red one from the right. */
export interface Army {
    readonly side: Side;
    /** 1 faces right */
    readonly direction: 1 | -1;
    readonly vehicles: VehicleSet;
    readonly soldiers: SoldierArt;
    readonly small: SoldierArt;
    readonly gibs: readonly Bitmap[];
    readonly helicopter: HelicopterArt;
    readonly jet: Bitmap;
    readonly transport: ReturnType<typeof paintTransport>;
    readonly paratrooper: Bitmap;
    readonly howitzer: HowitzerArt;
    /** Head and tail colour of its tracers. */
    readonly tracer: readonly [number, number];
}
export function createArmy(side: Side): Army {
    return {
        side,
        direction: side === 0 ? 1 : -1,
        vehicles: paintVehicles(side),
        soldiers: paintSoldiers(side),
        small: paintSmallSoldiers(side),
        gibs: paintGibs(side),
        helicopter: paintHelicopter(side),
        jet: paintJet(side),
        transport: paintTransport(side),
        paratrooper: paintParatrooper(side),
        howitzer: paintHowitzer(side),
        tracer: side === 0 ? [AMBER + 5, AMBER + 3] : [GREEN + 5, GREEN + 3],
    };
}
