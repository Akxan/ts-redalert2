import { StorageKey } from '@/LocalPrefs';
import { BreachCause } from '@/game/breach/groundTypes';
import { EventType } from '@/game/event/EventType';
import type { TerrainBreachEvent } from '@/game/event/TerrainBreachEvent';
interface BreachLessonContext {
    game: any;
    player: any;
    strings: { get(key: string): string };
    messageList: { addUiFeedbackMessage(text: string): void };
    localPrefs: { getBool(key: string): boolean; setItem(key: string, value: string): unknown };
}
/** Once in a life, when the first cliff falls in front of the player: whoever goes on gets a way through. */
export class BreachLesson {
    private stop?: () => void;
    constructor(private readonly context: BreachLessonContext) {
        const { game, player, localPrefs } = context;
        if (game.breachTrait && player && !player.isObserver && !localPrefs.getBool(StorageKey.KnowsBreach)) {
            this.stop = game.events.subscribe(EventType.TerrainBreach, (event: TerrainBreachEvent) => this.watch(event));
        }
    }
    dispose(): void {
        this.stop?.();
        this.stop = undefined;
    }
    private watch({ cause, center }: TerrainBreachEvent): void {
        const { game, player, strings, messageList, localPrefs } = this.context;
        if (cause !== BreachCause.Collapse || !this.stop || game.mapShroudTrait.getPlayerShroud(player)?.isShrouded(center)) {
            return;
        }
        messageList.addUiFeedbackMessage(strings.get('TS:RockLesson'));
        localPrefs.setItem(StorageKey.KnowsBreach, 'true');
        this.dispose();
    }
}
