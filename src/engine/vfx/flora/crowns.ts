import { MASTER_COLORS, RAMP_START } from "@/engine/view3d/model/MasterPalette";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import { MaterialKind, POSITION_STEP } from "@/engine/view3d/model/ModelPack";
import { Foliage, natureOf } from "@/engine/view3d/plants/plantNature";
import { hash } from "@/engine/view3d/things/hash";
import { readPicture } from "../hits/people/modelColors";
import { LeafShape } from "./leafKinds";
/** Places in the leaves of a model where one may come off. */
export interface Crown {
    readonly count: number;
    /** x, y, z of each place in world units, for a model with the scale 1. */
    readonly places: Float32Array;
    /** 0xRRGGBB of each place. */
    readonly colors: Uint32Array;
    /** `LeafShape` of each place. */
    readonly shapes: Uint8Array;
    /** From the trunk to the edge of the crown, in world units. */
    readonly radius: number;
    /** Leaves, needles or petals? If not, then these are places in its boughs. */
    readonly isLeafy: boolean;
}
const PLACES = 64;
/** A kind has this many bits, the ones above it say something else. */
const KIND = 7;
/** Twigs come from the upper part of the wood. */
const BOUGHS_FROM = 0.4;
const BARK = 0x5b4a38;
const GREEN = 0x4f6f2c;
/** Below this index of the palette nothing is a colour of its own. */
const FIRST_COLOR = 32;
/** Triangles that are looked at for each place. */
const TRIES = 4;
const known = new WeakMap<LoadedModel, Crown | null>();
/** Pink, cream or white. */
const isBlossom = (color: number) => (color >= RAMP_START.blossom && color < RAMP_START.snow + 8) || (color >= RAMP_START.cream && color < RAMP_START.gun);
const brightnessOf = (color: number) => (color < FIRST_COLOR ? 0 : (MASTER_COLORS[color] >> 16) + ((MASTER_COLORS[color] >> 8) & 255));
/** Undefined for everything that loses nothing. It looks at the model only once. */
export function crownOf(model: LoadedModel): Crown | undefined {
    let crown = known.get(model);
    if (crown === undefined) {
        const nature = natureOf(model);
        crown = nature ? survey(model, nature.foliage) : null;
        known.set(model, crown);
    }
    return crown ?? undefined;
}
function survey(model: LoadedModel, foliage: Foliage): Crown | null {
    const { def, source: { index, attributes: { position, aPart, aTexel } } } = model;
    const [start, count] = def.range;
    const isLeafy = foliage !== Foliage.None, triangles: number[] = [], lowest = def.bounds[4] * BOUGHS_FROM;
    for (let at = start; at < start + count; at += 3) {
        const corner = index.getX(at), kind = aPart.getY(corner) & KIND;
        if (isLeafy ? kind === MaterialKind.None && aPart.getZ(corner) > 0 : kind === MaterialKind.Wood && position.getY(corner) * POSITION_STEP > lowest) {
            triangles.push(at);
        }
    }
    if (!triangles.length) {
        return null;
    }
    const places = new Float32Array(PLACES * 3), colors = new Uint32Array(PLACES), shapes = new Uint8Array(PLACES), picture = readPicture(model.source);
    let radius = 0;
    for (let i = 0; i < PLACES; i++) {
        // Many leaves share a triangle, with holes between them, and the dark tones are the shade within the crown: what falls is out of it.
        let best = 0;
        for (let tries = 0; tries < TRIES; tries++) {
            const at = triangles[Math.floor(hash(i, tries, triangles.length) * triangles.length)];
            let x = 0, y = 0, z = 0, u = 0, v = 0;
            for (let k = 0; k < 3; k++) {
                const corner = index.getX(at + k);
                x += position.getX(corner) * POSITION_STEP / 3;
                y += position.getY(corner) * POSITION_STEP / 3;
                z += position.getZ(corner) * POSITION_STEP / 3;
                u += aTexel.getX(corner) / 3;
                v += aTexel.getY(corner) / 3;
            }
            const color = picture.at(u, v);
            if (tries === 0 || (color >= FIRST_COLOR && brightnessOf(color) > brightnessOf(best))) {
                best = color;
                places.set([x, y, z], i * 3);
            }
        }
        radius = Math.max(radius, Math.hypot(places[i * 3], places[i * 3 + 2]));
        colors[i] = !isLeafy ? BARK : best < FIRST_COLOR ? GREEN : MASTER_COLORS[best];
        shapes[i] = !isLeafy ? LeafShape.Twig : foliage === Foliage.Needles ? LeafShape.Needles : foliage === Foliage.Fronds ? LeafShape.Blade
            : isBlossom(best) ? LeafShape.Petal : LeafShape.Leaf;
    }
    return { count: PLACES, places, colors, shapes, radius, isLeafy };
}
