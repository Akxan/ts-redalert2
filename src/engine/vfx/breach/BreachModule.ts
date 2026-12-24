import { Loose } from '@/game/breach/GroundPlan';
import { EventType } from '@/game/event/EventType';
import type { RockDamageEvent } from '@/game/event/RockDamageEvent';
import type { TerrainBreachEvent } from '@/game/event/TerrainBreachEvent';
import { TerrainType } from '../../type/TerrainType';
import type { QualityProfile } from '@/performance/quality/VisualQuality';
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from '../core/VfxContext';
import { rockMap } from './RockMap';
import { rubbleField } from './rubble/RubbleField';
const TILE = 256;
/** Stages of a wall until it falls, see `RockDamageEvent`. */
const STAGES = 4;
/** Clouds of dust and stones for every cell that moves. */
const PUFFS = 1.2, CHIPS = 1.5;
const LOOSE: Partial<Record<TerrainType, Loose>> = { [TerrainType.Rubble]: Loose.Rubble, [TerrainType.Gravel]: Loose.Gravel, [TerrainType.Dirt]: Loose.Cleared };
/** Rock that cracks and comes down: cracks, dust, stones. */
export class BreachModule implements VfxModule {
    readonly name = 'breach';
    private ctx!: VfxContext;
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        rockMap.open(ctx.ground.width, ctx.ground.height);
        rubbleField.open(ctx);
    }
    connect(world: VfxWorld): void {
        world.on(EventType.RockDamage, (event: RockDamageEvent) => this.handleCrack(event));
        world.on(EventType.TerrainBreach, (event: TerrainBreachEvent) => this.handleBreach(event));
        rubbleField.connect(world);
    }
    update(frame: VfxFrame): void {
        rockMap.update(frame.dt);
        rubbleField.update(frame);
    }
    onQualityChange(profile: QualityProfile): void {
        rubbleField.setQuality(profile);
    }
    dispose(): void {
        rockMap.close();
        rubbleField.close();
    }
    private handleCrack({ tile: { rx, ry }, stage }: RockDamageEvent): void {
        const { ground, kit } = this.ctx, x = (rx + 0.5) * TILE, z = (ry + 0.5) * TILE;
        rockMap.crack(rx, ry, stage / STAGES);
        kit.burst(kit.dust, this.ctx.amount(3), x, ground.groundY(x, z), z, 60, 40, 1, kit.surfaceRow(ground.surfaceAt(x, z)));
    }
    private handleBreach(event: TerrainBreachEvent): void {
        const { cells } = event;
        rubbleField.breach(event);
        const { ground, kit, palette } = this.ctx, row = palette.row('dust');
        for (const { tile: { rx, ry }, before, after } of cells) {
            const x = (rx + 0.5) * TILE, z = (ry + 0.5) * TILE, y = ground.groundY(x, z), move = Math.abs(after.z - before.z);
            rockMap.breakOpen(rx, ry, LOOSE[after.terrainType] ?? Loose.None);
            if (move) {
                kit.burst(kit.dust, this.ctx.amount(PUFFS), x, y + 20, z, 110, 120, 2, row);
                kit.burst(kit.chip, this.ctx.amount(CHIPS), x, y + 30, z, 160, 320, 1, row);
            }
        }
    }
}
