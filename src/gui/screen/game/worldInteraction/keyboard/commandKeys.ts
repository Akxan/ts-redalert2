import { getHumanReadableKey } from '@/gui/screen/options/component/getHumanReadableKey';
import type { KeyBinds } from './KeyBinds';
/** What the keys of the commands are called, as the player has set them. */
class CommandKeys {
    private keyBinds?: KeyBinds;
    use(keyBinds: KeyBinds): void {
        this.keyBinds = keyBinds;
    }
    /** Changes with the settings. */
    get revision(): number {
        return this.keyBinds?.revision ?? 0;
    }
    /** Undefined if the player has taken the key away. */
    get(commandType: string): string | undefined {
        const hotKey = this.keyBinds?.getHotKey(commandType);
        return hotKey && getHumanReadableKey(hotKey);
    }
}
export const commandKeys = new CommandKeys();
