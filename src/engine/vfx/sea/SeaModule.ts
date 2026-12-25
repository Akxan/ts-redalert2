import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import type { AirSource } from "../air/AirSource";
import { Film, type Floater } from "../core/OpenWater";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import { UnitProfiles } from "../traffic/UnitProfile";
import { Coastline } from "./Coastline";
import { Fish } from "./Fish";
import { Flotsam } from "./Flotsam";
import { defineFlotsam } from "./flotsamArt";
import { Gulls } from "./Gulls";
import { Hulls } from "./Hulls";
import { SeaAnimals } from "./SeaAnimals";
import { SeaFlow, type Way } from "./SeaFlow";
import { SeaFx } from "./SeaFx";
import { SeaSpray } from "./SeaSpray";
import { OilFires } from "./OilFires";
import { defineSeaArt } from "./seaSprites";
import { SlickLayer } from "./SlickLayer";
import { Slicks } from "./Slicks";
interface Limits {
    slicks: number;
    flotsam: number;
    fires: number;
}
const LIMITS: Record<QualityProfile["tier"], Limits> = {
    [EffectsQuality.Minimal]: { slicks: 18, flotsam: 12, fires: 0 },
    [EffectsQuality.Low]: { slicks: 32, flotsam: 28, fires: 3 },
    [EffectsQuality.Medium]: { slicks: 64, flotsam: 56, fires: 6 },
    [EffectsQuality.High]: { slicks: 110, flotsam: 100, fires: 9 },
    [EffectsQuality.Ultra]: { slicks: 150, flotsam: 140, fires: 12 },
};
const MOST = LIMITS[EffectsQuality.Ultra];
/** Liquid that runs from a bank into the water. */
interface Leak extends Way {
    film: Film;
    amount: number;
    wait: number;
    portions: number;
}
const MAX_LEAKS = 12;
/** Gulls and fish flee from light and noise as from a small explosion. */
const FRIGHT_POWER = 1;
/** World units from the water within which something still runs into it, and how much of it. */
const BANK_REACH = 150;
const LEAK_SHARE = 0.6;
const LEAK_PORTIONS = 5;
const LEAK_SECONDS = 1.8;
/** Seconds between two looks for rotors that chase away gulls and fish, and world units per second of their wind on the water from which on they do. */
const ALARM_SECONDS = 0.6;
const ALARMING = 330;
/** What lies on open water after a fight: blood, oil, and everything that swims. */
export class SeaModule implements VfxModule {
    readonly name = "sea";
    readonly comesLate = true;
    private ctx!: VfxContext;
    private coast!: Coastline;
    private hulls!: Hulls;
    private flow!: SeaFlow;
    private slicks!: Slicks;
    private layer!: SlickLayer;
    private flotsam!: Flotsam;
    private animals!: SeaAnimals;
    private fires!: OilFires;
    private gulls!: Gulls;
    private fish!: Fish;
    private spray!: SeaSpray;
    private world?: VfxWorld;
    private leaks: Leak[] = [];
    private place: Way = { x: 0, z: 0 };
    private groundVersion = 0;
    private alarm = 0;
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        const { slicks, flotsam, fires } = LIMITS[ctx.quality.tier];
        const art = defineSeaArt(ctx.sprites);
        this.coast = new Coastline(ctx);
        ctx.ground.shallows = (x, z) => this.coast.isWater(x, z);
        this.hulls = new Hulls(ctx.ground);
        this.flow = new SeaFlow(ctx, this.hulls);
        this.slicks = new Slicks(ctx, this.coast, this.flow, slicks);
        this.layer = new SlickLayer(ctx, this.coast, MOST.slicks * 2, this.flow.heading);
        this.flotsam = new Flotsam(ctx, this.coast, this.flow, this.slicks, defineFlotsam(ctx.sprites), art.laps, MOST.flotsam * 2, flotsam);
        this.fires = new OilFires(ctx, this.coast, this.flow, art.flame, fires);
        const fx = new SeaFx(ctx);
        this.animals = new SeaAnimals(ctx, fx);
        this.gulls = new Gulls(ctx, this.flow);
        this.fish = new Fish(ctx, this.coast, this.flow, this.flotsam, fx);
        this.spray = new SeaSpray(ctx, this.coast);
        ctx.water.install({
            spill: (film, x, z, amount, vx, vz) => this.spill(film, x, z, amount, vx, vz),
            ignite: (x, z, size, seconds) => this.fires.ignite(x, z, size, seconds),
            well: (x, z, reach, seconds) => this.flow.addWell(x, z, reach, seconds),
            float: (thing) => this.float(thing),
        });
        ctx.bodies.onFloat = (type, image, palette, x, y, z, vx, vz, turn, solid) =>
            this.float({
                sprite: type.afloat ?? type.sprite, image, palette, x, y, z, vx, vz, turn: type.afloat ? 0 : turn, size: type.size, weight: type.weight,
                isFlesh: type.isFlesh, body: type, solid,
            });
        ctx.signals.blast.on(({ x, z, power }) => {
            this.slicks.blast(x, z, power);
            this.flotsam.blast(x, z, power);
            this.gulls.frighten(x, z, power);
            this.fish.frighten(x, z, power);
        });
        ctx.signals.fright.on(({ x, z }) => {
            this.gulls.frighten(x, z, FRIGHT_POWER);
            this.fish.frighten(x, z, FRIGHT_POWER);
        });
        ctx.source.settings.gore.onChange.subscribe(this.handleGore);
    }
    connect(world: VfxWorld): void {
        this.world = world;
        this.coast.setArt(world.theater);
        this.hulls = new Hulls(this.ctx.ground, new UnitProfiles(world.voxels));
        this.flow.follow(this.hulls);
        this.animals.connect(world);
    }
    update({ dt, realDt, time }: VfxFrame): void {
        const { ground } = this.ctx;
        if (this.groundVersion !== ground.version || ground.motion.turned.length) {
            this.groundVersion = ground.version;
            this.layer.forgetTiles();
        }
        if (dt > 0) {
            this.hulls.watch(this.world?.scan.vehicles ?? [], dt);
            this.flow.update(dt);
            this.leak(dt);
            this.slicks.update(dt);
            this.flotsam.update(dt);
            this.animals.update(dt);
            this.fires.update(dt);
            this.alarm -= dt;
            if (this.alarm <= 0) {
                this.alarm = ALARM_SECONDS;
                this.ctx.air.forEachWash(this.chase);
            }
            this.gulls.update(dt);
            this.fish.update(dt);
            this.spray.update(dt);
        }
        this.flotsam.draw();
        this.animals.draw();
        this.gulls.draw();
        this.fish.draw();
        const renderer = this.world?.renderer.getWebGLRenderer();
        if (renderer) {
            this.layer.update(this.slicks.list, realDt, time, renderer);
        }
    }
    onQualityChange({ tier }: QualityProfile): void {
        this.slicks.limit = LIMITS[tier].slicks;
        this.flotsam.limit = LIMITS[tier].flotsam;
        this.fires.limit = LIMITS[tier].fires;
    }
    dispose(): void {
        const { water, bodies, ground, source } = this.ctx;
        source.settings.gore.onChange.unsubscribe(this.handleGore);
        water.install();
        bodies.onFloat = undefined;
        ground.shallows = undefined;
        this.flotsam?.dispose();
        this.animals?.dispose();
        this.gulls?.dispose();
        this.fish?.dispose();
        this.layer?.dispose();
    }
    private readonly chase = ({ x, z, rush }: Readonly<AirSource>): void => {
        if (rush > ALARMING) {
            this.gulls.frighten(x, z, 0);
            this.fish.frighten(x, z, 0);
        }
    };
    private get gore(): boolean {
        return this.ctx.source.settings.gore.value;
    }
    private spill(film: Film, x: number, z: number, amount: number, vx?: number, vz?: number): boolean {
        const { coast } = this;
        const isOpen = coast.isWater(x, z);
        if (film !== Film.Blood || this.gore) {
            if (isOpen) {
                this.slicks.spill(film, x, z, amount, vx, vz);
            }
            else if (this.leaks.length < MAX_LEAKS && coast.findWater(x, z, BANK_REACH, this.place)) {
                this.leaks.push({ film, ...this.place, amount: amount * LEAK_SHARE, wait: LEAK_SECONDS, portions: LEAK_PORTIONS });
            }
        }
        return isOpen;
    }
    /** What was poured out on a bank reaches the water little by little. */
    private leak(dt: number): void {
        for (const leak of this.leaks) {
            leak.wait -= dt;
            if (leak.wait <= 0) {
                leak.portions--;
                leak.wait += LEAK_SECONDS;
                this.slicks.spill(leak.film, leak.x, leak.z, leak.amount / LEAK_PORTIONS);
            }
        }
        this.leaks = this.leaks.filter(({ portions }) => portions > 0);
    }
    private float(thing: Floater): boolean {
        const isAfloat = (!thing.isFlesh || this.gore) && this.flotsam.add(thing);
        if (isAfloat && thing.isFlesh) {
            this.gulls.lure(thing.x, thing.z);
            this.fish.lure(thing.x, thing.z);
        }
        return isAfloat;
    }
    private handleGore = (enabled: boolean): void => {
        if (!enabled) {
            this.leaks = this.leaks.filter(({ film }) => film !== Film.Blood);
            this.slicks.clear(Film.Blood);
            this.flotsam.clearFlesh();
            this.animals.clear();
            this.gulls.clear();
            this.fish.clear();
        }
    };
}
