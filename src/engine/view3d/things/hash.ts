/** The same number 0..1 for the same place on the map in every match and on every device. */
export function hash(x: number, y: number, kind = 0): number {
    let value = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(kind + 1, 1274126177);
    value = Math.imul(value ^ value >>> 13, 1103515245);
    return ((value ^ value >>> 16) >>> 0) / 4294967296;
}
