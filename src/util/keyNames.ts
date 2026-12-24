interface Strings {
    get(key: string, ...args: any[]): string;
}
/** Keys whose names every language writes in its own way. */
const names = new Map<number, string>([
    [8, "TS:Key:Backspace"],
    [13, "TS:Key:Enter"],
    [19, "TS:Key:Pause"],
    [20, "TS:Key:CapsLock"],
    [32, "TS:Key:Space"],
    [33, "TS:Key:PageUp"],
    [34, "TS:Key:PageDown"],
    [35, "TS:Key:End"],
    [36, "TS:Key:Home"],
    [44, "TS:Key:PrintScreen"],
    [45, "TS:Key:Insert"],
    [46, "TS:Key:Delete"],
    [144, "TS:Key:NumLock"],
    [145, "TS:Key:ScrollLock"],
]);
/** Signs and names that are the same everywhere. */
const signs = new Map<number, string>([
    [9, "Tab"],
    [12, "Clear"],
    [27, "Esc"],
    [37, "←"],
    [38, "↑"],
    [39, "→"],
    [40, "↓"],
    [91, "Win/⌘"],
    [92, "Win/⌘"],
    ...Array.from({ length: 32 }, (_, i): [
        number,
        string
    ] => [111 + i + 1, `F${i + 1}`]),
    [186, ";"],
    [187, "="],
    [188, ","],
    [189, "-"],
    [190, "."],
    [191, "/"],
    [192, "`"],
    [219, "["],
    [220, "\\"],
    [221, "]"],
    [222, "'"],
]);
/** The keys of the number block, from 96 on. The one at 108 is on no keyboard of today. */
const NUM_BLOCK = 96, numSigns = "0123456789*+ -./";
export function getKeyName(keyCode: number, strings: Strings): string {
    const numSign = numSigns[keyCode - NUM_BLOCK]?.trim();
    if (numSign) {
        return strings.get("TS:Key:Num", numSign);
    }
    const name = names.get(keyCode);
    return name ? strings.get(name) : signs.get(keyCode) ?? String.fromCharCode(keyCode);
}
