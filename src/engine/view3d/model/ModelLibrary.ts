import * as THREE from 'three';
import { EffectsQuality, type QualityProfile } from '@/performance/quality/VisualQuality';
import { findRange, POSITION_STEP, type ClipDef, type Level, type ModelDef, type ModelPack, type PackIndex, type Range } from './ModelPack';
import { PackReader } from './PackReader';
import { arrangePack, type PackData } from './readPack';
import type { PackPicture } from './readPicture';
const FOLDER = 'res/models';
/** Says which pack holds which model. */
const LIST = `${FOLDER}/packs.json`;
/** What the models of a pack share on the graphics card. */
export interface LoadedPack {
    pack: Pick<ModelPack, 'name' | 'index'>;
    /** Lies on the graphics card alone. */
    picture: THREE.DataTexture;
    /** Which sizes of the picture there are, for the shader. Absent: all, and the first one is the one the texels are counted in. */
    sizes?: PictureSizes;
    /** Palette index at a texel of the picture, about: read from a small copy. Marks that lie on models have none. */
    findColor?(x: number, y: number): number;
    /** The first size of the picture. Only of what is cut up in the middle of a match and needs the paint for its broken sides, see `cutRock`. */
    finest?: { readonly data: Uint8Array; readonly width: number };
    /** Reads its picture once more, for who has to know in the middle of a match what is painted where. Only of packs that come from a file. */
    readPaint?(): Promise<Paint>;
    /** Vertices of all models. */
    attributes: Record<string, THREE.BufferAttribute>;
    index: THREE.BufferAttribute;
    /** The pack whose picture this one uses. Only pieces that were cut out of another model have that. */
    base?: LoadedPack;
    /** The same for a whole model that was made from one of that pack: it is drawn just like the others. */
    twin?: LoadedPack;
}
/** Palette index and shade of every texel. @param shrink Its width in texels of the full one */
export interface Paint {
    readonly data: Uint8Array;
    readonly width: number;
    readonly height: number;
    readonly shrink: number;
}
export interface PictureSizes {
    /** Width of the first size in texels of the full one. */
    uShrink: THREE.IUniform<number>;
    /** Number of the last size, counted from 0. */
    uCoarsest: THREE.IUniform<number>;
}
/** What a material needs of a pack, or of marks that lie on its models. */
export type Painted = { readonly picture: THREE.Texture } & Pick<LoadedPack, 'sizes'>;
export interface LoadedModel {
    name: string;
    def: ModelDef;
    source: LoadedPack;
    /** Movements by name: those of the model, then those of its skeleton. */
    clip(name: string): ClipDef | undefined;
    /** Triangles of a state, empty = as it was built. */
    range(state: string, level: Level): Range;
    /** Height of the highest point of every part above the ground, everything at rest. */
    readonly tops: Float32Array;
    /** Every state of it is shown by one figure at most, and nothing on it moves: a piece that broke off something. */
    readonly isUnique?: boolean;
    /** The model this one was cut out of. It has the same parts, and maybe more behind them. */
    readonly whole?: LoadedModel;
}
interface ListedPack {
    name: string;
    /** The source of a pack that holds a single model. */
    from?: string;
    models: string[];
    /** Size of its file. */
    bytes?: number;
    /** Changes with its content. */
    stamp?: string;
}
/** What belongs together, such as all houses of Paris: the models of one source, in one pack or in many. */
export interface ModelFamily {
    name: string;
    models: string[];
}
/** All models of the game. A pack is loaded when somebody needs one of its models, and stays until the match is over. */
export class ModelLibrary {
    private readonly models = new Map<string, LoadedModel>();
    private readonly packOf = new Map<string, ListedPack>();
    private readonly families = new Map<string, ModelFamily>();
    private readonly listed = new Map<string, ListedPack>();
    private readonly loading = new Map<string, Promise<void>>();
    private readonly loaded = new Map<string, LoadedPack>();
    private readonly reader = new PackReader();
    /** Pictures that the graphics card does not have yet. */
    readonly fresh: THREE.Texture[] = [];
    private opening?: Promise<void>;
    private skip = 0;
    /** Counts the matches: what arrives for an old one is not kept. */
    private round = 0;
    private refreshing = 0;
    /** Reads which models there are. */
    open(): Promise<void> {
        return this.opening ??= this.readList().catch((error) => {
            // A network that fails once must not take the models away from all matches until the page is loaded again.
            this.opening = undefined;
            throw error;
        });
    }
    /** Is there such a model, loaded or not? */
    has(name: string): boolean {
        return this.packOf.has(name);
    }
    /**
     * @param name Image name of the game in upper case
     * @returns undefined if there is no such model or if its pack has not been loaded yet
     */
    get(name: string): LoadedModel | undefined {
        return this.models.get(name);
    }
    list(): readonly Readonly<ModelFamily>[] {
        return [...this.families.values()];
    }
    /**
     * Loads what is missing. A pack that cannot be read is left out: its things look as in the classic view.
     * @param families Names of those that are needed as a whole
     */
    async need(names: Iterable<string>, onProgress?: (share: number) => void, families: readonly string[] = []): Promise<void> {
        await this.open();
        const packs = this.findPacks([...names, ...families.flatMap((name) => this.families.get(name)?.models ?? [])]);
        const sizeOf = ({ bytes }: ListedPack): number => bytes ?? 1, all = packs.reduce((sum, pack) => sum + sizeOf(pack), 0);
        let done = 0;
        await Promise.all(packs.map(async (pack) => {
            await this.loadOnce(pack);
            onProgress?.((done += sizeOf(pack)) / all);
        }));
    }
    /** Brings what may be needed later into the memory of the browser, one after the other, as long as this match lasts. */
    async foresee(names: Iterable<string>): Promise<void> {
        await this.open();
        const { round } = this;
        for (const pack of this.findPacks(names)) {
            if (this.round !== round) {
                return;
            }
            if (!this.loading.has(pack.name)) {
                try {
                    const response = await fetch(this.findAddress(pack), { cache: 'force-cache', priority: 'low' });
                    await response.arrayBuffer();
                }
                catch {
                    // Whoever needs it will ask again. The others can still come.
                }
            }
        }
    }
    /** Weak devices draw in large pixels: without the largest size of every picture they need a quarter of the memory. */
    setQuality({ tier, isCareful }: QualityProfile): void {
        const skip = tier <= EffectsQuality.Low || isCareful ? 1 : 0, wasFrugal = this.skip > skip;
        this.skip = skip;
        // Pictures that are larger than they need to be do no harm. The next match has smaller ones.
        if (wasFrugal) {
            this.refresh([...this.loaded.values()].filter(({ sizes }) => sizes!.uShrink.value < 1));
        }
    }
    /** Is somebody waiting for pictures that the graphics card had before? */
    get isRefreshing(): boolean {
        return this.refreshing > 0;
    }
    /** The graphics card has forgotten all pictures. */
    renew(): void {
        this.fresh.length = 0;
        this.refresh(this.loaded.values());
    }
    /** The match is over. The next one finds the files in the memory of the browser. */
    clear(): void {
        this.round++;
        this.fresh.length = 0;
        this.loaded.forEach(({ picture }) => picture.dispose());
        [this.models, this.loaded, this.loading].forEach((map) => map.clear());
    }
    add(name: string, pack: ModelPack, picture: PackPicture): void {
        this.keep({ name, models: Object.keys(pack.index.models) }, arrangePack(pack, picture));
    }
    private keep(listed: ListedPack, pack: PackData): void {
        const source = preparePack(pack);
        if (this.listed.has(listed.name)) {
            source.readPaint = async () => {
                const { index: { atlas }, picture: { width, height, levels: [data] } } = await this.read(listed);
                return { data, width, height, shrink: width / atlas[0] };
            };
        }
        this.loaded.set(listed.name, source);
        this.fresh.push(source.picture);
        for (const [id, def] of Object.entries(pack.index.models)) {
            // Another pack may hold a finer one.
            if ((this.packOf.get(id) ?? listed) === listed) {
                this.packOf.set(id, listed);
                this.models.set(id, createModel(id, def, source));
            }
        }
    }
    private findPacks(names: Iterable<string>): ListedPack[] {
        return [...new Set([...names].map((name) => this.packOf.get(name)))].filter((pack) => !!pack);
    }
    private findAddress({ name, stamp }: ListedPack): string {
        return new URL(`${FOLDER}/${name}.pack${stamp ? `?${stamp}` : ''}`, document.baseURI).href;
    }
    private read(pack: ListedPack): Promise<PackData> {
        return this.reader.read({ name: pack.name, url: this.findAddress(pack), skip: this.skip }, pack.bytes);
    }
    private loadOnce(pack: ListedPack): Promise<void> {
        let loading = this.loading.get(pack.name);
        if (!loading) {
            const { round } = this;
            loading = this.read(pack).then(
                (data) => { this.round === round && this.keep(pack, data); },
                (error) => {
                    console.error(`The model pack "${pack.name}" is left out`, error);
                    // Whoever needs it next asks again.
                    this.round === round && this.loading.delete(pack.name);
                },
            );
            this.loading.set(pack.name, loading);
        }
        return loading;
    }
    /** Reads pictures again: they are only on the graphics card. */
    private refresh(packs: Iterable<LoadedPack>): void {
        for (const source of packs) {
            const listed = this.listed.get(source.pack.name), { round } = this;
            if (!listed) {
                continue;
            }
            this.refreshing++;
            this.read(listed).then(({ index, picture }) => {
                if (this.round === round) {
                    fillPicture(source, index, picture);
                    this.fresh.push(source.picture);
                }
            }).catch((error) => console.error(`The picture of "${listed.name}" is lost`, error)).finally(() => this.refreshing--);
        }
    }
    private async readList(): Promise<void> {
        const response = await fetch(new URL(LIST, document.baseURI), { cache: 'no-cache' });
        if (!response.ok) {
            throw new Error(`The list of model packs is missing (${response.status})`);
        }
        const { packs } = await response.json() as { packs: ListedPack[] };
        for (const pack of packs) {
            const { name, from = name, models } = pack, family = this.families.get(from) ?? { name: from, models: [] };
            family.models.push(...models);
            this.families.set(from, family);
            this.listed.set(name, pack);
            models.forEach((id) => this.packOf.set(id, pack));
        }
    }
}
function preparePack({ name, index, picture: content, indices, position, part, normal, texel }: PackData): LoadedPack {
    const picture = new THREE.DataTexture(null, 1, 1, THREE.RGFormat, THREE.UnsignedByteType);
    picture.name = name;
    picture.minFilter = THREE.NearestMipmapNearestFilter;
    picture.magFilter = THREE.NearestFilter;
    picture.generateMipmaps = false;
    picture.unpackAlignment = 1;
    const parts = new THREE.BufferAttribute(part, 4);
    // Whole numbers in the shader.
    parts.gpuType = THREE.IntType;
    const source: LoadedPack = {
        pack: { name, index }, picture, sizes: { uShrink: { value: 1 }, uCoarsest: { value: 0 } }, findColor: createSample(index, content), index: new THREE.BufferAttribute(indices, 1),
        attributes: {
            position: new THREE.BufferAttribute(position, 4),
            aPart: parts,
            aNormal: new THREE.BufferAttribute(normal, 4, true),
            aTexel: new THREE.BufferAttribute(texel, 2),
        },
    };
    fillPicture(source, index, content);
    return source;
}
/** Packs of models that are cut up in the middle of a match: boulders. Their pictures are small. */
const CUT_UP = /^TROCK/;
/** Hands over all sizes of a picture and forgets them as soon as the graphics card has them. */
function fillPicture(source: LoadedPack, index: PackIndex, { width, height, levels }: PackPicture): void {
    const { picture, sizes } = source;
    const mipmaps = levels.map((data, i) => ({ data: data as Uint8Array<ArrayBuffer> | null, width: width >> i, height: height >> i }));
    // A picture on the graphics card cannot change its size.
    picture.dispose();
    Object.assign(picture.image, { data: levels[0], width, height });
    picture.mipmaps = mipmaps as THREE.DataTexture['mipmaps'];
    picture.onUpdate = () => {
        (picture.image as { data: unknown }).data = null;
        mipmaps.forEach((mipmap) => (mipmap.data = null));
    };
    picture.needsUpdate = true;
    source.finest = CUT_UP.test(source.pack.name) ? { data: levels[0], width } : undefined;
    sizes!.uShrink.value = width / index.atlas[0];
    sizes!.uCoarsest.value = levels.length - 1;
}
/** Keeps the palette indices of the smallest size. */
function createSample({ atlas }: PackIndex, { width, levels }: PackPicture): LoadedPack['findColor'] {
    const smallest = levels[levels.length - 1], colors = new Uint8Array(smallest.length / 2), row = width >> levels.length - 1, step = atlas[0] / row;
    for (let i = 0; i < colors.length; i++) {
        colors[i] = smallest[i * 2];
    }
    return (x, y) => colors[Math.floor(y / step) * row + Math.floor(x / step)];
}
function createModel(name: string, def: ModelDef, source: LoadedPack): LoadedModel {
    const rig = def.rig ? source.pack.index.rigs?.[def.rig] : undefined;
    let tops: Float32Array | undefined;
    return {
        name, def, source,
        get tops() {
            return tops ??= measureTops(def, source);
        },
        clip: (id) => def.clips?.[id] ?? rig?.clips[id],
        range: (state, level) => findRange(def, state, level),
    };
}
function measureTops({ parts, range: [first, count] }: ModelDef, { attributes, index }: LoadedPack): Float32Array {
    const tops = new Float32Array(parts.length), heights = new Float32Array(parts.length);
    parts.forEach(({ parent, pivot }, i) => (heights[i] = pivot[1] + (parent < 0 ? 0 : heights[parent])));
    for (let i = first; i < first + count; i++) {
        const vertex = index.array[i], part = attributes.aPart.array[vertex * 4];
        tops[part] = Math.max(tops[part], heights[part] + attributes.position.array[vertex * 4 + 1] * POSITION_STEP);
    }
    return tops;
}
let library: ModelLibrary | undefined;
export function getModelLibrary(): ModelLibrary {
    return library ??= new ModelLibrary();
}
