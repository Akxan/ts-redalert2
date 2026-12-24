import * as THREE from 'three';
import { findRange, POSITION_STEP, type ClipDef, type Level, type ModelDef, type ModelPack, type Range } from './ModelPack';
import { PackReader } from './PackReader';
import { arrangePack, type PackData } from './readPack';
import type { PackPicture } from './readPicture';
const FOLDER = 'res/models';
/** Says which pack holds which model. */
const LIST = `${FOLDER}/packs.json`;
/** What the models of a pack share on the graphics card. */
export interface LoadedPack {
    pack: Pick<ModelPack, 'name' | 'index'>;
    picture: THREE.DataTexture;
    /** Vertices of all models. */
    attributes: Record<string, THREE.BufferAttribute>;
    index: THREE.BufferAttribute;
    /** The pack whose picture this one uses. Only pieces that were cut out of another model have that. */
    base?: LoadedPack;
}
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
}
interface PackList {
    /** Models that two packs hold under the same name have a second one here: "DTRUCK=TRUCKA". */
    packs: { name: string; models: string[] }[];
}
/** All models of the game. A pack is loaded when somebody needs one of its models, and stays for the next match. */
export class ModelLibrary {
    private readonly models = new Map<string, LoadedModel>();
    private readonly packs: PackList['packs'] = [];
    private readonly packOf = new Map<string, string>();
    private readonly loading = new Map<string, Promise<void>>();
    private readonly reader = new PackReader();
    /** Pictures that the graphics card does not have yet. */
    readonly fresh: THREE.Texture[] = [];
    /** By pack and name in the pack. */
    private readonly otherNames = new Map<string, string[]>();
    private opening?: Promise<void>;
    /** Reads which models there are. */
    open(): Promise<void> {
        return this.opening ??= this.readList();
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
    /** The packs that are there, each once. */
    get loaded(): ReadonlySet<LoadedPack> {
        return new Set([...this.models.values()].map(({ source }) => source));
    }
    /** All models by pack. */
    list(): readonly Readonly<PackList['packs'][number]>[] {
        return this.packs;
    }
    /**
     * Loads what is missing. A pack that cannot be read is left out: its things look as in the classic view.
     * @param more Names of packs that are needed as a whole
     */
    async need(names: Iterable<string>, onProgress?: (share: number) => void, more: readonly string[] = []): Promise<void> {
        await this.open();
        const packs = new Set(more.filter((name) => this.packs.some((pack) => pack.name === name)));
        for (const name of names) {
            const pack = this.packOf.get(name);
            if (pack && !this.models.has(name)) {
                packs.add(pack);
            }
        }
        let done = 0;
        await Promise.all([...packs].map(async (name) => {
            await this.loadOnce(name);
            onProgress?.(++done / packs.size);
        }));
    }
    /** The graphics card has forgotten all pictures. */
    renew(): void {
        this.fresh.length = 0;
        this.fresh.push(...[...this.loaded].map(({ picture }) => picture));
    }
    /** The graphics card does not need this picture any more. The next match hands it over again, before anything is drawn with it. */
    release(picture: THREE.Texture): void {
        picture.dispose();
        if (!this.fresh.includes(picture)) {
            this.fresh.push(picture);
        }
    }
    add(name: string, pack: ModelPack, picture: PackPicture): void {
        this.keep(name, arrangePack(pack, picture));
    }
    private keep(name: string, pack: PackData): void {
        const source = preparePack(pack);
        source.picture.name = name;
        this.fresh.push(source.picture);
        for (const [id, def] of Object.entries(pack.index.models)) {
            // Another pack may hold a finer one.
            for (const shown of [id, ...this.otherNames.get(`${name}/${id}`) ?? []]) {
                if ((this.packOf.get(shown) ?? name) === name) {
                    this.packOf.set(shown, name);
                    this.models.set(shown, createModel(shown, def, source));
                }
            }
        }
    }
    private loadOnce(name: string): Promise<void> {
        let loading = this.loading.get(name);
        if (!loading) {
            loading = this.reader.read(FOLDER, name).then(
                (pack) => this.keep(name, pack),
                (error) => console.error(`The model pack "${name}" is left out`, error),
            );
            this.loading.set(name, loading);
        }
        return loading;
    }
    private async readList(): Promise<void> {
        const response = await fetch(LIST);
        if (!response.ok) {
            throw new Error(`The list of model packs is missing (${response.status})`);
        }
        const { packs } = await response.json() as PackList;
        for (const { name, models } of packs) {
            this.packs.push({ name, models: models.map((entry) => entry.split('=')[0]) });
            for (const entry of models) {
                const [shown, id] = entry.split('=');
                this.packOf.set(shown, name);
                if (id) {
                    const key = `${name}/${id}`;
                    this.otherNames.set(key, [...this.otherNames.get(key) ?? [], shown]);
                }
            }
        }
    }
}
function preparePack({ name, index, picture: { width, height, full, half }, indices, position, part, normal, texel }: PackData): LoadedPack {
    const picture = new THREE.DataTexture(full as Uint8Array<ArrayBuffer>, width, height, THREE.RGFormat, THREE.UnsignedByteType);
    picture.mipmaps = [
        { data: full as Uint8Array<ArrayBuffer>, width, height },
        { data: half as Uint8Array<ArrayBuffer>, width: width >> 1, height: height >> 1 },
    ];
    picture.minFilter = THREE.NearestMipmapNearestFilter;
    picture.magFilter = THREE.NearestFilter;
    picture.generateMipmaps = false;
    picture.unpackAlignment = 1;
    picture.needsUpdate = true;
    const parts = new THREE.BufferAttribute(part, 4);
    // Whole numbers in the shader.
    parts.gpuType = THREE.IntType;
    return {
        pack: { name, index }, picture, index: new THREE.BufferAttribute(indices, 1),
        attributes: {
            position: new THREE.BufferAttribute(position, 4),
            aPart: parts,
            aNormal: new THREE.BufferAttribute(normal, 4, true),
            aTexel: new THREE.BufferAttribute(texel, 2),
        },
    };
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
