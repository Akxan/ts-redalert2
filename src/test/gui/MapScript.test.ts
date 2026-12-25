import { expect, test } from 'bun:test';
import { TriggerActionFxHandler } from '@/engine/renderable/fx/handler/TriggerActionFxHandler';
import { TriggerAnimEvent } from '@/game/event/TriggerAnimEvent';
import { TriggerTextEvent } from '@/game/event/TriggerTextEvent';
import { GameEventBus } from '@/game/GameEventBus';
import { SoundHandler } from '@/gui/screen/game/SoundHandler';
import { MessageList } from '@/gui/screen/game/component/hud/viewmodel/MessageList';

test('what the script of a map says stands among the messages, unless nobody knows the words', () => {
    const events = new GameEventBus(), messages = new MessageList(30, 6, undefined as any), strings = { has: (key: string) => key === 'TRG:Hello', get: () => 'Reinforcements have arrived' };
    const handler = new SoundHandler({}, {}, {}, { play() { } }, events, messages, strings, undefined);
    handler.init();
    events.dispatch(new TriggerTextEvent('TRG:Hello'));
    events.dispatch(new TriggerTextEvent('TRG:Unknown'));
    expect(messages.getAll().map(({ text }) => text)).toEqual(['Reinforcements have arrived']);
});

test('an animation that the script of a map asks for stands in the middle of its cell, until the match is over', () => {
    const events = new GameEventBus(), made: [string, number, number][] = [], handler = new TriggerActionFxHandler({ events } as any, {
        createTransientAnim: (name, place) => place({ setPosition: ({ x, z }: any) => made.push([name, x / 256, z / 256]) }),
    });
    handler.init();
    events.dispatch(new TriggerAnimEvent('EXPLOLRG', { rx: 4, ry: 7, z: 0 }));
    handler.dispose();
    events.dispatch(new TriggerAnimEvent('EXPLOLRG', { rx: 4, ry: 7, z: 0 }));
    expect(made).toEqual([['EXPLOLRG', 4.5, 7.5]]);
});

test('the view of a match listens to it', async () => {
    const source = await Bun.file(new URL('../../gui/screen/game/WorldView.ts', import.meta.url)).text();
    expect(source).toContain('new TriggerActionFxHandler(');
});
