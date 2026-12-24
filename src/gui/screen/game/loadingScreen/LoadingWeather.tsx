import React, { useState } from "react";
import { getVisualQuality } from "@/performance/quality/QualityManager";
/** Art pixels. A layer repeats one tile and moves by exactly one tile each way, so its loop has no seam. */
const TILE = 192;
/** Rain and sparks move this many pixels down for one to the side. The style sheet has the same ratio. */
const SLANT = 3;
interface Grain {
    readonly count: number;
    /** Colours and sizes take turns. */
    readonly colors: readonly string[];
    readonly sizes?: readonly number[];
    /** Streaks lie along the flight path. */
    readonly length?: number;
}
const kinds = {
    rain: [
        { count: 38, colors: ["#b3c9d6"], length: 9 },
        { count: 74, colors: ["#5d7488"], length: 5 },
    ],
    snow: [
        { count: 40, colors: ["#ffffff", "#dbe8ee"], sizes: [2, 1, 1] },
        { count: 72, colors: ["#86a0b2", "#b3c9d6"] },
    ],
    embers: [
        { count: 26, colors: ["#ffb52b", "#f3790f", "#ffe777"], length: 2 },
        { count: 40, colors: ["#c9400a", "#7d1c06"] },
    ],
} satisfies Record<string, readonly Grain[]>;
export type WeatherTiles = {
    readonly kind: keyof typeof kinds;
    readonly layers: readonly string[];
};
/** Background picture of one layer. The grains are spread evenly, then shaken. */
export function weatherTile(grain: Grain, random: () => number): string {
    const { count, colors, sizes = [1], length = 1 } = grain;
    const paths = colors.map(() => "");
    for (let i = 0; i < count; i++) {
        const x = Math.floor((i * 0.618034 % 1 + random() * 0.12) * TILE);
        const y = Math.floor((i + random()) / count * TILE);
        const size = sizes[i % sizes.length];
        for (let step = 0; step < length; step++) {
            const left = (x + TILE - Math.floor(step / SLANT)) % (TILE - size + 1);
            const top = (y + step) % (TILE - size + 1);
            paths[i % colors.length] += `M${left} ${top}h${size}v${size}h-${size}z`;
        }
    }
    const shapes = paths.map((path, i) => `<path fill='${colors[i]}' d='${path}'/>`).join("");
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${TILE * 2}' height='${TILE * 2}' viewBox='0 0 ${TILE} ${TILE}' shape-rendering='crispEdges'>${shapes}</svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
function pickWeather(): WeatherTiles | undefined {
    const { uiMotion, weatherDensity } = getVisualQuality().profile.value;
    if (!uiMotion) {
        return undefined;
    }
    const names = Object.keys(kinds) as (keyof typeof kinds)[];
    const kind = names[Math.floor(Math.random() * names.length)];
    return { kind, layers: kinds[kind].slice(0, weatherDensity < 0.5 ? 1 : 2).map(grain => weatherTile(grain, Math.random)) };
}
/**
 * Rain, snow or sparks over the picture, another one each time. Only the compositor moves it, so it goes on
 * while the game blocks the main thread.
 */
export const LoadingWeather: React.FC = React.memo(() => {
    const [weather] = useState(pickWeather);
    return weather ? (<div className={`loading-weather ${weather.kind}`}>
      {weather.layers.map((tile, i) => (<i key={i} style={{ backgroundImage: tile }}/>))}
    </div>) : null;
});
