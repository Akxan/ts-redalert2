import { sway } from "./sway";
interface Speed {
    readonly value: number;
}
/** Buildings that are nothing but a flag on its pole. */
const FLAG = /^CA\w+FGL$/i;
/** @returns The speed at which the pictures of a building change: flags wave as the wind blows, everything else follows `speed`. */
export function getPace(name: string, speed: Speed): Speed {
    return !FLAG.test(name) ? speed : {
        get value() {
            return speed.value * sway.breeze;
        },
    };
}
