import { getRandomInt } from "../../util/math";
import type { MusicUse } from "./music/MusicPieces";
import type { OwnMusic } from "./music/OwnMusic";
export enum MusicType {
    Normal = 0,
    NormalShuffle = 1,
    Intro = "INTRO",
    Score = "SCORE",
    Loading = "LOADING",
    Credits = "CREDITS",
    Options = "RA2Options",
    Victory = "VICTORY",
    Defeat = "DEFEAT"
}
/** The original game has one piece for both ends of a match. */
const ORIGINAL_NAMES: Partial<Record<MusicType, string>> = { [MusicType.Victory]: "SCORE", [MusicType.Defeat]: "SCORE" };
/** Which of our own pieces are heard when there is no original one. */
const OWN_USES: Readonly<Record<MusicType, MusicUse>> = {
    [MusicType.Normal]: "battle",
    [MusicType.NormalShuffle]: "menu",
    [MusicType.Intro]: "menu",
    [MusicType.Options]: "menu",
    [MusicType.Loading]: "loading",
    [MusicType.Score]: "menu",
    [MusicType.Victory]: "victory",
    [MusicType.Defeat]: "defeat",
    [MusicType.Credits]: "credits",
};
/** One line in the list of the player. Without a label the name is a key of the texts of the game. */
export interface PlaylistItem {
    readonly name: string;
    readonly label?: string;
    /** How long it takes, if somebody knows. */
    readonly seconds?: number;
}
interface MusicSpec extends PlaylistItem {
    sound: string;
    repeat: boolean;
    normal: boolean;
}
interface MusicSpecs {
    getSpec(name: string): MusicSpec | undefined;
    getAll(): MusicSpec[];
}
interface AudioSystem {
    playMusicFile(file: any, repeat: boolean, onEnded?: () => void): Promise<boolean>;
    stopMusic(): void;
}
interface AudioFiles {
    get(filename: string): Promise<any>;
}
/** The original music of the player's own files. */
export interface OriginalMusic {
    audioSystem: AudioSystem;
    audioFiles: AudioFiles;
    musicSpecs: MusicSpecs;
}
/** Plays the original music, and our own where there is none. */
export class Music {
    private playlist: MusicSpec[] = [];
    private currentPlaylistIdx: number = -1;
    private shuffle: boolean;
    private repeat: boolean = false;
    private currentMusicType?: MusicType;
    private initialRepeatName?: string;
    /** Counts the wishes. A file that was loaded for an old one is not played any more. */
    private wish = 0;
    constructor(private originals: OriginalMusic | undefined, private own: OwnMusic) {
        // Our own battles come in random order unless the player wants it otherwise.
        this.shuffle = !originals;
    }
    unserializeOptions(data: string): void {
        const [shuffleStr, repeatStr, repeatName] = data.split(",");
        this.shuffle = Boolean(Number(shuffleStr));
        this.own.isShuffled = this.shuffle;
        this.setRepeatMode(Boolean(Number(repeatStr)));
        this.initialRepeatName = this.own.repeatedName = repeatName;
    }
    serializeOptions(): string {
        return [
            Number(this.shuffle),
            Number(this.repeat),
            this.repeat
                ? this.own.repeatedName ?? this.playlist[this.currentPlaylistIdx]?.name
                : undefined,
        ].join(",");
    }
    getShuffleMode(): boolean {
        return this.shuffle;
    }
    getRepeatMode(): boolean {
        return this.repeat;
    }
    getPlaylist(): PlaylistItem[] {
        return [...this.buildPlaylist(false), ...this.own.items];
    }
    /** Our own pieces are known then and stand in the list. */
    async untilListed(): Promise<void> {
        await this.own.prepare();
    }
    getCurrentPlaylistItem(): PlaylistItem | undefined {
        return this.own.currentItem ?? this.playlist[this.currentPlaylistIdx];
    }
    dispose(): void {
        this.stopPlaying();
    }
    /** Returns as soon as it is known what will be heard, nobody has to wait for the sound of it. */
    async play(type: MusicType): Promise<void> {
        if (this.currentMusicType === type) {
            return;
        }
        this.currentMusicType = type;
        const wish = ++this.wish;
        const isOriginal = await this.playOriginal(type);
        if (wish !== this.wish) {
            return;
        }
        if (isOriginal) {
            this.own.stop();
        }
        else {
            this.originals?.audioSystem.stopMusic();
            void this.own.playFor(OWN_USES[type]);
        }
    }
    private async playOriginal(type: MusicType): Promise<boolean> {
        const { originals } = this;
        if (!originals) {
            return false;
        }
        if (type !== MusicType.Normal && type !== MusicType.NormalShuffle) {
            const spec = originals.musicSpecs.getSpec(ORIGINAL_NAMES[type] ?? type);
            return !!spec && this.playSpec(spec);
        }
        this.playlist = this.buildPlaylist(this.shuffle || type === MusicType.NormalShuffle);
        return this.playFrom(Math.max(0, this.playlist.findIndex((spec) => spec.name === this.initialRepeatName)));
    }
    stopPlaying(): void {
        this.wish++;
        this.originals?.audioSystem.stopMusic();
        this.own.stop();
        this.currentMusicType = undefined;
    }
    setShuffleMode(shuffle: boolean): void {
        if (shuffle !== this.shuffle) {
            this.shuffle = shuffle;
            this.own.isShuffled = shuffle;
            const currentItem = this.currentPlaylistIdx !== -1
                ? this.playlist[this.currentPlaylistIdx]
                : undefined;
            this.playlist = this.buildPlaylist(this.shuffle);
            this.currentPlaylistIdx = currentItem
                ? this.playlist.findIndex((spec) => spec === currentItem)
                : -1;
        }
    }
    setRepeatMode(repeat: boolean): void {
        this.repeat = repeat;
        this.own.isRepeating = repeat;
    }
    private async playSpec(spec: MusicSpec, onEnded?: () => void): Promise<boolean> {
        const { wish } = this;
        const { audioFiles, audioSystem } = this.originals!;
        const file = await this.getMp3File(spec.sound, audioFiles);
        return !!file && wish === this.wish && audioSystem.playMusicFile(file, spec.repeat, onEnded);
    }
    private async getMp3File(name: string, audioFiles: AudioFiles): Promise<any> {
        const filename = name.toLowerCase() + ".mp3";
        try {
            const file = await audioFiles.get(filename);
            if (!file) {
                console.warn(`[Music] Audio file "${filename}" not found.`);
            }
            return file;
        }
        catch (error) {
            console.error(`[Music] Failed to fetch audio file "${filename}":`, error);
        }
    }
    private buildPlaylist(shuffle: boolean): MusicSpec[] {
        let playlist = this.originals?.musicSpecs.getAll().filter((spec) => spec.normal) ?? [];
        if (shuffle) {
            playlist = this.shufflePlaylist(playlist);
        }
        return playlist;
    }
    private shufflePlaylist(playlist: MusicSpec[]): MusicSpec[] {
        const shuffled: MusicSpec[] = [];
        const remaining = [...playlist];
        while (remaining.length) {
            shuffled.push(...remaining.splice(getRandomInt(0, remaining.length - 1), 1));
        }
        return shuffled;
    }
    /** Plays the list from one line on and passes over missing files. Returns whether there is something to hear. */
    private async playFrom(index: number): Promise<boolean> {
        const { playlist, wish } = this;
        for (let i = 0; i < playlist.length && wish === this.wish; i++) {
            this.currentPlaylistIdx = (index + i) % playlist.length;
            if (await this.playSpec(playlist[this.currentPlaylistIdx], () => this.playFrom(this.currentPlaylistIdx + (this.repeat ? 0 : 1)))) {
                return true;
            }
        }
        return false;
    }
    async selectPlaylistItem(item: PlaylistItem): Promise<void> {
        const own = this.own.items.find((candidate) => candidate === item);
        this.stopPlaying();
        if (own) {
            await this.own.playItem(own);
            return;
        }
        if (!this.playlist.length) {
            this.playlist = this.buildPlaylist(this.shuffle);
        }
        const index = this.playlist.findIndex((spec) => spec === item);
        if (index !== -1) {
            await this.playFrom(index);
        }
    }
}
