import type { Strings } from '@/data/Strings';
type Texts = Pick<Strings, 'get'>;
interface MapOptions {
    mapName: string;
    mapTitle?: string;
    mapOfficial?: boolean;
}
function isMemoryError(error: any): boolean {
    return /memory|allocation/i.test(typeof error === 'string' ? error : error?.message ?? '');
}
/** Why the map of a match or of a recording cannot be opened, and what helps. */
export function explainMapError(strings: Texts, error: any, { mapName, mapTitle }: MapOptions): string {
    if (isMemoryError(error)) {
        return strings.get('TS:GameInitOom');
    }
    // The server has answered, but it does not have the file.
    if (error?.name === 'FileNotFoundError' || error?.name === 'DownloadError' && error.statusCode) {
        return `${strings.get('TS:MapNotFound', mapTitle || mapName)}\n\n${strings.get('TS:MapNotFoundHelp')}`;
    }
    return strings.get(error?.name === 'DownloadError' ? 'TXT_DOWNLOAD_FAILED' : 'TXT_MAP_ERROR');
}
/** Why a match or a recording cannot begin although the map is there. */
export function explainStartError(strings: Texts, error: any, { mapOfficial }: MapOptions): string {
    return isMemoryError(error) ? strings.get('TS:GameInitOom') : strings.get('TS:GameInitError') + (mapOfficial ? '' : `\n\n${strings.get('TS:CustomMapCrash')}`);
}
/** Why a battle cannot go on. @param isPicture True if drawing has failed: the map has nothing to do with it */
export function explainCrash(strings: Texts, isPicture: boolean | undefined, { mapOfficial }: MapOptions): string {
    return strings.get('TS:GameCrashed') + (isPicture || mapOfficial ? '' : `\n\n${strings.get('TS:CustomMapCrash')}`);
}
/** The same message, and that the recording is kept. Nobody waits long for a slow disk: then nothing is said about it. */
export async function addKeptNote(strings: Texts, message: string, saving: Promise<boolean>, most = 1500): Promise<string> {
    const isKept = await Promise.race([saving.catch(() => false), new Promise<boolean>((resolve) => setTimeout(() => resolve(false), most))]);
    return isKept ? `${message}\n\n${strings.get('TS:CrashSaved')}` : message;
}
