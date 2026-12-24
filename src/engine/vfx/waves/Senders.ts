import { Vector3 } from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { hash, strokeArcs } from "../beams/arcs";
import type { Beams } from "../beams/Beams";
import type { Rift } from "../chrono/Rifts";
import type { ModelPlaces } from "../core/ModelPlaces";
import type { VfxContext, VfxWorld } from "../core/VfxContext";
import { energyHum } from "../energy/energyHum";
import { WaveKind } from "./Waves";
const TILE = 256;
const VIOLET = 0xb84dff;
const DUSK = 0x7a68ff;
const SKY = 0x8fd0ff;
const PALE = 0xe2f2ff;
/** Fronts of one machine that are on their way at the same time. */
const MOST_FRONTS = 3;
/** Seconds in which a machine wakes up when it gets power, or falls asleep. */
const WAKES = 0.9;
/** Seconds from one breath of darkness to the next, and until it has reached the edge of what is hidden. */
const GAP_PAUSE = 4.2;
const GAP_RUN = 3.4;
/** The same for a mind that listens, first when it hears nothing, then when it hears an enemy. */
const LISTENS = { pause: 4.4, reach: 1100, power: 0.8 };
const HEARS = { pause: 1.9, reach: 2300, power: 1 };
const MIND_SPEED = 1050;
/** How fast and how far the first look of a satellite goes over the land. */
const SCAN_SPEED = 6200;
const SCAN_REACH = 26000;
/** Seconds between two packets of light that a dish sends up, how long and how fast they are, and where one loses sight of them. */
const PACKET_PAUSE = 3.1;
const PACKET = 210;
const PACKET_SPEED = 3400;
const PACKET_REACH = 3000;
/** Below this height above the dish it is still in the ring of light around it. */
const PACKETS = [0, 260, 560] as const;
const enum Sends {
    Nothing,
    Darkness,
    Thoughts,
    Looks
}
interface Sender {
    readonly sends: Sends;
    readonly seed: number;
    /** 0..1, how awake it is. */
    level: number;
    /** Seconds since it sent something. */
    clock: number;
    /** Seconds that each front has been on its way, below 0 = none, and how strong it was. */
    readonly ages: number[];
    readonly powers: number[];
    readonly reaches: number[];
    /** A satellite has looked at all of the land already. */
    hasLooked: boolean;
}
const head = new Vector3();
const tip = new Vector3();
const lens: Rift = { x: 0, y: 0, z: 0, radius: 0, bend: 0, light: 0, fog: 0, hull: 0, arcs: 0, whirl: 0, seed: 0 };
/** Buildings that send something out over the land: darkness, the feelers of a mind, the looks of a satellite. For the 3D view. */
export class Senders {
    private readonly senders = new Map<any, Sender>();
    private readonly models: ModelPlaces;
    constructor(private readonly ctx: VfxContext, private readonly world: VfxWorld) {
        this.models = (ctx as VfxContext & { models: ModelPlaces }).models;
    }
    update(beams: Beams, dt: number): void {
        const { senders, world, models, ctx } = this;
        for (const building of world.scan.buildings) {
            const sends = building.isSpawned ? sendsOf(building) : Sends.Nothing;
            if (!sends) {
                continue;
            }
            const figure = models.find(building);
            let sender = senders.get(building);
            if (!sender) {
                senders.set(building, sender = { sends, seed: ctx.random.range(1, 90), level: 0, clock: ctx.random.range(0, 2), ages: [-1, -1, -1], powers: [0, 0, 0], reaches: [0, 0, 0], hasLooked: figure?.built === 1 });
            }
            if (!figure) {
                continue;
            }
            const isOn = figure.hasPower && figure.built === 1 && !building.warpedOutTrait?.isActive();
            sender.level = Math.min(1, Math.max(0, sender.level + (isOn ? dt : -dt) / WAKES));
            sender.clock += isOn ? dt : 0;
            if (sends === Sends.Darkness) {
                this.breathe(beams, sender, building, figure, dt);
            }
            else if (sends === Sends.Thoughts) {
                this.listen(beams, sender, building, figure, dt);
            }
            else {
                this.look(beams, sender, figure, dt);
            }
        }
        for (const building of senders.keys()) {
            if (!building.isSpawned) {
                senders.delete(building);
            }
        }
    }
    clear(): void {
        this.senders.clear();
    }
    /** A gap generator: its orb swallows the light, and darkness runs out from its foot to the edge of what it hides. */
    private breathe(beams: Beams, sender: Sender, building: any, figure: Figure, dt: number): void {
        const { level, seed, clock } = sender, { x, y, z } = place(figure, "orb", 0.88), floor = figure.place.y, reach = (building.rules.gapRadiusInCells || 10) * TILE;
        if (level <= 0) {
            return;
        }
        // It holds its breath for a moment before.
        const full = Math.min(1, Math.max(0, (clock - GAP_PAUSE + 0.9) / 0.9)), out = Math.max(0, 1 - clock / 0.6), force = Math.max(full * full, out);
        if (clock > GAP_PAUSE) {
            send(sender, 0.95, reach);
        }
        for (let i = 0; i < MOST_FRONTS; i++) {
            const t = move(sender, i, dt) / GAP_RUN;
            if (t >= 0 && t < 1) {
                const far = reach * (1 - (1 - t) ** 1.7);
                beams.waves?.add(WaveKind.Gap, x, floor, z, far, 240 + 620 * t, DUSK, sender.powers[i] * level * (1 - t) ** 0.8, seed + i);
            }
            else if (t >= 1) {
                sender.ages[i] = -1;
            }
        }
        energyHum.add("gapDrone", x, y, z, 0.5 * level + 0.3 * force, 0.9 + 0.25 * force);
        if (beams.strokes) {
            const count = Math.max(1, Math.round((2 + 4 * force) * beams.detail));
            strokeArcs(beams.strokes, x, y - 62, z, 124, 58, 58, 0, 1, count, beams.beat, seed, DUSK, level * (0.65 + 0.45 * force), 1.4, 40);
            beams.strokes.add(x, y, z, x, y, z, 0, 120 + 60 * force, DUSK, level * (0.3 + 0.5 * force) * (0.85 + 0.15 * hash(beams.beat, seed)));
        }
        beams.lamp(x, y, z, 420, DUSK, level * (0.28 + 0.5 * force));
        Object.assign(lens, { x, y, z, radius: (112 + 60 * force) * level, bend: -0.42 * level - 0.4 * force, light: 0, fog: 0, hull: 0, arcs: 0, whirl: 0.5 * force, seed });
        beams.bend(lens);
    }
    /** A psychic sensor. Only its owner sees that it has found somebody, for all others it goes on listening. */
    private listen(beams: Beams, sender: Sender, building: any, figure: Figure, dt: number): void {
        const { level, seed, clock } = sender, { x, y, z } = place(figure, "halo0", 0.75), hears = building.owner === this.world.localPlayer && !!building.psychicDetectorTrait.detectionLines?.length, way = hears ? HEARS : LISTENS;
        if (level <= 0) {
            return;
        }
        // The front starts at its foot: from the height of its head it would only touch the land when it is almost spent.
        const floor = figure.place.y, full = Math.max(0, 1 - (way.pause - clock) / 0.8), out = Math.max(0, 1 - clock / 0.5), force = Math.min(1, Math.max(full, out)) * (hears ? 1 : 0.45);
        if (clock > way.pause) {
            send(sender, way.power, way.reach);
            this.ctx.signals.energy.emit({ x, y, z, noise: "sensePulse", strength: hears ? 1 : 0.3 });
        }
        for (let i = 0; i < MOST_FRONTS; i++) {
            const age = move(sender, i, dt), far = 60 + age * MIND_SPEED, reach = sender.reaches[i];
            if (age >= 0 && far < reach) {
                beams.waves?.add(WaveKind.Psychic, x, floor, z, far, 160 + far * 0.3, VIOLET, sender.powers[i] * level * (1 - far / reach) ** 0.7, seed + i);
            }
            else if (age >= 0) {
                sender.ages[i] = -1;
            }
        }
        if (beams.strokes) {
            const count = Math.max(1, Math.round((1.6 + (hears ? 3.4 : 1.6) * force) * beams.detail));
            strokeArcs(beams.strokes, x, y - 46, z, 92, 120, 96, 0, 1, count, beams.beat, seed, VIOLET, level * (0.6 + 0.5 * force), 1.4, 38);
            beams.strokes.add(x, y, z, x, y, z, 0, 150 + 70 * force, VIOLET, level * (0.26 + 0.5 * force));
        }
        beams.lamp(x, y, z, 520, VIOLET, level * (0.26 + 0.6 * force));
    }
    /** A satellite has looked at the whole land when its station begins to work. After that it only talks to it. */
    private look(beams: Beams, sender: Sender, figure: Figure, dt: number): void {
        const { level, seed } = sender, foot = place(figure, "head", 0.45);
        if (level <= 0 || !figure.locate("beam", tip)) {
            return;
        }
        if (!sender.hasLooked) {
            sender.hasLooked = true;
            sender.clock = 0;
            send(sender, 1, SCAN_REACH);
        }
        const age = move(sender, 0, dt), far = age * SCAN_SPEED;
        if (age >= 0 && far < SCAN_REACH) {
            beams.waves?.add(WaveKind.Scan, foot.x, figure.place.y, foot.z, far, 700 + far * 0.12, SKY, (1 - far / SCAN_REACH) ** 0.6, seed);
        }
        else {
            sender.ages[0] = -1;
        }
        const clock = age >= 0 && far < SCAN_REACH ? sender.clock % 0.5 : sender.clock % PACKET_PAUSE, { x, y, z } = tip, size = Math.hypot(x - foot.x, y - foot.y, z - foot.z) || 1;
        const dx = (x - foot.x) / size, dy = (y - foot.y) / size, dz = (z - foot.z) / size;
        let glow = 0;
        for (const late of PACKETS) {
            const at = clock * PACKET_SPEED - late, near = Math.max(0, at - PACKET), end = Math.min(PACKET_REACH, at), power = level * (1 - Math.max(0, at) / PACKET_REACH);
            if (end > near) {
                beams.strokes?.add(x + dx * near, y + dy * near, z + dz * near, x + dx * end, y + dy * end, z + dz * end, 1.6, 40, SKY, power * 0.25, power);
            }
            glow = Math.max(glow, at > 0 && at < 420 ? 1 - at / 420 : 0);
        }
        beams.strokes?.add(x, y, z, x, y, z, 3 * glow, 70 + 60 * glow, glow > 0.4 ? PALE : SKY, level * (0.12 + 0.8 * glow));
        beams.lamp(x, y, z, 380, SKY, level * (0.1 + 0.7 * glow));
    }
}
function sendsOf({ gapGeneratorTrait, psychicDetectorTrait, rules }: any): Sends {
    return gapGeneratorTrait ? Sends.Darkness : psychicDetectorTrait ? Sends.Thoughts : rules.spySat ? Sends.Looks : Sends.Nothing;
}
/** Where a part of a building turns. @param share Of its height, where a model without such a part has it */
function place({ model: { def }, place, scale }: Figure, name: string, share: number): Vector3 {
    const [x0, , z0, x1, y1, z1] = def.bounds, pivot = def.parts.find((part) => part.name === name)?.pivot;
    return pivot ? head.set(pivot[0], pivot[1], pivot[2]).multiplyScalar(scale).add(place) : head.set((x0 + x1) / 2, y1 * share, (z0 + z1) / 2).multiplyScalar(scale).add(place);
}
function send(sender: Sender, power: number, reach: number): void {
    const free = sender.ages.findIndex((age) => age < 0), i = free < 0 ? 0 : free;
    sender.clock = 0;
    sender.ages[i] = 0;
    sender.powers[i] = power;
    sender.reaches[i] = reach;
}
/** @returns Seconds that this front has been on its way, below 0 if there is none */
function move({ ages }: Sender, i: number, dt: number): number {
    return ages[i] = ages[i] < 0 ? -1 : ages[i] + dt;
}
