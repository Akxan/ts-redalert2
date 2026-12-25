import * as THREE from "three";
import { Coords } from "@/game/Coords";
import { Animation, GroundRule, ParticleType } from "../core/ParticlePool";
import { PIXEL_RISE, SpriteFlag } from "../core/SpriteBatch";
import type { LoosePiece } from "../core/pieces/LoosePiece";
import type { VfxContext } from "../core/VfxContext";
import type { CanopySource } from "../drop/CanopySource";
import { MASTER_INKS } from "./goreSprites";
import type { Figure } from "./dying/FigureArt";
import type { Chute, ShownPicture, SoldierArt } from "./SoldierArt";
import { thud } from "./thud";
/** The match draws a parachute that far above the feet of its soldier. */
const HANGING = Coords.tileHeightToWorld(1);
const CLOTH_SECONDS = 100;
/** World units per second at which an empty one comes down, share of the wind that it follows, and how fast it does. */
const SINK_SPEED = 170;
const DRIFT = 0.7;
const FOLLOW = 1.2;
/** Radians that it swings to and fro. */
const SWAY = 0.2;
/** Seconds in which the model of a canopy falls together once the man below it is down. */
export const COLLAPSING = 1.1;
/** Cloth that is going to lie on the ground in a moment. */
interface Landing {
    readonly chute: Chute;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    wait: number;
}
/** One of the 3D view on its way down. */
interface Canopy {
    readonly chute: Chute;
    readonly piece: LoosePiece;
    x: number;
    y: number;
    z: number;
    vx: number;
    vz: number;
    age: number;
    /** Way around the upright axis, and where it is in its swing. */
    readonly turn: number;
}
const lean = new THREE.Vector3();
/** Parachutes of those who died on the way down: the wind carries them off, and the cloth stays where it comes to the ground. */
export class EmptyChutes {
    private types = new Map<string, ParticleType>();
    private canopies: Canopy[] = [];
    private landings: Landing[] = [];
    constructor(private ctx: VfxContext, private art: SoldierArt) { }
    /**
     * @param shown The parachute as the match shows it, or a drawn one
     * @param wasHeld A dead man hung on it until now
     */
    release(x: number, y: number, z: number, shown?: ShownPicture, wasHeld = false): void {
        // His own one flies on, and lies on the ground afterwards.
        if ((this.ctx as VfxContext & { canopies?: CanopySource }).canopies?.isShown) {
            return;
        }
        const chute = this.art.chute(shown);
        if (chute && wasHeld && this.ctx.models.isShown) {
            // The model above him is still there, see `VictimLayer`.
            this.landings.push({ chute, x, y, z, wait: COLLAPSING });
            return;
        }
        const piece = chute && this.ctx.pieces.pick(["PARACH"]);
        if (piece) {
            this.canopies.push({ chute, piece, x, y, z, vx: 0, vz: 0, age: 0, turn: this.ctx.random.next() * Math.PI * 2 });
        }
        else if (chute) {
            this.ctx.particles.spawn(this.getType(chute), x, y + HANGING + (chute.rise - (wasHeld ? chute.gap : 0)) * PIXEL_RISE, z);
        }
    }
    update(dt: number): void {
        const { ground, wind } = this.ctx;
        this.landings = this.landings.filter((landing) => {
            const { chute, x, y, z } = landing;
            landing.wait -= dt;
            if (landing.wait <= 0) {
                this.land(chute, x, ground.floorY(x, z, y), z);
            }
            return landing.wait > 0;
        });
        this.canopies = this.canopies.filter((canopy) => {
            const { chute, piece, age, turn } = canopy, follow = 1 - Math.exp(-FOLLOW * dt);
            canopy.age += dt;
            canopy.vx += (wind.x * DRIFT - canopy.vx) * follow;
            canopy.vz += (wind.z * DRIFT - canopy.vz) * follow;
            canopy.x += canopy.vx * dt;
            canopy.y -= SINK_SPEED * dt;
            canopy.z += canopy.vz * dt;
            const { x, y, z } = canopy, swing = SWAY * Math.sin(age * 1.9 + turn) * Math.min(1, age);
            piece.stand(x, y, z, turn, lean.set(Math.cos(turn) * swing, 1, Math.sin(turn) * swing).normalize());
            const floor = ground.floorY(x, z, y + SINK_SPEED);
            if (y > floor) {
                return true;
            }
            piece.remove();
            this.land(chute, x, floor, z);
            return false;
        });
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
