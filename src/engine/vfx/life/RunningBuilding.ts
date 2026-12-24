import * as THREE from "three";
import { FactoryStatus } from "@/game/gameobject/trait/FactoryTrait";
import type { PlacedModel } from "../core/ModelPlaces";
import type { VfxRandom } from "../core/VfxRandom";
import { Exhaust, getBuildingRole, type BuildingRole } from "./buildingRoles";
import { BuildingState, type BuildingLooks } from "./BuildingLooks";
import type { Facade, Point } from "./Facade";
import { LampColor } from "./lifeSprites";
import type { LifeBuilding } from "./matchTypes";
import { PowerFlicker } from "./PowerFlicker";
/** Buildings of at least this height in pixels carry a warning light. */
const TALL = 62;
const MAX_VENTS = 3;
/** The middle of the opening of a chimney is lower than its far edge by this share of its width. */
const OPENING = 0.22;
/** So many pixels below its end the smoke in the picture is thick enough to hide where the rest comes from. */
const TAIL_START = 9;
/** Width of the vent in the roof of a building without a chimney. */
const ROOF_VENT = 9;
/** Openings of the models in pixels. Their chimneys are as wide as two men are tall, the vents on the roof as a manhole. */
const MODEL_CHIMNEY = 18;
const MODEL_VENT = 9;
const RUNWAY_LAMPS = 6;
const place = new THREE.Vector3();
/** How far an arc jumps to the side, and how much lower it may end. */
const ARC_MIN = 12;
const ARC_MAX = 38;
const ARC_DROP = 24;
export enum Blink {
    /** Slow and long like on a mast. */
    Warning = 0,
    /** One after the other along the runway. */
    Chase = 1,
    Steady = 2,
    /** Only while something comes out. */
    Alarm = 3
}
export interface Lamp extends Point {
    color: LampColor;
    blink: Blink;
    phase: number;
}
export interface Vent extends Point {
    /** Width of the opening in pixels. */
    width: number;
    isSteam: boolean;
    /** The game itself draws the smoke, only what the wind makes of its end is missing. */
    isTail: boolean;
    /** World height of the opening. In a gale the smoke is blown away there already, unless the game draws it together with something else. */
    mouthY: number;
    clock: number;
    /** The point of the model that it belongs to. Undefined where the building is shown as a picture. */
    mark?: { readonly name: string; readonly number: number };
}
/** What one building shows while it works: where its smoke rises and where its lamps hang. */
export class RunningBuilding {
    readonly role: BuildingRole;
    readonly flicker = new PowerFlicker();
    vents: Vent[] = [];
    lamps: Lamp[] = [];
    /** Columns of the picture an arc can jump to from its highest point. */
    electrodes: number[] = [];
    facade!: Facade;
    /** Undefined as long as the building is shown as a picture. */
    model?: PlacedModel;
    state = BuildingState.Intact;
    seenAt = 0;
    lastFactoryStatus: number;
    /** Seconds until the next electric arc. */
    arcClock = 0;
    constructor(readonly building: LifeBuilding, private looks: BuildingLooks, private random: VfxRandom) {
        this.role = getBuildingRole(building.rules);
        this.lastFactoryStatus = building.factoryTrait?.status ?? FactoryStatus.Idle;
        this.look(BuildingState.Intact);
    }
    /**
     * Finds all places again in the picture of another state.
     * @param model Has its own lamps and arcs, and marks where its smoke comes from
     */
    look(state: BuildingState, model?: PlacedModel): void {
        this.state = state;
        this.model = model;
        this.facade = this.looks.getFacade(this.building, state);
        const { exhaust } = this.role;
        this.vents = exhaust === Exhaust.Smoke || exhaust === Exhaust.Steam ? model ? this.findModelVents(model) : this.findVents() : [];
        this.electrodes = exhaust === Exhaust.Arcs && !model ? this.findElectrodes() : [];
        this.lamps = model ? [] : this.findLamps();
    }
    /** Finds a vent of the model again: a building that is still going up carries its chimneys with it. */
    follow(vent: Vent): void {
        const { mark } = vent;
        if (mark && this.model?.locate(mark.name, place, mark.number)) {
            vent.x = place.x;
            vent.y = vent.mouthY = place.y;
            vent.z = place.z;
        }
    }
    private findModelVents(model: PlacedModel): Vent[] {
        const vents: Vent[] = [];
        for (const [name, width] of [["chimney", MODEL_CHIMNEY], ["steam", MODEL_VENT]] as const) {
            for (let number = Math.min(MAX_VENTS, model.count(name)) - 1; number >= 0; number--) {
                const isSteam = name === "steam" || this.role.exhaust === Exhaust.Steam;
                const vent = { x: 0, y: 0, z: 0, width, isSteam, isTail: false, clock: this.random.next(), mouthY: 0, mark: { name, number } };
                this.follow(vent);
                vents.push(vent);
            }
        }
        return vents;
    }
    private findVents(): Vent[] {
        const { building, facade, looks, random, role } = this;
        const { outline } = facade;
        const openings = outline.findOpenings().slice(0, MAX_VENTS);
        if (!openings.length) {
            openings.push({ ...outline.findRoof(), width: ROOF_VENT });
        }
        const loose = looks.findSmokeAnimations(building, openings);
        return openings.map((opening) => {
            const { x, y, width } = opening;
            const smoke = looks.findDrawnSmoke(building, opening), row = y + Math.round(width * OPENING);
            const place = facade.place(smoke?.x ?? x, smoke ? smoke.y + TAIL_START : row, { x: 0, y: 0, z: 0 });
            return {
                ...place, width, isSteam: smoke?.isSteam ?? role.exhaust === Exhaust.Steam, isTail: !!smoke, clock: random.next(),
                mouthY: smoke && !loose.includes(smoke.animation) ? place.y : facade.place(x, row, { x: 0, y: 0, z: 0 }).y,
            };
        });
    }
    private findElectrodes(): number[] {
        const { outline } = this.facade;
        const { x, y } = outline.highest();
        const columns: number[] = [];
        for (let reach = ARC_MIN; reach <= ARC_MAX; reach += 2) {
            for (const column of [x - reach, x + reach]) {
                if (outline.has(column) && outline.topAt(column) - y <= ARC_DROP) {
                    columns.push(column);
                }
            }
        }
        return columns;
    }
    private findLamps(): Lamp[] {
        const { facade, role, random } = this;
        const { site, outline } = facade;
        const lamps: Lamp[] = [];
        const top = outline.highest();
        const add = (place: Point, color: LampColor, blink: Blink, phase: number) => lamps.push({ ...place, color, blink, phase });
        const point = () => ({ x: 0, y: 0, z: 0 });
        if (role.canBeTall && facade.getLeastHeight(top.x, top.y) >= TALL) {
            add(facade.place(top.x, top.y, point()), LampColor.Red, Blink.Warning, random.next());
        }
        if (role.hasRunway) {
            for (let i = 0; i < RUNWAY_LAMPS; i++) {
                add(site.placeOnEdge((i + 0.5) / RUNWAY_LAMPS, -20, point()), LampColor.Blue, Blink.Chase, i / RUNWAY_LAMPS);
            }
        }
        if (role.hasGate) {
            for (const side of [-1, 1]) {
                add(facade.placeOnGate(side * 1.3, 25, point()), LampColor.Amber, Blink.Alarm, side > 0 ? 0.5 : 0);
            }
        }
        if (role.isHarbour) {
            add(site.placeOnEdge(0.02, -20, point()), LampColor.Red, Blink.Steady, 0);
            add(site.placeOnEdge(0.98, -20, point()), LampColor.Green, Blink.Steady, 0);
        }
        return lamps;
    }
}
