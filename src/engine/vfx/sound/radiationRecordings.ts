// Written by the sound packer, do not edit.
import type { Take } from "./recordings";
export const VERSION = "09d0feb3";
export const LOOPS = {
    geigerSlow: ["radiation/geigerSlow", 0.12, 24, -33],
    geigerFast: ["radiation/geigerFast", 0.12, 20.48, -25.9],
    geigerWild: ["radiation/geigerWild", 0.12, 16, -20.4],
    radiationHum: ["radiation/radiationHum", 0.12, 24, -15.9],
    radiationBrew: ["radiation/radiationBrew", 0.12, 22.4, -28.8],
} as const satisfies Record<string, Take>;
export const SINGLES = {
    acidFizz: [["radiation/acidFizz", 0.02, 1.1131, -26.1], ["radiation/acidFizz", 1.2231, 1.3895, -25.8], ["radiation/acidFizz", 2.7026, 1.163, -26.1], ["radiation/acidFizz", 3.9556, 1.389, -24.3], ["radiation/acidFizz", 5.4346, 1.2148, -23.4], ["radiation/acidFizz", 6.7394, 1.3157, -23]],
    acidErupt: [["radiation/acidErupt", 0.02, 2.6898, -9.2], ["radiation/acidErupt", 2.7998, 3.136, -9.6], ["radiation/acidErupt", 6.0258, 2.7364, -9.2], ["radiation/acidErupt", 8.8521, 3.1817, -9.3]],
} as const satisfies Record<string, readonly Take[]>;
