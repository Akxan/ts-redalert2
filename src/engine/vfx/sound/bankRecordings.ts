// Written by the sound packer, do not edit.
import type { Take } from "./recordings";
export const VERSION = "cd418a92";
export const SINGLES = {
    lapBank: [["bank/lapBank", 0.02, 2.2483, -26.1], ["bank/lapBank", 2.3583, 2.2882, -25.9], ["bank/lapBank", 4.7365, 2.2412, -25.4], ["bank/lapBank", 7.0677, 2.179, -25.5], ["bank/lapBank", 9.3367, 2.5112, -25.8], ["bank/lapBank", 11.9379, 2.2513, -25.9], ["bank/lapBank", 14.2792, 2.2447, -26.1], ["bank/lapBank", 16.6139, 2.3756, -25.8], ["bank/lapBank", 19.0796, 2.2947, -26.1]],
    lapSand: [["bank/lapSand", 0.02, 4.2505, -29.4], ["bank/lapSand", 4.3605, 4.4236, -29], ["bank/lapSand", 8.8741, 4.2829, -29.2], ["bank/lapSand", 13.2471, 3.8679, -29.4], ["bank/lapSand", 17.205, 3.851, -29.1], ["bank/lapSand", 21.146, 4.2157, -29.8]],
    lapWind: [["bank/lapWind", 0.02, 3.6246, -24.6], ["bank/lapWind", 3.7346, 3.5221, -24.8], ["bank/lapWind", 7.3467, 3.51, -24.8], ["bank/lapWind", 10.9467, 3.2456, -24.4], ["bank/lapWind", 14.2823, 3.3111, -24.7], ["bank/lapWind", 17.6834, 3.3573, -24.7], ["bank/lapWind", 21.1307, 3.5507, -24.9]],
    frogCall: [["bank/frogCall", 0.02, 1.5206, -28.2], ["bank/frogCall", 1.6306, 1.9776, -27.1], ["bank/frogCall", 3.6981, 1.7829, -28], ["bank/frogCall", 5.571, 0.835, -28], ["bank/frogCall", 6.496, 2.1303, -28.5], ["bank/frogCall", 8.7163, 2.1294, -28], ["bank/frogCall", 10.9357, 2.0498, -28.5], ["bank/frogCall", 13.0755, 2.1489, -28.1]],
} as const satisfies Record<string, readonly Take[]>;
