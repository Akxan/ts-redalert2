import { afterEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { forgetMatch } from '@/gui/screen/game/debugReferences';

const page = (globalThis as any).window;
afterEach(() => void ((globalThis as any).window = page));
/** They outlive every match. */
const LASTING = ['renderer', 'uiScene'];

test('nothing of a match stays in memory after it because the console can reach it', () => {
    const files = ['GameScreen', 'WorldView', 'worldInteraction/WorldInteractionFactory'].map((name) => readFileSync(new URL(`../../gui/screen/game/${name}.ts`, import.meta.url), 'utf8'));
    const keys = files.flatMap((text) => [...text.matchAll(/(?:debugRoot|__ra2debug)\.(\w+) = /g)]).map(([, key]) => key);
    expect(keys.length).toBeGreaterThan(15);
    const debugRoot: Record<string, unknown> = Object.fromEntries(keys.map((key) => [key, {}]));
    (globalThis as any).window = { __ra2debug: debugRoot };
    forgetMatch();
    expect(Object.keys(debugRoot).sort()).toEqual(LASTING);
    (globalThis as any).window = {};
    forgetMatch();
});
