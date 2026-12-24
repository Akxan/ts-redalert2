import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import type { AnimDef, ModelDef } from "@/engine/view3d/model/ModelPack";
import { METER } from "@/engine/view3d/things/proportions";
import { AirKind } from "../air/AirField";
import { getDiscSpeed } from "../air/rotor";
import { soft } from "../air/shapes";
import type { VfxContext } from "../core/VfxContext";
import type { Mover } from "./Mover";
import { Drive } from "./UnitProfile";
type SpinDef = Extract<AnimDef, { kind: "spin" }>;
/** Weight in tons, length of a blade in metres and number of rotors of the machines in life: Black Hawk, two kinds of Hind, Osprey. */
const MACHINES: Record<string, readonly [tons: number, blade: number, rotors: number]> = {
    SHAD: [8.5, 8.2, 1], HIND: [11.5, 8.7, 1], SCHP: [11.5, 8.7, 1], ASW: [21.5, 5.8, 2],
};
/** A rotor lies level, more or less, so its axis points up by this share. That of a propeller points along the body. */
const LEVEL = 0.7;
/** Radius of a rotor compared with the length of the body, when its model is not known. */
const USUAL_BLADES = 0.8;
/** Blades of height from which on nobody on the ground would feel anything, not even in the grid of the sources. */
const TOO_HIGH = 12;
/** A jump jet stands on the gas of its engines below this speed, above the second one its wings carry it. World units per second. */
const HOVERING = [250, 700] as const;
/** Radius of that column compared with the length of its nose, and its speed: far less air than below a rotor, but three times as fast. */
const NOZZLES = 0.42;
const NOZZLE_SPEED = 21 * METER;
/** Gas behind the engine of a jet, in the metres behind it where its fire is seen: 120 m/s. Weight in tons and wing span in metres of a Harrier. */
const EXHAUST = 120 * METER;
const EXHAUST_RADIUS = 11;
/** Air behind the propeller of a plane, and of an airship, which has all the time in the world. */
const PROPELLER = 34 * METER;
const PUSHER = 15 * METER;
/** Width of that stream compared with the propeller. */
const SLIM = 0.84;
/**
 * How strong the whirls behind wings are: lift / (density * speed * span). At the speed of life a Harrier (8.5 t, 9.3 m) makes 58 m²/s. Planes
 * fly ten times slower here, so they would have to turn the air ten times harder. That would be a tornado, three times is what one sees.
 */
const WING_LIFT = 180 * METER * METER;
const WING_HEAVY = 420 * METER * METER;
/** World units per second below which a plane is not carried by its wings. */
const STALL = 350;
/** Two small jets carry a trooper: their size, their gas and what he weighs with his pack. */
const PACK_RADIUS = 7;
const PACK_SPEED = 60 * METER;
const PACK_WASH = { radius: 34, speed: 8 * METER, height: 50 };
/** An air cushion lets its air escape below the skirt all around: 85 m/s in a gap of a hand, that is a layer of a metre with a tenth of it. */
const CUSHION = { speed: 7.5 * METER, size: 0.62, idle: 0.75 };
/** Vehicles drag the air along from this speed on. */
const FAST = 240;
/** Gas of a tank engine at full load, 30 m/s and hot, and the size of its pipe. */
const PIPE_SPEED = 30 * METER;
const PIPE_RADIUS = 3.5;
/** Pipes blow only as long as there is room for what matters more. */
const MOST_PIPES = 20;
/** World units around the view in which exhausts matter. */
const PIPE_MARGIN = 60;
const point = new THREE.Vector3();
/** Filled anew for every rotor. */
const blower = { x: 0, y: 0, z: 0, floor: 0, radius: 0, power: 0, speed: 0 };
/** What a machine with several rotors or engines tells the air needs a name for each of them. */
interface Voices {
    readonly rotors: object[];
    readonly engines: object[];
    readonly pipe: object;
    readonly wake: object;
}
/** What turns on a model: what holds it up, and what drives it on. The rotor at the tail of a helicopter is neither. */
interface Blades {
    readonly rotors: readonly SpinDef[];
    readonly propellers: readonly SpinDef[];
}
const NO_BLADES: Blades = { rotors: [], propellers: [] };
/** Tells the air about everything that drives, floats and flies: rotors and cushions press it down, engines blow, and what is fast drags it along. */
export class Airflow {
    private readonly voices = new WeakMap<Mover, Voices>();
    private readonly blades = new WeakMap<ModelDef, Blades>();
    constructor(private readonly ctx: VfxContext) { }
    update(mover: Mover): void {
        switch (mover.unit.profile.drive) {
            case Drive.None:
                // Airships, and helicopters that never land.
                this.hover(mover);
                if (mover.moving) {
                    this.propel(mover, PUSHER);
                }
                break;
            case Drive.Rotor:
                this.hover(mover);
                break;
            case Drive.Wings:
            case Drive.Jet:
                this.hover(mover);
                this.fly(mover);
                break;
            case Drive.Jetpack:
                this.jump(mover);
                break;
            case Drive.Hover:
                this.float(mover);
                this.drag(mover);
                break;
            case Drive.Tracks:
            case Drive.Wheels:
                this.drag(mover);
                this.exhaust(mover);
                break;
        }
    }
    /** Every rotor by itself, exactly where it is. A jump jet stands on the gas of its nozzles instead. */
    private hover(mover: Mover): void {
        const { ground } = this.ctx, { x, y, z, unit: { thing, profile } } = mover;
        const height = Math.min(y - ground.floorY(x, z, y), y - ground.roofY(x, z));
        if (!mover.moving && height < 1) {
            return;
        }
        const floor = y - Math.max(0, height), figure = thing && this.ctx.models.find(thing), spins = figure ? this.findBlades(figure).rotors : NO_BLADES.rotors;
        const machine = MACHINES[(thing as { name?: string } | undefined)?.name ?? ""];
        const { rotors } = this.speakFor(mover);
        if (spins.length && figure) {
            const speed = machine ? getDiscSpeed(...machine) : getDiscSpeed(4 + 7 * profile.heft, 8);
            for (let i = 0; i < spins.length; i++) {
                locate(figure, spins[i]);
                this.press(rotors[i] ??= {}, point.x, point.y, point.z, floor, spins[i].blades!.radius * figure.scale, 1, speed);
            }
        }
        else if (profile.drive === Drive.Rotor || machine) {
            this.press(rotors[0] ??= {}, x, y + profile.top, z, floor, profile.front * USUAL_BLADES, 1, machine ? getDiscSpeed(...machine) : getDiscSpeed(4 + 7 * profile.heft, 8));
        }
        else if (profile.drive === Drive.Jet) {
            const power = 1 - soft(HOVERING[0], HOVERING[1], mover.speed);
            if (power > 0) {
                this.press(rotors[0] ??= {}, x, y + profile.middle, z, floor, profile.front * NOZZLES, power, NOZZLE_SPEED);
            }
        }
    }
    /** @param y Height of the blades. Too high above the floor nobody would feel it. */
    private press(source: object, x: number, y: number, z: number, floor: number, radius: number, power: number, speed: number): void {
        if (y - floor < TOO_HIGH * radius) {
            blower.x = x;
            blower.y = y;
            blower.z = z;
            blower.floor = floor;
            blower.radius = radius;
            blower.power = power;
            blower.speed = speed;
            this.ctx.air.wash(source, blower);
        }
    }
    /** The gas of its engines, and the two whirls that its wings leave. */
    private fly(mover: Mover): void {
        const { air, models } = this.ctx, { x, y, z, vx, vy, vz, dirX, dirZ, speed, unit: { thing, profile } } = mover;
        if (speed < STALL) {
            return;
        }
        const { engines, wake } = this.speakFor(mover), isJet = profile.drive === Drive.Jet;
        if (isJet || !this.propel(mover, PROPELLER)) {
            // What is thrown out to the back flies along with the plane at first.
            const model = thing && models.find(thing), count = model?.count("exhaust") ?? 0;
            const gas = Math.max(0, (isJet ? EXHAUST : PROPELLER) - speed), radius = isJet ? EXHAUST_RADIUS : profile.side * 0.3;
            for (let i = 0; i < Math.max(1, Math.min(4, count)); i++) {
                if (!model?.locate("exhaust", point, i)) {
                    point.set(x - dirX * profile.rear * 0.9, y + profile.middle, z - dirZ * profile.rear * 0.9);
                }
                air.jet(engines[i] ??= {}, point.x, point.y, point.z, -dirX, 0, -dirZ, gas, radius);
            }
        }
        const carried = soft(STALL, 2 * STALL, speed);
        air.pass(wake, x, y + profile.middle, z, vx, vy, vz, profile.side * 0.35, Math.PI / 4 * 2 * profile.side, carried * (isJet ? WING_LIFT : WING_HEAVY));
    }
    /** The streams behind its propellers. @returns False if its model has none */
    private propel(mover: Mover, blown: number): boolean {
        const { dirX, dirZ, speed, unit: { thing } } = mover, figure = thing && this.ctx.models.find(thing);
        const { propellers } = figure ? this.findBlades(figure) : NO_BLADES, { engines } = this.speakFor(mover);
        for (let i = 0; i < propellers.length; i++) {
            locate(figure!, propellers[i]);
            this.ctx.air.jet(engines[i] ??= {}, point.x, point.y, point.z, -dirX, 0, -dirZ, Math.max(0, blown - speed), SLIM * propellers[i].blades!.radius * figure!.scale);
        }
        return propellers.length > 0;
    }
    private jump(mover: Mover): void {
        const { air, ground } = this.ctx, { x, y, z, dirX, dirZ } = mover, floor = Math.max(ground.floorY(x, z, y), Math.min(y, ground.roofY(x, z)));
        if (y - floor < 15) {
            return;
        }
        const { rotors, engines } = this.speakFor(mover);
        air.jet(engines[0] ??= {}, x - dirX * 14, y + 20, z - dirZ * 14, 0, -1, 0, PACK_SPEED, PACK_RADIUS);
        this.press(rotors[0] ??= {}, x, Math.max(floor + PACK_WASH.height, y), z, floor, PACK_WASH.radius, 1, PACK_WASH.speed);
    }
    private float(mover: Mover): void {
        const { x, y, z, unit: { profile } } = mover, radius = CUSHION.size * (profile.front + profile.side) / 2;
        this.press(this.speakFor(mover).wake, x, y + profile.middle, z, this.ctx.ground.floorY(x, z, y), radius, CUSHION.idle + (1 - CUSHION.idle) * Math.min(1, mover.speed / 450), CUSHION.speed);
    }
    private drag(mover: Mover): void {
        const { x, y, z, vx, vy, vz, speed, dirX, dirZ, unit: { profile } } = mover;
        if (speed > FAST) {
            const back = profile.rear * 0.7;
            this.ctx.air.pass(this.speakFor(mover), x - dirX * back, y + profile.middle, z - dirZ * back, vx, vy, vz, profile.side);
        }
    }
    /** Out of the pipe of its model as hard as the engine works. */
    private exhaust(mover: Mover): void {
        const { air, view, models } = this.ctx, { x, y, z, dirX, dirZ, revving, traction: { effort }, unit: { thing, profile } } = mover;
        if (!mover.moving && revving <= 0 || !view.contains(x, y, z, PIPE_MARGIN) || air.countOf(AirKind.Jet) > MOST_PIPES) {
            return;
        }
        const model = thing && models.find(thing);
        if (model?.locate("exhaust", point)) {
            const load = revving > 0 ? 1 : 0.35 + 0.65 * Math.min(1, Math.max(0, effort));
            air.jet(this.speakFor(mover).pipe, point.x, point.y, point.z, -dirX * 0.8, 0.6, -dirZ * 0.8, PIPE_SPEED * load * (0.4 + 0.6 * profile.heft), PIPE_RADIUS);
        }
    }
    private speakFor(mover: Mover): Voices {
        let voices = this.voices.get(mover);
        if (!voices) {
            this.voices.set(mover, (voices = { rotors: [], engines: [], pipe: {}, wake: {} }));
        }
        return voices;
    }
    private findBlades({ model: { def } }: Figure): Blades {
        let blades = this.blades.get(def);
        if (!blades) {
            const spins = Object.values(def.anims ?? {}).filter((anim): anim is SpinDef => anim.kind === "spin" && !!anim.blades);
            blades = { rotors: spins.filter(({ axis }) => Math.abs(axis[1]) > LEVEL), propellers: spins.filter(({ axis }) => Math.abs(axis[0]) > LEVEL) };
            this.blades.set(def, blades);
        }
        return blades;
    }
}
/** The middle of a rotor as it is in the world right now. */
function locate(figure: Figure, { part }: SpinDef): void {
    figure.pose.locate(part, [0, 0, 0], point);
    point.multiplyScalar(figure.scale).applyQuaternion(figure.turn).add(figure.place as THREE.Vector3);
}
