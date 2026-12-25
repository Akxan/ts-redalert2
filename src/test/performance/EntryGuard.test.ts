import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENTRY_KEY, EntryGuard } from '@/performance/quality/EntryGuard';
import { EffectsQuality, ViewMode } from '@/performance/quality/VisualQuality';

function createMemory() {
    const kept = new Map<string, string>();
    return { kept, getItem: (key: string) => kept.get(key), setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) };
}
const createPicture = () => ({ view: { value: ViewMode.Solid }, effects: { value: EffectsQuality.Ultra } });

test('the picture stays as it is after a match that was seen', () => {
    const memory = createMemory(), guard = new EntryGuard(memory), picture = createPicture();
    assert.equal(guard.ease(picture), false);
    guard.begin();
    assert.ok(memory.kept.has(ENTRY_KEY));
    guard.end();
    assert.equal(new EntryGuard(memory).ease(picture), false);
    assert.deepEqual(picture, createPicture());
});

test('after an attempt that never came to its end the next one is drawn in the light way, once', () => {
    const memory = createMemory(), picture = createPicture();
    new EntryGuard(memory).begin();
    assert.equal(new EntryGuard(memory).ease(picture), true);
    assert.deepEqual(picture, { view: { value: ViewMode.Classic }, effects: { value: EffectsQuality.Low } });
    new EntryGuard(memory).begin();
    assert.equal(new EntryGuard(memory).ease(picture), false, 'there is nothing lighter');
});

test('a browser that keeps nothing hinders nobody', () => {
    const refuse = (): never => {
        throw new Error('denied');
    };
    const guard = new EntryGuard({ getItem: refuse, setItem: refuse, removeItem: refuse });
    guard.begin();
    guard.end();
    assert.equal(guard.ease(createPicture()), false);
});
