import { describe, expect, test } from 'bun:test';
import { ShellModel } from '@/gui/shell/ShellModel';
const page = (title: string) => ({ title });
const titles = (model: ShellModel) => model.get().layers.map(({ page, isLeaving }) => (isLeaving ? `(${page.title})` : page.title));
describe('pages in the frame of the menus', () => {
    test('a page takes the place of the one before, which leaves', () => {
        const model = new ShellModel();
        model.beginVisit('in');
        model.show(page('home'));
        model.beginVisit('in');
        expect(titles(model)).toEqual(['home']);
        expect(model.get().isWaiting).toBe(true);
        model.show(page('lobby'));
        expect(titles(model)).toEqual(['(home)', 'lobby']);
        expect(model.get().isWaiting).toBe(false);
        expect(model.current?.way).toBe('in');
        model.drop(model.get().layers[0].visit);
        expect(titles(model)).toEqual(['lobby']);
    });
    test('the same page with other contents stays where it is', () => {
        const model = new ShellModel();
        model.beginVisit('in');
        model.show(page('lobby'));
        const { visit } = model.current!;
        model.show(page('lobby of eight'));
        expect(titles(model)).toEqual(['lobby of eight']);
        expect(model.current!.visit).toBe(visit);
        expect(model.current!.way).toBe('in');
    });
    test('back is another visit, also to a page that has been there', () => {
        const model = new ShellModel();
        model.beginVisit('in');
        model.show(page('home'));
        model.beginVisit('in');
        model.show(page('options'));
        model.beginVisit('back');
        model.show(page('home'));
        expect(titles(model)).toEqual(['(home)', '(options)', 'home']);
        expect(model.current!.way).toBe('back');
        expect(new Set(model.get().layers.map(({ visit }) => visit)).size).toBe(3);
    });
    test('pages that are only passed on the way are not shown', () => {
        const model = new ShellModel();
        model.beginVisit('in');
        model.show(page('room'));
        model.pass(true);
        model.beginVisit('back');
        model.show(page('home'));
        expect(titles(model)).toEqual(['room']);
        model.pass(false);
        model.beginVisit('in');
        model.show(page('score'));
        expect(titles(model)).toEqual(['(room)', 'score']);
    });
    test('a page can leave before the next one is there', () => {
        const model = new ShellModel();
        model.beginVisit('in');
        model.show(page('old'));
        model.beginVisit('in');
        model.leave();
        expect(model.current).toBeUndefined();
        expect(model.get().isWaiting).toBe(false);
        model.show(page('new'));
        expect(titles(model)).toEqual(['(old)', 'new']);
    });
    test('only pages that have left are dropped', () => {
        const model = new ShellModel();
        model.beginVisit('in');
        model.show(page('home'));
        let calls = 0;
        model.subscribe(() => calls++);
        model.drop(model.current!.visit);
        expect(titles(model)).toEqual(['home']);
        expect(calls).toBe(0);
    });
    test('while a match begins no other page is shown', () => {
        const model = new ShellModel();
        model.beginVisit('in');
        model.show(page('lobby'));
        model.depart();
        model.beginVisit('back');
        model.show(page('home'));
        expect(titles(model)).toEqual(['lobby']);
        expect(model.get().isDeparting).toBe(true);
    });
});
