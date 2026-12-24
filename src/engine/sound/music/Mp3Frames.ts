/** Samples of one frame in each channel. */
export const FRAME = 1152;
/** Kilobits per second by the index in the head of a frame, MPEG 1 layer III. */
const BITRATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
const RATES = [44100, 48000, 32000, 0];
/** Every decoder is late by so many samples. */
const DECODER_DELAY = 529;
/** What encoders add in front unless they say something else. */
const USUAL_ENCODER_DELAY = 576;
/** Where the first frame notes what the encoder has added: "Xing" or "Info", and behind it the numbers. */
const TAG = 36;
const TAG_DELAY = 141;
/** Finds the frames of an MP3 file, so that any part of it can be decoded alone. */
export class Mp3Frames {
    readonly rate: number;
    /** Samples in front of the music when all frames are decoded. */
    readonly delay: number;
    /** Where each frame begins, and at last the end of the file. */
    private readonly offsets: number[] = [];
    constructor(private readonly bytes: Uint8Array<ArrayBuffer>) {
        let at = skipTag(bytes);
        let rate = 0;
        for (let head = readHead(bytes, at); head && at + head.size <= bytes.length; head = readHead(bytes, at)) {
            rate = head.rate;
            this.offsets.push(at);
            at += head.size;
        }
        if (!rate) {
            throw new Error("This is no MP3 file");
        }
        this.offsets.push(at);
        this.rate = rate;
        const first = this.offsets[0];
        const hasTag = ["Xing", "Info"].includes(String.fromCharCode(...bytes.subarray(first + TAG, first + TAG + 4)));
        const added = (bytes[first + TAG + TAG_DELAY] << 4) | (bytes[first + TAG + TAG_DELAY + 1] >> 4);
        this.delay = DECODER_DELAY + (hasTag && added ? added : USUAL_ENCODER_DELAY);
        if (hasTag) {
            // It only holds notes about the others.
            this.offsets.shift();
        }
    }
    get count(): number {
        return this.offsets.length - 1;
    }
    /** A copy of some frames, a file of its own. */
    slice(from: number, to: number): ArrayBuffer {
        return this.bytes.slice(this.offsets[from], this.offsets[Math.min(to, this.count)]).buffer;
    }
}
/** Notes about the title lie in front of the music, with their size in groups of seven bits. */
function skipTag(bytes: Uint8Array): number {
    const hasTag = String.fromCharCode(...bytes.subarray(0, 3)) === "ID3";
    return hasTag ? 10 + ((bytes[6] << 21) | (bytes[7] << 14) | (bytes[8] << 7) | bytes[9]) : 0;
}
function readHead(bytes: Uint8Array, at: number): { rate: number; size: number } | undefined {
    // Eleven bits that begin every frame, then the version and the layer.
    if (bytes[at] !== 0xff || (bytes[at + 1] & 0xfe) !== 0xfa) {
        return undefined;
    }
    const bitrate = BITRATES[bytes[at + 2] >> 4];
    const rate = RATES[(bytes[at + 2] >> 2) & 3];
    const padding = (bytes[at + 2] >> 1) & 1;
    return bitrate && rate ? { rate, size: Math.floor((144000 * bitrate) / rate) + padding } : undefined;
}
