import { afterEach, beforeEach, expect, test } from 'bun:test';
import { AwayWatch } from '../../gui/screen/game/pace/AwayWatch';

/** Just enough of a window. */
function openPage() {
    const page = new EventTarget() as any;
    page.document = Object.assign(new EventTarget(), { hidden: false });
    return page as Window & { document: { hidden: boolean } };
}
let page: ReturnType<typeof openPage>, isPlaying: boolean, calls: string[], heard: string[], watch: AwayWatch;
beforeEach(() => {
    page = openPage();
    isPlaying = true;
    calls = [];
    heard = [];
    watch = new AwayWatch(page, { onLeave: () => calls.push('leave'), onReturn: () => calls.push('return') }, () => isPlaying);
    watch.init();
    for (const type of ['mousedown', 'mouseup', 'click', 'keydown', 'touchstart', 'touchend']) {
        page.addEventListener(type, () => heard.push(type));
    }
});
afterEach(() => watch.dispose());
const send = (type: string, more: object = {}): Event => {
    const event = Object.assign(new Event(type, { cancelable: true }), more);
    page.dispatchEvent(event);
    return event;
};

test('the first click after the return belongs to nobody, except that the browser may give the mouse back', () => {
    send('blur');
    expect(calls).toEqual(['leave']);
    send('mousedown');
    expect(calls).toEqual(['leave']);
    send('mouseup');
    send('click');
    expect(calls).toEqual(['leave', 'return']);
    expect(heard).toEqual(['click']);
    send('mousedown');
    expect(heard).toEqual(['click', 'mousedown']);
});

test('a button that was pressed before does not count, neither do the keys that lead to another window', () => {
    send('blur');
    send('mouseup');
    send('keydown', { key: 'Meta' });
    send('keydown', { key: 'Tab' });
    expect(calls).toEqual(['leave']);
    expect(send('keydown', { key: 'a' }).defaultPrevented).toBe(true);
    expect(calls).toEqual(['leave', 'return']);
    expect(heard).toEqual(['keydown', 'keydown']);
});

test('another tab counts as well, and nothing happens while the match stands still anyway', () => {
    page.document.hidden = true;
    page.document.dispatchEvent(new Event('visibilitychange'));
    send('blur');
    expect(calls).toEqual(['leave']);
    page.document.hidden = false;
    page.document.dispatchEvent(new Event('visibilitychange'));
    expect(calls).toEqual(['leave']);
    send('touchstart');
    send('touchend');
    expect(calls).toEqual(['leave', 'return']);
    isPlaying = false;
    send('blur');
    send('mousedown');
    expect(calls).toEqual(['leave', 'return']);
    expect(heard).toEqual(['mousedown']);
});
