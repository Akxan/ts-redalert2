import { ChannelType } from '@/engine/sound/ChannelType';
import type { WavFile } from '@/data/WavFile';
import { pad } from '@/util/string';
import { getPlayerTitle } from './component/hud/PlayerStatsCard';
import type { MessageList } from './component/hud/viewmodel/MessageList';
interface TauntContext {
    game: any;
    messageList: Pick<MessageList, 'addSystemMessage'>;
    strings: {
        get(key: string, ...args: any[]): string;
    };
}
/** Plays the recordings of the original. Whoever does not have them reads who taunts whom. */
export class TauntPlayback {
    private static readonly COUNTRY_CODES = new Map([
        ['Americans', 'am'],
        ['French', 'fr'],
        ['Germans', 'ge'],
        ['British', 'br'],
        ['Russians', 'ru'],
        ['Confederation', 'cu'],
        ['Africans', 'li'],
        ['Arabs', 'ir'],
        ['Alliance', 'ko'],
    ]);
    constructor(private readonly audioSystem: {
        playWavFile(file: any, channel: ChannelType): unknown;
    }, private readonly taunts: {
        get(fileName: string): Promise<WavFile | undefined>;
    }, private readonly context: TauntContext) { }
    /** Never fails: a taunt is not worth a match. */
    async playTaunt(player: any, tauntNumber: number): Promise<void> {
        try {
            const countryCode = TauntPlayback.COUNTRY_CODES.get(player.country?.name);
            const tauntFile = countryCode && await this.taunts.get(`tau${countryCode}${pad(tauntNumber, '00')}.wav`);
            if (tauntFile) {
                this.audioSystem.playWavFile(tauntFile, ChannelType.Voice);
            }
            else {
                this.context.messageList.addSystemMessage(this.describe(player), player);
            }
        }
        catch (error) {
            console.error('[TauntPlayback]', error);
        }
    }
    private describe(player: any): string {
        const { game, strings } = this.context;
        const rivals = game.getCombatants().filter((other: any) => other !== player && !game.alliances.areAllied(other, player));
        return rivals.length === 1 ? strings.get('TS:TauntsPlayer', getPlayerTitle(player, strings), getPlayerTitle(rivals[0], strings)) : strings.get('TS:TauntsRivals', getPlayerTitle(player, strings));
    }
}
