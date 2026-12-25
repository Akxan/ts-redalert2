import { getHumanReadableKey } from '@/gui/screen/options/component/getHumanReadableKey';
import type { Strings } from '@/data/Strings';
import type { KeyBinds } from './KeyBinds';
/** What the keys of the commands are called, as the player has set them. */
class CommandKeys {
    private keyBinds?: KeyBinds;
    private strings?: Strings;
    /** @param strings Names of the keys in the language of the player */
    use(keyBinds: KeyBinds, strings: Strings): void {
        this.keyBinds = keyBinds;
        this.strings = strings;
    }
    /** Changes with the settings. */
    get revision(): number {
        return this.keyBinds?.revision ?? 0;
    }
    /** Undefined if the player has taken the key away. */
    get(commandType: string): string | undefined {
        const hotKey = this.keyBinds?.getHotKey(commandType);
        return hotKey && this.strings && getHumanReadableKey(hotKey, this.strings);
    }
}
export const commandKeys = new CommandKeys();
