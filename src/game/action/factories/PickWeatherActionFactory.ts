import type { Game } from '@/game/Game';
import { PickWeatherAction } from '../PickWeatherAction';
export class PickWeatherActionFactory {
    constructor(private readonly game: Game) { }
    create(): PickWeatherAction {
        return new PickWeatherAction(this.game);
    }
}
