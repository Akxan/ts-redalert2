import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { Answer } from '@/engine/gfx/recovery/askForContext';
import { GraphicsHealth, GraphicsState } from '@/engine/gfx/recovery/GraphicsHealth';
import { Renderer } from '@/engine/gfx/Renderer';
import { RendererError } from '@/engine/gfx/RendererError';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';

const { Fine, Lost, Careful, Blocked } = GraphicsState;
const BLOCK = 'Web page caused context loss and was blocked';

class Canvas extends EventTarget {
    readonly style: Record<string, string> = {};
    width = 0;
    height = 0;
    constructor(private readonly page: Canvas[]) {
        super();
    }
    before(other: Canvas): void {
        this.page.splice(this.page.indexOf(this), 0, other);
    }
    remove(): void {
        if (this.page.includes(this)) {
            this.page.splice(this.page.indexOf(this), 1);
        }
    }
}

let now: number, look: (() => void) | undefined, reported: string[];
const { setInterval, clearInterval, performance } = globalThis, { warn, error } = console;
beforeEach(() => {
    now = 0;
    look = undefined;
    reported = [];
    Object.assign(globalThis, {
        setInterval: (callback: () => void) => (look = callback, 1), clearInterval: () => (look = undefined), performance: { now: () => now },
    });
    console.warn = console.error = (...args: unknown[]) => reported.push(args.join(' '));
});
afterEach(() => {
    Object.assign(globalThis, { setInterval, clearInterval, performance });
    Object.assign(console, { warn, error });
    // A choice by hand ends the careful mode.
    const setting = new BoxedVar<EffectsQuality>(EffectsQuality.Auto);
    getVisualQuality().bind(setting);
    setting.value = EffectsQuality.High;
    setting.value = EffectsQuality.Auto;
});

function setup() {
    const page: Canvas[] = [], browser: { answer: Answer; refuses?: string } = { answer: { isGranted: true, reason: '' } };
    const health = new GraphicsHealth(() => browser.answer), renderer = new Renderer(1000, 700, 2, health);
    let made = 0;
    const seen: string[] = [];
    const createGl = (canvas = new Canvas(page)) => {
        if (browser.refuses !== undefined) {
            throw new RendererError('Failed', browser.refuses);
        }
        const name = `gl${++made}`;
        const gl = {
            domElement: canvas, isGone: false,
            info: { programs: [], render: { frame: 0 }, reset() { } }, autoClear: false, autoClearDepth: false,
            clear() { }, clearDepth() { }, setViewport() { }, compile() { }, setPixelRatio() { }, setRenderTarget() { }, resetState() { },
            setSize: (width: number, height: number) => {
                Object.assign(canvas, { width: width * 2, height: height * 2 });
                Object.assign(canvas.style, { width: `${width}px`, height: `${height}px` });
            },
            render: () => seen.push(`${name} draws`), dispose: () => seen.push(`${name} ends`),
            getContext: () => ({ isContextLost: () => gl.isGone }),
        };
        gl.setSize(1000, 700);
        return gl;
    };
    (renderer as any).createGlRenderer = createGl;
    const scene = {
        scene: 'world', viewport: { x: 0, y: 0, width: 1000, height: 700 }, camera: { userData: {} }, pipeline: undefined as any,
        create3DObject() { }, update: () => seen.push('update'), handleContextRestored: () => void seen.push('scene is new'),
    };
    renderer.init({ appendChild: (canvas: Canvas) => page.push(canvas) } as unknown as HTMLElement);
    renderer.addScene(scene);
    const canvas = renderer.getCanvas() as unknown as Canvas;
    canvas.addEventListener('webglcontextrestored', () => seen.push('effects are new'));
    /** Lets the clock run as long as the card is away. */
    const wait = (until: number) => {
        for (; now < until; now += 500) {
            look?.();
        }
    };
    const lose = () => {
        const event = new Event('webglcontextlost', { cancelable: true });
        (renderer.getWebGLRenderer() as any).isGone = true;
        (renderer.getWebGLRenderer().domElement as unknown as Canvas).dispatchEvent(event);
        return event;
    };
    const giveBack = () => (renderer.getWebGLRenderer().domElement as unknown as Canvas).dispatchEvent(new Event('webglcontextrestored'));
    const states: GraphicsState[] = [];
    health.state.onChange.subscribe((state) => states.push(state));
    return { browser, canvas, giveBack, health, lose, page, renderer, scene, seen, states, wait };
}
const frame = (renderer: Renderer) => {
    renderer.update(now);
    renderer.render();
};

describe('Renderer without its graphics card', () => {
    test('rests while the card is gone, and tells that it is back after the first whole picture', () => {
        const { canvas, giveBack, health, lose, renderer, seen, states, wait } = setup();
        expect(lose().defaultPrevented).toBe(true);
        frame(renderer);
        expect(seen).toEqual([]);
        wait(1000);
        giveBack();
        expect(seen).toEqual(['gl1 ends', 'scene is new', 'effects are new']);
        expect(renderer.getCanvas()).toBe(canvas as any);
        expect(states).toEqual([Lost]);
        expect(look).toBeUndefined();
        frame(renderer);
        expect(seen.slice(3)).toEqual(['update', 'gl2 draws']);
        expect(states).toEqual([Lost, Careful]);
        expect(health.losses).toBe(1);
        const quality = getVisualQuality();
        expect([quality.isCareful, quality.profile.value.tier]).toEqual([true, EffectsQuality.Medium]);
    });

    test('waits with that for a battlefield that still gets its pictures', () => {
        const { giveBack, lose, renderer, scene, states } = setup();
        scene.pipeline = { isReady: false, render() { } };
        lose();
        giveBack();
        frame(renderer);
        frame(renderer);
        expect(states).toEqual([Lost]);
        scene.pipeline.isReady = true;
        frame(renderer);
        expect(states).toEqual([Lost, Careful]);
    });

    test('a block that passes brings a new canvas under the old one, which keeps the mouse', () => {
        const { browser, canvas, giveBack, lose, page, renderer, seen, states, wait } = setup();
        browser.answer = { isGranted: false, reason: BLOCK };
        lose();
        wait(100000);
        expect(states).toEqual([Lost, Blocked]);
        browser.answer = { isGranted: true, reason: '' };
        wait(106000);
        expect(page.length).toBe(2);
        const [shown] = page;
        expect(page[1]).toBe(canvas);
        expect(renderer.getCanvas()).toBe(canvas as any);
        expect(renderer.getWebGLRenderer().domElement).toBe(shown as any);
        expect(canvas.style.opacity).toBe('0');
        expect(shown.style.pointerEvents).toBe('none');
        expect(seen).toEqual(['gl1 ends', 'scene is new', 'effects are new']);
        frame(renderer);
        expect(states).toEqual([Lost, Blocked, Careful]);
        // The window changes its size.
        renderer.setSize(800, 600);
        expect([canvas.width, canvas.height, canvas.style.width, canvas.style.height]).toEqual([1600, 1200, '800px', '600px']);

        // The next loss concerns the new one, and the effects still hear of it.
        seen.length = 0;
        lose();
        giveBack();
        expect(seen).toEqual(['gl2 ends', 'scene is new', 'effects are new']);
        lose();
        wait(now + 9000);
        expect(page.length).toBe(2);
        expect(page[0]).not.toBe(shown);
        expect(page[1]).toBe(canvas);
        renderer.dispose();
        expect(page).toEqual([]);
        expect(look).toBeUndefined();
    });

    test('goes on waiting if the browser takes the new picture away as well', () => {
        const { browser, giveBack, lose, page, renderer, states, wait } = setup();
        lose();
        browser.refuses = 'busy';
        expect(giveBack).not.toThrow();
        expect(states).toEqual([Lost]);
        browser.refuses = BLOCK;
        wait(9000);
        expect(states).toEqual([Lost, Blocked]);
        expect(page.length).toBe(1);
        delete browser.refuses;
        wait(15000);
        expect(page.length).toBe(2);
        frame(renderer);
        expect(states).toEqual([Lost, Blocked, Careful]);
    });

    test('what fails in the frame in which the card goes says nothing about the game', () => {
        const { health, renderer, scene } = setup(), gl = renderer.getWebGLRenderer() as any;
        const fail = () => {
            gl.isGone = true;
            throw new Error('no context');
        };
        const pipeline = scene.pipeline = { render: fail, dispose() { } };
        expect(() => renderer.render()).not.toThrow();
        expect(scene.pipeline).toBe(pipeline);
        scene.pipeline = undefined;
        gl.render = fail;
        expect(() => renderer.render()).not.toThrow();
        expect(reported).toEqual([]);
        expect(health.state.value).toBe(Fine);
        // Without a loss it is a real error.
        gl.render = () => {
            gl.isGone = false;
            throw new Error('a mistake');
        };
        expect(() => renderer.render()).toThrow('a mistake');
    });

    test('one part that does not come back does not cost the others their picture', () => {
        const { giveBack, lose, renderer, scene, states } = setup();
        scene.handleContextRestored = () => {
            throw new Error('no memory');
        };
        lose();
        expect(giveBack).not.toThrow();
        // Beside the note of what was drawn last.
        expect(reported.filter((line) => !line.includes('Black box')).length).toBe(1);
        frame(renderer);
        expect(states).toEqual([Lost, Careful]);
    });
});
