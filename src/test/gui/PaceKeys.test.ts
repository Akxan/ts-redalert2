import { expect, test } from 'bun:test';
import { KeyCommandType } from '@/gui/screen/game/worldInteraction/keyboard/KeyCommandType';
import { refusePaceKeys } from '@/gui/screen/game/pace/PaceControl';

test('with other people in the match the keys for pause and speed only tell that this is impossible', () => {
    const commands = new Map<string, () => void>();
    let refusals = 0;
    refusePaceKeys({ registerKeyCommand: (type: string, command: () => void) => commands.set(type, command) } as unknown as Parameters<typeof refusePaceKeys>[0], () => refusals++);
    expect([...commands.keys()].sort()).toEqual([KeyCommandType.SlowDown, KeyCommandType.SpeedUp, KeyCommandType.TogglePause].sort());
    commands.forEach((press) => press());
    expect(refusals).toBe(3);
});
