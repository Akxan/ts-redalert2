import { afterAll, afterEach, describe, expect, spyOn, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import { ModelLibrary } from '@/engine/view3d/model/ModelLibrary';
import { cutRock } from '@/engine/view3d/things/cutRock';
import { EffectsQuality, getCarefulProfile, getQualityProfile } from '@/performance/quality/VisualQuality';
import { listPackFiles } from '../../../build/packFiles';
import { COLORS } from '../../../scripts/models/lib/palette.mjs';
import { PackServer, type Shelf } from './packServer';

const HOUSES = Array.from({ length: 20 }, (_, i) => `HOUSE_${i}`);
const SHELF: Shelf = {
    HTNK: { from: 'tanks', models: ['HTNK'] }, MTNK: { from: 'tanks', models: ['MTNK'] }, WALL: { from: 'walls', models: ['WALL_0', 'WALL_1'] },
    ore: { models: ['TIB01', 'TIB02'] }, TROCK01: { from: 'nature', models: ['TROCK01'] }, ...Object.fromEntries(HOUSES.map((name) => [name, { from: 'town', models: [name] }])),
};
const sharp = getQualityProfile(EffectsQuality.High), coarse = getQualityProfile(EffectsQuality.Low);
const { document, Worker: RealWorker } = globalThis;
const open: ModelLibrary[] = [];

/** @param hasWorkers Without them the main thread does their work, as in old browsers */
function setup(hasWorkers = false): { server: PackServer; library: ModelLibrary } {
    const server = new PackServer(SHELF);
    Object.assign(globalThis, { document: { baseURI: server.address }, Worker: hasWorkers ? RealWorker : undefined });
    const library = new ModelLibrary();
    open.push(library);
    return { server, library };
}
/** What the graphics card does with pictures. */
function upload(library: ModelLibrary): THREE.DataTexture[] {
    const pictures = library.fresh.splice(0) as THREE.DataTexture[];
    pictures.forEach((picture) => picture.onUpdate?.(picture));
    return pictures;
}
const sizeOf = (library: ModelLibrary, name: string) => library.get(name)!.source.picture.image.width;
async function until(isDone: () => boolean): Promise<void> {
    for (let i = 0; i < 400 && !isDone(); i++) {
        await Bun.sleep(5);
    }
    expect(isDone()).toBe(true);
}

afterEach(() => open.splice(0).forEach((library) => library.clear()));
afterAll(() => Object.assign(globalThis, { document, Worker: RealWorker }));

for (const hasWorkers of [false, true]) {
    describe(`the models of a match, ${hasWorkers ? 'read by workers' : 'without workers'}`, () => {
        test('are loaded when somebody needs them, and only once', async () => {
            const { server, library } = setup(hasWorkers);
            await library.open();
            expect([library.has('HTNK'), library.has('WALL_1'), library.has('NOBODY'), library.get('HTNK')]).toEqual([true, true, false, undefined]);
            expect(server.asked).toEqual([]);
            await Promise.all([library.need(['HTNK', 'WALL_0', 'NOBODY']), library.need(['HTNK', 'WALL_1'])]);
            await library.need(['WALL_0', 'WALL_1']);
            expect(server.asked.sort()).toEqual(['HTNK', 'WALL']);
            const tank = library.get('HTNK')!, { source, def } = tank;
            expect(def.bounds.map(Math.round)).toEqual([-51, 0, -32, 51, 38, 32]);
            expect(source.index.count).toBeGreaterThanOrEqual(def.range[1]);
            expect(library.get('WALL_0')!.source).toBe(library.get('WALL_1')!.source);
            expect(library.get('MTNK')).toBeUndefined();
        });
    });
}

describe('the library', () => {
    test('fetches many small files at the same time, but not all of them, and tells how far it is', async () => {
        const { server, library } = setup(), shares: number[] = [];
        server.delay = 10;
        await library.need([...HOUSES, 'HTNK'], (share) => shares.push(share));
        expect(server.asked.length).toBe(21);
        expect(server.most).toBeGreaterThan(3);
        expect(server.most).toBeLessThanOrEqual(8);
        expect(shares.length).toBe(21);
        expect(shares).toEqual([...shares].sort((a, b) => a - b));
        expect(shares.at(-1)).toBeCloseTo(1);
    });

    test('knows what belongs together, and loads it as a whole', async () => {
        const { server, library } = setup();
        await library.need(['MTNK'], undefined, ['ore', 'walls', 'nothing']);
        expect(server.asked.sort()).toEqual(['MTNK', 'WALL', 'ore']);
        expect(library.list().map(({ name, models }) => [name, models.length])).toEqual([['tanks', 2], ['walls', 2], ['ore', 2], ['nature', 1], ['town', 20]]);
    });

    test('leaves out what cannot be read, the match goes on without it', async () => {
        const { server, library } = setup(), complaint = spyOn(console, 'error').mockImplementation(() => { });
        server.missing.add('HTNK');
        const shares: number[] = [];
        await library.need(['HTNK', 'MTNK'], (share) => shares.push(share));
        expect(shares.at(-1)).toBeCloseTo(1);
        expect([library.get('HTNK'), library.get('MTNK')?.name]).toEqual([undefined, 'MTNK']);
        expect(complaint).toHaveBeenCalledTimes(1);
        // The network failed for a moment only.
        server.missing.clear();
        await library.need(['HTNK']);
        expect(library.get('HTNK')?.name).toBe('HTNK');
        complaint.mockRestore();
    });

    test('asks for the list again if it could not be read once', async () => {
        const { server, library } = setup();
        server.missing.add('packs.json');
        await expect(library.open()).rejects.toThrow('404');
        server.missing.clear();
        await library.need(['HTNK']);
        expect(library.get('HTNK')?.name).toBe('HTNK');
    });

    test('a file that breaks off does not keep the later ones away', async () => {
        const { server, library } = setup(), { fetch } = globalThis;
        await library.open();
        const network = spyOn(globalThis, 'fetch').mockImplementation(((address: any, options: any) => String(address).includes('HOUSE_1.') ? Promise.reject(new TypeError('Failed to fetch')) : fetch(address, options)) as any);
        try {
            await library.foresee(['HOUSE_0', 'HOUSE_1', 'HOUSE_2']);
        }
        finally {
            network.mockRestore();
        }
        expect(server.asked).toEqual(['HOUSE_0', 'HOUSE_2']);
    });

    test('brings what may be needed later into the memory of the browser, one after the other, as long as the match lasts', async () => {
        const { server, library } = setup();
        server.delay = 5;
        await library.need(['HOUSE_3']);
        const later = library.foresee(HOUSES);
        await until(() => server.asked.length >= 5);
        library.clear();
        await later;
        expect(server.most).toBe(1);
        expect(server.asked.slice(0, 5)).toEqual(['HOUSE_3', 'HOUSE_0', 'HOUSE_1', 'HOUSE_2', 'HOUSE_4']);
        expect(server.asked.length).toBeLessThan(HOUSES.length);
        expect(library.get('HOUSE_0')).toBeUndefined();
    });

    test('finds in the memory of the browser what the menu has fetched: both use the same addresses', async () => {
        const { server, library } = setup(), folder = mkdtempSync(join(tmpdir(), 'public-'));
        mkdirSync(join(folder, 'res', 'models'), { recursive: true });
        writeFileSync(join(folder, 'res', 'models', 'packs.json'), server.list);
        const fetched = listPackFiles(folder, 'res/models');
        rmSync(folder, { recursive: true });
        await library.need(['HTNK', 'WALL_1'], undefined, ['ore']);
        expect(server.addresses.length).toBe(3);
        expect(fetched.map(([url]) => url)).toEqual(expect.arrayContaining(server.addresses));
        await library.foresee(HOUSES);
        expect(fetched.map(([url]) => url)).toEqual(expect.arrayContaining(server.addresses));
    });

    test('forgets everything after a match, also what is still on its way', async () => {
        const { server, library } = setup();
        await library.need(['HTNK']);
        const { picture } = library.get('HTNK')!.source;
        let isDisposed = false;
        picture.addEventListener('dispose', () => (isDisposed = true));
        server.delay = 20;
        const late = library.need(['MTNK']);
        await until(() => server.asked.length === 2);
        library.clear();
        await late;
        expect([isDisposed, library.fresh.length, library.get('HTNK'), library.get('MTNK')]).toEqual([true, 0, undefined, undefined]);
        // The next match asks again.
        await library.need(['MTNK']);
        expect(library.get('MTNK')).toBeDefined();
    });

    test('gives weak devices pictures of half the size, and the whole one when they turn out to be strong', async () => {
        const { library } = setup();
        library.setQuality(sharp);
        await library.need(['HTNK']);
        const { atlas } = library.get('HTNK')!.source.pack.index, full = sizeOf(library, 'HTNK');
        expect(full).toBe(atlas[0]);
        library.setQuality(getCarefulProfile(EffectsQuality.High));
        await library.need(['MTNK']);
        const { sizes } = library.get('MTNK')!.source, small = sizeOf(library, 'MTNK');
        expect([small * 2, sizes!.uShrink.value]).toEqual([library.get('MTNK')!.source.pack.index.atlas[0], 0.5]);
        // What is there already stays as it is.
        expect(sizeOf(library, 'HTNK')).toBe(full);
        upload(library);
        library.setQuality(coarse);
        expect(library.isRefreshing).toBe(false);
        library.setQuality(sharp);
        expect(library.isRefreshing).toBe(true);
        await until(() => !library.isRefreshing);
        expect(library.fresh.map(({ name }) => name)).toEqual(['MTNK']);
        expect([sizeOf(library, 'MTNK'), sizes!.uShrink.value]).toEqual([small * 2, 1]);
    });

    test('keeps no copy of what the graphics card has, and reads it again when the card has lost it', async () => {
        const { library } = setup();
        await library.need(['HTNK', 'MTNK']);
        const pictures = upload(library), empty = () => pictures.every(({ image, mipmaps }) => !image.data && mipmaps!.every((mipmap) => !mipmap.data));
        expect(pictures.map(({ name }) => name).sort()).toEqual(['HTNK', 'MTNK']);
        expect(empty()).toBe(true);
        // The renderer holds on to this list, and a card can be lost twice.
        const { fresh } = library;
        library.renew();
        library.renew();
        await until(() => !library.isRefreshing);
        expect(library.fresh).toBe(fresh);
        expect(new Set(fresh)).toEqual(new Set(pictures));
        expect(pictures.every(({ image, mipmaps }) => !!image.data && mipmaps!.length === 3 && mipmaps!.every((mipmap) => !!mipmap.data))).toBe(true);
    });

    test('can still cut up a boulder afterwards, however small its picture is', async () => {
        for (const profile of [sharp, coarse]) {
            const { library } = setup();
            library.setQuality(profile);
            await library.need(['TROCK01']);
            upload(library);
            const { source } = library.get('TROCK01')!, { model, pieces, ramp } = cutRock(library.get('TROCK01')!);
            expect(source.picture.image.data).toBeNull();
            expect(pieces.length).toBeGreaterThan(0);
            expect(model.source.index.count).toBeGreaterThanOrEqual(library.get('TROCK01')!.range('', 'detail')[1]);
            expect(ramp % 8).toBe(0);
        }
    });

    test('still knows the colours of a model afterwards', async () => {
        const { library } = setup();
        await library.need(['HTNK']);
        const { source: { findColor, index: corners, attributes: { aTexel } } } = library.get('HTNK')!;
        upload(library);
        // The middle of a triangle, away from its light and dark edges.
        const middle = (axis: 'getX' | 'getY') => [0, 1, 2].reduce((sum, i) => sum + aTexel[axis](corners.getX(i)) / 3, 0);
        const index = findColor!(middle('getX'), middle('getY')), [red, green, blue] = COLORS.slice(index * 3, index * 3 + 3);
        // Cream: light, and warmer than grey.
        expect(red).toBeGreaterThan(130);
        expect(red).toBeGreaterThanOrEqual(green);
        expect(green).toBeGreaterThan(blue);
    });
});
