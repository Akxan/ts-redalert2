import { binaryStringToUint8Array } from '../util/string';
import { Crc32 } from './Crc32';
/** Every archive is asked for every name, again and again. */
const hashes = new Map<string, number>();
export class MixEntry {
    public static readonly size: number = 12;
    public readonly hash: number;
    public readonly offset: number;
    public readonly length: number;
    constructor(hash: number, offset: number, length: number) {
        this.hash = hash;
        this.offset = offset;
        this.length = length;
    }
    public static hashFilename(filename: string): number {
        let hash = hashes.get(filename);
        if (hash === undefined) {
            hash = MixEntry.calculateHash(filename);
            hashes.set(filename, hash);
        }
        return hash;
    }
    private static calculateHash(filename: string): number {
        let processedName = filename.toUpperCase();
        const originalLength = processedName.length;
        const R = originalLength >> 2;
        if ((originalLength & 3) !== 0) {
            const appendCharCode = originalLength - (R << 2);
            processedName += String.fromCharCode(appendCharCode);
            let numPaddingChars = 3 - (originalLength & 3);
            const paddingCharSourceIndex = R << 2;
            const charToPadCode = processedName.charCodeAt(paddingCharSourceIndex < processedName.length ? paddingCharSourceIndex : 0);
            const charToPad = String.fromCharCode(charToPadCode);
            for (let i = 0; i < numPaddingChars; i++) {
                processedName += charToPad;
            }
        }
        const nameBytes = binaryStringToUint8Array(processedName);
        return Crc32.calculateCrc(nameBytes);
    }
}
