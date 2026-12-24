import { blend } from './colors';
import { limit } from './effects/chance';
import { Layer, type PlaneRect } from './Layer';
import type { SheetPixels } from './readSheet';
import type { Actor, Scene } from './Scene';
/** What the generator says about a picture: the planes of its sheet and the places where something happens. */
export interface SheetInfo {
    /** File with a mark that changes with its content. */
    file: string;
    size: readonly number[];
    planes: Readonly<Record<string, PlaneRect>>;
    points: Readonly<Record<string, unknown>>;
}
/** Steps in which a light goes on and off. */
const LIGHT_STEPS = 10;
/** A plane under one light: which pixels change, and into what. */
interface Lit {
    at: Int32Array;
    own: Uint32Array;
    bright: Uint32Array;
    level: number;
    layer: Layer;
}
/** The planes of a scene as pixels, together with everything that moves in them. */
export class Stage {
    readonly layers = new Map<string, Layer>();
    private readonly lights = new Map<string, Lit[]>();
    private readonly actor: Actor;
    /** @param density Share of small things like drops and flakes, 0..1.5 */
    constructor(scene: Scene, private readonly info: SheetInfo, private readonly sheet: SheetPixels, readonly density = 1) {
        for (const name of scene.groups.flatMap(({ planes }) => planes)) {
            const plane = info.planes[name], room = scene.rooms?.[name] ?? (plane && [plane[0], plane[1], plane[2], plane[3]] as const);
            if (!room) {
                throw new Error(`The picture has no plane ${name}`);
            }
            this.layers.set(name, new Layer(room, sheet, plane, info.planes[`${name}.guide`]));
        }
        for (const [key, plane] of Object.entries(info.planes)) {
            const [name, light] = key.split('.'), layer = this.layers.get(name);
            if (light && light !== 'guide' && layer) {
                this.lights.set(light, [...this.lights.get(light) ?? [], this.readLight(layer, plane)]);
            }
        }
        this.actor = scene.start(this);
    }
    layer(name: string): Layer {
        const layer = this.layers.get(name);
        if (!layer) {
            throw new Error(`The scene has no plane ${name}`);
        }
        return layer;
    }
    /** A place that the generator measured. */
    point(name: string): readonly [number, number] {
        return this.info.points[name] as [number, number];
    }
    points(name: string): readonly (readonly [number, number])[] {
        return this.info.points[name] as [number, number][];
    }
    /** @param level 0 off .. 1 full. Only from `Actor.light`. */
    setLight(name: string, level: number): void {
        const step = Math.round(limit(level) * LIGHT_STEPS);
        for (const lit of this.lights.get(name) ?? []) {
            if (lit.level === step) {
                continue;
            }
            lit.level = step;
            const { at, own, bright, layer } = lit, share = Math.round((step / LIGHT_STEPS) * 256);
            for (let k = 0; k < at.length; k++) {
                layer.rest[at[k]] = blend(own[k], bright[k], share);
            }
            layer.touchAll();
        }
    }
    draw(time: number): void {
        this.actor.light?.(time);
        this.layers.forEach((layer) => layer.begin());
        this.actor.paint(time);
    }
    private readLight(layer: Layer, plane: PlaneRect): Lit {
        const at: number[] = [], bright: number[] = [];
        layer.copy(this.sheet, plane, (i, index) => {
            at.push(i);
            bright.push(this.sheet.colors[index]);
        });
        return { at: Int32Array.from(at), bright: Uint32Array.from(bright), own: Uint32Array.from(at, (i) => layer.rest[i]), level: 0, layer };
    }
}
