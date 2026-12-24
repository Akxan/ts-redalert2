import { BodyType } from "../../core/BodyPool";
import { NEUTRAL_TINT } from "../../core/LightGrid";
import type { LoosePiece, PieceModel } from "../../core/pieces/LoosePiece";
import { SpriteFlag } from "../../core/SpriteBatch";
import type { VfxContext, VfxWorld } from "../../core/VfxContext";
import type { LifeStage } from "../../life/LifeStage";
import { Relic, type WarSprites } from "../warSprites";
const MAX_RELICS = 96;
/** World units from the middle of a vehicle within which it runs things over. */
const WHEELS = 105;
const LOOK_SECONDS = 0.12;
/** An explosion as strong as that of a tank reaches this far, and throws things up at this speed. */
const REACH = 300;
const THROW = 300;
/** What stands there in the 3D view, and into what it falls apart when it is thrown away. */
const STANDING: Record<Relic, readonly PieceModel[]> = {
    [Relic.Rifle]: ["PC_GRAVE"],
    [Relic.Cross]: ["PC_CROSS"],
    [Relic.Crate]: ["PC_CRATE", "PC_CRATE_BROKEN"],
    [Relic.Drum]: ["PC_DRUM_BURNT", "PC_DRUM_OLIVE", "PC_DRUM_STEEL"],
    [Relic.Shells]: ["PC_SHELLS"],
    [Relic.Tyre]: ["TIRE"],
    [Relic.Sandbags]: ["PC_SANDBAGS"],
    [Relic.Embers]: ["PC_EMBERS"],
};
const PARTS: Record<Relic, readonly PieceModel[]> = {
    [Relic.Rifle]: ["PC_RIFLE_WOOD", "PC_HELMET"],
    [Relic.Cross]: [{ model: "PC_PLANK_SHORT", size: 1.1 }, { model: "PC_PLANK_SHORT", size: 0.6 }],
    [Relic.Crate]: ["PC_CRATE_BROKEN", "PC_PLANK_SHORT"],
    [Relic.Drum]: ["PC_DRUM_BURNT"],
    [Relic.Shells]: ["PC_SHELLCASE", "PC_SHELLCASE", "PC_SHELLCASE", "PC_SHELLCASE", "PC_SHELLCASE"],
    [Relic.Tyre]: ["TIRE"],
    [Relic.Sandbags]: ["PC_SANDBAG", "PC_SANDBAG", "PC_SANDBAG", "PC_SANDBAG"],
    [Relic.Embers]: ["PC_BEAM_BURNT", { model: "PC_BEAM_BURNT", size: 0.7 }, { model: "PC_BEAM_BURNT", size: 0.8 }],
};
const THINGS = Object.values(STANDING).map(([first]) => first);
interface Thing {
    x: number;
    y: number;
    z: number;
    kind: Relic;
    isFlipped: boolean;
    /** Radians around the upright axis. */
    turn: number;
    piece?: LoosePiece;
}
/** Things that soldiers left behind. Vehicles run them over, explosions throw them away. */
export class Relics {
    private things: Thing[] = [];
    private body: BodyType;
    private world?: VfxWorld;
    private clock = 0;
    constructor(private ctx: VfxContext, private stage: LifeStage, private sprites: WarSprites) {
        this.body = new BodyType({ sprite: sprites.relic, palette: ctx.palette.row("master"), radius: 34, weight: 0.8, bounce: 0.25, models: THINGS });
    }
    get count(): number {
        return this.things.length;
    }
    connect(world: VfxWorld): void {
        this.world = world;
    }
    add(x: number, z: number, kind: Relic): void {
        if (this.things.length < MAX_RELICS) {
            const { ground, random } = this.ctx;
            this.things.push({ x, y: ground.groundY(x, z), z, kind, isFlipped: random.chance(0.5), turn: random.next() * Math.PI * 2 });
        }
    }
    blast(x: number, y: number, z: number, power: number): void {
        const reach = REACH * Math.sqrt(power);
        this.take((thing) => {
            const distance = Math.hypot(thing.x - x, thing.y - y, thing.z - z);
            if (distance >= reach) {
                return false;
            }
            const speed = THROW * (1.15 - distance / reach) * Math.min(1.6, Math.sqrt(power));
            this.launch(thing, ((thing.x - x) / (distance || 1)) * speed, speed * 1.2, ((thing.z - z) / (distance || 1)) * speed);
            return true;
        });
    }
    update(dt: number): void {
        this.clock += dt;
        const { ctx, stage, sprites } = this, { ground } = ctx;
        if (ground.motion.touched.length || ground.motion.turned.length) {
            this.take((thing) => {
                ground.carry(thing);
                const isLoose = ground.breaksAt(thing.x, thing.z);
                if (isLoose) {
                    this.launch(thing, 0, 0, 0);
                }
                return isLoose;
            });
        }
        if (this.clock >= LOOK_SECONDS) {
            this.clock = 0;
            this.crush();
            this.take(({ x, z }) => ctx.ground.hasRoof(x, z));
            this.things.forEach(({ x, z, piece }) => piece?.press(x, z));
        }
        const row = ctx.palette.row("master");
        for (const thing of this.things) {
            const { x, z, kind, isFlipped, turn } = thing;
            const y = ctx.ground.groundY(x, z);
            thing.piece ??= ctx.pieces.pick(STANDING[kind]);
            if (thing.piece && ctx.models.isShown) {
                thing.piece.stand(x, y, z, turn);
            }
            else if (ctx.view.contains(x, y, z, 20)) {
                stage.put(ctx.kit.shadow, 1, row, x + 14, y, z + 4, 0.55, NEUTRAL_TINT, 1);
                stage.put(sprites.relic, kind, row, x, y, z, 1, ctx.light.tintAt(x, z), 4, isFlipped ? SpriteFlag.FlipX : SpriteFlag.None);
            }
        }
    }
    private crush(): void {
        for (const vehicle of this.things.length ? (this.world?.scan.vehicles ?? []) : []) {
            if (!vehicle.isSpawned) {
                continue;
            }
            const { x, y, z } = vehicle.position.worldPosition;
            this.take((thing) => {
                if (Math.hypot(thing.x - x, thing.z - z) > WHEELS || Math.abs(thing.y - y) > 60) {
                    return false;
                }
                const { random, particles, kit } = this.ctx;
                this.launch(thing, (thing.x - x) * 1.2, random.range(60, 130), (thing.z - z) * 1.2);
                for (let n = this.ctx.amount(5); n > 0; n--) {
                    particles.spawn(kit.chip, thing.x, thing.y + 20, thing.z, random.spread(170), random.range(90, 260), random.spread(170));
                }
                return true;
            });
        }
    }
    private launch({ x, y, z, kind }: Thing, vx: number, vy: number, vz: number): void {
        const { bodies, models, pieces, random } = this.ctx;
        if (!models.isShown) {
            bodies.spawn(this.body, x, y + 20, z, vx, vy, vz, kind);
            return;
        }
        for (const part of PARTS[kind]) {
            const force = random.range(0.6, 1.15), piece = pieces.pick([part]);
            piece?.toss(random, Math.hypot(vx, vy, vz) * force);
            bodies.spawn(this.body, x + random.spread(14), y + random.range(10, 40), z + random.spread(14),
                vx * force + random.spread(vy * 0.3), vy * force, vz * force + random.spread(vy * 0.3), kind, -1, piece);
        }
    }
    /** Hands every thing to `isTaken` and forgets those for which it answers yes. */
    private take(isTaken: (thing: Thing) => boolean): void {
        for (let i = this.things.length - 1; i >= 0; i--) {
            if (isTaken(this.things[i])) {
                this.things[i].piece?.remove();
                this.things.splice(i, 1);
            }
        }
    }
}
