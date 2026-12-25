export enum StorageKey {
    GameRes = "_r_gameRes",
    CheckedMixes = "_r_checkedMixes",
    ArrivedPacks = "_r_arrivedPacks",
    Options = "_r_opts_v3",
    Mixer = "_r_mixer_v3",
    MusicOpts = "_r_opts_music",
    LastGpuTier = "_r_last_gpu",
    LastSeenPatch = "_r_last_patch",
    LastMap = "_r_lastMap",
    LastMode = "_r_lastMode",
    LastSortMap = "_r_lastSortMap",
    LastPlayerCountry = "_r_lastCountry",
    LastPlayerColor = "_r_lastColor",
    LastPlayerStartPos = "_r_lastStartPos",
    LastPlayerTeam = "_r_lastTeam",
    LastQueueRanked = "_r_lastRanked",
    LastQueueType = "_r_lastQueueType",
    LastBots = "_r_lastBots",
    /** The bots of `LastBots` were chosen when there were three levels already. */
    BotLevels = "_r_botLevels",
    /** Those who helped against the dead the last time. */
    HordeBots = "_r_hordeBots",
    PreferredGameOpts = "_r_hostOpts",
    LastConnection = "_r_lastCon",
    PreferredServerRegion = "_r_region",
    TauntsEnabled = "_r_taunts",
    LanPlayerName = "_r_lanPlayerName",
    LanRecentPlays = "_r_lanRecentPlays",
    UploadedBots = "_r_uploadedBots",
    /** Read by public/language.js as well. */
    Language = "_r_language",
    /** The browser has shown the game before, so this machine can do it. */
    HadPicture = "_r_hadPicture",
    /** Special controls that the player has tried. */
    KnownControls = "_r_knownControls",
    /** The player has read that a fallen cliff can be blasted into a way. */
    KnowsBreach = "_r_knowsBreach",
    /** The first click also fills the screen. */
    StartFullScreen = "_r_startFullScreen",
    /** The button for all sounds in the menus. */
    Muted = "_r_muted"
}
export class LocalPrefs {
    protected storage: Storage;
    constructor(storage: Storage) {
        this.storage = storage;
    }
    getItem(key: StorageKey | string): string | undefined {
        try {
            return this.storage?.getItem(String(key)) ?? undefined;
        }
        catch (e) {
            console.warn(`Unable to read key ${key} from storage.`, e);
            return undefined;
        }
    }
    setItem(key: StorageKey | string, value: string): boolean {
        try {
            this.storage?.setItem(String(key), value);
            return true;
        }
        catch (e) {
            console.warn(`Unable to write key ${key} to storage.`, e);
            return false;
        }
    }
    removeItem(key: StorageKey | string): void {
        try {
            this.storage?.removeItem(String(key));
        }
        catch (e) {
            console.warn(`Unable to remove key ${key} from storage.`, e);
        }
    }
    listItems(): string[] {
        if (this.storage && typeof this.storage.length === 'number') {
            const keys: string[] = [];
            for (let i = 0; i < this.storage.length; i++) {
                const key = this.storage.key(i);
                if (key !== null) {
                    keys.push(key);
                }
            }
            return keys;
        }
        return [];
    }
    getBool(key: StorageKey | string, defaultValue: boolean = false): boolean {
        const value = this.getItem(key);
        if (value === undefined)
            return defaultValue;
        return value === "true" || value === "1";
    }
    getNumber(key: StorageKey | string, defaultValue: number = 0): number {
        const value = this.getItem(key);
        if (value === undefined)
            return defaultValue;
        const num = parseFloat(value);
        return isNaN(num) ? defaultValue : num;
    }
}
