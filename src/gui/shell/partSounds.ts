import { ChannelType } from '@/engine/sound/ChannelType';
import type { Sound } from '@/engine/sound/Sound';
import { SoundKey } from '@/engine/sound/SoundKey';
import type { UiSoundName } from '@/engine/sound/UiSounds';
import type { PartSound } from './parts';
import { PART_SOUND, playPartSound } from './parts/sounds';
/** Sounds of the original, for each of which there is also one of our own. */
const KEYS: Partial<Record<PartSound, SoundKey>> = {
    press: SoundKey.GUIMainButtonSound,
    back: SoundKey.GUIMainButtonSound,
    tab: SoundKey.GUITabSound,
    choose: SoundKey.GenericClick,
    unfold: SoundKey.GUIComboOpenSound,
    fold: SoundKey.GUIComboCloseSound,
    open: SoundKey.GUIOpenSound,
    close: SoundKey.GUICloseSound,
    switch: SoundKey.GUICheckboxSound,
};
/** The original has none for these. */
const OWN: Partial<Record<PartSound, UiSoundName>> = { hover: 'hover', tick: 'hover', denied: 'denied' };
/** Keys that move the focus: what they reach is heard like something under the pointer. */
const MOVING_KEYS = /^(Tab|Arrow|Home$|End$|Page)/, MOVING_MS = 60;
type Player = Pick<Sound, 'play' | 'uiSounds'>;
export function playForPart(player: Player, sound: PartSound): void {
    const key = KEYS[sound], own = OWN[sound];
    if (key !== undefined) {
        player.play(key, ChannelType.Ui);
    }
    else if (own) {
        player.uiSounds?.play(own);
    }
}
/** What a click on an element sounds like, nothing if it is no part or sounds by itself. */
export function getClickSound(element: Pick<Element, 'closest'>): PartSound | undefined {
    const part = element.closest<HTMLElement>('[data-part-sound]'), sound = part?.dataset.partSound;
    return !part || sound === 'own' ? undefined : part.getAttribute('aria-disabled') === 'true' ? 'denied' : sound as PartSound;
}
/** The parts of the menus only say what has happened to them, wherever they stand. Here it is heard. */
export function listenToParts(document: Document, player: Player): () => void {
    const handlePart = (event: Event): void => playForPart(player, (event as CustomEvent<PartSound>).detail);
    const handleClick = ({ target }: Event): void => {
        const sound = target instanceof Element ? getClickSound(target) : undefined;
        if (sound) {
            playForPart(player, sound);
        }
    };
    let movedAt = -Infinity;
    const handleKey = ({ key }: KeyboardEvent): void => {
        if (MOVING_KEYS.test(key)) {
            movedAt = performance.now();
        }
    };
    // After a click or on a new page nobody has moved anything.
    const handleFocus = ({ target }: Event): void => {
        if (performance.now() - movedAt < MOVING_MS && target instanceof Element && target.closest('.shell, .th-over')) {
            playPartSound('hover');
        }
    };
    document.addEventListener(PART_SOUND, handlePart);
    document.addEventListener('click', handleClick);
    document.addEventListener('keydown', handleKey, true);
    document.addEventListener('focusin', handleFocus);
    return () => {
        document.removeEventListener(PART_SOUND, handlePart);
        document.removeEventListener('click', handleClick);
        document.removeEventListener('keydown', handleKey, true);
        document.removeEventListener('focusin', handleFocus);
    };
}
