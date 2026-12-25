import { describe, expect, test } from 'bun:test';
import { isForInputMethod } from '@/gui/component/inputMethod';

describe('keys an input method takes for itself', () => {
    test('a Mac keeps their names and tells that something is being composed', () => {
        expect(isForInputMethod({ isComposing: true, keyCode: 13 })).toBe(true);
    });

    test('Safari ends the composition before the key arrives, and only the code is left', () => {
        expect(isForInputMethod({ isComposing: false, keyCode: 229 })).toBe(true);
    });

    test('any other key is for the page', () => {
        expect(isForInputMethod({ isComposing: false, keyCode: 13 })).toBe(false);
    });
});
