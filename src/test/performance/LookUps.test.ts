import { describe, expect, test } from 'bun:test';
import { MixEntry } from '@/data/MixEntry';
import { LazyResourceCollection } from '@/engine/LazyResourceCollection';

describe('looking for files', () => {
    test('a file that is not there is reported once, however often it is asked for', () => {
        const files = new Set(['here.shp']), warnings: string[] = [], { warn } = console;
        let made = 0;
        const collection = new LazyResourceCollection(() => ++made);
        collection.setVfs({ fileExists: (name: string) => files.has(name), openFile: () => ({}) } as any);
        console.warn = (text: string) => void warnings.push(text);
        try {
            for (let i = 0; i < 5; i++) {
                expect(collection.get('gone.shp')).toBeUndefined();
                expect(collection.get('here.shp')).toBe(1);
            }
            expect(warnings).toHaveLength(1);
            expect(warnings[0]).toContain('gone.shp');
            // It may still come, with an archive that is loaded later.
            files.add('gone.shp');
            expect([collection.has('gone.shp'), collection.get('gone.shp')]).toEqual([true, 2]);
        }
        finally {
            console.warn = warn;
        }
    });

    test('a remembered hash of a name is the calculated one', () => {
        for (const name of ['rules.ini', 'RULES.INI', 'gapowr.shp', 'a', 'abcd', 'isotemp.mix']) {
            const calculated = (MixEntry as any).calculateHash(name, false);
            expect([MixEntry.hashFilename(name), MixEntry.hashFilename(name)]).toEqual([calculated, calculated]);
        }
        expect(MixEntry.hashFilename('rules.ini')).toBe(MixEntry.hashFilename('RULES.INI'));
    });
});
