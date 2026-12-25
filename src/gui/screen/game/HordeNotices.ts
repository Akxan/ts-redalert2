import { ChannelType } from '@/engine/sound/ChannelType';
import { EventType } from '@/game/event/EventType';
import { type HordeEvent, HordeNews } from '@/game/event/HordeEvent';
import { GameSpeed } from '@/game/GameSpeed';
import { HordeSignal, type HordeSignalEvent } from '@/game/horde/hordeSignals';
import type { HordeTrait } from '@/game/horde/HordeTrait';
import type { KindName } from '@/game/horde/kinds';
import { getReward } from '@/game/horde/waves';
interface HordeNoticesContext {
    game: any;
    /** Nobody in a recording. */
    player?: any;
    strings: { get(key: string, ...args: any[]): string };
    messageList: { addSystemMessage(text: string, color: any, durationSeconds?: number): void };
    sound: { play(key: string, channel: ChannelType): unknown };
}
/** Lines that somebody wants to read to the end. */
const LONG = 12;
/** Tells about the waves of the dead: when one comes, who is in it for the first time, when it is beaten. */
export class HordeNotices {
    private stop?: () => void;
    private hasInfected = false;
    constructor(private readonly context: HordeNoticesContext) {
        const { game } = context;
        if (game.hordeTrait) {
            this.stop = game.events.subscribe((event: any) => {
                if (event.type === EventType.Horde) {
                    this.tell(event);
                }
                else if (event.type === EventType.HordeSignal && event.signal === HordeSignal.Infected) {
                    this.warn(event);
                }
            });
        }
    }
    dispose(): void {
        this.stop?.();
        this.stop = undefined;
    }
    private tell({ news, wave, kinds }: HordeEvent): void {
        const { game, strings, sound } = this.context, { opts: { waves }, phaseEnd } = game.hordeTrait as HordeTrait;
        switch (news) {
            case HordeNews.Coming:
                this.say(strings.get('TS:ZombieComing', wave, Math.max(1, Math.round((phaseEnd - game.currentTick) / GameSpeed.BASE_TICKS_PER_SECOND))));
                break;
            case HordeNews.Begun:
                sound.play('AirRaidSiren', ChannelType.Ui);
                this.say(wave === waves ? strings.get('TS:ZombieBegunLast') : strings.get(kinds.includes('ZBOSS') ? 'TS:ZombieBegunBoss' : 'TS:ZombieBegun', wave));
                game.hordeTrait.news.forEach((kind: KindName) => this.say(strings.get('TS:ZombieNewKind', strings.get(`Name:${kind}`), strings.get(`TS:ZombieHint:${kind}`)), LONG));
                break;
            case HordeNews.Beaten:
                wave === waves || this.say(strings.get('TS:ZombieBeaten', wave, getReward(wave)));
                break;
            case HordeNews.Over:
                this.say(strings.get('TS:ZombieOver'), LONG);
        }
    }
    /** Once in a match, the first time that the player can see it. */
    private warn({ tile }: HordeSignalEvent): void {
        const { game, player, strings } = this.context;
        if (!this.hasInfected && !(player && game.mapShroudTrait.getPlayerShroud(player)?.isShrouded(tile))) {
            this.hasInfected = true;
            this.say(strings.get('TS:ZombieFirstInfected'), LONG);
        }
    }
    private say(text: string, seconds?: number): void {
        this.context.messageList.addSystemMessage(text, this.context.game.hordeTrait.owner, seconds);
    }
}
