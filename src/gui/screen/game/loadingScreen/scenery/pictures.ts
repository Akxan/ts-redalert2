import { OBS_COUNTRY_NAME } from '@/game/gameopts/constants';
import type { Scene } from './Scene';
import type { SheetInfo } from './Stage';
import { america } from './scenes/america';
import { britain } from './scenes/britain';
import { cuba } from './scenes/cuba';
import { duel } from './scenes/duel';
import { france } from './scenes/france';
import { germany } from './scenes/germany';
import { iraq } from './scenes/iraq';
import { korea } from './scenes/korea';
import { libya } from './scenes/libya';
import { russia } from './scenes/russia';
import sheets from './sheets.json';
/** Folder of the finished pictures. scripts/loading makes them. */
const FOLDER = '/res/loading';
const scenes = { america, britain, cuba, duel, france, germany, iraq, korea, libya, russia } satisfies Record<string, Scene>;
export type PictureName = keyof typeof scenes;
export const pictureNames = Object.keys(scenes) as PictureName[];
export interface Picture {
    scene: Scene;
    info: SheetInfo;
}
const byCountry = new Map<string, PictureName>()
    .set('Americans', 'america')
    .set('Alliance', 'korea')
    .set('French', 'france')
    .set('Germans', 'germany')
    .set('British', 'britain')
    .set('Russians', 'russia')
    .set('Arabs', 'iraq')
    .set('Africans', 'libya')
    .set('Confederation', 'cuba')
    .set(OBS_COUNTRY_NAME, 'duel');
/** Every country has its own picture. Observers, replays and countries of a mod get the one for all. */
export function pictureOf(countryName: string): PictureName {
    return byCountry.get(countryName) ?? byCountry.get(OBS_COUNTRY_NAME)!;
}
export function getPicture(name: PictureName): Picture {
    return { scene: scenes[name], info: (sheets as unknown as Record<PictureName, SheetInfo>)[name] };
}
const files = new Map<PictureName, Promise<ArrayBuffer>>();
/** Loads the file of a picture once and keeps it: a quarter of a megabyte that has to be there at once later. */
export function loadPicture(name: PictureName): Promise<ArrayBuffer> {
    let file = files.get(name);
    if (!file) {
        file = fetch(`${FOLDER}/${getPicture(name).info.file}`).then((response) => {
            if (!response.ok) {
                throw new Error(`${name}: ${response.status}`);
            }
            return response.arrayBuffer();
        });
        files.set(name, file);
        // The next match tries again.
        file.catch(() => files.delete(name));
    }
    return file;
}
/** Milliseconds after the start of the menu during which its own pictures and sounds come first. */
const PATIENCE = 3000;
/** Fetches all pictures one after the other while nothing else is going on. */
export async function preloadPictures(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, PATIENCE));
    for (const name of pictureNames) {
        await new Promise<void>((resolve) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => resolve(), { timeout: PATIENCE }) : setTimeout(resolve, 200)));
        await loadPicture(name).catch(() => undefined);
    }
}
