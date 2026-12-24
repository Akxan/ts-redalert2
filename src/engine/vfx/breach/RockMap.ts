import { ClampToEdgeWrapping, DataTexture, LinearFilter, RGBAFormat, UnsignedByteType, Vector2 } from 'three';
import { Loose } from '@/game/breach/GroundPlan';
/** Share of the way to a new value that is left after a second. */
const LAG = 0.02;
/** Seconds until a fresh break looks like old rock. */
const FRESH_SECONDS = 240;
/** Seconds between two steps on this way. Every change sends the whole texture to the graphics card. */
const FADE_STEP = 1;
const LOOSENESS: Record<Loose, number> = { [Loose.None]: 0, [Loose.Cleared]: 1 / 3, [Loose.Gravel]: 2 / 3, [Loose.Rubble]: 1 };
/** Values from 0 to 1 that go slowly to where they shall be. */
interface Spot {
    crack: number;
    crackTo: number;
    fresh: number;
    loose: number;
    looseTo: number;
}
/**
 * How the rock of every cell looks, for all shaders that draw it. One texel per cell:
 * red, how far the wall below the cell or the rock on it has cracked;
 * green, how fresh the ground of the cell has broken, 1 right after it and 0 for all old rock;
 * blue, what lies there: 0 the ground of the map, a third a cleared way, two thirds gravel, 1 coarse rubble.
 */
export class RockMap {
    readonly uniforms = {
        uRock: { value: null as DataTexture | null },
        /** One divided by the size of the map in cells. */
        uRockScale: { value: new Vector2(1, 1) },
    };
    private width = 0;
    private data = new Uint8Array(0);
    private readonly spots = new Map<number, Spot>();
    private fadeClock = 0;
    /** @param width Of the map, in cells */
    open(width: number, height: number): void {
        this.close();
        this.width = width;
        this.data = new Uint8Array(4 * width * height);
        const texture = new DataTexture(this.data, width, height, RGBAFormat, UnsignedByteType);
        texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
        texture.magFilter = texture.minFilter = LinearFilter;
        texture.needsUpdate = true;
        this.uniforms.uRock.value = texture;
        this.uniforms.uRockScale.value.set(1 / width, 1 / height);
    }
    close(): void {
        this.uniforms.uRock.value?.dispose();
        this.uniforms.uRock.value = null;
        this.spots.clear();
    }
    /** @param amount 0 for sound rock, 1 right before it falls */
    crack(rx: number, ry: number, amount: number): void {
        this.spotAt(rx, ry).crackTo = amount;
    }
    /** The rock beside one that has been hit gives way a little as well. */
    strain(rx: number, ry: number, amount: number): void {
        if (rx >= 0 && ry >= 0 && rx < this.width && (rx + ry * this.width) * 4 < this.data.length) {
            const spot = this.spotAt(rx, ry);
            spot.crackTo = Math.max(spot.crackTo, amount);
        }
    }
    /** The rock has just broken here, what shows now has never seen the sun. */
    breakOpen(rx: number, ry: number, loose: Loose): void {
        Object.assign(this.spotAt(rx, ry), { crack: 0, crackTo: 0, fresh: 1, looseTo: LOOSENESS[loose] });
    }
    update(dt: number): void {
        const { value: texture } = this.uniforms.uRock;
        if (!texture || !dt || !this.spots.size) {
            return;
        }
        this.fadeClock += dt;
        const share = 1 - Math.pow(LAG, dt), faded = this.fadeClock < FADE_STEP ? 0 : this.fadeClock / FRESH_SECONDS, { data } = this;
        this.fadeClock = faded ? 0 : this.fadeClock;
        for (const [index, spot] of this.spots) {
            spot.crack += (spot.crackTo - spot.crack) * share;
            spot.loose += (spot.looseTo - spot.loose) * share;
            spot.fresh = Math.max(0, spot.fresh - faded);
            const at = 4 * index, { crack, fresh, loose } = spot;
            const red = Math.round(crack * 255), green = Math.round(fresh * 255), blue = Math.round(loose * 255);
            if (data[at] !== red || data[at + 1] !== green || data[at + 2] !== blue) {
                data[at] = red;
                data[at + 1] = green;
                data[at + 2] = blue;
                texture.needsUpdate = true;
            }
            if (!fresh && Math.abs(spot.crackTo - crack) < 0.002 && Math.abs(spot.looseTo - loose) < 0.002) {
                this.spots.delete(index);
            }
        }
    }
    private spotAt(rx: number, ry: number): Spot {
        const index = rx + ry * this.width, at = 4 * index;
        let spot = this.spots.get(index);
        if (!spot) {
            const [crack = 0, fresh = 0, loose = 0] = [...this.data.subarray(at, at + 3)].map((value) => value / 255);
            spot = { crack, crackTo: crack, fresh, loose, looseTo: loose };
            this.spots.set(index, spot);
        }
        return spot;
    }
}
export const rockMap = new RockMap();
