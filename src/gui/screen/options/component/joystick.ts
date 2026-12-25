import type { OptionsNeeds } from '../OptionsNeeds';
/** The stick is no part of this program: the page around the game brings it along for telephones, and looks for this name. */
const KEY = 'ra2web.mobileJoystickLite.enabled';
export const isFingerPointer = (): boolean => !!window.matchMedia?.('(pointer: coarse)')?.matches;
/** On, unless somebody has switched it off, wherever one plays with the fingers. */
export function isJoystickOn(prefs: OptionsNeeds['prefs']): boolean {
    const kept = prefs.getItem(KEY);
    return kept === '1' || kept !== '0' && isFingerPointer();
}
export function setJoystick(prefs: OptionsNeeds['prefs'], isOn: boolean): void {
    prefs.setItem(KEY, isOn ? '1' : '0');
    document.documentElement.dataset.ra2JoystickLite = isOn ? '1' : '0';
    (window as { __ra2webVirtualJoystickLite?: { setEnabled?(isOn: boolean, isKept: boolean): void } }).__ra2webVirtualJoystickLite?.setEnabled?.(isOn, false);
}
