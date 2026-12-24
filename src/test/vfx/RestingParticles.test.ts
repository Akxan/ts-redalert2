import { expect, test } from 'bun:test';
import { Animation, GroundRule, ParticleType } from '@/engine/vfx/core/ParticlePool';
import type { SpriteBatch } from '@/engine/vfx/core/SpriteBatch';
import { countCalls } from './countCalls';
import { createPools } from './fixture';

// These tests count work and do not measure time: what lies on the ground has to cost next to nothing, and to stay where it was.
const FRAMES = 60;
const CHIPS = 200;

/**
 * Chips that are thrown up, fall down and stay on the ground for seconds.
 * @param isWatched Somebody wants to know whenever one touches the ground, so none of them ever rests
 */
function throwChips(isWatched: boolean) {
    const world = createPools(12, (rx) => ({ z: rx > 6 ? 1 : 0 }), CHIPS);
    const chip = new ParticleType({
        sprite: world.sprite, palettes: [0], life: [6, 9], animation: Animation.Still, gravity: 1500, drag: 0.4, ground: GroundRule.Bounce, bounce: 0.3,
        turned: true, spin: 12, ...(isWatched && { onGround: () => { } }),
    });
    for (let i = 0; i < CHIPS; i++) {
        world.particles.spawn(chip, 1400 + i * 4, 120 + (i % 7), 900 + ((i * 37) % 700), ((i % 11) - 5) * 30, 200 + (i % 90), ((i % 7) - 3) * 40);
    }
    return world;
}
function draw({ particles, batch, view }: ReturnType<typeof createPools>): Float32Array {
    view.centerX = view.toScreenX(1800, 1250);
    view.centerY = view.toScreenY(1800, 0, 1250);
    view.halfWidth = view.halfHeight = 2000;
    batch.begin();
    particles.draw(batch, batch, batch);
    return (batch as unknown as { positions: Float32Array } & SpriteBatch).positions.slice(0, batch.count * 4);
}

test('chips that lie on the ground hardly ever ask where it is', () => {
    const { particles, ground } = throwChips(false);
    for (let i = 0; i < FRAMES * 3; i++) {
        particles.update(1 / FRAMES);
    }
    const looks = countCalls(ground, ['floorY'], () => {
        for (let i = 0; i < FRAMES; i++) {
            particles.update(1 / FRAMES);
        }
    });
    expect(particles.count).toBe(CHIPS);
    expect(looks).toBeLessThanOrEqual((CHIPS * FRAMES) / 4);
});

test('they fly and lie exactly as if they looked in every frame', () => {
    const resting = throwChips(false), watched = throwChips(true);
    for (let i = 0; i < FRAMES * 8; i++) {
        resting.particles.update(1 / FRAMES);
        watched.particles.update(1 / FRAMES);
        expect(resting.particles.count).toBe(watched.particles.count);
        expect(draw(resting)).toEqual(draw(watched));
    }
});

test('they fall into a crater that opens below them, and rise with its rim', () => {
    for (const depth of [-90, 30]) {
        const world = throwChips(false);
        for (let i = 0; i < FRAMES * 3; i++) {
            world.particles.update(1 / FRAMES);
        }
        const before = draw(world);
        world.ground.relief = () => depth;
        // They bounce once more when they have fallen.
        for (let i = 0; i < FRAMES * 2; i++) {
            world.particles.update(1 / FRAMES);
        }
        const after = draw(world);
        expect(after.length).toBe(before.length);
        for (let i = 1; i < before.length; i += 4) {
            expect(after[i] - before[i]).toBeCloseTo(depth, 2);
        }
    }
});
