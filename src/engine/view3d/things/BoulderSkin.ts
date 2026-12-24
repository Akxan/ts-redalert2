import { boulderMap, type PiecePose, sortOf } from '@/engine/vfx/breach/BoulderMap';
import type { Figure } from '../model/Figure';
import { cutRock, type SplitRock } from './cutRock';
import { OverlaySkin } from './ScenerySkin';
import type { Moment } from './Skin';
const pose: PiecePose = { x: 0, y: 0, z: 0, axisX: 0, axisZ: 0, angle: 0 };
/** A single rock. Once it has cracked it is shown in pieces, first with gaping joints and then leaning apart. */
export class BoulderSkin extends OverlaySkin {
    private split?: { rock: SplitRock; figure: Figure };
    /** Its pieces have reached their places. */
    private isCalm = false;
    override get model(): Figure | undefined {
        return this.split?.figure ?? super.model;
    }
    override update(moment: Moment): void {
        super.update(moment);
        const { rx, ry, figure: whole } = this, boulder = boulderMap.find(rx, ry);
        if (!boulder || !whole) {
            this.join();
            return;
        }
        const { rock, figure } = (this.split ??= this.breakUp(whole));
        figure.place.copy(whole.place);
        figure.turn.copy(whole.turn);
        figure.scale = whole.scale;
        figure.isVisible = whole.isVisible;
        whole.isVisible = false;
        if (this.isCalm && !boulder.isMoving) {
            return;
        }
        this.isCalm = !boulder.isMoving;
        rock.pieces.forEach((piece, i) => {
            const { x, y, z, axisX, axisZ, angle } = boulder.place(piece, i, pose);
            figure.pose.shift(i, x, y, z);
            figure.pose.turn(i, axisX, 0, axisZ, angle);
        });
        figure.pose.compute();
    }
    override dispose(): void {
        this.join();
        super.dispose();
    }
    private breakUp({ model }: Figure): { rock: SplitRock; figure: Figure } {
        const rock = cutRock(model, sortOf(this.rx, this.ry));
        this.isCalm = false;
        return { rock, figure: this.wardrobe.figures.show(rock.model) };
    }
    private join(): void {
        if (this.split) {
            this.wardrobe.figures.remove(this.split.figure);
            this.split = undefined;
        }
    }
}
