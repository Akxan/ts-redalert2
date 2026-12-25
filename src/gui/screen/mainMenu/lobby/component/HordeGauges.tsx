import React from 'react';
import type { ZombieOpts } from '@/game/horde/zombieOpts';
import { listLevels, listStarts, listWaves } from '@/gui/hordeChoices';
import { Lamp, Select, type Available } from '@/gui/shell/parts';
import type { LobbyFormModel } from './viewmodel/lobbyForm';
export interface HordeGaugesProps {
    form: LobbyFormModel;
    zombies: ZombieOpts;
    access: Available;
}
/** What can be set up for a match against the dead: how strong they are, how many waves, when the first one comes, and whether they infect. */
export const HordeGauges: React.FC<HordeGaugesProps> = ({ form: { strings, onChangeZombies }, zombies, access }) => {
    const { level, waves, start, infection } = zombies, set = <K extends keyof ZombieOpts>(key: K) => (value: ZombieOpts[K]) => onChangeZombies({ ...zombies, [key]: value });
    const gauge = (key: 'level' | 'waves' | 'start', label: string, hint: string, value: number, options: { value: number; text: string }[]): React.ReactElement => (<div className="lobby-weather">
          <span>{strings.get(label)}</span>
          <Select label={strings.get(label)} hint={strings.get(hint)} value={value} options={options} onChange={set(key)} {...access}/>
        </div>);
    return (<div className="lobby-gauges lobby-horde">
      {gauge('level', 'TS:ZombieLevel', 'TS:ZombieLevelHint', level, listLevels(strings))}
      {gauge('waves', 'TS:ZombieWaveCount', 'TS:ZombieWaveCountHint', waves, listWaves(strings, waves))}
      {gauge('start', 'TS:ZombieStart', 'TS:ZombieStartHint', start, listStarts(strings, start))}
      <Lamp label={strings.get('TS:ZombieInfection')} hint={strings.get('TS:ZombieInfectionHint')} on={infection} onChange={set('infection')} {...access}/>
    </div>);
};
