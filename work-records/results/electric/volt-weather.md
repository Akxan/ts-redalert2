# volt-weather: one weather for the whole match

## For volt-rules, volt-show and the join (names that stand)
| What | Where | Meaning |
|---|---|---|
| `game.weather?: WeatherPlan` | `src/game/Game.ts` | undefined in old recordings and in matches whose options name no weather |
| `game.weather?.wetness ?? 0` | `src/game/weather/WeatherPlan.ts` | whole number 0 to 100, **100 x puddle level of the display / level of soaked ground**; 0 while the ground is frozen |
| `GameOpts.weather?: WeatherMode` | `src/game/gameopts/GameOpts.ts` | the wish of the host (Random, Off, Rain ...); missing = no plan, exactly as before |
| `game.weather.soak(60)` | same | makes the ground wet at once, for tests and pictures only |
| `game.weather.pick(mode, tick)` | same | only called by the recorded command `PickWeatherAction` |

First commit: branch `volt-weather` of this workspace (`git log`), take it with `git pull ../volt-weather volt-weather` or as a patch.
