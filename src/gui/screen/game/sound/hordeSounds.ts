import { SoundKey } from '@/engine/sound/SoundKey';
import { HordeSignal, type HordeSignalEvent } from '@/game/horde/hordeSignals';
/**
 * Recordings of the original game for the abilities of the dead. The effects have sounds of their own for most of them
 * (`src/engine/vfx/sound/horde`), these are heard when those are missing.
 */
const SOUNDS: Partial<Record<HordeSignal, string | SoundKey>> = {
    [HordeSignal.Scent]: 'DogSelect',
    [HordeSignal.Spit]: 'SquidAttackNonShip',
    [HordeSignal.Burst]: 'Explosion05',
    [HordeSignal.Charge]: 'BearAttackCommand',
    [HordeSignal.Land]: SoundKey.ImpactLandSound,
    [HordeSignal.Roar]: 'BearSelect',
    [HordeSignal.Call]: SoundKey.DigSound,
};
/** @param worldSound Knows whether the effects have a sound of their own */
export const getHordeSound = ({ signal }: HordeSignalEvent, worldSound?: { hasOwnHordeSound?(signal: HordeSignal): boolean }): string | SoundKey | undefined =>
    worldSound?.hasOwnHordeSound?.(signal) ? undefined : SOUNDS[signal];
