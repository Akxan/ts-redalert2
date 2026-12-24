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
import { rockMap } from './RockMap';
import { RockScene } from './RockScene';
import { WallCracks } from './WallCracks';
const LOOSE: Partial<Record<TerrainType, Loose>> = { [TerrainType.Rubble]: Loose.Rubble, [TerrainType.Gravel]: Loose.Gravel, [TerrainType.Dirt]: Loose.Cleared };
/** Rock that cracks and comes down: cracks, falling blocks, dust, noise. */
export class BreachModule implements VfxModule {
    readonly name = 'breach';
    private scene!: RockScene;
    private cracks!: WallCracks;
    private cliffs!: CliffFall;
    private boulders!: BoulderBreak;
    init(ctx: VfxContext): void {
        rockMap.open(ctx.ground.width, ctx.ground.height);
        const scene = this.scene = new RockScene(ctx);
        this.cracks = new WallCracks(scene);
        this.cliffs = new CliffFall(scene);
        this.boulders = new BoulderBreak(scene);
    }
    connect(world: VfxWorld): void {
        this.scene.connect(world);
        world.on(EventType.ObjectUnspawn, ({ gameObject }) => this.boulders.watch(gameObject));
        world.on(EventType.RockDamage, (event: RockDamageEvent) => this.handleCrack(event));
        world.on(EventType.TerrainBreach, (event: TerrainBreachEvent) => this.handleBreach(event));
    }
    update({ dt }: VfxFrame): void {
        rockMap.update(dt);
        this.boulders.update(dt);
        this.scene.update(dt);
    }
    onQualityChange(_profile: QualityProfile): void {
        this.scene.clear();
    }
    dispose(): void {
        this.scene.dispose();
        boulderMap.clear();
        rockMap.close();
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
            this.boulders.shatter(event);
            return;
        }
        this.scene.settle(cells);
        this.boulders.drop(event);
        this.cliffs.collapse(event);
    }
}
