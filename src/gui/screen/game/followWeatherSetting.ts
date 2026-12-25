import type { ActionFactory } from '@/game/action/ActionFactory';
import type { ActionQueue } from '@/game/action/ActionQueue';
import { ActionType } from '@/game/action/ActionType';
import type { WeatherMode } from '@/game/weather/WeatherMode';
import type { BoxedVar } from '@/util/BoxedVar';
/**
 * Who plays alone chooses the weather of the match on the option page, whenever he likes. It goes into the match as an order like
 * all others, so that a recording has it at the same tick.
 * @returns Ends it
 */
export function followWeatherSetting(setting: BoxedVar<WeatherMode>, actions: ActionFactory, queue: ActionQueue): () => void {
    const handleChange = (mode: WeatherMode) => {
        const action = actions.create(ActionType.PickWeather);
        action.mode = mode;
        queue.push(action);
    };
    setting.onChange.subscribe(handleChange);
    return () => setting.onChange.unsubscribe(handleChange);
}
