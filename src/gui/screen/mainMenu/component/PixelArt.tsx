import React from "react";
/** Small picture made of letters, one per pixel. Letters without a colour stay transparent. */
export interface PixelPicture {
    readonly rows: readonly string[];
    readonly colors: Readonly<Record<string, string>>;
}
interface PixelArtProps {
    picture: PixelPicture;
    /** CSS pixels per art pixel. */
    scale?: number;
    className?: string;
}
/** SVG path over all pixels with the given letter. A run of pixels becomes one rectangle. */
export function pixelPath(rows: readonly string[], letter: string): string {
    let path = "";
    rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
            if (row[x] !== letter) {
                continue;
            }
            const start = x;
            while (row[x + 1] === letter) {
                x++;
            }
            path += `M${start} ${y}h${x - start + 1}v1H${start}z`;
        }
    });
    return path;
}
/** Draws the picture as vector squares, so it stays sharp at any size and can take its colours from the skin. */
export const PixelArt = React.memo<PixelArtProps>(({ picture, scale = 2, className }) => {
    const { rows, colors } = picture;
    const width = rows[0].length;
    return (<svg className={className} width={width * scale} height={rows.length * scale} viewBox={`0 0 ${width} ${rows.length}`} shapeRendering="crispEdges" aria-hidden="true">
      {Object.keys(colors).map(letter => (<path key={letter} d={pixelPath(rows, letter)} style={{ fill: colors[letter] }}/>))}
    </svg>);
});
