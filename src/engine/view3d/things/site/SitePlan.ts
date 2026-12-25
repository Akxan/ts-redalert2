import { LAMP_INDEX, RAMP_START } from '../../model/MasterPalette';
import type { LoadedModel } from '../../model/ModelLibrary';
import type { ModelDef } from '../../model/ModelPack';
import { BLOCK_CHANCE, type Courses } from './blocks';
import { BlockList, countTriangles, createBox, GroundPlan, HeightField, isEmpty, measureShape, merge, sampleSurface, type Block, type Box, type Shape } from './measure';
import { planFrame, planScaffold, type Member, type Side } from './members';
/**
 * What a part is for those who build it.
 * slab   the floor, spreads from the middle
 * wall   goes up course by course around its frame
 * spots  many small things that stand about
 * set    comes in one piece and is set down from above
 * fit    doors, panes and signs, when the wall around them stands
 * flag   is hoisted at the end
 * late   light and fire, only when all is finished
 * along  belongs to the part that it hangs on
 * node   nothing to see, holds others
 */
export type Role = 'slab' | 'wall' | 'spots' | 'set' | 'fit' | 'flag' | 'late' | 'along' | 'node';
export interface PartPlan {
    role: Role;
    /** The part whose blocks set the pace, itself apart from `along`. */
    leader: number;
    /** With everything that goes along. */
    box: Box;
    courses: Courses;
    /** Share of the construction at which the first and the last of its blocks come. */
    begin: number;
    end: number;
    /** What `findMoment` says about them. */
    first: number;
    last: number;
    /** So far above its place it hangs, 0 = it is built where it stands. It comes down from `lower` on and has landed at `end`. */
    lift: number;
    lower: number;
    /** Does it hang on the crane? */
    isHung: boolean;
}
/** Blocks of one part that fall into place, first ones first. */
export interface Fall {
    part: number;
    blocks: Block[];
}
export interface Crane {
    x: number;
    z: number;
    /** Height of what it stands on. */
    foot: number;
    /** 1 = for a house, less for a gun. */
    size: number;
    /** Of the end of its jib at work. */
    height: number;
}
/** A pontoon beside the floor of a shipyard. */
export interface Float {
    x: number;
    z: number;
    angle: number;
}
export interface SitePlan {
    side: Side;
    shape: Shape;
    parts: PartPlan[];
    /** Top of the slab. */
    floor: number;
    box: Box;
    /** Is it a gun, a bunker or a gate? They are up in no time, without a frame. */
    isSmall: boolean;
    /** Does it stand in the water? */
    isAfloat: boolean;
    crane?: Crane;
    floats: Float[];
    /** Parts that the crane sets down, in this order. */
    loads: number[];
    /** These three take some milliseconds and come bit by bit, see `continuePlan`. */
    falls: Fall[];
    frame: Member[];
    scaffold: Member[];
    rest?: Generator<void, void>;
}
/** What cannot be told from the shape of a model: by its name, then by the name of the part. */
const EXCEPTIONS: Record<string, Record<string, Role>> = {
    // The missile has stood in its silo before the lids are laid over it.
    NAMISL: { missile: 'along' },
    // They float in their vats, no crane brings them.
    NACLON: { clone0: 'along', clone1: 'along', clone2: 'along' },
};
/** Buildings whose name says nothing about their side, or the wrong one. */
const SIDES: Record<string, Side> = { NASAM: 'allied' };
/** Lamps, panes with light behind them and whatever glows: a block of them that is on its way is dark glass. */
const UNLIT = RAMP_START.glass + 2;
const FLAG = /^flag/i;
const FIT = /^(door|gate|leaf|shutter|pane|window|glass|sign|awning|ramp)/i;
/** World units: none of them is thicker, and the wall around them has to be so much higher. */
const LEAF = 40;
const LINTEL = 45;
const TURRET = /^turret\d?$/;
const YARD = /^(yard|things|stores|props|clutter|street)/i;
/** What stands on top of a house and is made elsewhere. */
const HEAD = /^(head|dish|radar|globe|sphere|orb|crown|dome|turbine|antenna|mast|star|ball|cap|gyro|halo|ring|cabin|rotor)/i;
const GARRISON = 'garrison';
const CELL = 256;
/** World units. A slab is not higher than that, and covers at least this share of the foundation. */
const SLAB = 64;
const COVERS = 0.3;
/** What is set down from above begins at least so high above the floor and is not larger than that. */
const SETS_FROM = 22;
const SMALLEST = 50;
const WIDEST = 335;
const TALLEST = 335;
/** A dense thing without a name that tells more may be so wide and no wider. */
const WIDEST_BOX = 200;
/** Share of a box that a dense thing fills. What fills less are many small things, or one that is open like a cage. */
const DENSE = 0.45;
const SCATTERED = 0.3;
/** A house has walls all around: share of its box that its surface and its ground plan cover at least, and that it fills. */
const CLOSED = 0.5;
const COVERED = 0.35;
const FILLED = 0.43;
/** One looks through it: a tower of poles needs neither a frame nor a scaffold. */
const HOLES = 0.12;
/** What consists of loose pieces is not carried in one, nor is a tower: so high, and so much higher than wide. */
const UNITED = 0.7;
const TOWER = 170;
const SLIM = 1.2;
/** Marks on the floor are not higher. */
const PAINTED = 16;
/** So much of the construction passes before the first wall, and after the last thing has been set down. */
const WALLS_FROM = 0.23;
const DONE = 0.92;
/** Houses from this height on get a scaffold, the tallest first. */
const TALL = 225;
const MOST_SCAFFOLDS = 2;
const MOST_FRAMES = 110;
/** A crane carries what is at least so large. */
const HEAVY = 90;
/** Cells. */
const SMALL_SITE = 2.1;
const FAR = 1e6;
/** Shares of the construction in which little sites with nothing but a gun still have something to do. */
const LEAST_WORK = 0.42;
const LEAST_SMALL_WORK = 0.18;
/** Points of a surface that are looked at before somebody else has a turn. */
const POINTS_AT_ONCE = 900;
/** @param name Image name of the game in upper case @param owner Side of who builds it, for things that both have */
export function findSide(name: string, owner: Side): Side {
    return SIDES[name] ?? (name.startsWith('GA') || name.startsWith('GT') ? 'allied' : name.startsWith('NA') ? 'soviet' : owner);
}
/** @param isAfloat It is built on water */
export function createPlan(model: LoadedModel, side: Side, isAfloat = false): SitePlan {
    const shape = measureShape(model), ground = new GroundPlan(model, shape), { def } = model, { parts: defs } = def;
    const [wide = 1, deep = 1] = def.foundation ?? [], cells = wide * deep, box = createBox();
    const { roles, boxes, floor } = findRoles(model, shape, ground, cells);
    boxes.forEach((one, i) => roles[i] !== 'late' && merge(box, one));
    const isSmall = cells < SMALL_SITE || cells < 4 && box.y1 < TALL + 60;
    const parts = defs.map((_, i): PartPlan => ({
        role: roles[i], leader: i, box: boxes[i], courses: findCourses(roles[i], boxes[i], side, shape.rest.subarray(i * 3, i * 3 + 3)),
        begin: 0, end: 1, first: 0, last: 1, lift: 0, lower: 0, isHung: false,
    }));
    parts.forEach((part, i) => {
        if (part.role === 'along') {
            part.leader = parts[defs[i].parent].leader;
            part.courses = parts[part.leader].courses;
        }
        else {
            measureMoments(part);
        }
    });
    const loads = schedule(parts, defs, floor, isSmall);
    const plan: SitePlan = { side, shape, parts, floor, box, isSmall, isAfloat, loads, floats: isAfloat ? placeFloats(box) : [], falls: [], frame: [], scaffold: [] };
    plan.crane = loads.length || !isSmall ? placeCrane(plan, ground) : undefined;
    plan.rest = finish(model, plan, ground);
    return plan;
}
/** A piece of a wall: first its post, then the arms to its neighbours. */
export function createWallPlan(model: LoadedModel, side: Side): SitePlan {
    const shape = measureShape(model), box = createBox();
    shape.parts.forEach(({ own }) => merge(box, own));
    // Some of these models have their origin in the middle of the cell, others in its corner.
    const middle = Math.max(box.x0 + box.x1, box.z0 + box.z1) > CELL * 0.47 ? CELL / 2 : 0;
    return createSimplePlan(model, side, shape, box, { long: 22, high: 14, up: 0.5, reach: 1, wave: 10, x: middle, z: middle });
}
/** A vehicle is put together from its wheels up, and taken apart from its roof down. @param scale How much larger than its model it is */
export function createVehiclePlan(model: LoadedModel, side: Side, scale: number): SitePlan {
    const shape = measureShape(model, scale), box = createBox();
    shape.parts.forEach(({ own }) => merge(box, own));
    return createSimplePlan(model, side, shape, box, { long: 26, high: 13, up: 1, reach: 0, wave: 16, x: 0, z: 0 });
}
/** All parts at once, without anything around them. */
function createSimplePlan(model: LoadedModel, side: Side, shape: Shape, box: Box, courses: Courses): SitePlan {
    const whole: PartPlan = { role: 'wall', leader: 0, box, courses, begin: 0, end: 1, first: 0, last: 1, lift: 0, lower: 0, isHung: false };
    measureMoments(whole);
    const parts = shape.parts.map((_, i): PartPlan => (i ? { ...whole, role: 'along' } : whole));
    const plan: SitePlan = { side, shape, parts, floor: 0, box, isSmall: true, isAfloat: false, loads: [], floats: [], falls: [], frame: [], scaffold: [] };
    plan.rest = finish(model, plan);
    return plan;
}
/** Goes on with a plan. @returns Is it complete now? */
export function continuePlan(plan: SitePlan, milliseconds: number, now: () => number): boolean {
    const until = now() + milliseconds;
    while (plan.rest) {
        if (plan.rest.next().done) {
            plan.rest = undefined;
        }
        else if (now() >= until) {
            return false;
        }
    }
    return true;
}
/** Blocks and heights of everything that is built where it stands, the floor first, then what is put up inside and around it. */
function* finish(model: LoadedModel, plan: SitePlan, ground?: GroundPlan): Generator<void, void> {
    const { parts, shape, side, floor, isSmall, isAfloat } = plan;
    const lists = new Map<number, BlockList>(), fields = new Map<number, HeightField>();
    parts.forEach(({ role, box, courses }, i) => {
        if (!isEmpty(box) && (role === 'wall' || role === 'slab' || role === 'spots')) {
            lists.set(i, new BlockList(courses, (box.x0 + box.x1) / 2, (box.z0 + box.z1) / 2));
        }
        if (!isEmpty(box) && (role === 'wall' && !isSmall || role === 'slab')) {
            fields.set(i, new HeightField(box));
        }
    });
    // Doors and panes close the wall that they are in.
    const homes = model.def.parts.map(({ parent }, i) => (parts[i].role === 'fit' && parent >= 0 ? parts[parent].leader : parts[i].leader));
    const points = new Uint32Array(parts.length), holes = new Uint32Array(parts.length);
    const triangles = countTriangles(model);
    const visit = (part: number, x: number, y: number, z: number, nx: number, ny: number, nz: number, paint: number): void => {
        const { leader } = parts[part];
        points[leader]++;
        if (paint) {
            fields.get(homes[part])?.add(x, y, z);
        }
        else {
            holes[leader]++;
        }
        if (y >= -1) {
            lists.get(leader)?.add(x, y, z, nx, ny, nz, paint >= LAMP_INDEX.window ? UNLIT : paint);
        }
    };
    for (const isFloor of [true, false]) {
        const isWanted = parts.map(({ leader }, i) => (lists.has(leader) || fields.has(homes[i])) && (parts[leader].role === 'slab') === isFloor);
        for (let at = 0, seen = 0; at < triangles; at += 8) {
            seen += sampleSurface(model, shape, isWanted, at, Math.min(8, triangles - at), visit);
            if (seen > POINTS_AT_ONCE) {
                seen = 0;
                yield;
            }
        }
        for (const [part, list] of lists) {
            const blocks = (parts[part].role === 'slab') === isFloor ? list.finish() : [];
            if (blocks.length) {
                plan.falls.push({ part, blocks });
                yield;
            }
        }
        if (isFloor && plan.crane) {
            // Now it is known what lies below its feet.
            const { x, z } = plan.crane;
            plan.crane.foot = Math.max(0, ...[...fields].map(([i, field]) => (parts[i].role === 'slab' ? field.at(x, z) : 0)));
        }
    }
    if (isSmall || !ground) {
        return;
    }
    const isHouse = (i: number): boolean => parts[i].role === 'wall' && parts[i].box.y1 - parts[i].box.y0 > 90 && holes[i] < points[i] * HOLES && shape.parts[i].area / findShell(parts[i].box) >= CLOSED;
    const walls = [...fields].filter(([i]) => isHouse(i)).map(([i, field]) => {
        const { box, begin, end } = parts[i], stands = box.y0 > floor + SETS_FROM ? box.y0 : floor;
        field.enclose();
        const { roof, cover, fill } = field.describe(stands);
        return { i, cover, fill, shell: { box, field, floor: stands, roof, begin, end } };
    }).sort((a, b) => b.shell.roof - a.shell.roof);
    const isGun = model.def.parts.some(({ name }) => TURRET.test(name));
    let scaffolds = 0;
    for (const { i, cover, fill, shell } of walls) {
        if (fill >= FILLED && !isGun && plan.frame.length < MOST_FRAMES) {
            plan.frame.push(...planFrame(shell, side));
            yield;
        }
        if (shell.roof - shell.floor > TALL && shell.floor === floor && cover >= COVERED && scaffolds < MOST_SCAFFOLDS) {
            scaffolds++;
            plan.scaffold.push(...planScaffold(shell, side, (x, z) => standsOn(parts, ground, i, isAfloat ? NaN : 0, x, z)));
            yield;
        }
    }
}
/** The walls of a box and its roof, in square units. */
function findShell({ x0, x1, y0, y1, z0, z1 }: Box): number {
    return Math.max(1, 2 * (y1 - y0) * (x1 - x0 + z1 - z0) + (x1 - x0) * (z1 - z0));
}
function findRoles({ name, def: { parts: defs, anims } }: LoadedModel, { parts }: Shape, ground: GroundPlan, cells: number): { roles: Role[]; boxes: Box[]; floor: number } {
    const count = defs.length, roles: Role[] = new Array(count), boxes = parts.map(({ own }) => ({ ...own }));
    const flickers = new Set<number>(), covered = cells * CELL * CELL;
    const isSlab = (i: number): boolean => {
        const { name: part, parent } = defs[i], { x0, x1, y0, y1, z0, z1 } = parts[i].own;
        return parent < 0 && y0 <= 24 && (x1 - x0) * (z1 - z0) >= covered * COVERS && (part === 'base' || y1 <= SLAB && !YARD.test(part));
    };
    // Some have a pedestal on their slab. What counts is where the most of it lies.
    const floor = parts.reduce((top, { own: { y1 } }, i) => (isSlab(i) ? Math.max(top, y1 <= SLAB ? y1 : ground.findLevel(i)) : top), 0);
    for (const anim of Object.values(anims ?? {})) {
        if (anim.kind === 'frames') {
            anim.parts.forEach((part) => flickers.add(part));
        }
    }
    const carries = new Set<number>();
    const judge = (i: number): Role | undefined => {
        const { name: part, parent } = defs[i], box = boxes[i], { area, glow } = parts[i];
        const exception = EXCEPTIONS[name]?.[part];
        if (exception) {
            return exception;
        }
        if (part === GARRISON || glow > (flickers.has(i) ? 0.3 : 0.6)) {
            return 'late';
        }
        if (FLAG.test(part)) {
            return 'flag';
        }
        if (isEmpty(box)) {
            return parent < 0 ? 'node' : 'along';
        }
        const dx = box.x1 - box.x0, dy = box.y1 - box.y0, dz = box.z1 - box.z0, wide = Math.max(dx, dz), full = area / findShell(box);
        if (TURRET.test(part)) {
            return 'set';
        }
        if (isSlab(i)) {
            return 'slab';
        }
        if (FIT.test(part) && Math.min(dx, dz) < LEAF) {
            return 'fit';
        }
        const isHead = HEAD.test(part), isLight = full < DENSE;
        const fits = box.y0 >= floor + SETS_FROM && dy <= TALLEST && (isHead || dy < TOWER || dy < wide * SLIM) && wide <= (isLight ? WIDEST * 1.2 : WIDEST) && (isHead || isLight || Math.min(dx, dz) <= WIDEST_BOX);
        if (fits && Math.max(wide, dy) >= SMALLEST && !flickers.has(i) && !carries.has(i) && !YARD.test(part) && ground.findUnity(i) > UNITED) {
            return 'set';
        }
        return undefined;
    };
    // What hangs on something goes with it, unless it is a thing of its own. So the boxes are only known from the end of the list on.
    const own = new Array<Role | undefined>(count);
    for (let i = count - 1; i >= 0; i--) {
        const { parent } = defs[i];
        own[i] = judge(i);
        if (parent >= 0 && !own[i]) {
            merge(boxes[parent], boxes[i]);
        }
        if (parent >= 0 && own[i] === 'set' && HEAD.test(defs[i].name) && boxes[i].y1 - boxes[i].y0 > SMALLEST * 2 && !HEAD.test(defs[parent].name)) {
            // A tower that a dish is set down on is built where it stands.
            carries.add(parent);
        }
    }
    for (let i = 0; i < count; i++) {
        const { parent } = defs[i], above = parent < 0 ? 'node' : roles[parent], mine = own[i];
        if (mine === 'late' || mine === 'flag' || above === 'late') {
            roles[i] = above === 'late' ? 'late' : mine!;
        }
        else if (above === 'set' || above === 'along' || above === 'spots' || above === 'flag' || above === 'slab' && isPainted(boxes[i])) {
            roles[i] = 'along';
        }
        else if (mine) {
            roles[i] = mine;
        }
        else if (above !== 'node' && above !== 'slab') {
            roles[i] = 'along';
        }
        else {
            const { y0, y1 } = boxes[i], isLoose = parts[i].area / findShell(boxes[i]) < SCATTERED && y1 - y0 < TALL;
            roles[i] = y0 < floor + SETS_FROM * 5 && (YARD.test(defs[i].name) || isLoose && parent < 0) ? 'spots' : 'wall';
        }
    }
    // Now that it is known what goes along, the boxes hold just that.
    parts.forEach(({ own: one }, i) => (boxes[i] = { ...one }));
    for (let i = count - 1; i >= 0; i--) {
        if (roles[i] === 'along') {
            merge(boxes[defs[i].parent], boxes[i]);
        }
    }
    return { roles, boxes, floor };
}
/** Marks and lamps in the floor come with the tile that they are on. */
function isPainted({ y0, y1 }: Box): boolean {
    return y1 - y0 < PAINTED && y1 < SLAB;
}
function findCourses(role: Role, box: Box, side: Side, pivot: ArrayLike<number>): Courses {
    const size = Math.max(box.x1 - box.x0, box.z1 - box.z0, box.y1 - box.y0), isBig = size > 150;
    const long = isBig ? side === 'allied' ? 64 : 48 : 32, high = isBig ? side === 'allied' ? 32 : 24 : 16, tall = Math.max(16, box.y1 - Math.max(0, box.y0));
    const x = (box.x0 + box.x1) / 2, z = (box.z0 + box.z1) / 2;
    switch (role) {
        case 'slab':
            return { long: size > 300 ? 64 : 32, high: size > 300 ? 32 : 16, up: 2.2, reach: 1, wave: 0, x, z };
        case 'spots':
            return { long: 32, high: 16, up: 1, reach: 0, wave: tall * 2.4, x, z };
        case 'set':
            // It is put together on the hook, from the middle outwards.
            return { long: size > 200 ? 48 : 32, high: size > 200 ? 24 : 16, up: 0, reach: 1, wave: 0, x, z };
        case 'fit':
            return { long: 32, high: 16, up: 1, reach: 0, wave: 0, x, z };
        case 'flag':
            return { long: 16, high: 16, up: 0, reach: 1, wave: 0, x: pivot[0], z: pivot[2] };
        default:
            return { long, high, up: 1, reach: isBig ? 0.13 : 0, wave: 0, x: box.x0, z: box.z0 };
    }
}
/** When the first and the last block of a part can come at all. */
function measureMoments(part: PartPlan): void {
    const { box, courses: { up, reach, high, wave, x, z } } = part;
    if (isEmpty(box)) {
        return;
    }
    const low = Math.floor(Math.max(0, box.y0) / high) * high * up, top = Math.floor(box.y1 / high) * high * up;
    const away = Math.hypot(Math.max(box.x1 - x, x - box.x0), Math.max(box.z1 - z, z - box.z0));
    part.first = Math.min(low, top);
    part.last = Math.max(low, top) + reach * away + BLOCK_CHANCE * high + wave;
}
/** The share of the construction at which a part has got to a height. */
function timeAt({ role, begin, end, box: { y0, y1 } }: PartPlan, y: number): number {
    return role === 'set' ? end : begin + (end - begin) * Math.max(0, Math.min(1, (y - y0) / Math.max(1, y1 - y0)));
}
/**
 * Who comes when. Everything waits for what carries it, and the crane sets down one thing after the other.
 * @returns What the crane carries, in this order
 */
function schedule(parts: PartPlan[], defs: ModelDef['parts'], floor: number, isSmall: boolean): number[] {
    const above = floor + SETS_FROM, indices = parts.map((_, i) => i), loads: number[] = [], done = new Set<number>(), rise = (i: number): number => defs[i].rise ?? 0;
    for (const i of indices.filter((k) => parts[k].role === 'slab')) {
        const part = parts[i], { box } = part, flat = Math.hypot(box.x1 - box.x0, box.z1 - box.z0) / 2 + BLOCK_CHANCE * 32;
        part.begin = isSmall ? 0.08 : 0.05;
        // What stands up from it takes longer.
        part.end = part.begin + (isSmall ? 0.26 : 0.2) * Math.max(1, Math.min(2.2, part.last / flat));
        done.add(i);
    }
    const work = indices.filter((i) => parts[i].role === 'wall' || parts[i].role === 'set'), heights = new Map(work.map((i) => [i, Math.max(above, parts[i].box.y0)]));
    // A ring goes over the ball that it runs around, not the other way.
    for (const i of work.filter((k) => parts[k].role === 'set').sort((a, b) => findSize(parts[a].box) - findSize(parts[b].box))) {
        for (const k of work) {
            if (k !== i && parts[k].role === 'set' && isInside(parts[k].box, parts[i].box)) {
                heights.set(i, Math.max(heights.get(i)!, heights.get(k)! + 1));
            }
        }
    }
    const order = work.sort((a, b) => heights.get(a)! - heights.get(b)! || rise(a) - rise(b));
    const ground = order.filter((i) => parts[i].role === 'wall' && parts[i].box.y0 < above), tallest = Math.max(1, ...ground.map((i) => parts[i].box.y1));
    const findSupport = (i: number): number => {
        const { box } = parts[i], cx = (box.x0 + box.x1) / 2, cz = (box.z0 + box.z1) / 2;
        let time = WALLS_FROM;
        for (const k of done) {
            const { box: other } = parts[k];
            const isBelow = cx > other.x0 && cx < other.x1 && cz > other.z0 && cz < other.z1 || defs[i].parent === k;
            if (isBelow && other.y0 < box.y0 + 1) {
                time = Math.max(time, timeAt(parts[k], Math.min(other.y1, box.y0 + 12)));
            }
        }
        return time;
    };
    let last = 0, landed = 0;
    ground.forEach((i, k) => {
        const part = parts[i];
        part.begin = WALLS_FROM + 0.17 * k / ground.length;
        part.end = part.begin + 0.2 + 0.24 * Math.sqrt(part.box.y1 / tallest);
        last = Math.max(last, part.end);
    });
    ground.forEach((i) => done.add(i));
    for (const i of order) {
        if (done.has(i)) {
            continue;
        }
        const part = parts[i], { box, role } = part, carried = findSupport(i), tall = box.y1 - box.y0, size = Math.max(tall, box.x1 - box.x0, box.z1 - box.z0);
        if (role === 'wall') {
            part.begin = carried;
            part.end = carried + 0.1 + 0.16 * Math.sqrt(Math.min(1, tall / 300));
        }
        else {
            part.isHung = size >= HEAVY || isSmall;
            part.lift = part.isHung ? Math.max(95, Math.min(200, 70 + tall * 0.45)) : 62;
            const way = part.isHung ? 0.15 : 0.08, from = part.isHung ? Math.max(carried - way * 0.4, landed - way * 0.35) : carried;
            part.begin = from;
            part.lower = from + way * 0.4;
            part.end = from + way;
            if (part.isHung) {
                landed = part.end;
                loads.push(i);
            }
        }
        done.add(i);
        last = Math.max(last, part.end);
    }
    // Whatever there is to do fills the time that there is.
    const scale = (DONE - WALLS_FROM) / Math.max(isSmall ? LEAST_SMALL_WORK : LEAST_WORK, last - WALLS_FROM);
    const fit = (time: number): number => (time <= WALLS_FROM ? time : WALLS_FROM + (time - WALLS_FROM) * scale);
    for (const i of done) {
        const part = parts[i];
        part.begin = fit(part.begin);
        part.lower = fit(part.lower);
        part.end = fit(part.end);
    }
    for (const i of indices) {
        const part = parts[i], parent = defs[i].parent;
        switch (part.role) {
            case 'spots':
                part.begin = 0.46;
                part.end = 0.94;
                break;
            case 'fit': {
                // One after the other, as soon as the wall around them stands. The leaves of a gate hang on posts next to them.
                const top = part.box.y1 + LINTEL, stands = parts.reduce((time, other, k) => (other.role === 'wall' && (parent >= 0 && k === parts[parent].leader || touches(other.box, part.box)) ? Math.max(time, timeAt(other, top)) : time), 0);
                part.begin = Math.min(0.88, (stands || 0.6) + (i % 5) * 0.012);
                part.end = part.begin + 0.07;
                break;
            }
            case 'flag':
                part.begin = 0.9;
                part.end = 0.965;
                break;
            case 'late':
                part.begin = part.end = 1;
                break;
            case 'node':
                part.begin = part.end = 0;
                break;
        }
    }
    for (const part of parts) {
        if (part.role === 'along') {
            const { begin, end, first, last: final, lift, lower, isHung } = parts[part.leader];
            Object.assign(part, { begin, end, first, last: final, lift, lower, isHung });
        }
    }
    return loads;
}
function findSize({ x0, x1, y0, y1, z0, z1 }: Box): number {
    return Math.max(x1 - x0, y1 - y0, z1 - z0);
}
/** Is one box in the other? Both may be the same. */
function isInside(small: Box, large: Box): boolean {
    return findSize(small) < findSize(large) - 1 && small.x0 > large.x0 - 8 && small.x1 < large.x1 + 8 && small.z0 > large.z0 - 8 && small.z1 < large.z1 + 8 && small.y0 > large.y0 - 8 && small.y1 < large.y1 + 8;
}
function touches(a: Box, b: Box): boolean {
    return a.x0 < b.x1 + 9 && a.x1 > b.x0 - 9 && a.z0 < b.z1 + 9 && a.z1 > b.z0 - 9 && a.y0 < b.y1 && a.y1 > b.y0;
}
/** How high the things are that something can stand on. @param own Part that does not count, with all that belongs to it @param around What is around the floor */
function standsOn(parts: PartPlan[], ground: GroundPlan, own: number, around: number, x: number, z: number): number {
    let top = around;
    parts.forEach(({ role, leader }, i) => {
        if (role !== 'late' && leader !== own) {
            const high = ground.at(i, x, z);
            top = high === -Infinity || top > high ? top : high;
        }
    });
    return top;
}
/** World units between two pontoons, and how far they reach out. */
const FLOATS = 165;
const FLOATS_OUT = 9;
function placeFloats({ x0, x1, z0, z1 }: Box): Float[] {
    const floats: Float[] = [], alongX = Math.max(1, Math.floor((x1 - x0) / FLOATS)), alongZ = Math.max(1, Math.floor((z1 - z0) / FLOATS));
    for (let i = 0; i < alongX; i++) {
        const x = x0 + (x1 - x0) * (i + 0.5) / alongX;
        floats.push({ x, z: z0 - FLOATS_OUT, angle: 0 }, { x, z: z1 + FLOATS_OUT, angle: 0 });
    }
    for (let i = 0; i < alongZ; i++) {
        const z = z0 + (z1 - z0) * (i + 0.5) / alongZ;
        floats.push({ x: x0 - FLOATS_OUT, z, angle: Math.PI / 2 }, { x: x1 + FLOATS_OUT, z, angle: Math.PI / 2 });
    }
    return floats;
}
/** Looks for a place that stays free, as near as possible to what has to be carried, and rather behind the house than in front of it. */
function placeCrane({ parts, loads, floor, box, isSmall }: SitePlan, ground: GroundPlan): Crane {
    const size = isSmall ? 0.62 : 1, inset = 34 * size, spots: [number, number][] = [];
    for (let i = 0; i <= 6; i++) {
        const x = box.x0 + inset + (box.x1 - box.x0 - inset * 2) * i / 6, z = box.z0 + inset + (box.z1 - box.z0 - inset * 2) * i / 6;
        spots.push([x, box.z0 + inset], [x, box.z1 - inset], [box.x0 + inset, z], [box.x1 - inset, z]);
    }
    let best = { x: 0, z: 0, foot: floor }, least = Infinity, top = box.y1;
    for (const [x, z] of spots) {
        let stands = 0, way = 0;
        for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) {
            stands = Math.max(stands, standsOn(parts, ground, -1, floor, x + dx * inset, z + dz * inset) - floor);
        }
        for (const i of loads) {
            way += Math.hypot((parts[i].box.x0 + parts[i].box.x1) / 2 - x, (parts[i].box.z0 + parts[i].box.z1) / 2 - z) / loads.length;
        }
        const cost = Math.min(stands, 160) * 6 + way * 0.5 + (x - box.x0 + z - box.z0) * 0.12;
        if (cost < least) {
            least = cost;
            best = { x, z, foot: parts.reduce((top, { role }, i) => (role === 'slab' ? Math.max(top, ground.at(i, x, z)) : top), 0) };
        }
    }
    for (const i of loads) {
        top = Math.max(top, parts[i].box.y1 + parts[i].lift);
    }
    return { ...best, size, height: top + 46 * size };
}
/** The first block that comes at or after a moment. */
export function findIndex(blocks: readonly Block[], moment: number): number {
    let low = 0, high = blocks.length;
    while (low < high) {
        const middle = low + high >> 1;
        if (blocks[middle].moment < moment) {
            low = middle + 1;
        }
        else {
            high = middle;
        }
    }
    return low;
}
/** How far the blocks of a part have come, see `findMoment`. */
export function findFront({ begin, end, first, last, lift, lower }: PartPlan, share: number): number {
    if (share < begin || begin >= 1) {
        return -FAR;
    }
    // What hangs on the hook is complete before it comes down.
    return first + (last - first) * (share - begin) / Math.max(0.001, (lift ? lower : end) - begin);
}
/** How far the work goes on during a share of the construction. */
export function findSpeed({ begin, end, first, last, lift, lower }: PartPlan): number {
    return (last - first) / Math.max(0.001, (lift ? lower : end) - begin);
}
/** World units above its place, 0 = it has landed. */
export function findHeight({ lift, lower, end }: PartPlan, share: number): number {
    if (!lift || share >= end) {
        return 0;
    }
    const done = Math.max(0, (share - lower) / Math.max(0.001, end - lower));
    return lift * (1 - done * done * (3 - 2 * done));
}
