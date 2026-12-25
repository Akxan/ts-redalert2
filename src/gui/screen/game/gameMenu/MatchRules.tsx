import React from 'react';
import { Icon, Plate } from '@/gui/shell/parts';
import type { WeatherMode } from '@/game/weather/WeatherMode';
import { getMapTitle } from '@/gui/mapTitle';
import { describeWaves, HORDE_LEVELS } from '@/gui/hordeChoices';
import { WEATHER_CHOICES } from '@/gui/weatherChoices';
import type { DiploGame } from './diploRows';
import type { DiploNeeds } from './DiploScreen';
interface MatchRulesProps extends Pick<DiploNeeds, 'strings' | 'gameModes'> {
    gameOpts: DiploGame['gameOpts'];
    weather?: WeatherMode;
}
/** What was agreed before the match: the map, the kind of match and every rule. */
export const MatchRules: React.FC<MatchRulesProps> = ({ strings, gameModes, gameOpts, weather }) => {
    const { gameMode, shortGame, cratesAppear, superWeapons, destroyableBridges, multiEngineer, noDogEngiKills, burningTrees, breakableTerrain, conduction, zombies } = gameOpts;
    const mode = findMode(gameModes, gameMode), rules: [string, boolean][] = [
        zombies ? ['TS:ZombieInfection', zombies.infection] : ['GUI:ShortGame', shortGame],
        ['GUI:CratesAppear', cratesAppear],
        ['GUI:SuperWeaponsAllowed', superWeapons],
        ['GUI:DestroyableBridges', destroyableBridges],
        ['GUI:MultiEngineer', multiEngineer],
        ['GUI:NoDogEngiKills', noDogEngiKills],
        ['TS:BurningTrees', !!burningTrees],
        ['TS:BreakableTerrain', !!breakableTerrain],
        ['TS:Conduction', !!conduction],
    ];
    const sky = WEATHER_CHOICES.find(([mode]) => mode === weather)?.[1];
    return (<Plate className="shell-pad match-rules">
      <h2><span>{getMapTitle(gameOpts, strings)}</span>{mode && <small>{strings.get(mode)}</small>}</h2>
      <ul>
        {rules.map(([label, isOn]) => (<li key={label} className={isOn ? 'on' : undefined} aria-label={`${strings.get(label)}: ${strings.get(isOn ? 'TXT_ON' : 'TXT_OFF')}`}>
            <Icon name={isOn ? 'check' : 'close'}/>
            <span>{strings.get(label)}</span>
          </li>))}
        {zombies && <li className="sky"><span>{strings.get('TS:ZombieMode')}</span><b>{strings.get(HORDE_LEVELS[zombies.level])} · {describeWaves(strings, zombies.waves)}</b></li>}
        {sky && <li className="sky"><span>{strings.get('TS:GfxWeather')}</span><b>{strings.get(sky)}</b></li>}
      </ul>
    </Plate>);
};
/** A recording may come from a mod whose kinds of match are not here. */
function findMode(gameModes: DiploNeeds['gameModes'], id: unknown): string | undefined {
    try {
        return gameModes.getById(id).label;
    }
    catch {
        return undefined;
    }
}
