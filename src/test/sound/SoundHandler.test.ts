import { readFileSync } from 'node:fs';
import { describe, expect, spyOn, test } from 'bun:test';
import { ObjectType } from '@/engine/type/ObjectType';
import { EventType } from '@/game/event/EventType';
import { ObjectDestroyEvent } from '@/game/event/ObjectDestroyEvent';
import { PowerLowEvent } from '@/game/event/PowerLowEvent';
import { TriggerSoundFxEvent } from '@/game/event/TriggerSoundFxEvent';
import { TriggerStopSoundFxEvent } from '@/game/event/TriggerStopSoundFxEvent';
import { HealthLevel } from '@/game/gameobject/unit/HealthLevel';
import { VeteranLevel } from '@/game/gameobject/unit/VeteranLevel';
import { QueryType } from '@/gui/screen/game/worldInteraction/UnitSelectionHandler';
import { createMatch, createObject } from './fixture';
import { MATCH_EVENTS } from './matchEvents';

const TILE = { rx: 9, ry: 9, z: 0 };

describe('sounds of a match', () => {
    test.each(MATCH_EVENTS)('%s', (_what, getEvents, expected) => {
        const match = createMatch();
        expect(getEvents(match).flatMap((event) => match.send(event))).toEqual(expected);
    });

    test('a trouble with one sound does not end the match', () => {
        const error = spyOn(console, 'error').mockImplementation(() => { });
        const { player, send } = createMatch();
        expect(() => send({ type: EventType.FactoryProduceUnit, target: undefined })).not.toThrow();
        expect(error).toHaveBeenCalled();
        error.mockRestore();
        expect(send(new PowerLowEvent(player))).toEqual(['EVA_LowPower']);
    });

    test('files that the player does not have are left out without an error', () => {
        const [warn, error] = (['warn', 'error'] as const).map((level) => spyOn(console, level).mockImplementation(() => { }));
        const { enemy, send, audioSystem } = createMatch({ missingFiles: ['a', 'b', 'c', 'd', 'e'].map((letter) => `icondi${letter}.wav`) });
        send(new ObjectDestroyEvent(createObject('E2', ObjectType.Infantry, enemy), undefined, false));
        expect(error).not.toHaveBeenCalled();
        [warn, error].forEach((spy) => spy.mockRestore());
        expect(audioSystem.handles).toEqual([]);
    });
});

describe('sounds from the script of a map', () => {
    test('a loop runs once per place, however often it is asked for', () => {
        const { send, audioSystem } = createMatch();
        for (const tile of [TILE, TILE, { rx: 30, ry: 30, z: 0 }]) {
            send(new TriggerSoundFxEvent('_Amb_River', tile));
        }
        expect(audioSystem.handles).toHaveLength(2);
        send(new TriggerStopSoundFxEvent(TILE));
        expect(audioSystem.handles.map((handle) => handle.isPlaying())).toEqual([false, true]);
        send(new TriggerSoundFxEvent('_Amb_River', TILE));
        expect(audioSystem.handles).toHaveLength(3);
    });
});

describe('texts of the selection keys', () => {
    test.each([
        [{ queryType: QueryType.OnScreen }, 'TS:SelectedOnScreen'],
        [{ queryType: QueryType.OnMap }, 'TS:SelectedOnMap'],
        [{ queryType: QueryType.Veteran, veteranLevel: VeteranLevel.Elite }, 'TS:SelectedElites'],
        [{ queryType: QueryType.Health, healthLevel: HealthLevel.Red }, 'TS:SelectedCritical'],
    ])('%o', (update, text) => {
        const { handler, messageList, takeNames } = createMatch();
        handler.handleSelectionChangeEvent({ selection: [{}, {}], ...update });
        expect(messageList.getAll()).toMatchObject([{ text: `${text} 2` }]);
        expect(takeNames()).toEqual([]);
        for (const locale of ['en-US', 'zh-CN']) {
            const texts = JSON.parse(readFileSync(new URL(`../../../public/res/locale/${locale}.json`, import.meta.url), 'utf8'));
            expect(texts[text.toLowerCase()]).toContain('%d');
        }
    });

    test('a simple click says nothing', () => {
        const { handler, messageList } = createMatch();
        handler.handleSelectionChangeEvent({ selection: [] });
        expect(messageList.getAll()).toEqual([]);
    });
});
