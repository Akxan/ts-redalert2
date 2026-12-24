import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { askForContext, isBlock, type Answer } from '@/engine/gfx/recovery/askForContext';
import { GraphicsHealth, GraphicsState } from '@/engine/gfx/recovery/GraphicsHealth';

const { Fine, Lost, Careful, Blocked } = GraphicsState;
// The words of Chrome 159.
const BLOCK = 'Web page caused context loss and was blocked';
const DISABLED = 'Could not create a WebGL context, VENDOR = 0xffff, DEVICE = 0xffff, GL_VENDOR = Disabled, GL_RENDERER = Disabled, ErrorMessage = BindToCurrentSequence failed: .';
const yes: Answer = { isGranted: true, reason: '' }, no = (reason: string): Answer => ({ isGranted: false, reason });

const { warn, error } = console;
beforeEach(() => {
    console.warn = console.error = () => { };
});
afterEach(() => {
    Object.assign(console, { warn, error });
});

function start(answer: Answer) {
    const browser = { answer, questions: [] as number[] };
    let time = 0;
    const health = new GraphicsHealth(() => {
        browser.questions.push(time);
        return browser.answer;
    });
    const seen: GraphicsState[] = [];
    health.state.onChange.subscribe((state) => seen.push(state));
    /** Looks twice a second, like the renderer. */
    const wait = (until: number): number[] => {
        const calls: number[] = [];
        for (; time < until; time += 500) {
            if (health.check(time)) {
                calls.push(time);
            }
        }
        return calls;
    };
    return { browser, health, seen, wait, setTime: (now: number) => (time = now) };
}

describe('GraphicsHealth', () => {
    test('a card that comes back after a second leaves the page careful, and the browser is not asked', () => {
        const { browser, health, seen, wait } = start(yes);
        expect(health.isBroken).toBe(false);
        health.lose(0);
        expect(health.isBroken).toBe(true);
        wait(1500);
        health.recover();
        expect(health.isBroken).toBe(false);
        expect(seen).toEqual([Lost, Careful]);
        wait(60000);
        expect(browser.questions).toEqual([]);
        expect(health.losses).toBe(1);
    });

    test('a block is told after three seconds, passes, and a new canvas takes over', () => {
        const { browser, health, seen, wait } = start(no(BLOCK));
        health.lose(0);
        expect(wait(3000)).toEqual([]);
        expect(seen).toEqual([Lost]);
        wait(3500);
        expect(seen).toEqual([Lost, Blocked]);
        expect(health.passesByItself).toBe(true);
        expect(wait(110000)).toEqual([]);
        expect(browser.questions.slice(0, 3)).toEqual([3000, 8000, 13000]);
        browser.answer = yes;
        expect(wait(116000)).toEqual([113000]);
        health.recover();
        expect(seen).toEqual([Lost, Blocked, Careful]);
    });

    test('other refusals may only mean that the browser is still busy, and count after eight seconds', () => {
        const { browser, health, seen, wait } = start(no(DISABLED));
        health.lose(0);
        wait(7500);
        expect(seen).toEqual([Lost]);
        wait(8500);
        expect(seen).toEqual([Lost, Blocked]);
        expect(browser.questions).toEqual([3000, 8000]);
        // Nobody should be told to wait for that.
        expect(health.passesByItself).toBe(false);
    });

    test('a browser that is willing but does not give back the old canvas gets a new one after eight seconds', () => {
        const { health, seen, wait } = start(yes);
        health.lose(0);
        expect(wait(8000)).toEqual([]);
        expect(wait(8500)).toEqual([8000]);
        expect(seen).toEqual([Lost]);
        // It was taken away again while the new canvas was made.
        health.refuse(BLOCK);
        expect(seen).toEqual([Lost, Blocked]);
    });

    test('a second loss before the first picture starts the clock anew', () => {
        const { browser, health, seen, wait, setTime } = start(no(BLOCK));
        health.lose(0);
        wait(2500);
        health.lose(2500);
        wait(5500);
        expect(browser.questions).toEqual([]);
        wait(6000);
        expect(browser.questions).toEqual([5500]);
        expect(seen).toEqual([Lost, Blocked]);
        setTime(200000);
        health.recover();
        health.lose(200000);
        expect(seen).toEqual([Lost, Blocked, Careful, Lost]);
        expect(health.losses).toBe(3);
    });

    test('nothing recovers that was not broken, and a listener that fails keeps nobody from coming back', () => {
        const { health } = start(yes);
        health.recover();
        expect(health.state.value).toBe(Fine);
        health.state.onChange.subscribe(() => {
            throw new Error('no document');
        });
        expect(() => health.lose(0)).not.toThrow();
        health.recover();
        expect(health.state.value).toBe(Careful);
    });
});

describe('askForContext', () => {
    function createCanvas(context: () => unknown, said?: string) {
        const listeners = new Set<(event: any) => void>();
        const canvas = {
            listeners,
            addEventListener: (_type: string, listener: (event: any) => void) => listeners.add(listener),
            removeEventListener: (_type: string, listener: (event: any) => void) => listeners.delete(listener),
            getContext: () => {
                if (said !== undefined) {
                    listeners.forEach((listener) => listener({ statusMessage: said }));
                }
                return context();
            },
        };
        return canvas as typeof canvas & HTMLCanvasElement;
    }

    test('gives a granted context back at once', () => {
        let released = 0;
        const canvas = createCanvas(() => ({ isContextLost: () => false, getExtension: (name: string) => name === 'WEBGL_lose_context' && { loseContext: () => released++ } }));
        expect(askForContext(() => canvas)).toEqual(yes);
        expect(released).toBe(1);
        expect(canvas.listeners.size).toBe(0);
    });

    test('hears why the browser refuses', () => {
        expect(askForContext(() => createCanvas(() => null, BLOCK))).toEqual(no(BLOCK));
        expect(askForContext(() => createCanvas(() => null))).toEqual(no(''));
        expect(askForContext(() => createCanvas(() => ({ isContextLost: () => true, getExtension: () => null })))).toEqual(no(''));
        expect(askForContext(() => {
            throw new Error('no document');
        })).toEqual(no('Error: no document'));
    });

    test('tells a page that was shut out from a browser without a graphics card', () => {
        expect(isBlock(BLOCK)).toBe(true);
        expect(isBlock('Web page was not allowed to create a WebGL context.')).toBe(true);
        expect(isBlock(DISABLED)).toBe(false);
        expect(isBlock('')).toBe(false);
    });
});
