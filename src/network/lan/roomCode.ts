/** Letters and digits that nobody mixes up when he reads them out: no 0 and O, no 1, I and L. */
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ', DIGITS = '23456789';
export const CODE_LENGTH = 8;
/** The name of a room that one tells the others, always with letters and digits in it. */
export function createRoomCode(random: (count: number) => ArrayLike<number> = (count) => crypto.getRandomValues(new Uint32Array(count))): string {
    const all = LETTERS + DIGITS;
    for (;;) {
        const code = Array.from(random(CODE_LENGTH), (value) => all[value % all.length]).join('');
        if (/[A-Z]/.test(code) && /\d/.test(code)) {
            return code;
        }
    }
}
/** What somebody has typed, as far as it can be part of a code: small letters, blanks and lines are his way of writing it. */
export function cleanRoomCode(typed: string): string {
    return [...typed.normalize('NFKC').toUpperCase()].filter((sign) => LETTERS.includes(sign) || DIGITS.includes(sign)).join('').slice(0, CODE_LENGTH);
}
/** Two groups of four are easier to read. */
export function showRoomCode(code: string): string {
    return code.length === CODE_LENGTH ? `${code.slice(0, 4)} ${code.slice(4)}` : code;
}
