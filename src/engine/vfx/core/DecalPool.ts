import * as THREE from "three";
import { MURK, MURKY_DEPTH, type BodyType } from "./BodyPool";
import { CellIndex } from "./CellIndex";
import type { GroundModel } from "./GroundModel";
import type { LightGrid } from "./LightGrid";
import { Footing } from "./pieces/Footing";
import type { LoosePiece, PieceModel } from "./pieces/LoosePiece";
import type { PieceMaker } from "./pieces/PieceMaker";
import { NEARER_PER_DEPTH, SpriteFlag, type SpriteBatch } from "./SpriteBatch";
import type { SpriteRef } from "./SpriteBank";
export interface DecalOptions {
    sprite: SpriteRef;
    image: number;
    palette: number;
    x: number;
    y: number;
    z: number;
    size?: number;
    rotation?: number;
    coverage?: number;
    flags?: number;
    squashY?: number;
    /** Disappears after this many seconds. Without it, it stays until its slot is needed, or for some minutes if it is loose. */
    seconds?: number;
    /** An explosion can throw it into the air again, and units kick it aside. */
    loose?: BodyType;
    /** Its model in the 3D view, lying as it came to rest. Without one a loose thing gets its own. */
    piece?: LoosePiece;
    /** Such a piece reaches as deep into the ground as it is now, instead of lying on it. */
    isSunk?: boolean;
    /** What stands there in the 3D view, one of these. For things that are not loose, such as heaps and stumps. */
    models?: readonly PieceModel[];
    /** How such a model is turned, in radians around the upright axis. Any way if left out. */
    turn?: number;
    /** It lies on one of its sides instead of standing as it was built. */
    isFallen?: boolean;
    /** Seconds in which such a model grows out of the ground. */
    rise?: number;
    /** Share of its height that is in the ground. */
    deep?: number;
}
/** Takes over a loose piece that leaves the ground, and its model with it. The seconds are what is left of the time that it may lie there. */
export type Launch = (type: BodyType, image: number, palette: number, x: number, y: number, z: number, rotation: number, piece?: LoosePiece, secondsLeft?: number) => void;
/** How a model lies or stands. */
interface Lying {
    piece: LoosePiece;
    /** Slope of the ground below it. */
    normal: THREE.Vector3;
    /** Of its centre above the ground. 0 for what stands, that is placed by its foot. */
    lift: number;
    /** How much deeper it has sunk in. */
    sunk: number;
    /** From the ground to its top. */
    tall: number;
    /** Radians around the upright axis if it stands. */
    turn?: number;
    /** World units per second at which it still grows. */
    rise?: number;
    /** When the weather was last added to it. */
    seen: number;
    /** Height at which it belongs, and how deep it has to sink in there, as the ground was when it was looked at last. */
    goal: number;
    deep: number;
    /** How muddy the ground is that comes up around it while it sinks in. */
    soil: number;
    /** Height at which it is shown. */
    at: number;
}
interface Decal {
    x: number;
    y: number;
    z: number;
    coverage: number;
    expires: number;
    loose?: BodyType;
    palette: number;
    image: number;
    rotation: number;
    alive: boolean;
    /** Height above the ground, or undefined on bridges and roofs, where nothing changes below it. */
    above?: number;
    /** False for marks on water or on a wall. */
    isSupported: boolean;
    nearer: number;
    flags: number;
    /** Share that water and snow leave visible. */
    shown: number;
    /** Share that snow covers. */
    buried: number;
    /** `fallen` when it was placed. */
    since: number;
    /** Grows with every new mark. */
    born: number;
    models?: readonly PieceModel[];
    turn?: number;
    isFallen?: boolean;
    deep: number;
    lying?: Lying;
}
const FADE_SECONDS = 2;
const FADE_STEP = 0.125;
/** Snow that covers about two thirds of a thing falls in this time when it snows hard. */
const SNOW_SECONDS = 75;
/** Seconds in which water, snow and craters are looked at once for every mark. */
const REFRESH_SECONDS = 1.2;
const GROUNDED = 24;
/** This much below the bank of a crater and it hides a mark. */
const HIDDEN = 14;
/** Loose pieces lie for about this long. They go one after the other, not all at once. */
const LITTER_SECONDS = 165;
const LITTER_SPREAD = 45;
/** Models do not fade, they sink into the ground in this time. */
const LEAVE_SECONDS = 6;
/** When so many places of all are taken, the oldest loose things begin to go before their place is needed. */
const CROWDED = 0.86;
/** World units per second at which a model sinks into soft ground, and into a hole that opens below it. */
const SINK_SPEED = 9;
const DROP_SPEED = 260;
/** Fresh snow covers this share of the height of a thing at most, and no more than so many world units. */
const SNOWED = 0.7;
const SNOW_DEPTH = 22;
/** While something sinks in, the earth comes up around it so many times faster than it sticks to what only lies there. */
const SQUELCHING = 12;
/** World units of water in which something gets wet. */
const SHALLOW = 3;
/** Way up or down in world units that nobody sees, even from close by. */
const UNSEEN = 0.05;
/** What only goes into the ground does that slowly, so it is moved every so many frames. */
const LEAVING_STEP = 3;
enum Way {
    /** It lies where it belongs. */
    None = 0,
    Settling = 1,
    Leaving = 2
}
const IN_WATER = { isInWater: true };
/** The ground has to be steeper by this much, as the cosine of the angle, before a model turns with it. */
const TURNED = 0.9986;
const CELL = 128;
const COVERAGE_STEP = 1 / 16;
/** Marks and remains on the ground. They cost next to nothing once they are placed. */
export class DecalPool {
    /** Snow that comes down and lies, 0 to 1. */
    weather = { snowfall: 0, snow: 0 };
    /** Called for loose pieces whose bridge or roof is gone. */
    onFall?: Launch;
    private decals: Decal[] = [];
    /** Slots whose mark is gone. */
    private free: number[] = [];
    private next = 0;
    private limit: number;
    private time = 0;
    private fadeClock = 0;
    private timed = new Set<number>();
    private loose = new CellIndex(CELL);
    private lightVersion = 0;
    private cursor = 0;
    /** Snow that came down since the start, and what of it was gone when the ground was last bare. */
    private fallen = 0;
    private melted = 0;
    private born = 0;
    private taken = 0;
    /** Slots of the models on their way up or down, and what each slot does, see `Way`. */
    private readonly moving: number[] = [];
    private readonly ways: Uint8Array;
    private round = 0;
    /** Loose things, the oldest first. Some of them may be gone, and their places taken by others. */
    private readonly litter: { index: number; born: number }[] = [];
    private oldest = 0;
    /** Of the models. */
    private version = 0;
    private readonly footing: Footing;
    constructor(private batch: SpriteBatch, private light: LightGrid, private ground: GroundModel, private maker?: PieceMaker,
        terrain?: ConstructorParameters<typeof Footing>[1]) {
        this.limit = batch.capacity;
        this.version = maker?.version ?? 0;
        this.lightVersion = light.version;
        this.footing = new Footing(ground, terrain);
        this.ways = new Uint8Array(batch.capacity);
    }
    get count(): number {
        return this.taken;
    }
    /** The model that lies in a slot. */
    pieceOf(index: number): LoosePiece | undefined {
        return this.decals[index]?.lying?.piece;
    }
    setLimit(limit: number): void {
        this.limit = Math.min(limit, this.batch.capacity);
        if (this.decals.length > this.limit) {
            for (let index = this.limit; index < this.decals.length; index++) {
                this.forget(index);
            }
            this.decals.length = this.limit;
            this.free = this.free.filter((index) => index < this.limit);
            this.batch.show(this.limit);
            for (const index of this.timed) {
                if (index >= this.limit) {
                    this.timed.delete(index);
                }
            }
        }
        this.next %= Math.max(1, this.limit);
    }
    add(options: DecalOptions): number {
        if (!this.limit) {
            options.piece?.remove();
            return -1;
        }
        const index = this.takeSlot();
        this.forget(index);
        const { sprite, image, palette, x, y, z, size = 1, rotation = 0, coverage = 1, flags = SpriteFlag.None, squashY = 1, loose } = options;
        const seconds = options.seconds ?? (loose && LITTER_SECONDS + ((index * 7) % LITTER_SPREAD));
        const height = sprite.h[image] * size * (flags & SpriteFlag.Ground ? 0.5 : 1);
        const nearer = height * 0.5 + 1;
        const floor = this.ground.groundY(x, z);
        const above = y - floor - (loose?.floats ? this.ground.poolDepth(x, z, floor) : 0);
        const decal: Decal = {
            x, y, z, coverage, palette, image, rotation, alive: true, loose, nearer, flags, shown: 1, buried: 0, since: this.fallen,
            above: above > -GROUNDED && above < GROUNDED ? above : undefined, isSupported: true,
            expires: seconds === undefined ? Infinity : this.time + seconds, born: this.born++, models: options.models, turn: options.turn,
            isFallen: options.isFallen, deep: options.deep ?? 0,
        };
        this.lay(decal, options.piece, options.rise, options.isSunk);
        decal.isSupported = this.hasSupport(decal);
        decal.shown = this.getShown(decal);
        this.batch.set(index, sprite, image, palette, x, y, z, size, rotation, decal.lying ? 0 : coverage * decal.shown,
            this.light.tintAt(x, z), nearer + this.ground.depthBelow(x, y, z) * NEARER_PER_DEPTH, flags, 1, squashY);
        this.decals[index] = decal;
        this.taken++;
        if (decal.lying) {
            this.start(index);
        }
        if (loose) {
            this.loose.add(index, x, z);
            this.litter.push({ index, born: decal.born });
        }
        if (seconds === undefined) {
            this.timed.delete(index);
        }
        else {
            this.timed.add(index);
        }
        this.batch.show(Math.max(this.batch.count, index + 1));
        this.batch.upload(index, 1);
        if (this.taken > this.limit * CROWDED) {
            this.sendOff();
        }
        return index;
    }
    remove(index: number): void {
        const decal = this.decals[index];
        if (decal?.alive) {
            this.forget(index);
            decal.loose = undefined;
            this.free.push(index);
            this.timed.delete(index);
            this.batch.setCoverage(index, 0);
            this.batch.upload(index, 1);
        }
    }
    /**
     * Takes loose pieces within a radius off the ground and hands them to `launch`.
     * @param isWanted Leaves the others where they are
     */
    lift(x: number, y: number, z: number, radius: number, launch: Launch, isWanted?: (type: BodyType, piece?: LoosePiece) => boolean): void {
        for (const index of this.loose.near(x, z, radius)) {
            const decal = this.decals[index];
            const { loose } = decal;
            if (loose && Math.abs(decal.y - y) < radius && (decal.x - x) ** 2 + (decal.z - z) ** 2 < radius * radius && (!isWanted || isWanted(loose, decal.lying?.piece))) {
                this.launch(index, launch);
            }
        }
    }
    /**
     * Nothing lies within a radius any more but what is there for ever.
     * @param isAtOnce Nobody sees it. Otherwise it goes like everything whose time is over
     */
    sweep(x: number, z: number, radius: number, isAtOnce: boolean): void {
        this.decals.forEach((decal, index) => {
            if (!decal.alive || decal.expires === Infinity || (decal.x - x) ** 2 + (decal.z - z) ** 2 > radius * radius) {
                return;
            }
            if (isAtOnce) {
                this.remove(index);
            }
            else {
                decal.expires = Math.min(decal.expires, this.time + (decal.lying ? LEAVE_SECONDS : FADE_SECONDS));
            }
        });
    }
    /** Shows all loose models that lie, one after the other, and hands those that are wanted to `launch`. Costs next to nothing for the others. */
    browse(isWanted: (type: BodyType, piece: LoosePiece, x: number, y: number, z: number, index: number) => boolean, launch: Launch, first = 0, step = 1): void {
        for (let index = first; index < this.decals.length; index += step) {
            const { alive, loose, lying, x, y, z } = this.decals[index];
            if (alive && loose && lying && isWanted(loose, lying.piece, x, y, z, index)) {
                this.launch(index, launch);
            }
        }
    }
    /** Takes away all loose pieces of some kinds. */
    clear(isUnwanted: (type: BodyType) => boolean): void {
        this.decals.forEach(({ loose }, index) => {
            if (loose && isUnwanted(loose)) {
                this.remove(index);
            }
        });
    }
    update(dt: number): void {
        if (this.maker && this.version !== this.maker.version) {
            this.changeView();
        }
        this.time += dt;
        this.fadeClock += dt;
        this.fallen += (this.weather.snowfall * dt) / SNOW_SECONDS;
        if (this.weather.snow < 0.02) {
            this.melted = this.fallen;
        }
        const { touched, turned } = this.ground.motion;
        if (touched.length || turned.length) {
            this.ride();
        }
        this.refresh(Math.ceil((this.decals.length * dt) / REFRESH_SECONDS));
        if (this.fadeClock > FADE_SECONDS * FADE_STEP) {
            this.fadeClock = 0;
            this.tidy();
            for (const index of this.timed) {
                this.fade(index);
            }
        }
        const { moving, ways } = this;
        this.round++;
        for (let i = moving.length - 1; i >= 0; i--) {
            const index = moving[i];
            if (ways[index] === Way.Leaving && (index + this.round) % LEAVING_STEP) {
                continue;
            }
            ways[index] = this.move(index, dt);
            if (ways[index] === Way.None) {
                moving[i] = moving[moving.length - 1];
                moving.length--;
            }
        }
        if (this.lightVersion !== this.light.version) {
            this.lightVersion = this.light.version;
            this.decals.forEach((decal, index) => this.batch.setTint(index, this.light.tintAt(decal.x, decal.z)));
            this.batch.upload(0, this.decals.length);
        }
    }
    /** The slot of a mark that is gone, or else the oldest one. */
    private takeSlot(): number {
        const free = this.free.pop();
        if (free !== undefined) {
            return free;
        }
        const index = this.next;
        this.next = (index + 1) % this.limit;
        return index;
    }
    /** The slot is needed for something else, or its piece is gone. */
    private forget(index: number): void {
        const decal = this.decals[index];
        if (decal?.alive) {
            decal.alive = false;
            this.taken--;
            decal.lying?.piece.remove();
            decal.lying = undefined;
            if (decal.loose) {
                this.loose.remove(index, decal.x, decal.z);
            }
        }
    }
    private launch(index: number, launch?: Launch): void {
        const decal = this.decals[index];
        const { loose, image, palette, x, y, z, rotation, lying, expires } = decal;
        // The model goes on with whoever takes the piece over.
        decal.lying = undefined;
        this.remove(index);
        if (loose && launch) {
            launch(loose, image, palette, x, y, z, rotation, lying?.piece, expires - this.time);
        }
        else {
            lying?.piece.remove();
        }
    }
    /** Lets the oldest loose thing go, so that there is a place when it is needed. */
    private sendOff(): void {
        const { litter } = this;
        while (this.oldest < litter.length) {
            const { index, born } = litter[this.oldest++], decal = this.decals[index];
            if (decal?.alive && decal.born === born && decal.loose && decal.expires > this.time + LEAVE_SECONDS) {
                decal.expires = this.time + (decal.lying ? LEAVE_SECONDS : FADE_SECONDS);
                return;
            }
        }
    }
    /** Forgets loose things that are gone, before the list gets much longer than there are places. */
    private tidy(): void {
        const { litter } = this;
        if (litter.length > 2 * this.limit) {
            let count = 0;
            for (let i = this.oldest; i < litter.length; i++) {
                const { index, born } = litter[i], decal = this.decals[index];
                if (decal?.alive && decal.born === born) {
                    litter[count++] = litter[i];
                }
            }
            litter.length = count;
            this.oldest = 0;
        }
    }
    /** Puts the model of a thing where it lies or stands. */
    private lay(decal: Decal, piece?: LoosePiece, rise = 0, isSunk = false): void {
        const { x, z, loose, image, palette, rotation, models, isFallen } = decal, { ground, maker } = this;
        const isNew = !piece;
        piece ??= loose ? maker?.make(loose, Math.floor(image / loose.sprite.frames), palette) : models && maker?.pick(models, palette);
        if (!piece) {
            return;
        }
        const { give, mud } = this.footing.read(x, z, decal.y), normal = this.footing.normal.clone(), way = { goal: 0, deep: 0, soil: 0, at: 0, seen: this.time };
        if (models && !isFallen) {
            decal.turn ??= maker!.random.next() * Math.PI * 2;
            const tall = piece.height, sunk = rise ? tall : decal.deep * tall;
            decal.lying = { piece, normal, lift: 0, sunk, tall, turn: decal.turn, rise: rise ? tall / rise : undefined, ...way };
            this.seek(decal, decal.lying, give, mud);
            this.show(decal, decal.lying, decal.y - sunk);
            piece.press(x, z);
            return;
        }
        const lift = isNew ? piece.lay(maker!.random, rotation, normal) : piece.tumbler.reach(normal) / normal.y;
        decal.lying = { piece, normal, lift, sunk: 0, tall: 2 * lift, ...way };
        const floor = ground.groundY(x, z), roof = ground.roofY(x, z);
        const base = isSunk ? ground.floorY(x, z, decal.y) : !isNew ? decal.y - lift : decal.y > roof - GROUNDED && roof > floor ? roof : ground.floorY(x, z, decal.y);
        const swims = !!loose?.floats && ground.poolDepth(x, z, floor) > lift, top = decal.y;
        decal.y = swims ? floor + ground.poolDepth(x, z, floor) : base + lift;
        decal.above = swims ? 0 : Math.abs(base - floor) < GROUNDED ? base - floor : undefined;
        if (isSunk && lift > 0) {
            decal.lying.sunk = Math.max(0, decal.y - top);
            decal.deep = decal.lying.sunk / decal.lying.tall;
        }
        this.seek(decal, decal.lying, give, mud);
        this.show(decal, decal.lying, decal.y - decal.lying.sunk);
        piece.press(x, z);
    }
    private show({ x, z }: Decal, lying: Lying, y: number): void {
        const { piece, normal, turn } = lying;
        lying.at = y;
        if (turn === undefined) {
            piece.show(x, y, z);
        }
        else {
            piece.stand(x, y, z, turn, normal);
        }
    }
    /** The 3D view has come or gone: models take the place of pictures or give it back. */
    private changeView(): void {
        this.version = this.maker!.version;
        this.decals.forEach((decal, index) => {
            if (decal.alive && (decal.loose?.looks || decal.models || decal.lying)) {
                decal.lying?.piece.remove();
                decal.lying = undefined;
                this.lay(decal);
                if (decal.lying) {
                    this.start(index);
                }
                this.batch.setCoverage(index, decal.lying ? 0 : decal.coverage * decal.shown);
            }
        });
        this.batch.upload(0, this.decals.length);
    }
    /** Finds out where a model belongs on the ground as it is now, and how deep in it. */
    private seek(decal: Decal, lying: Lying, give: number, mud: number): void {
        const { x, z, above, loose } = decal, { lift, tall, turn } = lying, { ground } = this;
        let soft = 0;
        lying.goal = decal.y;
        lying.soil = 0;
        if (above !== undefined) {
            const floor = ground.groundY(x, z) + above, depth = loose?.floats ? ground.poolDepth(x, z, floor) : 0;
            const swims = depth > lift;
            lying.goal = swims ? floor + depth : floor + lift;
            if (!swims && turn === undefined) {
                soft = give;
                lying.soil = mud;
            }
        }
        lying.deep = Math.max(soft * tall, decal.deep * tall, decal.buried * Math.min(SNOWED * tall, SNOW_DEPTH));
    }
    /** From now on the model in this slot is on its way. */
    private start(index: number): void {
        if (this.ways[index] === Way.None) {
            this.moving.push(index);
        }
        this.ways[index] = Way.Settling;
    }
    /** A model sinks in, comes to where it belongs, and goes into the ground for good. Where that is was found out before. */
    private move(index: number, dt: number): Way {
        const decal = this.decals[index], lying = decal?.lying;
        if (!lying) {
            return Way.None;
        }
        const left = (decal.expires - this.time) / LEAVE_SECONDS;
        if (left <= 0) {
            this.remove(index);
            return Way.None;
        }
        const { goal, deep } = lying, speed = (lying.rise ?? SINK_SPEED) * dt;
        lying.sunk += Math.max(-speed, Math.min(speed, deep - lying.sunk));
        decal.y = Math.max(goal, decal.y - DROP_SPEED * dt);
        const gone = left < 1 ? 1 - left : 0, y = decal.y - lying.sunk - gone * gone * (lying.tall + 3), way = y - lying.at;
        const isThere = decal.y === goal && Math.abs(deep - lying.sunk) < 0.01;
        if (lying.soil) {
            lying.piece.lieIn(lying.soil, dt * SQUELCHING);
        }
        if (isThere) {
            lying.rise = undefined;
        }
        if ((isThere && !gone) || Math.abs(way) > UNSEEN) {
            lying.piece.raise(way);
            lying.at = y;
        }
        return !isThere ? Way.Settling : gone ? Way.Leaving : Way.None;
    }
    private hasSupport({ x, y, z, above, lying }: Decal): boolean {
        const { ground } = this;
        return above === undefined ? y - (lying?.lift ?? 0) - Math.max(ground.floorY(x, z, y), ground.roofY(x, z)) < GROUNDED : !ground.isWater(x, z, y);
    }
    private fade(index: number): void {
        const decal = this.decals[index];
        if (decal.lying) {
            if (decal.expires - this.time < LEAVE_SECONDS && this.ways[index] === Way.None) {
                this.start(index);
            }
            return;
        }
        const left = (decal.expires - this.time) / FADE_SECONDS;
        if (left <= 0) {
            this.remove(index);
        }
        else if (left < 1) {
            this.batch.setCoverage(index, decal.coverage * decal.shown * left);
            this.batch.upload(index, 1);
        }
    }
    /** Breaking ground takes along what lies on it. Its marks go with its surface, and loose things tumble over the rubble. */
    private ride(): void {
        const { ground, batch } = this;
        this.decals.forEach((decal, index) => {
            const { x, z, lying } = decal;
            if (!decal.alive || decal.above === undefined) {
                return;
            }
            const step = ground.motion.stepAt(x, z);
            decal.y += step;
            if (ground.breaksAt(x, z)) {
                this.launch(index, this.onFall);
                return;
            }
            if (step) {
                if (lying) {
                    this.settle(index, lying);
                }
                else {
                    batch.lift(index, step, decal.nearer + ground.depthBelow(x, decal.y, z) * NEARER_PER_DEPTH);
                    batch.upload(index, 1);
                }
            }
        });
    }
    /** Lets marks sink into new craters, swim up with the water and disappear below snow. */
    private refresh(count: number): void {
        for (let n = 0; n < count; n++) {
            this.cursor = (this.cursor + 1) % this.decals.length;
            const decal = this.decals[this.cursor];
            if (!decal?.alive) {
                continue;
            }
            if (decal.isSupported && !this.hasSupport(decal)) {
                this.launch(this.cursor, this.onFall);
                continue;
            }
            if (decal.lying) {
                this.expose(decal, decal.lying);
            }
            if (decal.above === undefined) {
                continue;
            }
            if (decal.lying) {
                this.settle(this.cursor, decal.lying);
                continue;
            }
            const { x, z } = decal;
            const floor = this.ground.groundY(x, z) + decal.above;
            const depth = decal.loose?.floats ? this.ground.poolDepth(x, z, floor) : 0;
            const y = depth > 1 ? floor + depth : Math.min(decal.y, floor);
            const moved = Math.abs(y - decal.y) > 2;
            if (moved) {
                this.batch.lift(this.cursor, y - decal.y, decal.nearer + this.ground.depthBelow(x, y, z) * NEARER_PER_DEPTH);
                decal.y = y;
            }
            const shown = this.getShown(decal);
            const changed = Math.abs(shown - decal.shown) * decal.coverage >= COVERAGE_STEP || (shown !== decal.shown && (shown === 0 || shown === 1));
            if (changed) {
                decal.shown = shown;
                this.batch.setFlags(this.cursor, decal.buried > 0.05 ? decal.flags | SpriteFlag.Snowed : decal.flags);
                this.batch.setCoverage(this.cursor, decal.coverage * shown * Math.min(1, (decal.expires - this.time) / FADE_SECONDS));
            }
            if (moved || changed) {
                this.batch.upload(this.cursor, 1);
            }
        }
    }
    /** Snow, ice, water and dust on a model since it was last looked at. */
    private expose({ x, y, z, above }: Decal, lying: Lying): void {
        const dt = this.time - lying.seen, isInWater = above !== undefined && this.ground.poolDepth(x, z, y) > SHALLOW;
        if (above !== undefined && !isInWater) {
            lying.piece.lieIn(this.footing.read(x, z, y).mud, dt);
        }
        lying.piece.expose(dt, isInWater ? IN_WATER : undefined);
        lying.seen = this.time;
    }
    /** The ground below a model may have changed. It only moves if that is to be seen. */
    private settle(index: number, lying: Lying): void {
        const decal = this.decals[index], { x, y, z } = decal, { piece, normal } = lying;
        const { give, mud, normal: now } = this.footing.read(x, z, y), isTurned = now.dot(normal) < TURNED;
        if (isTurned) {
            piece.tumbler.follow(normal, now);
            normal.copy(now);
        }
        decal.buried = piece.buried;
        piece.press(x, z);
        this.seek(decal, lying, give, mud);
        if (isTurned) {
            this.show(decal, lying, lying.at);
        }
        if (Math.abs(lying.goal - lying.deep - lying.at) > UNSEEN && this.ways[index] !== Way.Leaving) {
            this.start(index);
        }
    }
    private getShown(decal: Decal): number {
        if (decal.above === undefined) {
            return 1;
        }
        const { x, y, z } = decal;
        if (y + HIDDEN < this.ground.bankY(x, z)) {
            return 0;
        }
        decal.buried = this.getBuried(decal);
        const covered = this.ground.groundY(x, z) + this.ground.poolDepth(x, z, y) + decal.above - y;
        const shown = (1 - decal.buried) * (1 - MURK * Math.min(1, Math.max(0, covered - 2) / MURKY_DEPTH));
        return shown < 0.08 ? 0 : shown;
    }
    /** Share of it that fresh snow covers. */
    private getBuried({ since }: Decal): number {
        const snowed = this.fallen - Math.max(since, this.melted);
        return snowed > 0 ? (1 - Math.exp(-snowed)) * Math.min(1, this.weather.snow * 2) : 0;
    }
}
