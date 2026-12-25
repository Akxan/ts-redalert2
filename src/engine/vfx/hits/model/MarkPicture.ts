import * as THREE from "three";
import { RAMP_START, type RampName } from "@/engine/view3d/model/MasterPalette";
import { halve } from "@/engine/view3d/model/readPicture";
import { IndexedCanvas } from "../../core/IndexedCanvas";
import { VfxRandom } from "../../core/VfxRandom";
import { MarkKind } from "../HitState";
import { findRamp } from "../matter";
import { FINE_PAINTERS, paintSheet } from "./finePainters";
import { PAINTERS, Stage, type Painter, type Stuff } from "./markPainters";
import { WOUND_PAINTERS } from "./woundPainters";
import { RELIEFS, type Relief } from "./relief";
const ALL_PAINTERS = { ...PAINTERS, ...FINE_PAINTERS, ...WOUND_PAINTERS };
type PainterName = keyof typeof ALL_PAINTERS;
const WIDTH = 1024;
/** The height follows from what is in it, in such steps. */
const ROW = 64;
/** Empty texels between two pictures, so that nothing of a neighbour shows in the smaller picture for the distant view. */
const GUTTER = 2;
const VARIANTS = 3;
/** Texels that are painted per frame until all pictures are there. */
const PER_FRAME = 2500;
/** Second byte of a texel: the weather gets everywhere in the end, but snow does not cover it soon. */
const WEAR = 0x83;
/** What something has to be on to get a picture of its own. */
type Ground = Stuff | "wall";
/** Its size in texels, the share of its height that lies above the place that was hit, whether it glows at first, and who paints it if not the usual one. */
type Entry = readonly [width: number, height: number, above: number, glows?: boolean, painter?: PainterName];
/** World units per texel, as fine as the pictures of the models themselves. */
const TEXEL: Record<Ground, number> = {
    hull: 1.4, thin: 1.4, glass: 2, cloth: 1.7, rubber: 1.7, flesh: 2.1, wall: 2.6, concrete: 2.6, steel: 2.6, wood: 2.6, brick: 2.6, plaster: 2.6, tile: 2.6, earth: 2.6,
};
/** Where a material has no picture of its own it uses these. */
const KIN: Partial<Record<Stuff, readonly Ground[]>> = {
    thin: ["hull"], glass: ["wall"], cloth: ["wall"], rubber: ["wall"], brick: ["wall", "concrete"], plaster: ["wall", "concrete"], tile: ["wall", "concrete"], earth: ["wall"],
    concrete: ["wall"], steel: ["wall"], wood: ["wall"],
};
const HULL: Partial<Record<MarkKind, Entry>> = {
    [MarkKind.Blood]: [32, 38, 0.36], [MarkKind.Graze]: [24, 9, 0.5], [MarkKind.Pit]: [11, 11, 0.5, true], [MarkKind.Scorch]: [62, 72, 0.62],
    [MarkKind.Arc]: [54, 54, 0.5, true], [MarkKind.Dent]: [22, 22, 0.5], [MarkKind.Crack]: [32, 38, 0.5], [MarkKind.Melt]: [58, 34, 0.28, true],
    [MarkKind.Hole]: [40, 43, 0.56, true], [MarkKind.Gap]: [44, 36, 0.5, true], [MarkKind.Leak]: [10, 52, 0.04],
    [MarkKind.Speck]: [11, 11, 0.5], [MarkKind.Groove]: [66, 12, 0.5, true], [MarkKind.Blister]: [60, 60, 0.45, true], [MarkKind.Bleach]: [64, 64, 0.5, true],
    [MarkKind.Acid]: [42, 64, 0.24, true], [MarkKind.Ripple]: [50, 50, 0.5], [MarkKind.Scrape]: [72, 28, 0.5],
};
/** Only what thin sheets do in another way than thick plates. */
const THIN: Partial<Record<MarkKind, Entry>> = {
    [MarkKind.Pit]: [9, 9, 0.5, true, "puncture"], [MarkKind.Dent]: [34, 30, 0.5, false, "buckle"], [MarkKind.Hole]: [42, 42, 0.54, true, "tear"],
};
/** What looks the same on every wall. */
const ANY_WALL: Partial<Record<MarkKind, Entry>> = {
    [MarkKind.Blood]: [26, 38, 0.36], [MarkKind.Scorch]: [50, 70, 0.68], [MarkKind.Arc]: [48, 48, 0.5, true], [MarkKind.Melt]: [52, 34, 0.28, true],
    [MarkKind.Leak]: [9, 56, 0.04],
    [MarkKind.Groove]: [44, 11, 0.5], [MarkKind.Bleach]: [50, 58, 0.5, true, "bleach"], [MarkKind.Acid]: [34, 58, 0.24, true], [MarkKind.Scrape]: [50, 22, 0.5],
};
const WALL: Partial<Record<MarkKind, Entry>> = {
    [MarkKind.Graze]: [7, 7, 0.5], [MarkKind.Pit]: [14, 14, 0.5], [MarkKind.Dent]: [23, 21, 0.5], [MarkKind.Crack]: [30, 54, 0.5],
    [MarkKind.Hole]: [38, 38, 0.5, true], [MarkKind.Gap]: [56, 51, 0.5, true],
};
/** Walls that break along their courses: bricks, and tiles on a roof. */
const COURSES: Partial<Record<MarkKind, Entry>> = {
    [MarkKind.Graze]: [7, 7, 0.5], [MarkKind.Pit]: [16, 13, 0.5, false, "bricks"], [MarkKind.Dent]: [31, 25, 0.5, false, "bricks"], [MarkKind.Hole]: [44, 41, 0.5, true, "courses"],
    [MarkKind.Gap]: [61, 54, 0.5, true, "courses"],
};
const PLASTER: Partial<Record<MarkKind, Entry>> = {
    ...COURSES, [MarkKind.Pit]: [16, 16, 0.5, false, "plaster"], [MarkKind.Dent]: [35, 32, 0.5, false, "plaster"], [MarkKind.Crack]: [30, 54, 0.5],
};
const WOOD: Partial<Record<MarkKind, Entry>> = { ...WALL, [MarkKind.Pit]: [25, 11, 0.5, false, "splintered"] };
const EARTH: Partial<Record<MarkKind, Entry>> = {
    [MarkKind.Graze]: [7, 14, 0.3, false, "sandbag"], [MarkKind.Pit]: [11, 23, 0.3, false, "sandbag"], [MarkKind.Dent]: [21, 35, 0.3, false, "sandbag"],
    [MarkKind.Hole]: [31, 45, 0.3, false, "sandbag"], [MarkKind.Gap]: [36, 48, 0.3, false, "sandbag"],
};
const GLASS: Partial<Record<MarkKind, Entry>> = {
    [MarkKind.Graze]: [15, 15, 0.5, false, "star"], [MarkKind.Pit]: [23, 23, 0.5, false, "star"], [MarkKind.Dent]: [27, 27, 0.5, false, "star"], [MarkKind.Crack]: [27, 27, 0.5, false, "star"],
    [MarkKind.Hole]: [26, 29, 0.5, true, "pane"], [MarkKind.Gap]: [32, 35, 0.5, true, "pane"], [MarkKind.Scrape]: [27, 27, 0.5, false, "star"],
};
const CLOTH: Partial<Record<MarkKind, Entry>> = {
    [MarkKind.Pit]: [12, 6, 0.5, false, "slit"], [MarkKind.Hole]: [28, 12, 0.5, false, "slit"], [MarkKind.Gap]: [36, 16, 0.5, false, "slit"], [MarkKind.Scrape]: [28, 12, 0.5, false, "slit"],
};
/** On somebody the light ones are wounds under cloth that is whole, the others go through it. */
const FLESH: Partial<Record<MarkKind, Entry>> = {
    [MarkKind.Blood]: [10, 11, 0.32], [MarkKind.Graze]: [10, 14, 0.32, true, "blood"], [MarkKind.Pit]: [15, 22, 0.32, true, "rent"], [MarkKind.Scorch]: [19, 26, 0.55, false, "burn"],
};
const ENTRIES: Partial<Record<Ground, Partial<Record<MarkKind, Entry>>>> = {
    hull: HULL, thin: THIN, wall: ANY_WALL, concrete: WALL, steel: WALL, wood: WOOD, brick: COURSES, plaster: PLASTER, tile: COURSES, earth: EARTH, glass: GLASS, cloth: CLOTH, rubber: CLOTH,
    flesh: FLESH,
};
const PAINTER: Partial<Record<MarkKind, PainterName>> = {
    [MarkKind.Blood]: "blood", [MarkKind.Graze]: "graze", [MarkKind.Pit]: "pit", [MarkKind.Scorch]: "scorch", [MarkKind.Arc]: "arc", [MarkKind.Dent]: "dent",
    [MarkKind.Crack]: "crack", [MarkKind.Melt]: "melt", [MarkKind.Hole]: "hole", [MarkKind.Gap]: "gap", [MarkKind.Leak]: "leak",
    [MarkKind.Speck]: "speck", [MarkKind.Groove]: "groove", [MarkKind.Blister]: "blister", [MarkKind.Bleach]: "bleach", [MarkKind.Acid]: "acid", [MarkKind.Ripple]: "ripple",
    [MarkKind.Scrape]: "scrape",
};
/** Soot and its like get on everything around. */
const SPREAD: ReadonlySet<PainterName> = new Set<PainterName>(["blood", "scorch", "blister", "bleach", "acid", "arc", "leak"]);
/** Those that lie along the way of the shot. */
const ALONG: ReadonlySet<PainterName> = new Set<PainterName>(["groove", "scrape"]);
/** What walls are made of has no plates that stand out. */
const METAL: ReadonlySet<Ground> = new Set<Ground>(["hull", "thin", "steel"]);
/** The picture of torn metal that stands out of a mark. */
const SCRAP = [16, 12] as const;
/** One kind of mark on one kind of ground. */
export interface MarkLook {
    /** World units at the usual size. */
    readonly width: number;
    readonly height: number;
    /** Share of its height that lies above the place that was hit. */
    readonly above: number;
    readonly glows: boolean;
    /** Where its pictures are, by variant and stage. */
    readonly areas: readonly (readonly Area[])[];
    readonly relief?: Relief;
    /** It is a hole or a scratch in one plate: what stands in front of it or lies behind it gets nothing of it. */
    readonly isSharp?: boolean;
    /** Whether it lies along the way of the shot. */
    readonly isAlong?: boolean;
    /** Only glass can have it. */
    readonly isPane?: boolean;
}
/** Part of the picture in texels. */
export interface Area {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}
interface Job {
    readonly area: Area;
    readonly name: string;
    readonly paint: Painter;
    readonly stuff: Stuff;
    readonly stage: Stage;
}
/** The pictures of all marks for models, side by side in one like that of a pack: palette index, and how the weather gets there. */
export class MarkPicture {
    readonly texture: THREE.DataTexture;
    private readonly looks = new Map<string, MarkLook>();
    private readonly jobs: Job[] = [];
    /** Pictures of torn metal by variant and stage: the side without paint. */
    private readonly bare: Area[][] = [];
    /** The other side by ramp of its paint, that of the owner without a name. */
    private readonly painted = new Map<RampName | undefined, Area>();
    private readonly height: number;
    private readonly texels: Uint8Array<ArrayBuffer>;
    constructor() {
        this.height = this.arrange();
        this.texels = new Uint8Array(WIDTH * this.height * 2);
        this.texture = new THREE.DataTexture(this.texels, WIDTH, this.height, THREE.RGFormat, THREE.UnsignedByteType);
        this.texture.minFilter = THREE.NearestMipmapNearestFilter;
        this.texture.magFilter = THREE.NearestFilter;
        this.texture.generateMipmaps = false;
        this.texture.unpackAlignment = 1;
    }
    /** Whether all pictures are there. */
    get isReady(): boolean {
        return !this.jobs.length;
    }
    /** Paints the next few pictures. Call it once per frame until all of them are there. */
    prepare(): void {
        const { jobs, texels, texture, height: high } = this;
        if (this.isReady) {
            return;
        }
        let count = 0;
        for (let work = 0; count < jobs.length && work < PER_FRAME; count++) {
            work += jobs[count].area.width * jobs[count].area.height;
        }
        for (const { area: { x, y, width, height }, name, paint, stuff, stage } of jobs.splice(0, count)) {
            const canvas = new IndexedCanvas(width, height);
            paint(canvas, { stuff, stage, random: VfxRandom.fromName(name) });
            for (let i = 0; i < canvas.data.length; i++) {
                const at = ((y + Math.floor(i / width)) * WIDTH + x + (i % width)) * 2;
                texels[at] = canvas.data[i];
                texels[at + 1] = WEAR;
            }
        }
        if (this.isReady) {
            texture.mipmaps = [
                { data: texels, width: WIDTH, height: high }, { data: halve(texels, WIDTH, high) as Uint8Array<ArrayBuffer>, width: WIDTH / 2, height: high / 2 },
            ];
            texture.needsUpdate = true;
        }
    }
    dispose(): void {
        this.texture.dispose();
    }
    /** Undefined if this kind leaves nothing flat there. */
    find(kind: MarkKind, stuff: Stuff): MarkLook | undefined {
        const own = this.looks.get(`${stuff}/${kind}`);
        for (let i = 0, kin = KIN[stuff]; !own && kin && i < kin.length; i++) {
            const look = this.looks.get(`${kin[i]}/${kind}`);
            if (look) {
                return look;
            }
        }
        return own;
    }
    /** Gives every picture its place: the high ones first, in rows. @returns How high all of them are together */
    private arrange(): number {
        const wanted: { entry: Entry; name: string; areas: Area[]; paint: Painter; stuff: Stuff; stage: Stage }[] = [];
        for (const [ground, entries] of Object.entries(ENTRIES) as [Ground, Partial<Record<MarkKind, Entry>>][]) {
            for (const [kind, entry] of Object.entries(entries) as unknown as [string, Entry][]) {
                const [width, height, above, glows = false, own] = entry, painter: PainterName = own ?? PAINTER[Number(kind) as MarkKind]!;
                const paint: Painter = ALL_PAINTERS[painter], isMetal = METAL.has(ground), areas = Array.from({ length: VARIANTS }, (): Area[] => []);
                this.looks.set(`${ground}/${kind}`, {
                    width: width * TEXEL[ground], height: height * TEXEL[ground], above, glows, areas, isAlong: ALONG.has(painter), isPane: painter === "star" || painter === "pane", isSharp: ground !== "flesh" && !SPREAD.has(painter),
                    relief: ground === "flesh" || !isMetal && (painter === "hole" || painter === "gap") ? undefined : RELIEFS[painter],
                });
                for (let variant = 0; variant < VARIANTS; variant++) {
                    for (const stage of glows ? [Stage.Cold, Stage.Warm, Stage.Hot] : [Stage.Cold]) {
                        // It keeps its shape while it cools.
                        wanted.push({ entry, name: `${ground}/${kind}/${variant}`, areas: areas[variant], paint, stuff: ground === "wall" ? "concrete" : ground, stage });
                    }
                }
            }
        }
        for (let variant = 0; variant < VARIANTS; variant++) {
            this.bare.push([]);
            for (const stage of [Stage.Cold, Stage.Warm, Stage.Hot]) {
                wanted.push({ entry: [...SCRAP, 0.5], name: `scrap/${variant}`, areas: this.bare[variant], paint: FINE_PAINTERS.scrap, stuff: "hull", stage });
            }
        }
        const paints = [undefined, ...Object.keys(RAMP_START) as RampName[]].map((ramp) => ({ ramp, areas: [] as Area[] }));
        for (const { ramp, areas } of paints) {
            wanted.push({ entry: [...SCRAP, 0.5], name: `paint/${ramp}`, areas, paint: paintSheet(ramp), stuff: "hull", stage: Stage.Cold });
        }
        const sorted = wanted.map((one, order) => ({ ...one, order })).sort((a, b) => b.entry[1] - a.entry[1] || a.order - b.order);
        let x = GUTTER, y = GUTTER, rowHeight = 0;
        for (const { entry: [width, height], name, areas, paint, stuff, stage } of sorted) {
            if (x + width + GUTTER > WIDTH) {
                x = GUTTER;
                y += rowHeight + GUTTER;
                rowHeight = 0;
            }
            rowHeight = Math.max(rowHeight, height);
            const area = { x, y, width, height };
            areas[stage] = area;
            this.jobs.push({ area, name, paint, stuff, stage });
            x += width + GUTTER;
        }
        paints.forEach(({ ramp, areas }) => this.painted.set(ramp, areas[Stage.Cold]));
        return Math.ceil((y + rowHeight + GUTTER) / ROW) * ROW;
    }
    /** The inside of torn metal. */
    findBare(seed: number, stage: Stage): Area {
        return this.bare[seed % VARIANTS][stage];
    }
    /** Its outside. @param color Index of its paint in the master palette */
    findPaint(color: number): Area {
        return this.painted.get(findRamp(color)) ?? this.painted.get(undefined)!;
    }
}
