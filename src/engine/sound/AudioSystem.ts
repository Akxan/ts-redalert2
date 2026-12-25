import { ChannelType } from "./ChannelType";
import { BoxedVar } from "../../util/BoxedVar";
import { CompositeDisposable } from "../../util/disposable/CompositeDisposable";
import { InternalPlaybackHandle } from "./InternalPlaybackHandle";
import { AudioLoop } from "./AudioLoop";
import { AudioSequence } from "./AudioSequence";
import { AudioWaker } from "./AudioWaker";
/** Decoded sounds that are kept. The one that was not heard for the longest time goes first. */
const MAX_CACHED_BUFFERS = 150;
const SILENT_MP3 = "data:audio/mpeg;base64,/+MYxAAAAANIAUAAAASEEB/jwOFM/0MM/90b/+RhST//w4NFwOjf///PZu////9lns5GFDv//l9GlUIEEIAAAgIg8Ir/JGq3/+MYxDsLIj5QMYcoAP0dv9HIjUcH//yYSg+CIbkGP//8w0bLVjUP///3Z0x5QCAv/yLjwtGKTEFNRTMuOTeqqqqqqqqqqqqq/+MYxEkNmdJkUYc4AKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq";
interface Mixer {
    onVolumeChange: {
        subscribe(handler: (channel: ChannelType, mixer: Mixer) => void): void;
        unsubscribe(handler: (channel: ChannelType, mixer: Mixer) => void): void;
    };
    getVolume(channel: ChannelType): number;
    isMuted(channel: ChannelType): boolean;
}
/** What asks for silence for a while, apart from the player's own switch. */
export type SilenceReason = "hidden" | "catchUp" | "picture";
interface AudioFile {
    getData(): ArrayBuffer;
    asFile(): File;
}
/** Seconds in which the music comes up when the audio wakes. */
const MUSIC_FADE_IN = 1.5;
/** Seconds after which a channel has gone two thirds of the way to a new volume. A jump ticks. */
const VOLUME_GLIDE = 0.015;
interface MusicState {
    source: MediaElementAudioSourceNode;
    gain: GainNode;
    playing: boolean;
    onEnd?: () => void;
}
/** What there is to hold where nothing can be heard. Nobody who wants to be heard has to ask whether there is a loudspeaker. */
function createSilentHandle(isLoop = false): InternalPlaybackHandle {
    const handle = new InternalPlaybackHandle(isLoop);
    handle.stop();
    return handle;
}
export class AudioSystem {
    /** Whether sound can be heard. A browser allows that only after the first click, touch or key. */
    readonly isAwake = new BoxedVar(false);
    private mixer: Mixer;
    private audioContext?: AudioContext;
    private channels = new Map<ChannelType, GainNode>();
    private audioBufferCache = new Map<AudioFile, AudioBuffer>();
    private disposables = new CompositeDisposable();
    /** The last one that is no loop. It belongs to its moment, while loops go on until somebody stops them. */
    private lastSound?: { stop(): void };
    private musicState?: MusicState;
    private musicUrl?: string;
    private readonly silences = new Set<SilenceReason>();
    constructor(mixer: Mixer) {
        this.mixer = mixer;
    }
    private handleVolumeChange = (channel: ChannelType, mixer: Mixer): void => {
        this.getChannel(channel).gain.setTargetAtTime(this.getGain(channel, mixer), this.audioContext!.currentTime, VOLUME_GLIDE);
    };
    private getGain(channel: ChannelType, mixer: Mixer): number {
        const isSilenced = channel === ChannelType.Master && this.silences.size > 0;
        return isSilenced || mixer.isMuted(channel) ? 0 : mixer.getVolume(channel);
    }
    isInitialized(): boolean {
        return !!this.audioContext;
    }
    isSuspended(): boolean {
        return this.audioContext?.state !== "running";
    }
    initialize(): void {
        if (this.isInitialized())
            return;
        try {
            this.audioContext = new AudioContext();
        }
        catch (error) {
            // Without a device for sound the game goes on in silence.
            console.warn("There is no sound on this device", error);
            return;
        }
        this.mixer.onVolumeChange.subscribe(this.handleVolumeChange);
        this.disposables.add(() => this.mixer.onVolumeChange.unsubscribe(this.handleVolumeChange));
        this.createChannels(this.audioContext, this.mixer);
        this.disposables.add(new AudioWaker(this.audioContext, this.isAwake, this.unlock));
    }
    dispose(): void {
        this.disposables.dispose();
        if (this.audioContext) {
            const ctx = this.audioContext;
            if (ctx.state !== 'closed') {
                try {
                    void ctx.close().catch(() => { });
                }
                catch {
                }
            }
            this.lastSound = undefined;
            this.audioContext = undefined;
        }
    }
    private createChannels(audioContext: AudioContext, mixer: Mixer): void {
        const channelTypes = Object.keys(ChannelType)
            .map(Number)
            .filter((num) => !Number.isNaN(num));
        channelTypes.forEach((channelType) => {
            const gainNode = audioContext.createGain();
            gainNode.gain.value = this.getGain(channelType, mixer);
            this.channels.set(channelType, gainNode);
        });
        const masterChannel = this.getChannel(ChannelType.Master);
        channelTypes.forEach((channelType) => {
            const channel = this.getChannel(channelType);
            if (channelType === ChannelType.Master) {
                channel.connect(audioContext.destination);
            }
            else if (channelType === ChannelType.Effect) {
                const compressor = audioContext.createDynamicsCompressor();
                channel.connect(compressor).connect(masterChannel);
            }
            else {
                channel.connect(masterChannel);
            }
        });
    }
    private getChannel(channelType: ChannelType): GainNode {
        if (!this.channels.has(channelType)) {
            throw new Error(`Sound channel "${channelType}" doesn't exist`);
        }
        return this.channels.get(channelType)!;
    }
    /** Silence for a while. The player's own switch is the one of the mixer, nobody else may turn it back. */
    setMuted(muted: boolean, reason: SilenceReason): void {
        if (muted) {
            this.silences.add(reason);
        }
        else {
            this.silences.delete(reason);
        }
        if (this.audioContext) {
            this.handleVolumeChange(ChannelType.Master, this.mixer);
        }
    }
    /** Where sounds that are mixed elsewhere enter a channel. Undefined while there is no audio. */
    getInput(channelType: ChannelType): AudioNode | undefined {
        return this.audioContext && this.channels.get(channelType);
    }
    /** @param tone Hertz above which the air has swallowed it on its way */
    playWavFile(file: AudioFile, channel: ChannelType, volume: number = 1, pan: number = 0, delayMs: number = 0, rate: number = 1, loop: boolean = false, tone?: number): InternalPlaybackHandle {
        if (!this.isInitialized()) {
            return createSilentHandle(loop);
        }
        const startTime = this.audioContext!.currentTime + delayMs / 1000;
        this.removeSuspendedSounds();
        const handle = this.playWavFileAtTime(file, channel, startTime, volume, pan, rate, loop, tone);
        if (!loop) {
            this.lastSound = handle;
        }
        return handle;
    }
    /** Sounds are not made up for when the audio wakes. */
    private removeSuspendedSounds(): void {
        if (this.isSuspended()) {
            this.lastSound?.stop();
            // The browser may stop the audio at any time, e.g. for a phone call or another output.
            void this.audioContext!.resume().catch(() => { });
        }
    }
    playWavLoop(files: AudioFile[], channel: ChannelType, volume: number = 1, pan: number = 0, delayMs?: {
        min: number;
        max: number;
    }, rate: number = 1, attack: boolean = false, decay: boolean = false, loops: number = Number.POSITIVE_INFINITY): AudioLoop | InternalPlaybackHandle {
        if (!this.isInitialized()) {
            return createSilentHandle(true);
        }
        const audioContext = this.audioContext!;
        this.removeSuspendedSounds();
        const audioLoop = new AudioLoop(audioContext, volume, pan, rate, delayMs, attack, decay, loops, (buffer, startTime, vol, p, r) => {
            const handle = new InternalPlaybackHandle();
            return {
                handle,
                source: this.playAudioBuffer(handle, buffer, channel, vol, p, startTime, r, false),
            };
        });
        Promise.all(files.map((file) => this.decodeFile(file, audioContext)))
            .then((buffers) => {
            audioLoop.setBuffers(buffers);
        })
            .catch((error) => {
            console.error(error);
            audioLoop.stop();
        });
        audioLoop.start(audioContext.currentTime);
        return audioLoop;
    }
    playWavSequence(files: AudioFile[], channel: ChannelType, volume: number = 1, pan: number = 0, delayMs: number = 0, rate: number = 1): AudioSequence | InternalPlaybackHandle {
        if (!this.isInitialized()) {
            return createSilentHandle();
        }
        const audioContext = this.audioContext!;
        this.removeSuspendedSounds();
        const audioSequence = new AudioSequence(audioContext, volume, pan, rate, delayMs, (buffer, startTime, vol, p, r) => {
            const handle = new InternalPlaybackHandle();
            return {
                handle,
                source: this.playAudioBuffer(handle, buffer, channel, vol, p, startTime, r, false),
            };
        });
        Promise.all(files.map((file) => this.decodeFile(file, audioContext)))
            .then((buffers) => {
            audioSequence.setBuffers(buffers);
        })
            .catch((error) => {
            console.error(error);
            audioSequence.stop();
        });
        audioSequence.start(audioContext.currentTime);
        this.lastSound = audioSequence;
        return audioSequence;
    }
    private async decodeFile(file: AudioFile, audioContext: AudioContext): Promise<AudioBuffer> {
        let buffer = this.getCachedBuffer(file);
        if (!buffer) {
            const arrayBuffer = new Uint8Array(file.getData()).buffer;
            buffer = await audioContext.decodeAudioData(arrayBuffer);
            this.cacheBuffer(file, buffer);
        }
        return buffer;
    }
    private getCachedBuffer(file: AudioFile): AudioBuffer | undefined {
        const buffer = this.audioBufferCache.get(file);
        if (buffer) {
            // To the end of the line, the map keeps the order of insertion.
            this.audioBufferCache.delete(file);
            this.audioBufferCache.set(file, buffer);
        }
        return buffer;
    }
    private cacheBuffer(file: AudioFile, buffer: AudioBuffer): void {
        if (this.audioBufferCache.size >= MAX_CACHED_BUFFERS) {
            this.audioBufferCache.delete(this.audioBufferCache.keys().next().value!);
        }
        this.audioBufferCache.set(file, buffer);
    }
    private playWavFileAtTime(file: AudioFile, channel: ChannelType, startTime: number, volume: number = 1, pan: number = 0, rate: number = 1, loop: boolean = false, tone?: number): InternalPlaybackHandle {
        const audioContext = this.audioContext!;
        const handle = new InternalPlaybackHandle(loop);
        const cachedBuffer = this.getCachedBuffer(file);
        if (cachedBuffer) {
            this.playAudioBuffer(handle, cachedBuffer, channel, volume, pan, startTime, rate, loop, tone);
        }
        else {
            let arrayBuffer: ArrayBuffer;
            try {
                const data = file.getData();
                arrayBuffer = new Uint8Array(data).buffer;
            }
            catch (error) {
                console.error("Failed to decode wav file", error);
                handle.stop();
                return handle;
            }
            (async () => {
                const buffer = await audioContext.decodeAudioData(arrayBuffer);
                this.cacheBuffer(file, buffer);
                // Whoever leaves a page takes its sound along.
                if (!handle.stopRequested && this.audioContext === audioContext) {
                    this.playAudioBuffer(handle, buffer, channel, volume, pan, startTime, rate, loop, tone);
                }
            })().catch((error) => {
                console.error(error);
                handle.stop();
            });
        }
        return handle;
    }
    private playAudioBuffer(handle: InternalPlaybackHandle, buffer: AudioBuffer, channel: ChannelType, volume: number, pan: number, startTime: number, rate: number, loop: boolean, tone?: number): AudioBufferSourceNode {
        const audioContext = this.audioContext!;
        const gainNode = audioContext.createGain();
        gainNode.gain.value = volume;
        const panNode = audioContext.createStereoPanner();
        panNode.pan.value = pan;
        const sourceNode = audioContext.createBufferSource();
        sourceNode.buffer = buffer;
        sourceNode.playbackRate.value = rate;
        sourceNode.loop = loop;
        const output: AudioNode = tone ? sourceNode.connect(new BiquadFilterNode(audioContext, { frequency: tone, Q: 0 })) : sourceNode;
        output.connect(panNode).connect(gainNode).connect(this.getChannel(channel));
        handle.setNodes(sourceNode, gainNode, panNode);
        sourceNode.addEventListener("ended", () => {
            (handle as any).playing = false;
        });
        sourceNode.start(startTime);
        return sourceNode;
    }
    private unlock = (): void => {
        this.lastSound?.stop();
        this.unlockMusic();
    };
    /** Some browsers only let an element play on its own that has played within a gesture before. */
    private unlockMusic(): void {
        const { source: { mediaElement }, gain } = this.musicState ?? this.initMusicNode();
        const { currentTime } = this.audioContext!;
        gain.gain.setValueAtTime(0, currentTime);
        gain.gain.linearRampToValueAtTime(1, currentTime + MUSIC_FADE_IN);
        mediaElement.play().then(() => this.musicState!.playing || mediaElement.pause()).catch(() => { });
    }
    async playMusicFile(file: AudioFile, repeat: boolean, onEnded?: () => void): Promise<void> {
        if (!this.isInitialized()) {
            throw new Error("Can't play audio file because audio system is not initialized");
        }
        this.removeSuspendedSounds();
        this.stopMusic();
        this.releaseMusic();
        const musicState = this.musicState ?? this.initMusicNode();
        const audioElement = musicState.source.mediaElement;
        audioElement.loop = repeat;
        audioElement.src = this.musicUrl = URL.createObjectURL(file.asFile());
        if (onEnded) {
            musicState.onEnd = onEnded;
            audioElement.addEventListener("ended", musicState.onEnd, { once: true });
        }
        await this.playOrResumeMusic();
    }
    private initMusicNode(): MusicState {
        const audioContext = this.audioContext!;
        const gainNode = audioContext.createGain();
        gainNode.gain.value = 1;
        const panNode = audioContext.createStereoPanner();
        panNode.pan.value = 0;
        const audioElement = document.createElement("audio");
        audioElement.src = SILENT_MP3;
        audioElement.loop = true;
        const sourceNode = audioContext.createMediaElementSource(audioElement);
        this.musicState = { source: sourceNode, gain: gainNode, playing: false };
        sourceNode.addEventListener("ended", () => {
            this.musicState!.playing = false;
        });
        sourceNode
            .connect(panNode)
            .connect(gainNode)
            .connect(this.getChannel(ChannelType.Music));
        return this.musicState;
    }
    private async playOrResumeMusic(): Promise<void> {
        if (this.musicState && !this.musicState.playing) {
            this.musicState.playing = true;
            if (this.isSuspended()) {
                // It starts when the audio wakes.
                return;
            }
            try {
                await this.musicState.source.mediaElement.play()?.catch((error) => console.error(error));
            }
            catch (error) {
                console.error(error);
                this.musicState.playing = false;
            }
        }
    }
    stopMusic(): void {
        if (this.musicState?.playing) {
            try {
                if (this.musicState.onEnd) {
                    this.musicState.source.mediaElement.removeEventListener("ended", this.musicState.onEnd);
                }
                this.musicState.source.mediaElement.pause();
                this.musicState.source.mediaElement.src = SILENT_MP3;
                this.musicState.playing = false;
                this.musicState.onEnd = undefined;
                this.releaseMusic();
            }
            catch (error) {
                console.error(error);
            }
        }
    }
    /** The element drops its event for a pause when it gets another file: nothing that listens would ever let go of the file. */
    private releaseMusic(): void {
        if (this.musicUrl) {
            URL.revokeObjectURL(this.musicUrl);
            this.musicUrl = undefined;
        }
    }
}
