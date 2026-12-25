import { Coords } from "@/game/Coords";
import { Animation, GroundRule, ParticleType } from "../core/ParticlePool";
import { PIXEL_RISE, SpriteFlag } from "../core/SpriteBatch";
import type { VfxContext } from "../core/VfxContext";
import type { CanopySource } from "../drop/CanopySource";
import type { FallingCloth } from "./dying/Victim";
import { Canopies } from "./Canopies";
import { MASTER_INKS } from "./goreSprites";
import type { Figure } from "./dying/FigureArt";
import type { Chute, ShownPicture, SoldierArt } from "./SoldierArt";
import { thud } from "./thud";
/** The match draws a parachute that far above the feet of its soldier. */
const HANGING = Coords.tileHeightToWorld(1);
const CLOTH_SECONDS = 100;
/** Seconds in which the model of a canopy falls together once the man below it is down. */
export const COLLAPSING = 1.1;
/** Cloth that is going to lie on the ground in a moment. */
interface Landing {
    readonly chute: Chute;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** What still comes down there. */
    readonly cloth?: FallingCloth;
    wait: number;
}
/** Parachutes of those who died on the way down: the wind carries them off, and the cloth stays where it comes to the ground. */
export class EmptyChutes {
    private types = new Map<string, ParticleType>();
    private landings: Landing[] = [];
    /** Those of the 3D view. */
    private readonly canopies: Canopies;
    constructor(private ctx: VfxContext, private art: SoldierArt) {
        this.canopies = new Canopies(ctx);
    }
    clear(): void {
        this.canopies.clear();
    }
    /**
     * @param shown The parachute as the match shows it, or a drawn one
     * @param wasHeld A dead man hung on it until now
     * @param cloth Its model, if there was one above him
     */
    release(x: number, y: number, z: number, shown?: ShownPicture, wasHeld = false, cloth?: FallingCloth): void {
        // His own one flies on, and lies on the ground afterwards.
        if ((this.ctx as VfxContext & { canopies?: CanopySource }).canopies?.isShown) {
            return;
        }
        const chute = this.art.chute(shown);
        if (chute && wasHeld && this.ctx.models.isShown) {
            // The model above him is still there, see `VictimLayer`.
            this.landings.push({ chute, x, y, z, cloth, wait: COLLAPSING });
            return;
        }
        if (chute && !this.canopies.drop(x, y, z)) {
            this.ctx.particles.spawn(this.getType(chute), x, y + HANGING + (chute.rise - (wasHeld ? chute.gap : 0)) * PIXEL_RISE, z);
        }
    }
    update(dt: number): void {
        const { ground } = this.ctx;
        this.landings = this.landings.filter((landing) => {
            const { chute, y, cloth } = landing, { x, z } = cloth ?? landing;
            landing.wait -= dt;
            // One takes over from the other in the same frame.
            const isWaiting = cloth ? !cloth.isDown : landing.wait > 0;
            if (!isWaiting && !this.canopies.drop(x, ground.floorY(x, z, y), z, 0)) {
                this.land(chute, x, ground.floorY(x, z, y), z);
            }
            return isWaiting;
        });
        this.canopies.update(dt);
    }
    /** The same while somebody hangs on it. */
    findOpen(shown?: ShownPicture): Figure | undefined {
        const chute = this.art.chute(shown);
        return chute && {
            sprite: chute.flutter, image: 0, palette: chute.palette, inks: MASTER_INKS, flags: SpriteFlag.None, dx: 0,
            dy: chute.gap - chute.rise - HANGING / PIXEL_RISE,
        };
    }
    private getType(chute: Chute): ParticleType {
        const { flutter, palette } = chute;
        const key = `${flutter.name}:${palette}`;
        let type = this.types.get(key);
        if (!type) {
            type = new ParticleType({
                sprite: flutter, palettes: [palette], life: [22, 26], coverage: [1, 1, 1, 1, 0], animation: Animation.Loop, fps: 4,
                gravity: 300, drag: 1.8, wind: 0.7, ground: GroundRule.Die, priority: 2,
                onGround: (x, y, z) => this.land(chute, x, y, z),
            });
            this.types.set(key, type);
        }
        return type;
    }
    private land({ cloth, palette }: Chute, x: number, y: number, z: number): void {
        const { decals, ground, random } = this.ctx;
        if (ground.isAwash(x, z, y)) {
            thud(this.ctx, x, y, z, 0.3);
            return;
        }
        const flags = random.chance(0.5) ? SpriteFlag.FlipX : SpriteFlag.None;
        decals.add({ sprite: cloth, image: 0, palette, x, y, z, flags, seconds: CLOTH_SECONDS, models: ["PC_CLOTH"] });
    }
}
