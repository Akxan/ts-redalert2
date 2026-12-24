import { describe, expect, test } from 'bun:test';
import { nameOf, pickMaps, readSort, sizesOf, sizeText, SortType, type MapEntry } from '@/gui/screen/mainMenu/mapSel/mapChoice';
const map = (title: string, maxSlots: number, modes: number[], isOfficial = true): MapEntry => ({ fileName: `${title}.map`, title: `${title} (2${maxSlots > 2 ? `-${maxSlots}` : ''})`, maxSlots, modes, isOfficial });
const maps = [map('Lapland', 8, [1, 2]), map('Malta', 2, [1]), map('Own hill', 4, [2], false), map('Baikal', 4, [1, 3])];
const names = (change: Partial<Parameters<typeof pickMaps>[1]>): string[] => pickMaps(maps, { search: '', sort: SortType.None, ...change }).map(nameOf);
describe('list of the maps', () => {
    test('shows all of them in the order they came, and never changes that order itself', () => {
        expect(names({})).toEqual(['Lapland', 'Malta', 'Own hill', 'Baikal']);
        expect(names({ sort: SortType.NameAsc })).toEqual(['Baikal', 'Lapland', 'Malta', 'Own hill']);
        expect(names({})).toEqual(['Lapland', 'Malta', 'Own hill', 'Baikal']);
    });
    test('goes by name and by places in both directions', () => {
        expect(names({ sort: SortType.NameDesc })).toEqual(['Own hill', 'Malta', 'Lapland', 'Baikal']);
        expect(names({ sort: SortType.MaxSlotsAsc })).toEqual(['Malta', 'Own hill', 'Baikal', 'Lapland']);
        expect(names({ sort: SortType.MaxSlotsDesc })).toEqual(['Lapland', 'Own hill', 'Baikal', 'Malta']);
    });
    test('can be narrowed by kind of match, places, own maps and words, all at once', () => {
        expect(names({ mode: 1 })).toEqual(['Lapland', 'Malta', 'Baikal']);
        expect(names({ size: 4 })).toEqual(['Own hill', 'Baikal']);
        expect(names({ size: 'own' })).toEqual(['Own hill']);
        expect(names({ search: ' LAP ' })).toEqual(['Lapland']);
        // The number of places is a part of the title.
        expect(names({ search: '2-4' })).toEqual(['Own hill', 'Baikal']);
        expect(names({ mode: 1, size: 4, search: 'ba' })).toEqual(['Baikal']);
        expect(names({ mode: 3, size: 8 })).toEqual([]);
    });
    test('knows which numbers of places there are', () => {
        expect(sizesOf(maps)).toEqual([2, 4, 8]);
        expect([2, 3, 8].map(sizeText)).toEqual(['2', '2-3', '2-8']);
    });
    test('takes the number of places off a name, in both ways of writing it, and nothing else', () => {
        expect(['北极圈（2-8）', 'Isle of War (2)', 'Hills (Fixed) (2-4)', 'Reconcile (Fixed)', '(2-4)'].map((title) => nameOf({ title }))).toEqual(['北极圈', 'Isle of War', 'Hills (Fixed)', 'Reconcile (Fixed)', '(2-4)']);
    });
    test('forgets an order it does not know', () => {
        expect([readSort('nameDesc'), readSort('size'), readSort(undefined)]).toEqual([SortType.NameDesc, SortType.None, SortType.None]);
    });
});
