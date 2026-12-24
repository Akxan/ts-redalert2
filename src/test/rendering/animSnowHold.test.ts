import { describe, expect, test } from 'bun:test';
import { IniSection } from '@/data/IniSection';
import { AnimProps } from '@/engine/AnimProps';
import { SnowHold } from '@/engine/gfx/material/snowCover';
import { AnimationType } from '@/engine/renderable/entity/building/AnimationType';
import { getAnimSnowHold } from '@/engine/renderable/entity/building/animSnowHold';

describe('getAnimSnowHold', () => {
    const holdOf = (type: AnimationType, frames: number, entries: Record<string, string> = {}) => {
        const art = new IniSection('ANIM');
        Object.entries(entries).forEach(([key, value]) => art.set(key, value));
        return getAnimSnowHold(type, new AnimProps(art, frames));
    };
    test('what rests is a part of the building, even when its file has many pictures', () => {
        expect(holdOf(AnimationType.SUPER, 1)).toBe(SnowHold.Roofs);
        expect(holdOf(AnimationType.SUPER, 64, { Shadow: 'yes', End: '0' })).toBe(SnowHold.Roofs);
        expect(holdOf(AnimationType.IDLE, 2)).toBe(SnowHold.Roofs);
    });
    test('a machine throws a shadow, smoke and lamps do not', () => {
        expect(holdOf(AnimationType.ACTIVE, 90, { Shadow: 'yes' })).toBe(SnowHold.Machine);
        expect(holdOf(AnimationType.ACTIVE, 20)).toBe(SnowHold.None);
    });
    test('the open front of a factory looks like the closed one', () => {
        expect(holdOf(AnimationType.FACTORY_UNDER_DOOR, 12)).toBe(SnowHold.Roofs);
    });
});
