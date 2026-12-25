import type { Strings } from '@/gui/screen/mainMenu/room/Strings';
import { LanError } from '@/network/lan/LanError';
/** Why it did not work, for the player. */
export function describeLanError(strings: Strings, error: unknown): string {
    if (error instanceof LanError) {
        return strings.get(`TS:LanError:${error.code}`);
    }
    console.error('[LanSetup] The connection failed:', error);
    return strings.get('TS:LanError:Unknown');
}
