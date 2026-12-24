import { PACE } from '@/engine/view3d/things/proportions';
import { TerrainType } from '../../type/TerrainType';
import { BodyType } from '../core/BodyPool';
import type { VfxContext, VfxWorld } from '../core/VfxContext';
import type { Blast, RockShot } from '../core/VfxSignals';
import type { RockDust } from './fall/RockDust';
import { findRocks, type RockSide } from './findRocks';
const TILE = 256;
/** World units around an explosion in which rock is chipped, for one of power 1, and at most. */
const REACH = 210, MOST_REACH = 760;
/** Kinds of explosions that break stone. */
const BREAKING: ReadonlySet<Blast['kind']> = new Set(['shell', 'building', 'nuke']);
/** Below this power it is a bullet or a grenade: it only scratches. */
const LEAST_POWER = 0.25;
/** Hits that are shown at once and how fast there is room for new ones: in a great battle one does not see each of them. */
const MOST_HITS = 14, HITS_PER_SECOND = 22, MOST_BULLETS = 12, BULLETS_PER_SECOND = 24;
/** Of the middle of a boulder from its cell, in world units. */
const BOULDER_REACH = 105;
/** Where something was chipped off. */
interface Chipped {
    x: number;
    y: number;
    z: number;
    outX: number;
    outZ: number;
    /** 1 = the shell of a tank right in it. */
    force: number;
}
/** A shell that hits rock tears pieces out of it: splinters, dust, and sparks where its steel scrapes along. */
export class RockHits {
    private readonly chunk: BodyType;
    private readonly splinter: BodyType;
    private room = MOST_HITS;
    /** The same for bullets. */
    private grit = MOST_BULLETS;
    private world?: VfxWorld;
    constructor(private readonly ctx: VfxContext, private readonly dust: RockDust) {
        const { palette, kit: { sprites } } = ctx, stone = { sprite: sprites.chip, palette: palette.row('dust'), friction: 0.55, after: 'vanish' as const };
        const clatter = (size: number): BodyType['onImpact'] => ({ x, y, z, speed, surface, contact }) => {
            if (contact < 3 && speed > 110) {
                ctx.signals.clatter.emit({ x, y, z, speed: speed * size, material: 'stone', surface });
            }
        };
        this.chunk = new BodyType({ ...stone, size: 2, radius: 15, weight: 1.3, bounce: 0.3, rest: 9, onImpact: clatter(1), models: [{ model: 'PC_STONE', size: 1.25 }, 'PC_STONE', { model: 'PC_STONE', size: 1.7 }] });
        this.splinter = new BodyType({ ...stone, radius: 7, weight: 0.8, bounce: 0.36, shadow: false, rest: 5, onImpact: clatter(0.6), models: ['PC_PEBBLE', { model: 'PC_PEBBLE', size: 1.5 }, { model: 'PC_STONE', size: 0.6 }] });
    }
    connect(world: VfxWorld): void {
        this.world = world;
        this.ctx.signals.blast.on((blast) => this.strike(blast));
    }
    update(dt: number): void {
        this.room = Math.min(MOST_HITS, this.room + HITS_PER_SECOND * dt);
        this.grit = Math.min(MOST_BULLETS, this.grit + BULLETS_PER_SECOND * dt);
    }
    /** Pieces of rock that fly out of a place. @param count Of the larger ones */
    scatter({ x, y, z, outX, outZ, force }: Chipped, count: number): void {
        const { random, bodies } = this.ctx, row = this.dust.rowAt(x, z), strength = Math.sqrt(force);
        for (let i = this.ctx.amount(count * 2.6); i > 0; i--) {
            const isLarge = i % 5 === 0, speed = random.range(isLarge ? 60 : 120, isLarge ? 330 : 620) * strength, side = random.spread(0.85);
            bodies.spawn(isLarge ? this.chunk : this.splinter, x + outX * 10, y, z + outZ * 10,
                (outX * random.range(0.35, 1) - outZ * side) * speed * PACE, random.range(-20, isLarge ? 420 : 640) * strength * PACE, (outZ * random.range(0.35, 1) + outX * side) * speed * PACE, -1, row);
        }
    }
    /** A bullet: some grit, and a breath of dust. */
    graze({ x, y, z, nx, nz }: RockShot): void {
        if (this.grit < 1 || !this.ctx.view.contains(x, y, z, 100)) {
            return;
        }
        this.grit--;
        this.dust.burst(x + nx * 6, y, z + nz * 6, nx, nz, 0.3, 1.3);
        this.scatter({ x, y, z, outX: nx, outZ: nz, force: 0.1 }, 0.7);
    }
    private strike(blast: Blast): void {
        const { power, kind, x, y, z } = blast, { ground, view } = this.ctx;
        if (power < LEAST_POWER || !BREAKING.has(kind) || this.room < 1 || !this.world?.isRevealed(x, z) || !view.contains(x, y, z, MOST_REACH)) {
            return;
        }
        const reach = Math.min(MOST_REACH, REACH * Math.sqrt(power)), most = Math.min(6, 1 + Math.floor(power / 2));
        findRocks(ground, x, z, reach).slice(0, most).forEach((side) => this.chip(this.touch(side, blast, reach)));
        this.findBoulders(blast, Math.min(TILE, reach * 0.7)).slice(0, most).forEach((place) => this.chip(place));
        if (power > 0.5 && this.isRocky(x, z)) {
            this.chip({ x, y: ground.groundY(x, z) + 8, z, outX: 0, outZ: 0, force: power });
        }
    }
    private chip(place: Chipped): void {
        const { x, y, z, outX, outZ, force } = place, { random, particles, kit, signals } = this.ctx;
        if (this.room < 1 || force < 0.06) {
            return;
        }
        this.room--;
        const strength = Math.sqrt(force), size = 0.65 + 0.45 * strength;
        this.dust.burst(x + outX * 14, y, z + outZ * 14, outX, outZ, size, 2 + 3.4 * strength);
        this.scatter(place, 1.4 + 3.2 * strength);
        for (let i = this.ctx.amount(3 + 6 * strength); i > 0; i--) {
            const speed = random.range(160, 620) * strength, side = random.spread(1.1);
            particles.spawn(kit.spark, x + outX * 8, y, z + outZ * 8, (outX * random.next() - outZ * side) * speed, random.range(-60, 520) * strength, (outZ * random.next() + outX * side) * speed);
        }
        signals.rock.emit({ x, y, z, kind: 'hit', size: force });
    }
    /** Where a wall is hit: at the height of the explosion, or right below its edge if that was on top of it. */
    private touch({ x, z, low, top, outX, outZ, distance }: RockSide, blast: Blast, reach: number): Chipped {
        const { random } = this.ctx, isAbove = (blast.x - x) * outX + (blast.z - z) * outZ < 0;
        const y = isAbove ? top - random.range(6, 60) : Math.min(top - 20, Math.max(low + 20, blast.y + random.range(20, 90)));
        return { x, y, z, outX, outZ, force: blast.power * Math.max(0, 1 - 0.8 * distance / reach) };
    }
    private findBoulders({ x, z, power }: Blast, reach: number): Chipped[] {
        const { map } = this.world!.game, { ground } = this.ctx, found: Chipped[] = [];
        for (let ry = Math.floor((z - reach) / TILE); ry <= Math.floor((z + reach) / TILE); ry++) {
            for (let rx = Math.floor((x - reach) / TILE); rx <= Math.floor((x + reach) / TILE); rx++) {
                const tile = map.tiles.getByMapCoords(rx, ry), isBoulder = tile && map.getObjectsOnTile(tile).some((thing: any) => thing.isOverlay() && thing.rules.isARock);
                if (!isBoulder) {
                    continue;
                }
                const wayX = x - (rx + 0.5) * TILE, wayZ = z - (ry + 0.5) * TILE, way = Math.hypot(wayX, wayZ), angle = this.ctx.random.range(0, 2 * Math.PI);
                const outX = way > 12 ? wayX / way : Math.cos(angle), outZ = way > 12 ? wayZ / way : Math.sin(angle), far = Math.min(BOULDER_REACH, way * 0.8);
                const px = (rx + 0.5) * TILE + outX * far, pz = (ry + 0.5) * TILE + outZ * far;
                found.push({ x: px, y: ground.groundY(px, pz) + this.ctx.random.range(35, 95), z: pz, outX, outZ, force: power * Math.max(0.15, 1 - way / (reach + TILE / 2)) });
            }
        }
        return found.sort((a, b) => b.force - a.force);
    }
    private isRocky(x: number, z: number): boolean {
        const type = this.world!.game.map.tiles.getByMapCoords(Math.floor(x / TILE), Math.floor(z / TILE))?.terrainType;
        return type === TerrainType.Rock1 || type === TerrainType.Rock2;
    }
}
