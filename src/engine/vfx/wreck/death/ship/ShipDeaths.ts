import * as THREE from "three";
import { EffectsQuality } from "@/performance/quality/VisualQuality";
import { defineFlotsam } from "../../../sea/flotsamArt";
import type { Crew } from "../../../sea/Crew";
import type { Jetsam } from "../../../sea/Jetsam";
import { SkinFigures } from "../../skin/SkinFigures";
import type { WreckTools } from "../../WreckTools";
import type { ShipDeath } from "../ShipWreck";
import { chooseFate } from "./chooseFate";
import { DeckLoad } from "./DeckLoad";
import { createSample } from "./HullMaterial";
import { getYaw, readFigure, readHull, type DrawnShip, type HullPart, type HullShape } from "./HullShape";
import { createKeel } from "./keel";
import { ShipFx } from "./ShipFx";
import { SinkingShip, type Dockyard } from "./SinkingShip";
import { Blow, Vessel } from "./vessel";
/** Ships that go down at the same time, for each quality tier. For the others the short way of the match has to do. */
const LIMITS = [0, 1, 2, 4, 6, 8];
/** Shorter than this, in world units, a ship is a boat. */
const BOAT_LENGTH = 300;
/** Lets ships go down in their own shape: broken, turned over, burning. */
export class ShipDeaths {
    readonly yard: Dockyard;
    private choose = chooseFate;
    private ships: SinkingShip[] = [];
    private keels = new Map<string, THREE.BufferGeometry>();
    private samples: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = [];
    /** Those of the 3D view. */
    private figures: SkinFigures;
    constructor(tools: WreckTools, jetsam: Jetsam, crew: Crew) {
        const { ctx } = tools;
        this.figures = new SkinFigures(ctx.models);
        this.yard = { tools, fx: new ShipFx(tools), jetsam, crew, deck: new DeckLoad(ctx, jetsam, defineFlotsam(ctx.sprites).get("plane")!) };
    }
    get count(): number {
        return this.ships.length;
    }
    /** Whether `prepare` has nothing left to do. */
    get isReady(): boolean {
        return this.samples.length > 0 || !LIMITS[this.yard.tools.ctx.quality.tier];
    }
    /** Has the material compiled as soon as there are ships, so that the first death does not stop the picture. */
    prepare(drawn: DrawnShip | undefined): void {
        const shape = drawn && readHull(drawn);
        if (shape) {
            this.showSample(shape.parts[0]);
        }
    }
    /** The same before there is any ship: the shader does not ask what it looks like. */
    rehearse(): void {
        if (!this.isReady) {
            const { palette: { texture } } = this.yard.tools.ctx;
            this.showSample({ geometry: new THREE.BufferGeometry(), place: new THREE.Matrix4(), palette: texture, paletteCount: 1, paletteOffset: 0, extraLight: new THREE.Vector3(), isOnDeck: false });
        }
    }
    private showSample(part: HullPart): void {
        this.samples = createSample(part);
        this.yard.tools.ctx.root.add(...this.samples);
    }
    /** Returns false when it has to end in the usual way. */
    begin(death: ShipDeath): boolean {
        const { drawn, look, color, direction, isQuiet = false, strike = Blow.Light } = death;
        const { ctx, art } = this.yard.tools;
        const { tier } = ctx.quality;
        if (!drawn?.mainObj || this.ships.length >= LIMITS[tier]) {
            return false;
        }
        const figure = look?.figure;
        // What another effect shows by now stays with that one.
        const model = figure?.isVisible ? art.getShip(look!) : undefined;
        const shape = figure ? model && readFigure({ art: model, figure, color: color?.asHex(), scars: look!.wounds?.marks }) : readHull(drawn);
        if (!shape) {
            return false;
        }
        const { x, z } = figure?.place ?? death;
        const { vessel = Vessel.Warship } = death;
        const isSmall = shape.front - shape.rear < BOAT_LENGTH * (figure?.scale ?? 1) && (vessel === Vessel.Warship || vessel === Vessel.Liner);
        const kind = isSmall ? Vessel.Boat : vessel;
        const ship = new SinkingShip(this.yard, { ...death, x, z, vessel: kind }, shape, kind === Vessel.Aircraft || figure ? undefined : this.getKeel(death, shape),
            ctx.ground.groundY(x, z), shape.yaw ?? getYaw(direction), tier >= EffectsQuality.Medium);
        this.ships.push(ship);
        this.choose(kind, strike, isQuiet, ctx.random)(ship);
        drawn.mainObj.visible = false;
        drawn.handOver?.();
        return true;
    }
    update(dt: number): void {
        const { fx, deck } = this.yard;
        fx.update(dt);
        this.ships = this.ships.filter((ship) => ship.update(dt));
        const { figures } = this;
        figures.begin();
        this.ships.forEach(({ hulks }) => hulks.forEach((hulk) => hulk.show(figures)));
        figures.end();
        deck.update(dt);
    }
    dispose(): void {
        const { fx, deck, tools } = this.yard;
        this.ships.forEach((ship) => ship.dispose());
        this.ships.length = 0;
        this.figures.clear();
        fx.clear();
        deck.dispose();
        this.keels.forEach((keel) => keel.dispose());
        this.keels.clear();
        tools.ctx.root.remove(...this.samples);
        this.samples.forEach(({ geometry, material }) => {
            geometry.dispose();
            material.dispose();
        });
        this.samples.length = 0;
    }
    private getKeel({ look }: ShipDeath, shape: HullShape): THREE.BufferGeometry {
        const name = look?.imageName ?? "";
        const keel = this.keels.get(name) ?? createKeel(shape);
        this.keels.set(name, keel);
        return keel;
    }
}
