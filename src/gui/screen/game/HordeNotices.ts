import { PixelRamps } from '@/engine/gfx/pixel/PixelRamps';
import { ChannelType } from '@/engine/sound/ChannelType';
import { EventType } from '@/game/event/EventType';
import { type HordeEvent, HordeNews } from '@/game/event/HordeEvent';
import { HordeSignal, type HordeSignalEvent } from '@/game/horde/hordeSignals';
import type { HordeTrait } from '@/game/horde/HordeTrait';
import { KIND_NAMES, type KindName } from '@/game/horde/kinds';
import { getReward } from '@/game/horde/waves';
import { describeSides, findHome } from '@/gui/screen/game/alarm/sides';
interface HordeNoticesContext {
    game: any;
    /** Nobody in a recording. */
    player?: any;
    strings: { get(key: string, ...args: any[]): string };
    messageList: { addTopicMessage(topic: string, text: string, color: string, durationSeconds: number): void; dropWaiting(topic: string): void };
    sound: { play(key: string, channel: ChannelType): unknown };
}
const TOPIC = 'horde';
/** Seconds for which a line stands there, and one that somebody wants to read to the end. */
const SHORT = 6, LONG = 9;
/** Tells about the waves of the dead: from where one comes, who is in it for the first time, when it is beaten. The row of the timers counts down to the next one. */
export class HordeNotices {
    private stop?: () => void;
    private hasInfected = false;
    private hasToldLast = false;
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
    private tell({ news, wave, kinds, places }: HordeEvent): void {
        const { game, player, strings, sound, messageList } = this.context, { opts: { waves }, secondsLeft, news: newKinds } = game.hordeTrait as HordeTrait;
        switch (news) {
            case HordeNews.Near: {
                const home = secondsLeft >= 1 && findHome(game, player);
                home && this.say(strings.get('TS:ZombieNear', wave, Math.round(secondsLeft), describeSides(strings, home, places)), LONG);
                break;
            }
            case HordeNews.Begun:
                sound.play('AirRaidSiren', ChannelType.Ui);
                messageList.dropWaiting(TOPIC);
                this.say(wave === waves ? strings.get('TS:ZombieBegunLast') : strings.get(kinds.includes('ZBOSS') ? 'TS:ZombieBegunBoss' : 'TS:ZombieBegun', wave), SHORT);
                // The worst one is the last of the kinds, and the first one to be told of.
                [...newKinds].sort((a, b) => KIND_NAMES.indexOf(b) - KIND_NAMES.indexOf(a))
                    .forEach((kind: KindName) => this.say(strings.get('TS:ZombieNewKind', strings.get(`Name:${kind}`), strings.get(`TS:ZombieHint:${kind}`)), LONG));
                break;
            case HordeNews.Beaten:
                messageList.dropWaiting(TOPIC);
                wave === waves || this.say(strings.get('TS:ZombieBeaten', wave, getReward(wave)), SHORT);
                break;
            case HordeNews.Few:
                // The marks on the radar come again, the words do not.
                this.hasToldLast || this.say(strings.get('TS:ZombieFew', places.length), LONG);
                this.hasToldLast = true;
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
    private say(text: string, seconds: number): void {
        const { messageList } = this.context;
        messageList.addTopicMessage(TOPIC, text, PixelRamps.olive[5], seconds);
    }
}
