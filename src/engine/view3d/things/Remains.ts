import type { TerrainSurface } from '@/engine/vfx/core/Terrain';
import { getMuddy } from '@/engine/vfx/core/pieces/mire';
import type { GroundModel } from '@/engine/vfx/core/GroundModel';
import { EffectsQuality, type QualityProfile } from '@/performance/quality/VisualQuality';
import type { PressField } from '../ground/PressField';
import type { Figure } from '../model/Figure';
import type { FigureField } from '../model/FigureField';
import type { ClipPlayer } from './ClipPlayer';
import type { Cover } from './Cover';
import type { Moment } from './Skin';
interface Body {
    figure: Figure;
    /** Plays the rest of the fall. */
    player?: ClipPlayer;
    /** Snow falls on it until it is hidden, rain makes it wet. */
    cover?: Cover;
    isBurnt: boolean;
    /** Seconds until the ground takes it in. */
    left: number;
}
const MOST: Record<QualityProfile['tier'], number> = {
    [EffectsQuality.Minimal]: 8, [EffectsQuality.Low]: 16, [EffectsQuality.Medium]: 40, [EffectsQuality.High]: 80, [EffectsQuality.Ultra]: 130,
};
const SECONDS = 150;
/** Snow that lies on somebody who does not move any more: more than 1 hides him. */
const MOST_SNOW = 1.5;
const SINKING = 5;
const DEPTH = 34;
/** Of a body on the ground, in world units. */
const LENGTH = 92;
/** Soot on somebody who dies in a fire, and seconds until all of it is there. */
const BURNT = 0.8;
const CHARRING = 1.6;
export function char(soot: number, dt: number): number {
    return Math.max(soot, Math.min(BURNT, soot + dt / CHARRING));
}
/** The dead lie where they fell for a while. Then the ground takes them in, so that a long match stays fluent. */
export class Remains {
    private readonly bodies: Body[] = [];
    private most = MOST[EffectsQuality.High];
    constructor(private readonly figures: FigureField, private readonly press: Pick<PressField, 'press'>, private readonly terrain?: Pick<TerrainSurface, 'mudAt'>,
        private readonly ground?: Pick<GroundModel, 'carry' | 'breaksAt'>) { }
    set quality({ tier }: QualityProfile) {
        this.most = MOST[tier];
    }
    /** Takes over a figure that nobody moves any more. */
    add(figure: Figure, player?: ClipPlayer, seconds = SECONDS, cover?: Cover, isBurnt = false): void {
        if (cover) {
            cover.most = MOST_SNOW;
        }
        this.bodies.push({ figure, player, cover, isBurnt, left: seconds });
        // The oldest ones go first.
        for (let i = 0; i < this.bodies.length - this.most; i++) {
            this.bodies[i].left = Math.min(this.bodies[i].left, SINKING);
        }
    }
    update({ dt }: Moment): void {
        const { bodies, ground } = this;
        for (let i = bodies.length - 1; i >= 0; i--) {
            const body = bodies[i], { figure, player, cover } = body;
            if (cover) {
                cover.update(dt);
                cover.apply(figure);
                figure.mud = getMuddy(figure.mud, this.terrain?.mudAt(figure.place.x, figure.place.z) ?? 0, dt);
            }
            if (body.isBurnt) {
                figure.soot = char(figure.soot, dt);
            }
            if (player) {
                player.step(dt, 0);
                if (figure.isInView) {
                    figure.pose.reset();
                    player.apply(figure);
                    figure.pose.compute();
                    if (player.isOver) {
                        body.player = undefined;
                    }
                }
            }
            if (ground?.carry(figure.place) && ground.breaksAt(figure.place.x, figure.place.z)) {
                // The rubble buries it.
                body.left = Math.min(body.left, SINKING);
            }
            body.left -= dt;
            this.press.press(figure.place.x, figure.place.z, LENGTH / 2);
            if (body.left < SINKING) {
                figure.place.y -= dt / SINKING * DEPTH;
                if (body.left <= 0) {
                    this.figures.remove(figure);
                    bodies.splice(i, 1);
                }
            }
        }
    }
    clear(): void {
        this.bodies.splice(0).forEach(({ figure }) => this.figures.remove(figure));
    }
}
