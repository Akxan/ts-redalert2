// Written by the sound packer, do not edit.
import type { Take } from "../vfx/sound/recordings";
export const VERSION = "bbf31072";
export const UI_SOUNDS = {
    hover: [["interface", 0.02, 0.1617, -32.5], ["interface", 0.2717, 0.1637, -32.5], ["interface", 0.5255, 0.1647, -32.5], ["interface", 0.7802, 0.1674, -32.5], ["interface", 1.0376, 0.1727, -32.5], ["interface", 1.3002, 0.161, -32.5]],
    press: [["interface", 1.5512, 0.2526, -21], ["interface", 1.8939, 0.2582, -21.6], ["interface", 2.2421, 0.2541, -21], ["interface", 2.5861, 0.2465, -21], ["interface", 2.9227, 0.239, -21]],
    switch: [["interface", 3.2516, 0.1986, -23.2], ["interface", 3.5402, 0.2083, -23.2], ["interface", 3.8386, 0.2069, -23.2], ["interface", 4.1355, 0.204, -23.2]],
    select: [["interface", 4.4295, 0.2283, -25.7], ["interface", 4.7477, 0.208, -25.7], ["interface", 5.0457, 0.1988, -25.7], ["interface", 5.3345, 0.2097, -25.7], ["interface", 5.6342, 0.2099, -25.7]],
    open: [["interface", 5.9341, 0.3203, -25], ["interface", 6.3444, 0.3554, -25], ["interface", 6.7897, 0.337, -25]],
    close: [["interface", 7.2167, 0.315, -25], ["interface", 7.6217, 0.3049, -25], ["interface", 8.0166, 0.3159, -25]],
    slideIn: [["interface", 8.4225, 0.6417, -23.7], ["interface", 9.1542, 0.6362, -23.7], ["interface", 9.8804, 0.6572, -24.2]],
    slideOut: [["interface", 10.6276, 0.6003, -24.9], ["interface", 11.3179, 0.5918, -25.3], ["interface", 11.9997, 0.6137, -25.3]],
    sweep: [["interface", 12.7033, 1.2188, -31.2], ["interface", 14.0121, 1.1779, -31.4], ["interface", 15.28, 1.1873, -31.3]],
    denied: [["interface", 16.5573, 0.3759, -22], ["interface", 17.0232, 0.3588, -22]],
} as const satisfies Record<string, readonly Take[]>;
