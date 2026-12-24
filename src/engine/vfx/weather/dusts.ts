import { Surface } from "../core/GroundModel";
import type { Tone } from "./layers/WeatherLayer";
/** Dark, middle and light dust of each `Surface`. */
export const DUSTS: Record<Surface, readonly [Tone, Tone, Tone]> = {
    [Surface.Soil]: [[0.24, 0.16, 0.1], [0.42, 0.31, 0.21], [0.62, 0.49, 0.35]],
    [Surface.Grass]: [[0.23, 0.2, 0.12], [0.41, 0.37, 0.24], [0.6, 0.56, 0.4]],
    [Surface.Hard]: [[0.26, 0.25, 0.24], [0.44, 0.42, 0.39], [0.64, 0.61, 0.56]],
    [Surface.Rock]: [[0.25, 0.22, 0.19], [0.43, 0.38, 0.33], [0.63, 0.57, 0.5]],
    [Surface.Sand]: [[0.47, 0.35, 0.2], [0.69, 0.54, 0.34], [0.88, 0.74, 0.52]],
    [Surface.Snow]: [[0.52, 0.6, 0.69], [0.76, 0.83, 0.89], [0.97, 0.99, 1]],
    [Surface.Water]: [[0.29, 0.43, 0.54], [0.56, 0.71, 0.79], [0.9, 0.96, 0.98]],
};
/** Dust in the air of the 3D view, where the sun shines on it: paler than the ground it comes from. */
export function getAirborne(tone: Tone): Tone {
    const grey = tone[0] * 0.3 + tone[1] * 0.6 + tone[2] * 0.1;
    return [0, 1, 2].map((i) => Math.min(1, tone[i] * 0.62 + grey * 0.38 * PALE[i] + 0.1)) as unknown as Tone;
}
const PALE = [1.04, 1, 0.92];
