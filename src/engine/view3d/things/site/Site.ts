import type { Plot } from '../../ground/SiteGround';
import type { Figure } from '../../model/Figure';
import { RAMP_START } from '../../model/MasterPalette';
import { chance } from './blocks';
import { PIECE, type Member } from './members';
import { PiecePen, type PieceSink } from './PiecePen';
import { ease, mix, SiteCrane } from './SiteCrane';
import { findFront, findHeight, findIndex, findSpeed, type Fall, type PartPlan, type SitePlan } from './SitePlan';
/** Numbers per part that tell the graphics card which of its blocks are there, see `SITE_VERTEX`. */
const NUMBERS = 12;
/** Shares of the construction: a block falls that long, and stays fresh that long. */
const FALLING = 0.036;
const FRESH = 0.085;
/** World units that a block of a wall and a tile of the floor fall. On water the floor comes up from below. */
const DROP = 92;
const TILE_DROP = 46;
const DEPTH = -70;
/** Share of the blocks of a wall that are seen on their way. Were it all, they would hide what they build. */
const SEEN = 0.55;
/** Courses that lie as real blocks on top of a wall, so that one sees how thick it is. */
const TOP = 1.3;
/** Shares of the construction in which the earth is dug up, and in which the floor is laid, from the middle outwards. */
const DIGGING = 0.1;
const LAYING = [0.045, 0.24] as const;
/** What the work was like this long ago can still be seen at the seams. */
const SEAM = 0.05;
/** So many blocks of the walls come down when it is destroyed. */
const STANDING = 260;
/** World units to the waterline from the floor of the model. */
const WATERLINE = -9;
/** What the site needs to know about how much may be shown. */
export interface SiteDetail {
    hasScaffold: boolean;
    hasBlocks: boolean;
}
/** A place where something happens, in the world, and the direction away from the building. */
export interface Spot {
    x: number;
    y: number;
    z: number;
    nx: number;
    nz: number;
}
/** One building that goes up or comes down. Everything follows from the share of it that is done, so it can run backwards and stand still. */
export class Site {
    /** Parts that the crane has just set down or taken away, for the effects. */
    readonly landings: number[] = [];
    /** Share of it that stands. */
    share = -1;
    /** For the graphics card: how far the blocks of every part have come. */
    private readonly work: Float32Array;
    private readonly pen: PiecePen;
    private readonly crane?: SiteCrane;
    constructor(readonly figure: Figure, readonly plan: SitePlan, pieces: PieceSink, private readonly detail: SiteDetail, readonly plot?: Plot, readonly isLeaving = false) {
        this.work = new Float32Array(plan.parts.length * NUMBERS);
        this.pen = new PiecePen(pieces, figure, plan.side === 'soviet' ? -1 : 1);
        this.crane = plan.crane && new SiteCrane(plan, plan.crane, this.pen);
        const { parts, shape: { rest } } = plan;
        parts.forEach(({ courses, leader, role }, i) => {
            const fresh = Math.max(1, findSpeed(parts[leader]) * FRESH * (role === 'set' ? 0.5 : 1));
            this.work.set([-1e6, fresh * this.pen.heat, courses.up, courses.reach, rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2], courses.wave, courses.x, courses.z, courses.long, courses.high], i * NUMBERS);
        });
        figure.work = { values: this.work, slot: -1, needsUpload: true };
    }
    /** Tells the graphics card which blocks are there at this moment. */
    advance(share: number): void {
        const { plan: { parts, loads }, figure: { work } } = this;
        for (const i of loads) {
            if (this.share >= 0 && this.share < parts[i].end !== share < parts[i].end) {
                this.landings.push(i);
            }
        }
        this.share = share;
        parts.forEach((part, i) => (this.work[i * NUMBERS] = findFront(part, share)));
        work!.needsUpload = true;
        this.crane?.move(share);
    }
    /** Puts the parts of the model where they are now. Call it between `pose.reset()` and `pose.compute()`. */
    pose(): void {
        const { plan: { parts }, figure: { pose }, crane, share } = this;
        parts.forEach((part, i) => {
            if (this.work[i * NUMBERS] < part.first) {
                pose.show(i, false);
            }
            else if (part.lift && part.leader === i) {
                const { x, z } = part.courses, isHung = crane?.hook.load === i;
                pose.shift(i, isHung ? crane.hook.x - x : 0, findHeight(part, share), isHung ? crane.hook.z - z : 0);
            }
            else if (part.role === 'flag') {
                pose.shift(i, 0, -70 * (1 - ease((share - part.begin) / (part.end - part.begin))), 0);
            }
        });
    }
    /** Hands out the blocks that fall, the frame, the scaffold and the crane, for the next picture only. */
    show(): void {
        const { plan: { falls, parts, frame, scaffold, floats }, detail, figure, crane, share } = this;
        if (!figure.isInView && figure.slot >= 0) {
            return;
        }
        for (const fall of falls) {
            this.showBlocks(fall, parts[fall.part]);
        }
        for (const member of frame) {
            this.showMember(member);
        }
        if (detail.hasScaffold) {
            for (const member of scaffold) {
                this.showMember(member);
            }
        }
        for (const { x, z, angle } of floats) {
            // They come up, bob and are taken away at the end.
            const up = ease(share / 0.06) * (1 - ease((share - 0.92) / 0.06)), sway = Math.sin(share * 40 + x * 0.02 + z * 0.03) * 3 * (1 - share);
            if (up > 0.02) {
                this.pen.crate(PIECE.float, RAMP_START.gold + 4, x, WATERLINE + 5 - 44 * (1 - up) + sway, z, 118, 30, 30, angle);
            }
        }
        crane?.show(share);
    }
    /** Hands out everything that stands at the moment, the blocks of the walls too. */
    fall(heap: PieceSink): void {
        const { plan: { falls, parts }, pen, figure: { id } } = this, { pieces } = pen;
        pen.pieces = heap;
        this.show();
        let count = 0;
        const standing = falls.map(({ part, blocks }) => (parts[part].role === 'slab' ? 0 : findIndex(blocks, findFront(parts[part], this.share))));
        const step = Math.max(1, Math.ceil(standing.reduce((sum, one) => sum + one, 0) / STANDING));
        falls.forEach(({ part, blocks }, k) => {
            const above = findHeight(parts[part], this.share);
            for (let i = 0; i < standing[k]; i++) {
                if (count++ % step === 0) {
                    const { x, y, z, long, high, deep, qx, qy, qz, qw, paint, isLattice } = blocks[i];
                    pen.add(isLattice ? PIECE.lattice : PIECE.block, paint, x, y + above, z, long, high, deep, qx, qy, qz, qw, 0, id);
                }
            }
        });
        pen.pieces = pieces;
    }
    /** How far the floor and the digging have come, 0..1. The earth is opened first, and stays so until the end. */
    get floor(): number {
        return Math.min(1, Math.max(0, (this.share - LAYING[0]) / (LAYING[1] - LAYING[0])));
    }
    get dug(): number {
        return Math.min(1, Math.max(0, (this.isLeaving ? 1 - this.share : this.share) / DIGGING));
    }
    /** The same for one of its cells: it spreads from the middle, as in `SITE_GROUND`. */
    dugAt(rx: number, ry: number): number {
        const { plot, dug } = this;
        if (!plot) {
            return 1;
        }
        const { width, height } = plot, away = Math.hypot(rx - plot.rx - (width - 1) / 2, ry - plot.ry - (height - 1) / 2);
        return Math.max(0, Math.min(1, dug * (Math.hypot(width - 1, height - 1) / 2 + 1.01) - away));
    }
    /**
     * A place where something was put on or taken off just now, for torches and dust.
     * @param pick @param more Any numbers from 0 to 1 @returns Does anything go on?
     */
    findSeam(pick: number, more: number, target: Spot): boolean {
        const { plan: { falls, parts, frame }, share } = this, isGoing = ({ part }: Fall): boolean => {
            const { begin, end, role } = parts[part];
            return role !== 'slab' && share > begin && share < end + SEAM;
        };
        // Beams of the frame that have just been put on.
        const beam = frame.length && pick < 0.5 ? frame[Math.floor(pick * 2 * frame.length)] : undefined;
        if (beam && share > beam.land && share < beam.land + SEAM) {
            const { bx, by, bz } = beam;
            return this.place(target, bx, by, bz, bx - (this.plan.box.x0 + this.plan.box.x1) / 2, bz - (this.plan.box.z0 + this.plan.box.z1) / 2);
        }
        let count = 0;
        for (const fall of falls) {
            count += isGoing(fall) ? 1 : 0;
        }
        let number = Math.floor(more * count);
        const fall = falls.find((one) => isGoing(one) && number-- === 0);
        if (!fall) {
            return false;
        }
        const { blocks } = fall, part = parts[fall.part], last = findIndex(blocks, findFront(part, share)) - 1;
        const { x, y, z, qx, qy, qz, qw, deep } = blocks[Math.max(0, Math.min(blocks.length - 1, last - Math.floor(pick * 14)))];
        const nx = 2 * (qx * qz + qw * qy), nz = 1 - 2 * (qx * qx + qy * qy);
        return this.place(target, x + nx * deep, y + 4, z + nz * deep, nx, nz);
    }
    /** A place at the edge of the floor, as far as it has come. @param pick 0..1, once around it */
    findFoot(pick: number, target: Spot): boolean {
        const { plan: { box: { x0, x1, z0, z1 } }, share } = this, wide = x1 - x0, deep = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        const grown = Math.min(1, 0.25 + 0.75 * (share - LAYING[0]) / (LAYING[1] - LAYING[0])), way = pick * 2 * (wide + deep);
        const isFront = way < wide, isBack = !isFront && way < 2 * wide, side = way - 2 * wide, isLeft = side < deep;
        const x = isFront ? x0 + way : isBack ? x0 + way - wide : isLeft ? x0 : x1, z = isFront ? z0 : isBack ? z1 : z0 + (isLeft ? side : side - deep);
        return this.place(target, cx + (x - cx) * Math.max(0.2, grown), 0, cz + (z - cz) * Math.max(0.2, grown), isFront || isBack ? 0 : isLeft ? -1 : 1, isFront ? -1 : isBack ? 1 : 0);
    }
    /** The middle of what the crane has just set down, and how large it is. */
    findLanding(part: number, target: Spot): number {
        const { box: { x0, x1, y0, z0, z1 } } = this.plan.parts[part];
        this.place(target, (x0 + x1) / 2, y0, (z0 + z1) / 2, 0, 1);
        return Math.min(x1 - x0, z1 - z0) / 2;
    }
    private place(target: Spot, x: number, y: number, z: number, nx: number, nz: number): boolean {
        const { place } = this.figure, size = Math.hypot(nx, nz) || 1;
        target.x = place.x + x;
        target.y = place.y + y;
        target.z = place.z + z;
        target.nx = nx / size;
        target.nz = nz / size;
        return true;
    }
    private showBlocks({ blocks }: Fall, part: PartPlan): void {
        const { share, pen, detail, figure: { id }, plan: { isAfloat } } = this;
        const front = findFront(part, share), speed = findSpeed(part), ahead = speed * FALLING, isFloor = part.role === 'slab';
        // Before its time comes there is still something in the air.
        const now = front > -1e5 ? front : part.first + (share - part.begin) * speed;
        if (now + ahead < part.first || now - part.courses.high * TOP * 2 > part.last) {
            return;
        }
        // Once the part is closed they have nothing to show any more.
        const lies = isFloor ? 0 : part.courses.high * TOP * part.courses.up * Math.max(0, 1 - (share - part.end) / SEAM), drop = isFloor ? isAfloat ? DEPTH : TILE_DROP : DROP;
        for (let i = findIndex(blocks, now - lies); i < blocks.length && blocks[i].moment < now + ahead; i++) {
            const { x, y, z, qx, qy, qz, qw, long, high, deep, moment, paint, isUpright, isLattice } = blocks[i], left = (moment - now) / ahead, kind = isLattice ? PIECE.lattice : PIECE.block;
            if (left <= 0) {
                if (isUpright) {
                    pen.add(kind, paint, x, y, z, long, high, deep, qx, qy, qz, qw, Math.max(0, 0.8 + left * 0.6), id);
                }
            }
            else if (detail.hasBlocks && (isFloor || chance(i, 0, 0) < SEEN)) {
                const way = 1 - left, size = Math.min(1, way * 5);
                pen.add(kind, paint, x, y + drop * (1 - way * way), z, long * size, high * size, deep * size, qx, qy, qz, qw, 1, id);
            }
        }
    }
    private showMember(member: Member): void {
        const { begin, land, leave, gone, kind, paint, thick, wide } = member, { share, pen } = this;
        if (share < begin || share >= gone) {
            return;
        }
        if (share >= land && share <= leave) {
            const { x, y, z, length, qx, qy, qz, qw } = member;
            pen.add(kind, paint, x, y, z, length, thick, wide, qx, qy, qz, qw);
            return;
        }
        const { ax, ay, az, motion } = member, come = Math.min(1, (share - begin) / (land - begin)), stays = share > leave ? (gone - share) / (gone - leave) : 1;
        let { bx, by, bz } = member, lift = 0, thin = Math.min(1, come * 5) * stays;
        if (motion === 'grow') {
            const length = come * stays;
            bx = mix(ax, bx, length);
            by = mix(ay, by, length);
            bz = mix(az, bz, length);
            thin = 1;
        }
        else if (motion === 'drop') {
            lift = 70 * (1 - come * come);
        }
        else if (come < 1) {
            // It lies on the slab and is pulled up around its foot, towards the middle of the house.
            const { box } = this.plan, isLeft = ax < (box.x0 + box.x1) / 2, angle = ease(come) * Math.PI / 2, length = by - ay;
            bx = ax + Math.cos(angle) * length * (isLeft ? 1 : -1);
            by = ay + Math.sin(angle) * length;
        }
        pen.beam(kind, paint, ax, ay + lift, az, bx, by + lift, bz, thick * thin, wide * thin, come < 1 && motion !== 'grow' ? 0.5 : 0);
    }
}
