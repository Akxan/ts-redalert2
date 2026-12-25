/** How many times faster than in dry air a fire in the open comes to its end: rain drowns it, falling snow smothers it. */
export function getQuenching({ rain, snowfall }: { readonly rain: number; readonly snowfall: number }): number {
    return 1 + rain * 2.2 + snowfall * 1.5;
}
