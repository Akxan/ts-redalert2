import { Loose } from '@/game/breach/GroundPlan';
import { BreachCause } from '@/game/breach/groundTypes';
import { EventType } from '@/game/event/EventType';
import type { RockDamageEvent } from '@/game/event/RockDamageEvent';
import type { TerrainBreachEvent } from '@/game/event/TerrainBreachEvent';
import type { QualityProfile } from '@/performance/quality/VisualQuality';
import { TerrainType } from '../../type/TerrainType';
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from '../core/VfxContext';
import { BoulderBreak } from './BoulderBreak';
import { boulderMap } from './BoulderMap';
import { CliffFall } from './CliffFall';
import { HullJolts } from './HullJolts';
import { rockMap } from './RockMap';
import { RockScene } from './RockScene';
import { rubbleField } from './rubble/RubbleField';
import { WallCracks } from './WallCracks';
const LOOSE: Partial<Record<TerrainType, Loose>> = { [TerrainType.Rubble]: Loose.Rubble, [TerrainType.Gravel]: Loose.Gravel, [TerrainType.Dirt]: Loose.Cleared };
/** Rock that cracks and comes down: cracks, falling blocks, dust, noise. */
export class BreachModule implements VfxModule {
    readonly name = 'breach';
    private scene!: RockScene;
    private cracks!: WallCracks;
    private cliffs!: CliffFall;
    private boulders!: BoulderBreak;
    private hulls!: HullJolts;
    init(ctx: VfxContext): void {
        rockMap.open(ctx.ground.width, ctx.ground.height);
        rubbleField.open(ctx);
        const scene = this.scene = new RockScene(ctx);
        rubbleField.hits.on((hit) => scene.land(hit));
        this.cracks = new WallCracks(scene);
        this.cliffs = new CliffFall(scene);
        this.boulders = new BoulderBreak(scene);
        this.hulls = new HullJolts(ctx);
    }
    connect(world: VfxWorld): void {
        this.scene.connect(world);
        this.hulls.connect(world);
        world.on(EventType.ObjectUnspawn, ({ gameObject }) => this.boulders.watch(gameObject));
        world.on(EventType.RockDamage, (event: RockDamageEvent) => this.handleCrack(event));
        world.on(EventType.TerrainBreach, (event: TerrainBreachEvent) => this.handleBreach(event));
        rubbleField.connect(world);
    }
    update(frame: VfxFrame): void {
        const { dt } = frame;
        rockMap.update(dt);
        rubbleField.update(frame);
        this.boulders.update(dt);
        this.scene.update(dt);
        this.hulls.update(dt);
    }
    /** What the first cliff that falls needs, before the match begins. */
    rehearse(): void {
        this.scene.rehearse();
        rubbleField.rehearse();
    }
    onQualityChange(profile: QualityProfile): void {
        this.scene.clear();
        rubbleField.setQuality(profile);
    }
    dispose(): void {
        this.scene.dispose();
        boulderMap.clear();
        rockMap.close();
        rubbleField.hits.clear();
        rubbleField.close();
    }
    private handleCrack(event: RockDamageEvent): void {
        event.direction ? this.cracks.crack(event) : this.boulders.crack(event);
    }
    private handleBreach(event: TerrainBreachEvent): void {
        const { cells, cause } = event;
        for (const { tile: { rx, ry }, after } of cells) {
            rockMap.breakOpen(rx, ry, LOOSE[after.terrainType] ?? Loose.None);
        }
        if (cause === BreachCause.Rock) {
            // Fences and boxes leave boards, not stones.
            this.boulders.shatter(event) && rubbleField.breach(event);
            return;
        }
        rubbleField.breach(event);
        this.scene.settle(cells);
        this.hulls.drop(event);
        this.boulders.drop(event);
        this.cliffs.collapse(event);
    }
}
