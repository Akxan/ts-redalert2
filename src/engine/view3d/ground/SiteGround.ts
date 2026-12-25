import { Coords } from '@/game/Coords';
/** So many places the shader of the land knows at a time. What goes beyond the second number, the oldest first, closes so much faster: nothing may vanish at once. */
const MOST = 24;
const CROWDED = 14;
const HURRY = 16;
/** Seconds in which grass closes over the earth around a house, and cells from which on it takes that long. */
const HEALING = 80;
const LARGE = 4;
/** Cells of a building. */
export interface Plot {
    rx: number;
    ry: number;
    width: number;
    height: number;
}
/** Knows where somebody works on the ground. */
export interface Groundworks {
    /**
     * Tells about everything that goes up or comes down, and once about every building that is gone.
     * Floor and digging: 0 = not begun, 1 = from the middle to the outermost corner.
     */
    forEachPlot(visit: (plot: Plot, floor: number, dug: number, isGone: boolean) => void): void;
}
interface Place {
    plot: Plot;
    floor: number;
    dug: number;
    /** 1 as long as somebody works there, then it falls. */
    fresh: number;
    isOpen: boolean;
}
/**
 * What building sites do to the ground: the earth is dug up from the middle outwards, then the floor covers it, and around it
 * grass closes again. The last places go to the shader of the land as plain numbers: it reads as many textures as a graphics card allows.
 */
export class SiteGround {
    works?: Groundworks;
    readonly uniforms = {
        uSites: { value: 0 },
        uSitePlaces: { value: new Float32Array(MOST * 4) },
        uSiteWorks: { value: new Float32Array(MOST * 4) },
    };
    /** The oldest first. */
    private readonly places: Place[] = [];
    /** @param dt Seconds since the last frame */
    update(dt: number): void {
        const { places } = this;
        for (const place of places) {
            place.isOpen = false;
        }
        this.works?.forEachPlot(this.visit);
        const pace = dt / HEALING * LARGE;
        let surplus = places.length - CROWDED, kept = 0;
        for (const place of places) {
            if (!place.isOpen) {
                place.fresh -= pace / Math.min(LARGE, place.plot.width * place.plot.height) * (surplus-- > 0 ? HURRY : 1);
            }
            if (place.fresh > 0) {
                places[kept++] = place;
            }
        }
        places.length = kept;
        places.forEach(this.write);
        this.uniforms.uSites.value = places.length;
    }
    private readonly write = ({ plot: { rx, ry, width, height }, floor, dug, fresh, isOpen }: Place, index: number): void => {
        const { uSitePlaces: { value: at }, uSiteWorks: { value: work } } = this.uniforms, i = index * 4;
        at[i] = rx + 0.5;
        at[i + 1] = ry + 0.5;
        at[i + 2] = rx + width - 0.5;
        at[i + 3] = ry + height - 0.5;
        work[i] = floor;
        work[i + 1] = dug;
        work[i + 2] = isOpen ? 1 : 0;
        work[i + 3] = fresh;
    };
    private readonly visit = (plot: Plot, floor: number, dug: number, isGone: boolean): void => {
        const place = this.find(plot);
        if (place) {
            place.floor = floor;
            place.dug = dug;
            place.fresh = 1;
            place.isOpen = !isGone;
        }
    };
    private find(plot: Plot): Place | undefined {
        const { places } = this;
        let oldest: Place | undefined;
        for (const place of places) {
            if (place.plot === plot) {
                return place;
            }
            // Whoever has worked in the last frame may only be told about later in this one: such a place is as fresh as can be.
            if (place.fresh < (oldest?.fresh ?? 1)) {
                oldest = place;
            }
        }
        if (places.length < MOST) {
            places.push((oldest = { plot, floor: 0, dug: 0, fresh: 1, isOpen: true }));
        }
        else if (oldest) {
            oldest.plot = plot;
        }
        return oldest;
    }
}
/** GLSL: the same for a place of the land. Expects `builtAt`. */
export const SITE_GROUND = `
/** Building sites and what is left of them: the middles of the first and of the last cell. */
uniform int uSites;
uniform vec4 uSitePlaces[${MOST}];
/** How far the floor and the digging have come, whether somebody works there, and how fresh the earth is. */
uniform vec4 uSiteWorks[${MOST}];
/** x what is missing of the floors of buildings, y how freshly the earth was dug up. Both fall off over the cell around them. */
vec2 worksAt(vec2 p) {
    vec2 works = vec2(0.0), at = p / ${Coords.LEPTONS_PER_TILE}.0;
    for (int i = 0; i < uSites; i++) {
        vec4 place = uSitePlaces[i], work = uSiteWorks[i];
        vec2 near = clamp(at, place.xy, place.zw), beside = max(1.0 - abs(at - near), 0.0);
        float share = beside.x * beside.y;
        if (share > 0.0) {
            // It spreads from the middle.
            vec2 done = clamp(work.xy * (0.5 * length(place.zw - place.xy) + 1.01) - length(near - 0.5 * (place.xy + place.zw)), 0.0, 1.0);
            works = vec2(works.x + share * work.z * (1.0 - done.x), max(works.y, share * work.w * done.y));
        }
    }
    return works;
}
/** 1 where a building has a floor already. */
float standsAt(vec2 p) {
    return builtAt(p) - (uSites > 0 ? worksAt(p).x : 0.0);
}`;
