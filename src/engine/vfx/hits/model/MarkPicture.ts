import * as THREE from "three";
import { halve } from "@/engine/view3d/model/readPicture";
import { IndexedCanvas } from "../../core/IndexedCanvas";
import { VfxRandom } from "../../core/VfxRandom";
import { MarkKind } from "../HitState";
import { PAINTERS, Stage, type Painter, type Stuff } from "./markPainters";
import { WOUND_PAINTERS } from "./woundPainters";
const ALL_PAINTERS = { ...PAINTERS, ...WOUND_PAINTERS };
type PainterName = keyof typeof ALL_PAINTERS;
const WIDTH = 512;
const HEIGHT = 512;
/** Empty texels between two pictures, so that nothing of a neighbour shows in the smaller picture for the distant view. */
const GUTTER = 2;
const VARIANTS = 3;
/** Pictures that are painted per frame until all of them are there. */
const PER_FRAME = 2;
/** Second byte of a texel: the weather gets everywhere in the end, but snow does not cover it soon. */
const WEAR = 0x83;
/** What something has to be on to get a picture of its own. */
type Ground = Stuff | "wall";
/** Its size in texels, the share of its height that lies above the place that was hit, whether it glows at first, and who paints it if not the usual one. */
type Entry = readonly [width: number, height: number, above: number, glows?: boolean, painter?: PainterName];
/** World units per texel, as fine as the pictures of the models themselves. */
const TEXEL: Record<Ground, number> = { hull: 2.1, wall: 3.3, concrete: 3.3, steel: 3.3, wood: 3.3, flesh: 2.1 };
const HULL: Partial<Record<MarkKind, Entry>> = {
    [MarkKind.Blood]: [24, 28, 0.36], [MarkKind.Graze]: [22, 10, 0.5], [MarkKind.Pit]: [12, 12, 0.5, true], [MarkKind.Scorch]: [42, 48, 0.62],
    [MarkKind.Arc]: [36, 36, 0.5, true], [MarkKind.Dent]: [18, 18, 0.5], [MarkKind.Crack]: [26, 30, 0.5], [MarkKind.Melt]: [38, 22, 0.28, true],
    [MarkKind.Hole]: [30, 32, 0.56, true], [MarkKind.Gap]: [32, 26, 0.5, true], [MarkKind.Leak]: [8, 36, 0.04],
};
/** What looks the same on every wall. */
const ANY_WALL: Partial<Record<MarkKind, Entry>> = {
    [MarkKind.Blood]: [20, 30, 0.36], [MarkKind.Scorch]: [38, 54, 0.68], [MarkKind.Arc]: [36, 36, 0.5, true], [MarkKind.Melt]: [40, 26, 0.28, true],
    [MarkKind.Leak]: [8, 44, 0.04],
};
const WALL: Partial<Record<MarkKind, Entry>> = {
    [MarkKind.Graze]: [6, 6, 0.5], [MarkKind.Pit]: [12, 12, 0.5], [MarkKind.Dent]: [18, 16, 0.5], [MarkKind.Crack]: [24, 42, 0.5],
    [MarkKind.Hole]: [30, 30, 0.5, true], [MarkKind.Gap]: [44, 40, 0.5, true],
};
/** On somebody the light ones are wounds under cloth that is whole, the others go through it. */
const FLESH: Partial<Record<MarkKind, Entry>> = {
    [MarkKind.Blood]: [10, 11, 0.32], [MarkKind.Graze]: [10, 14, 0.32, true, "blood"], [MarkKind.Pit]: [15, 22, 0.32, true, "rent"], [MarkKind.Scorch]: [19, 26, 0.55, false, "burn"],
};
const ENTRIES: Partial<Record<Ground, Partial<Record<MarkKind, Entry>>>> = { hull: HULL, wall: ANY_WALL, concrete: WALL, steel: WALL, wood: WALL, flesh: FLESH };
const PAINTER: Partial<Record<MarkKind, PainterName>> = {
    [MarkKind.Blood]: "blood", [MarkKind.Graze]: "graze", [MarkKind.Pit]: "pit", [MarkKind.Scorch]: "scorch", [MarkKind.Arc]: "arc", [MarkKind.Dent]: "dent",
    [MarkKind.Crack]: "crack", [MarkKind.Melt]: "melt", [MarkKind.Hole]: "hole", [MarkKind.Gap]: "gap", [MarkKind.Leak]: "leak",
};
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
    private readonly texels = new Uint8Array(WIDTH * HEIGHT * 2);
    constructor() {
        this.texture = new THREE.DataTexture(this.texels, WIDTH, HEIGHT, THREE.RGFormat, THREE.UnsignedByteType);
        this.texture.minFilter = THREE.NearestMipmapNearestFilter;
        this.texture.magFilter = THREE.NearestFilter;
        this.texture.generateMipmaps = false;
        this.texture.unpackAlignment = 1;
        this.arrange();
    }
    /** Whether all pictures are there. */
    get isReady(): boolean {
        return !this.jobs.length;
    }
    /** Paints the next few pictures. Call it once per frame until all of them are there. */
    prepare(): void {
        const { jobs, texels, texture } = this;
        if (this.isReady) {
            return;
        }
        for (const { area: { x, y, width, height }, name, paint, stuff, stage } of jobs.splice(0, PER_FRAME)) {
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
                { data: texels, width: WIDTH, height: HEIGHT }, { data: halve(texels, WIDTH, HEIGHT) as Uint8Array<ArrayBuffer>, width: WIDTH / 2, height: HEIGHT / 2 },
            ];
            texture.needsUpdate = true;
        }
    }
    dispose(): void {
        this.texture.dispose();
    }
    /** Undefined if this kind leaves nothing flat there. */
    find(kind: MarkKind, stuff: Stuff): MarkLook | undefined {
        return this.looks.get(`${stuff}/${kind}`) ?? (stuff !== "hull" && stuff !== "flesh" ? this.looks.get(`wall/${kind}`) : undefined);
    }
    /** Gives every picture its place: the high ones first, in rows. */
    private arrange(): void {
        const wanted: { entry: Entry; name: string; areas: Area[]; paint: Painter; stuff: Stuff; stage: Stage }[] = [];
        for (const [ground, entries] of Object.entries(ENTRIES) as [Ground, Partial<Record<MarkKind, Entry>>][]) {
            for (const [kind, entry] of Object.entries(entries) as unknown as [string, Entry][]) {
                const [width, height, above, glows = false, own] = entry, paint: Painter = ALL_PAINTERS[own ?? PAINTER[Number(kind) as MarkKind]!];
                const areas = Array.from({ length: VARIANTS }, (): Area[] => []);
                this.looks.set(`${ground}/${kind}`, { width: width * TEXEL[ground], height: height * TEXEL[ground], above, glows, areas });
                for (let variant = 0; variant < VARIANTS; variant++) {
                    for (const stage of glows ? [Stage.Cold, Stage.Warm, Stage.Hot] : [Stage.Cold]) {
                        // It keeps its shape while it cools.
                        wanted.push({ entry, name: `${ground}/${kind}/${variant}`, areas: areas[variant], paint, stuff: ground === "wall" ? "concrete" : ground, stage });
                    }
                }
            }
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
    }
}
