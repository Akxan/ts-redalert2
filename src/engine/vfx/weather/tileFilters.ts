/** Works on one row or column: `length` values from `start` on, `step` apart. */
type Reducer = (values: Float32Array, start: number, step: number, length: number, result: Float32Array) => void;
/** Applies a filter to all rows and then to all columns. */
function filter(values: Float32Array, width: number, height: number, reduce: Reducer): Float32Array {
    const rows = new Float32Array(values.length);
    const result = new Float32Array(values.length);
    for (let y = 0; y < height; y++) {
        reduce(values, y * width, 1, width, rows);
    }
    for (let x = 0; x < width; x++) {
        reduce(rows, x, width, height, result);
    }
    return result;
}
/** Average over a square, places without a value (NaN) do not count. */
export function average(values: Float32Array, width: number, height: number, reach: number): Float32Array {
    return filter(values, width, height, (source, start, step, length, result) => {
        let sum = 0;
        let count = 0;
        const change = (at: number, sign: number) => {
            const value = at >= 0 && at < length ? source[start + at * step] : NaN;
            if (!Number.isNaN(value)) {
                sum += value * sign;
                count += sign;
            }
        };
        for (let at = 0; at < reach; at++) {
            change(at, 1);
        }
        for (let at = 0; at < length; at++) {
            change(at + reach, 1);
            change(at - reach - 1, -1);
            result[start + at * step] = count ? sum / count : 0;
        }
    });
}
/** Highest value within a square. */
export function raise(values: Float32Array, width: number, height: number, reach: number): Float32Array {
    return filter(values, width, height, (source, start, step, length, result) => {
        for (let at = 0; at < length; at++) {
            let highest = 0;
            for (let other = Math.max(0, at - reach); other <= Math.min(length - 1, at + reach); other++) {
                highest = Math.max(highest, source[start + other * step] || 0);
            }
            result[start + at * step] = highest;
        }
    });
}
