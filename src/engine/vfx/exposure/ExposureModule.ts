import { EventType } from "@/game/event/EventType";
import { EffectsQuality, type QualityProfile, type QualityTier } from "@/performance/quality/VisualQuality";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import type { Blast } from "../core/VfxSignals";
import { viewFrame } from "../core/ViewFrame";
import { Drive, UnitProfiles } from "../traffic/UnitProfile";
import { senses } from "./air/Senses";
import { Elements } from "./Elements";
import type { Exposed } from "./Exposed";
import { ExposureKit } from "./ExposureKit";
import { Litter } from "./Litter";
import { LooseThings } from "./loose/LooseThings";
import { Machine } from "./machines/Machine";
import { FigureCover } from "./people/FigureCover";
import { LostHats } from "./people/LostHats";
import { Person } from "./people/Person";
const RADIANS = Math.PI / 180;
/** Units that are looked after at once. */
const MAX_UNITS: Record<QualityTier, number> = {
    [EffectsQuality.Minimal]: 0, [EffectsQuality.Low]: 70, [EffectsQuality.Medium]: 140, [EffectsQuality.High]: 260, [EffectsQuality.Ultra]: 400,
};
/** World units a blast of power 1 is felt, and the damage that shakes like the shell of a tank. */
const BLAST_REACH = 480;
const SHELL_DAMAGE = 90;
/** Units on the screen. `world.scan` is one. */
interface Outdoors {
    readonly vehicles: readonly any[];
    readonly infantry: readonly any[];
    readonly aircraft: readonly any[];
}
interface Entry {
    readonly unit: any;
    readonly exposed: Exposed;
    seen: number;
    /** Seconds since the last look at it. */
    waited: number;
    /** Of its patience that it waits this time. */
    share: number;
}
/**
 * Soldiers, animals, vehicles, ships and aircraft in wind and weather: how they lean and slide, what they wear and
 * carry, and what rain, snow, hail and ice do on them. Only pictures: speed and place of a unit are those of the match.
 */
export class ExposureModule implements VfxModule {
    readonly name = "exposure";
    /** In the classic view snow and drops are pictures that lie on whoever walks. */
    get canWait(): boolean {
        return viewFrame.isSolid;
    }
    private ctx!: VfxContext;
    private elements!: Elements;
    private kit!: ExposureKit;
    private covers!: FigureCover;
    private hats!: LostHats;
    private litter!: Litter;
    private things!: LooseThings;
    private profiles = new UnitProfiles();
    private outdoors?: Outdoors;
    private getDrawn: (unit: any) => any = () => undefined;
    private readonly entries = new Map<any, Entry>();
    private frame = 0;
    private frameSeconds = 0;
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        this.elements = new Elements(ctx);
        this.elements.applyQuality();
        this.kit = new ExposureKit(ctx, this.elements);
        this.covers = new FigureCover(ctx);
        this.hats = new LostHats(this.kit);
        this.things = new LooseThings(ctx);
        this.litter = new Litter(this.kit);
        ctx.signals.blast.on((blast: Blast) => this.blast(blast));
        ctx.signals.gust.on((gust: Blast) => this.blast(gust));
    }
    connect(world: VfxWorld): void {
        const { renderableManager } = world;
        this.profiles = new UnitProfiles(world.voxels);
        this.things.connect(world);
        this.watch(world.scan, (unit) => renderableManager.getRenderableByGameObject(unit));
        world.on(EventType.WeaponFire, ({ weapon, gameObject }) => this.fire(gameObject, weapon));
        world.on(EventType.InflictDamage, ({ target, damageHitPoints }) =>
            this.entries.get(target)?.exposed.shake(Math.min(2, Math.max(0, damageHitPoints) / SHELL_DAMAGE)));
    }
    /**
     * Shows the weather on these units from now on.
     * @param getDrawn Finds the entity in the scene that shows a unit
     */
    watch(outdoors: Outdoors, getDrawn: (unit: any) => any): void {
        this.outdoors = outdoors;
        this.getDrawn = getDrawn;
    }
    update(frame: VfxFrame): void {
        const { outdoors, elements, kit, covers } = this;
        this.things.update(frame.dt);
        if (!outdoors || !MAX_UNITS[this.ctx.quality.tier]) {
            return;
        }
        this.frame++;
        this.frameSeconds = frame.dt;
        elements.begin(frame);
        senses.begin(elements);
        kit.begin();
        covers.begin();
        this.hats.update(frame.dt);
        for (const unit of outdoors.vehicles) {
            this.expose(unit);
        }
        for (const unit of outdoors.aircraft) {
            this.expose(unit);
        }
        for (const unit of outdoors.infantry) {
            this.expose(unit);
        }
        for (const entry of this.entries.values()) {
            if (entry.seen !== this.frame) {
                this.drop(entry);
            }
        }
        elements.dt = frame.dt;
        this.litter.update(frame.dt);
        kit.canopies.update(frame.dt, elements.time);
        covers.end();
        kit.end();
    }
    rehearse(): void {
        // Models show the weather on themselves.
        if (!viewFrame.isSolid) {
            this.covers.rehearse();
        }
    }
    onQualityChange(profile: QualityProfile): void {
        this.elements?.applyQuality();
        this.kit?.applyQuality();
        if (profile.tier === EffectsQuality.Minimal) {
            this.clear();
        }
    }
    dispose(): void {
        this.clear();
        senses.end();
        this.things?.dispose();
        this.outdoors = undefined;
        this.kit?.dispose();
        this.covers?.dispose();
    }
    private expose(unit: any): void {
        if (!unit.isSpawned || unit.isDestroyed) {
            return;
        }
        let entry = this.entries.get(unit);
        const drawn = this.getDrawn(unit);
        if (entry && entry.exposed.drawn !== drawn) {
            this.drop(entry);
            entry = undefined;
        }
        if (!entry) {
            const exposed = drawn?.poseObj && this.entries.size < MAX_UNITS[this.ctx.quality.tier] ? this.create(unit, drawn) : undefined;
            if (!exposed) {
                return;
            }
            entry = { unit, exposed, seen: 0, waited: 0, share: 0 };
            this.entries.set(unit, entry);
        }
        const { exposed } = entry;
        entry.seen = this.frame;
        entry.waited += this.frameSeconds;
        if (entry.waited < exposed.patience * entry.share && exposed.isStill()) {
            return;
        }
        this.elements.dt = entry.waited;
        entry.waited = 0;
        // Those who come into view together do not all wait for the same frame.
        entry.share = entry.share ? 1 : (1 + ((Number(unit.id) || 0) % 8)) / 8;
        exposed.update();
    }
    private create(unit: any, drawn: any): Exposed | undefined {
        if (unit.isInfantry()) {
            return new Person(unit, drawn, this.kit, this.covers, this.hats);
        }
        const profile = this.profiles.get(unit);
        const isAnimal = profile.drive === Drive.Fins;
        return isAnimal || unit.rules.missileSpawn ? undefined : new Machine(unit, drawn, profile, this.kit);
    }
    private fire(unit: any, weapon: any): void {
        const entry = this.entries.get(unit);
        if (entry) {
            const facing = weapon?.getMuzzleFacing?.() ?? unit.direction ?? 0;
            entry.exposed.fire(facing * RADIANS, weapon?.rules?.damage ?? 0);
        }
    }
    private blast({ x, z, power }: Blast): void {
        const reach = BLAST_REACH * Math.sqrt(power);
        for (const { exposed } of this.entries.values()) {
            const place = exposed.drawn.getPosition();
            const far = Math.hypot(place.x - x, place.z - z);
            if (far < reach) {
                exposed.shake((1 - far / reach) * Math.min(2, power));
            }
        }
    }
    private drop({ unit, exposed }: Entry): void {
        this.entries.delete(unit);
        exposed.leave();
    }
    private clear(): void {
        this.entries.forEach((entry) => this.drop(entry));
        this.hats?.clear();
        this.kit?.canopies.clear();
        this.kit?.begin();
        this.kit?.end();
        this.covers?.begin();
        this.covers?.end();
    }
}
