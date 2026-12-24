import type { Place } from './world';
function format(value: number, positive: string, negative: string): string {
    const minutes = Math.floor(Math.abs(value) * 60 + 1e-6);
    return `${Math.floor(minutes / 60)}°${String(minutes % 60).padStart(2, '0')}′${value < 0 ? negative : positive}`;
}
/** Coordinates as on a sea chart: `66°36′N 26°36′E`. */
export function formatPlace({ lon, lat }: Place): string {
    return `${format(lat, 'N', 'S')} ${format(lon, 'E', 'W')}`;
}
