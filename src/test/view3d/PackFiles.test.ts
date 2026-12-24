import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';
import { unseal } from '@/engine/view3d/model/unseal';
import { buildEach, buildModels, loadPack, sharePacks, writePack } from '../../../scripts/models/build.mjs';
import * as container from '../../../scripts/models/lib/container.mjs';
import { S } from '../../../scripts/models/lib/kit.mjs';
import { collect, findPacks, readList, tidy, writeList } from '../../../scripts/models/lib/list.mjs';
import type { Model } from '../../../scripts/models/lib/Model.mjs';
import { writePng } from '../../../scripts/models/lib/png.mjs';

let folder: string;
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'ra2-packs-')); });
afterEach(() => rmSync(folder, { recursive: true, force: true }));

/** @param length Along x, so that one can tell them apart */
const box = (length: number, real = false) => ({ kind: 'vehicle', real, build(m: Model) { m.box(0, -4, 0, length, 4, 6, S.cream); } });
/** @param models Name and length, below 0 for a model to the scale of life @param from Its source, for a pack of one model */
function draw(models: Record<string, number>, from?: string) {
    const defs = Object.entries(models).map(([name, length]) => [name, box(Math.abs(length), length < 0)]), pack = buildModels(Object.fromEntries(defs));
    return from ? { ...pack, json: JSON.stringify({ from, ...JSON.parse(pack.json) }) } : pack;
}
const put = (place: string, name: string, models: Record<string, number>, from?: string) => writePack({ name, ...draw(models, from) }, join(folder, place));
const list = (place: string) => Object.fromEntries(readList(join(folder, place)).map(({ name, models }: any) => [name, Object.keys(models).join(' ')]));
/** Length of a model in a finished pack, in units of the tools. */
function measure(place: string, name: string): number {
    const pack = readList(join(folder, place)).find(({ models }: any) => models[name]), { models } = JSON.parse(container.readPack(join(folder, place), pack.name).json);
    return Math.round(models[pack.models[name]].bounds[3] / 6.4);
}
const bufferOf = (file: Uint8Array): ArrayBuffer => Uint8Array.from(file).buffer;

describe('the file of a pack', () => {
    /** @param vertices More than 65535 need wide indices */
    function invent(vertices: number, indices: number, [width, height]: [number, number]) {
        // Numbers that jump about: every step has to come back exactly.
        let seed = 7;
        const next = () => (seed = seed * 16807 % 2147483647), wide = vertices > 65535 ? 4 : 2, bin = Buffer.alloc(vertices * 16 + indices * wide);
        for (let i = 0; i < vertices * 16; i++) bin[i] = next();
        for (let i = 0; i < indices; i++) wide === 4 ? bin.writeUInt32LE(next() % vertices, vertices * 16 + i * 4) : bin.writeUInt16LE(next() % vertices, vertices * 16 + i * 2);
        return { json: JSON.stringify({ version: 1, atlas: [width, height], vertices, indices, note: 'Größe' }), bin, picture: { width, height, data: Uint8Array.from({ length: width * height * 3 }, (_, i) => (i % 3 === 2 ? 0 : next())) } };
    }

    test('holds what was put into it, for the tools and for the game', async () => {
        for (const pack of [draw({ A: 20, B: 30 }), invent(900, 2700, [64, 24]), invent(66000, 3000, [8, 4]), invent(3, 3, [2, 2])]) {
            const file = container.seal(pack), { picture: { width, height, data } } = pack, back = container.unseal(file);
            expect([back.json, back.picture.width, back.picture.height]).toEqual([pack.json, width, height]);
            expect(Buffer.compare(back.bin, Buffer.from(pack.bin))).toBe(0);
            const { index, bin, picture } = await unseal(bufferOf(file));
            expect(index).toEqual(JSON.parse(pack.json));
            expect(Buffer.compare(Buffer.from(bin), Buffer.from(pack.bin))).toBe(0);
            for (const [step, texels] of [[2, picture], [3, back.picture.data]] as const) {
                expect(Array.from({ length: width * height }, (_, i) => [texels[i * step], texels[i * step + 1]])).toEqual(Array.from({ length: width * height }, (_, i) => [data[i * 3], data[i * 3 + 1]]));
            }
        }
    });

    test('says so when it is damaged or something else', async () => {
        const file = container.seal(draw({ A: 20 })), shorter = Buffer.concat([file.subarray(0, 8), deflateSync(inflateSync(file.subarray(8)).subarray(0, -10))]);
        expect(() => container.seal({ ...draw({ A: 20 }), picture: { width: 2, height: 2, data: new Uint8Array(12) } })).toThrow('does not fit');
        for (const read of [(bytes: Uint8Array) => unseal(bufferOf(bytes)), async (bytes: Uint8Array) => container.unseal(Buffer.from(bytes))]) {
            await expect(read(Buffer.from('<!doctype html><title>404</title>'))).rejects.toThrow('is no model pack');
            await expect(read(file.subarray(0, file.length - 40))).rejects.toThrow();
            await expect(read(shorter)).rejects.toThrow('damaged');
        }
    });

    test('opens in browsers that cannot inflate anything by themselves', async () => {
        const { DecompressionStream } = globalThis, pack = invent(900, 2700, [64, 24]), file = bufferOf(container.seal(pack));
        try {
            Object.assign(globalThis, { DecompressionStream: undefined });
            const { index, bin } = await unseal(file);
            expect(index.vertices).toBe(900);
            expect(Buffer.compare(Buffer.from(bin), pack.bin)).toBe(0);
        }
        finally {
            Object.assign(globalThis, { DecompressionStream });
        }
    });
});

describe('the list of the packs', () => {
    test('takes a model from a pack of its own, and from one to the scale of life before all others', () => {
        put('a', 'tanks', { HTNK: 10, MTNK: 11, LTNK: 12 });
        put('a', 'HTNK', { HTNK: 20 }, 'tanks');
        put('a', 'heavy', { MTNK: -30, HTNK: 31 });
        put('a', 'MTNK', { MTNK: 40 }, 'tanks');
        writeList(join(folder, 'a'));
        expect(list('a')).toEqual({ HTNK: 'HTNK', heavy: 'MTNK', tanks: 'LTNK' });
        expect(['HTNK', 'MTNK', 'LTNK'].map((name) => measure('a', name))).toEqual([20, 30, 12]);
        const { packs } = JSON.parse(readFileSync(join(folder, 'a', 'packs.json'), 'utf8')), { bytes, stamp, from } = packs.find(({ name }: any) => name === 'HTNK');
        expect([bytes, from, stamp.length]).toEqual([readFileSync(join(folder, 'a', 'HTNK.pack')).length, 'tanks', 10]);
        // The stamp is in the address: it has to change with the content.
        put('a', 'HTNK', { HTNK: 21 }, 'tanks');
        expect(writeList(join(folder, 'a')).find(({ name }: any) => name === 'HTNK').stamp).not.toBe(stamp);
    });

    test('leaves out what is not finished', () => {
        put('a', 'HTNK', { HTNK: 20 }, 'tanks');
        writeFileSync(join(folder, 'a', 'MTNK.pack'), 'MPK1');
        writeFileSync(join(folder, 'a', 'LTNK.pack.new'), 'MPK1');
        const told: string[] = [];
        expect(findPacks(join(folder, 'a'), (text: string) => told.push(text)).map(({ name }: any) => name)).toEqual(['HTNK']);
        expect(told.length).toBe(1);
        expect(told[0]).toContain('MTNK.pack is left out');
    });

    test('still knows the plain files and second names of older tools', () => {
        const { json, bin, picture } = draw({ TRUCKA: 25, CAR: 15 }), old = join(folder, 'old');
        mkdirSync(old);
        for (const [ending, content] of [['json', json], ['bin', bin], ['png', writePng(picture.width, picture.height, picture.data)]] as const) writeFileSync(join(old, `cars.${ending}`), content);
        expect(list('old')).toEqual({ cars: 'TRUCKA CAR' });
        writeFileSync(join(old, 'packs.json'), JSON.stringify({ packs: [{ name: 'cars', models: ['CAR', 'DTRUCK=TRUCKA'] }] }));
        expect([list('old'), measure('old', 'DTRUCK')]).toEqual([{ cars: 'CAR DTRUCK' }, 25]);
        expect(container.readPack(old, 'cars').picture).toMatchObject({ width: picture.width, height: picture.height });
    });
});

describe('packs of several folders', () => {
    test('come together, the best of every model, and nothing else is left', () => {
        put('base', 'tanks', { HTNK: 10, MTNK: 11 });
        put('base', 'GI', { GI: 5 }, 'people');
        put('one', 'HTNK', { HTNK: -20 }, 'tanks');
        put('two', 'HTNK', { HTNK: 21 }, 'tanks');
        put('two', 'tanks', { LTNK: 13 });
        put('target', 'OLD', { OLD: 1 }, 'people');
        writeFileSync(join(folder, 'target', 'tanks.json'), '{}');
        const packs = collect(join(folder, 'target'), ['base', 'one', 'two'].map((name) => join(folder, name)));
        expect(list('target')).toEqual({ GI: 'GI', tanks: 'MTNK', HTNK: 'HTNK', 'tanks-2': 'LTNK' });
        expect(['HTNK', 'MTNK', 'LTNK', 'GI'].map((name) => measure('target', name))).toEqual([20, 11, 13, 5]);
        expect(readdirSync(join(folder, 'target')).sort()).toEqual(['GI.pack', 'HTNK.pack', 'packs.json', 'tanks-2.pack', 'tanks.pack']);
        expect(packs.length).toBe(4);
        // Once more with the target as one of the folders: what is newer replaces what it holds, everything else stays.
        put('two', 'GI', { GI: -7 }, 'people');
        collect(join(folder, 'target'), ['target', 'two'].map((name) => join(folder, name)));
        expect(['HTNK', 'MTNK', 'LTNK', 'GI'].map((name) => measure('target', name))).toEqual([20, 11, 13, 7]);
        // Only what somebody asks for.
        put('two', 'GI', { GI: -8 }, 'people');
        put('two', 'HTNK', { HTNK: -30 }, 'tanks');
        collect(join(folder, 'target'), ['target', 'two'].map((name) => join(folder, name)), { models: ['HTNK'] });
        expect(['HTNK', 'GI'].map((name) => measure('target', name))).toEqual([30, 7]);
    });

    test('a source that makes something else takes away what it has made before', () => {
        put('a', 'tanks', { HTNK: 10, MTNK: 11 });
        put('a', 'HTNK', { HTNK: 20 }, 'tanks');
        put('a', 'LTNK', { LTNK: 20 }, 'tanks');
        put('a', 'GI', { GI: 20 }, 'people');
        tidy(join(folder, 'a'), 'tanks', ['HTNK', 'MTNK']);
        expect(readdirSync(join(folder, 'a')).sort()).toEqual(['GI.pack', 'HTNK.pack']);
    });
});

describe('packs of one model', () => {
    test('are built from a source, each in a file of its own', async () => {
        const packs: string[] = [];
        const { names, faults } = await buildEach('_probe', { jobs: 2 }, ({ name, file }: { name: string; file: Uint8Array }) => {
            const { from, models } = container.readIndex(file);
            packs.push(name);
            expect([from, Object.keys(models)]).toEqual(['_probe', [name]]);
            expect(existsSync(join(folder, `${name}.pack`))).toBe(false);
            writePack({ name, file }, folder);
        });
        expect([packs.sort(), faults]).toEqual([[...names].sort(), []]);
        expect(readdirSync(folder)).toEqual(packs.map((name) => `${name}.pack`));
        await expect(buildEach('_probe', { only: ['NOBODY'] }, () => { })).rejects.toThrow('has no model "NOBODY"');
    });

    test('hold what looks alike or is needed at the same time together', () => {
        const packs = sharePacks({ HTNK: {}, HTNK2: { same: 'HTNK' }, WALL_0: { pack: 'WALL' }, WALL_1: { pack: 'WALL' }, WALL_2: { same: 'WALL_0' } });
        expect(packs).toEqual({ HTNK: ['HTNK', 'HTNK2'], WALL: ['WALL_0', 'WALL_1', 'WALL_2'] });
    });

    test('and all sources get along: no two make the same model or the same file', async () => {
        const models = new Map<string, string>(), files = new Map<string, string>(), faults: string[] = [];
        const enter = (known: Map<string, string>, name: string, source: string) => {
            // Some disks do not tell large letters from small ones.
            const key = name.toLowerCase(), other = known.get(key);
            other && other !== source && faults.push(`${name}: ${other} and ${source}`);
            known.set(key, source);
        };
        for (const file of readdirSync(join(import.meta.dir, '../../../scripts/models/packs')).filter((name) => /^[^_].*\.mjs$/.test(name))) {
            const source = file.slice(0, -4), { models: own, rigs, together } = await loadPack(source);
            for (const [name, { same, rig }] of Object.entries(own) as [string, { same?: string; rig?: string }][]) {
                enter(models, name, source);
                same && (!own[same] || own[same].same) && faults.push(`${name} looks like ${same}, which nobody has drawn`);
                rig && !rigs[rig] && faults.push(`${name} has the bones ${rig}, which do not exist`);
            }
            (together ? [source] : Object.keys(sharePacks(own))).forEach((name) => enter(files, name, source));
        }
        expect(faults).toEqual([]);
        expect(models.size).toBeGreaterThan(1000);
    });
});
