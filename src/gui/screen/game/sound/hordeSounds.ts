import { SoundKey } from '@/engine/sound/SoundKey';
import { HordeSignal, type HordeSignalEvent } from '@/game/horde/hordeSignals';
/** What one hears of the abilities of the dead, for now all of it recordings of the original game. */
const SOUNDS: Partial<Record<HordeSignal, string | SoundKey>> = {
    [HordeSignal.Scent]: 'DogSelect',
    [HordeSignal.Spit]: 'SquidAttackNonShip',
    [HordeSignal.Burst]: 'Explosion05',
    [HordeSignal.Charge]: 'BearAttackCommand',
    [HordeSignal.Land]: SoundKey.ImpactLandSound,
    [HordeSignal.Roar]: 'BearSelect',
    [HordeSignal.Call]: SoundKey.DigSound,
};
export const getHordeSound = ({ signal }: HordeSignalEvent): string | SoundKey | undefined => SOUNDS[signal];
