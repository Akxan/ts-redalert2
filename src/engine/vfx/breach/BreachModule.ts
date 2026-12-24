import { Loose } from '@/game/breach/GroundPlan';
import { EventType } from '@/game/event/EventType';
import type { RockDamageEvent } from '@/game/event/RockDamageEvent';
import type { TerrainBreachEvent } from '@/game/event/TerrainBreachEvent';
import { TerrainType } from '../../type/TerrainType';
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from '../core/VfxContext';
import { rockMap } from './RockMap';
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
    private world?: VfxWorld;
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        rockMap.open(ctx.ground.width, ctx.ground.height);
    }
    connect(world: VfxWorld): void {
        this.world = world;
        world.on(EventType.RockDamage, (event: RockDamageEvent) => this.handleCrack(event));
        world.on(EventType.TerrainBreach, (event: TerrainBreachEvent) => this.handleBreach(event));
    }
    update({ dt }: VfxFrame): void {
        rockMap.update(dt);
    }
    dispose(): void {
        rockMap.close();
    }
    private handleCrack({ tile: { rx, ry }, stage }: RockDamageEvent): void {
        const { ground, kit } = this.ctx, x = (rx + 0.5) * TILE, z = (ry + 0.5) * TILE;
        rockMap.crack(rx, ry, stage / STAGES);
        // The rock remembers it, but dust would tell of a fight that nobody sees.
        if (this.world?.isRevealed(x, z)) {
            kit.burst(kit.dust, this.ctx.amount(3), x, ground.groundY(x, z), z, 60, 40, 1, kit.surfaceRow(ground.surfaceAt(x, z)));
        }
    }
    private handleBreach({ cells }: TerrainBreachEvent): void {
        const { ground, kit, palette } = this.ctx, row = palette.row('dust');
        for (const { tile: { rx, ry }, before, after } of cells) {
            const x = (rx + 0.5) * TILE, z = (ry + 0.5) * TILE, y = ground.groundY(x, z), move = Math.abs(after.z - before.z);
            rockMap.breakOpen(rx, ry, LOOSE[after.terrainType] ?? Loose.None);
            if (move && this.world?.isRevealed(x, z)) {
                kit.burst(kit.dust, this.ctx.amount(PUFFS), x, y + 20, z, 110, 120, 2, row);
                kit.burst(kit.chip, this.ctx.amount(CHIPS), x, y + 30, z, 160, 320, 1, row);
            }
        }
    }
}
