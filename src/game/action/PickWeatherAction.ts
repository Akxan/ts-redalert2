import type { Game } from '../Game';
import { isWeatherMode, WeatherMode } from '../weather/WeatherMode';
import { Action } from './Action';
import { ActionType } from './ActionType';
/** Somebody who plays alone chooses another weather during the match. With others in it the choice of the host stands. */
export class PickWeatherAction extends Action {
    mode = WeatherMode.Random;
    constructor(private readonly game: Game) {
        super(ActionType.PickWeather);
    }
    static decodePayload(data: Uint8Array): { mode: number } {
        return { mode: data[0] };
    }
    static encodePayload({ mode }: { mode: number }): Uint8Array {
        return Uint8Array.of(mode);
    }
    unserialize(data: Uint8Array): void {
        this.mode = PickWeatherAction.decodePayload(data).mode;
    }
    serialize(): Uint8Array {
        return PickWeatherAction.encodePayload(this);
    }
    print(): string {
        return `Pick weather ${WeatherMode[this.mode] ?? 'unknown'}`;
    }
    process(): void {
        const { weather, gameOpts, currentTick } = this.game;
        if (gameOpts.humanPlayers.length === 1 && isWeatherMode(this.mode)) {
            weather?.pick(this.mode, currentTick);
        }
    }
}
