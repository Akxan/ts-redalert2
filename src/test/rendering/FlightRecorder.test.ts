import { expect, test } from 'bun:test';
import { FlightRecorder } from '@/engine/gfx/recovery/FlightRecorder';
function createContext() {
    const passed = new Set<object>(), fences: object[] = [];
    const gl: any = {
        SYNC_GPU_COMMANDS_COMPLETE: 1, SYNC_STATUS: 2, SIGNALED: 3,
        fenceSync: () => { const sync = {}; fences.push(sync); return sync; },
        getSyncParameter: (sync: object) => passed.has(sync) ? 3 : 4, deleteSync: () => { },
        shaderSource: () => { }, attachShader: () => { }, useProgram: () => { },
        drawArrays: () => { }, drawElements: () => { }, drawArraysInstanced: () => { }, drawElementsInstanced: () => { },
    };
    return { gl, passed, fences };
}
test('tells what was drawn before the card went away, and how far it had come', () => {
    let time = 1000;
    const { gl, passed, fences } = createContext(), recorder = new FlightRecorder(() => time), program = {}, shader = {};
    recorder.watch(gl);
    recorder.describe('view', () => ({ zoom: 2 }));
    recorder.describe('broken', () => { throw new Error('no'); });
    gl.shaderSource(shader, 'precision highp float;\nuniform sampler2D uSmoke;\nuniform mat4 projectionMatrix;\nuniform vec2 uWind;');
    gl.attachShader(program, shader);
    for (let i = 0; i < 60; i++) {
        gl.useProgram(program);
        gl.drawArrays(4, 0, 3);
        recorder.begin(5);
        recorder.enter('sun');
        gl.drawElementsInstanced(4, 6, 5123, 0, 100);
        recorder.enter('show');
        gl.drawArrays(4, 0, 3);
        recorder.end();
        if (i === 40) {
            fences.forEach((fence) => passed.add(fence));
        }
        time += 16;
    }
    const box = JSON.parse(recorder.report('lost'));
    expect(box.reached).toStartWith('40 ');
    expect(box.open[0]).toStartWith('41 ');
    expect(box.facts).toEqual({ view: { zoom: 2 }, broken: 'Error: no' });
    expect(box.frames).toHaveLength(40);
    expect(box.frames.at(-1).slice(3)).toEqual([['updates', 1, 3, [0, 1, 3]], ['begin', 0, 0], ['sun', 1, 600, [0, 1, 600]], ['show', 1, 3, [0, 1, 3]]]);
    expect(box.shaders['0']).toBe('uSmoke,uWind|');
});
test('asks a card that does not answer nothing more, and lives without a card', () => {
    const { gl, fences } = createContext(), recorder = new FlightRecorder(() => 0);
    recorder.begin();
    recorder.end();
    recorder.watch(gl);
    for (let i = 0; i < 500; i++) {
        recorder.begin();
        recorder.enter('show');
        recorder.end();
    }
    expect(fences.length).toBeLessThanOrEqual(60);
    recorder.watch({} as WebGL2RenderingContext);
});
test('forgets what a match has told as soon as it is over, but not what the next one tells', () => {
    const recorder = new FlightRecorder(() => 0), read = () => JSON.parse(recorder.report('lost')).facts;
    const forgetFirst = recorder.describe('view', () => ({ zoom: 1 })), forgetSecond = recorder.describe('view', () => ({ zoom: 2 }));
    forgetFirst();
    expect(read()).toEqual({ view: { zoom: 2 } });
    forgetSecond();
    expect(read()).toEqual({});
});
