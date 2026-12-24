import type { QualityProfile } from "@/performance/quality/VisualQuality";
import { getGlowColor } from "../beams/HotSpot";
import { Mirage } from "../beams/Mirage";
import { PIXEL_RISE } from "../core/SpriteBatch";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import type { BeamColors } from "./beamColors";
import type { Anchor } from "./electricity";
import { MatchEvents } from "./matchEvents";
import { RadiationField } from "./RadiationField";
import type { Point } from "./ScreenLine";
import { Sweep } from "./shimmer";
import { Shots } from "./shots";
import { Stage } from "./Stage";
import { SuperWeapons } from "./superWeapons";
import { UnitStates } from "./unitStates";
import type { ObjectShape } from "./weaponEnergy";
/** Beams, electricity, radiation, jumps through time and super weapons. */
export class EnergyModule implements VfxModule {
    readonly name = "energy";
    readonly radiation = new RadiationField();
    stage!: Stage;
    shots!: Shots;
    superWeapons!: SuperWeapons;
    private ctx!: VfxContext;
    private states?: UnitStates;
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        this.stage = new Stage(ctx);
        this.shots = new Shots(this.stage);
        this.superWeapons = new SuperWeapons(this.stage);
    }
    connect(world: VfxWorld): void {
        this.stage.isRevealed = world.isRevealed;
        this.states = new UnitStates(this.stage, world);
        new MatchEvents(world, this);
    }
    update(frame: VfxFrame): void {
        const { stage } = this;
        const { dt } = frame;
        stage.begin(frame);
        this.states?.update(dt);
        this.superWeapons.update(dt);
        stage.play(dt);
        this.radiation.update(stage, dt);
        stage.end();
    }
    onQualityChange(profile: QualityProfile): void {
        this.stage.setQuality(profile);
    }
    dispose(): void {
        this.radiation.clear();
        this.superWeapons.dispose();
        this.stage.dispose();
    }
    /** Something hides, shows itself or changes its look. */
    shimmer(anchor: Anchor, shape: ObjectShape, appears: boolean, colors: BeamColors): void {
        const { stage: { beams }, ctx: { random, signals } } = this, place = anchor();
        if (beams.isOn) {
            beams.add(new Mirage(anchor, 60 + shape.width * 2.6, 60 + shape.height * 5, appears, getGlowColor(colors.bright), random.range(1, 90)));
            if (place) {
                signals.energy.emit({ x: place.x, y: place.y + 60, z: place.z, noise: "mirageShift", strength: 1 });
            }
            return;
        }
        this.stage.add(new Sweep(anchor, shape, appears, colors));
    }
    /** The canopy opens with a jerk and presses the air out below its rim. */
    openParachute({ x, y, z }: Point): void {
        const { kit, random, particles } = this.ctx;
        const rim = y + 40 * PIXEL_RISE;
        const wisps = this.ctx.amount(6);
        for (let i = 0; i < wisps; i++) {
            const angle = ((i + random.next()) / wisps) * Math.PI * 2;
            const dirX = Math.cos(angle);
            const dirZ = Math.sin(angle);
            particles.spawn(kit.wisp, x + dirX * 90, rim, z + dirZ * 90, dirX * 260, random.range(-120, -20), dirZ * 260, 1,
                this.ctx.palette.row("steam"));
        }
    }
}
