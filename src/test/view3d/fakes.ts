import * as THREE from 'three';
import type { LoadedModel, LoadedPack, ModelLibrary } from '@/engine/view3d/model/ModelLibrary';
import type { Range } from '@/engine/view3d/model/ModelPack';

export const PARTS = 3;
/** The same numbers in every run. */
export function createRandom(seed: number): () => number {
    let state = seed;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}
export function createSource(corners: number, picture: THREE.DataTexture, base?: LoadedPack, itemSize = 4): LoadedPack {
    const position = itemSize === 4 ? new Int16Array(corners * 4) : new Float32Array(corners * 3);
    const parts = new THREE.BufferAttribute(new Uint8Array(corners * 4), 4);
    parts.gpuType = THREE.IntType;
    // Every corner tells its own number, so that a test can see which ones are drawn.
    const texel = new Float32Array(corners * 2).map((_, i) => i >> 1);
    return {
        pack: { name: 'test', index: { models: {} } }, picture, base, index: new THREE.BufferAttribute(Uint16Array.from({ length: corners }, (_, i) => corners - 1 - i), 1),
        attributes: {
            position: new THREE.BufferAttribute(position, itemSize), aPart: parts,
            aNormal: new THREE.BufferAttribute(new Int8Array(corners * 4), 4, true), aTexel: new THREE.BufferAttribute(texel, 2),
        },
    } as unknown as LoadedPack;
}
export const createPicture = (): THREE.DataTexture => new THREE.DataTexture(new Uint8Array(4), 1, 1);
export function createModel(name: string, source: LoadedPack, size: number, ranges: Record<string, Range>, more?: Partial<LoadedModel>): LoadedModel {
    const parts = Array.from({ length: PARTS }, (_, i) => ({ name: `part ${i}`, parent: i - 1, pivot: [i, 2 * i, 0] }));
    const { '': whole, ...states } = ranges;
    return {
        name, source, tops: new Float32Array(PARTS), clip: () => undefined,
        def: { kind: 'vehicle', range: whole, states, bounds: [-size, 0, -size, size, size * 1.5, size], parts },
        range: (state: string, level: string) => level === 'core' ? [(ranges[state] ?? whole)[0], 3] : ranges[state] ?? whole, ...more,
    } as unknown as LoadedModel;
}
/** Two packs with six models each, every one of them in two states. */
export function createLibrary() {
    const models = new Map<string, LoadedModel>();
    for (const pack of ['A', 'B']) {
        const source = createSource(600, createPicture());
        for (let i = 0; i < 6; i++) {
            models.set(`${pack}${i}`, createModel(`${pack}${i}`, source, 8 + i * 22, { '': [i * 90, 30 + i * 3], broken: [i * 90 + 48, 36] }));
        }
    }
    const released: THREE.Texture[] = [];
    return { models, released, library: { get: (name: string) => models.get(name), release: (picture: THREE.Texture) => released.push(picture) } as unknown as ModelLibrary };
}
