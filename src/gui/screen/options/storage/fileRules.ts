import { Engine } from '@/engine/Engine';
import { formatDecimal } from '@/language/formats';
/** Files of the game itself: they keep their place and name, and deleting one needs a second answer. */
const SYSTEM = [/^\/[^/]*\.mix$/i, /^\/[^/]*\.bag$/i, /^\/[^/]*\.idx$/i, /^\/[^/]*\.ini$/i, /^\/[^/]*\.csf$/i];
/** Only what the game looks for can be put in, and only where it looks for it. */
const WELCOME = [
    /^\/keyboard\.ini$/i, /^\/(language|multi|ra2)\.mix$/i, /^\/music\/[^/]+\.mp3$/i, /^\/replays\/.*$/i, /^\/taunts\/tau[^/]+\.wav$/i, /^\/mods\/[^/]+\/.*$/i, /^\/maps\/[^/]+\.(map|mpr|yrm)$/i,
];
/** The game asks for them in small letters. */
const SMALL = [/^\/keyboard\.ini$/i, /^\/[^/]+\.mix$/i, /^\/music\/.*$/i, /^\/taunts\/.*$/i];
const FOLDER_NAME = /^[a-z0-9-_]+$/i;
export const pathOf = (folder: readonly string[], name?: string): string => `/${[...folder, ...(name ? [name] : [])].join('/')}`;
export const isSystemFile = (path: string): boolean => SYSTEM.some((rule) => rule.test(path));
export const isWelcome = (path: string): boolean => WELCOME.some((rule) => rule.test(path));
/** The name a file gets in a folder. */
export const storedName = (folder: readonly string[], name: string): string => (SMALL.some((rule) => rule.test(pathOf(folder, name))) ? name.toLowerCase() : name);
/** New folders are made for mods only. */
export const canHaveFolder = (folder: readonly string[]): boolean => folder[folder.length - 1] === Engine.rfsSettings.modDir;
export const isFolderName = (name: string): boolean => FOLDER_NAME.test(name);
/** `12.6 MiB` */
export function writeSize(bytes: number): string {
    let size = bytes, unit = 0;
    for (; size >= 1000 && unit < 3; unit++) {
        size /= 1024;
    }
    return `${unit ? formatDecimal(size, 1) : size} ${['B', 'KiB', 'MiB', 'GiB'][unit]}`;
}
