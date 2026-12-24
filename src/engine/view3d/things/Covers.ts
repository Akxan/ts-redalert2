import type { WeatherCovers } from '@/engine/vfx/core/WeatherCover';
import { Cover, type Climate } from './Cover';
import type { Wear } from './look';
/** Share of the snow and dust that stays when something unfolds into another thing: what was inside is clean. */
const UNFOLDED = 0.45;
/** Also of what is not outside at the moment, and of what another view has shown before. */
const known = new WeakMap<object, Cover>(), years = new WeakMap<object, Wear>();
/**
 * Snow, water and dust on the things of the match that are outside right now. Whoever goes into a vehicle, a house or
 * through a chronosphere takes his own along and comes out with it, only that it has gone on melting and drying there.
 */
export class Covers extends Map<object, Cover> implements WeatherCovers {
    constructor(private readonly climate: Climate) {
        super();
    }
    /**
     * Lets the weather gather on a thing.
     * @param stood It has been outside for long, so it looks like everything around it
     * @param most Snow that it can carry
     */
    expose(thing: object, stood: boolean, most?: number): Cover {
        let cover = known.get(thing);
        if (cover) {
            cover.comeOut(this.climate);
        }
        else {
            known.set(thing, cover = new Cover(this.climate, stood, most));
        }
        this.set(thing, cover);
        return cover;
    }
    /** The thing is not to be seen any more. */
    forget(thing: object, cover: Cover): void {
        if (this.get(thing) === cover) {
            this.delete(thing);
        }
    }
    /** What lies on something, or lay on it when it was outside for the last time. */
    recall(thing: object): Cover | undefined {
        return known.get(thing);
    }
    /** Rust, soot and scars of a thing. */
    wearOf(thing: object): Wear | undefined {
        return years.get(thing);
    }
    /** Lets them go on in a new picture of a thing where the last one has left them. */
    resume(thing: object, wear: Wear): void {
        const before = years.get(thing);
        if (before) {
            wear.take(before);
        }
        years.set(thing, wear);
    }
    /** A vehicle has become a building, or the other way round. */
    pass(from: object, to: object): void {
        const cover = known.get(from), next = this.get(to), wear = years.get(from), following = years.get(to);
        if (cover && next) {
            next.take({ snow: cover.snow * UNFOLDED, ice: cover.ice * UNFOLDED, wet: cover.wet, dust: cover.dust * UNFOLDED });
        }
        if (wear && following) {
            following.take(wear);
        }
    }
}
