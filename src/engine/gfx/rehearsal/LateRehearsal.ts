import * as THREE from 'three';
import { isIdle, isLate, type Cue } from './cues';
import { isPending, programOf, type Program } from './programOf';
import { createStandIn, drawWith, isEmpty, visitDrawables, type Drawable } from './standIns';
/** Milliseconds between two shaders, so that the driver always has only one to build and nobody notices. */
const PAUSE = 150;
/** Pictures between two questions to the driver. */
const PATIENCE = 4;
/** Materials that get a shader in one frame that is there already. */
const MOST_KNOWN = 8;
/** They come last. Something else shows them, and the mouse still has to find them. */
const SPARE = 2;
/** Pixels of the picture that is drawn into. */
const SIZE = 4;
/** What is drawn with one material. */
interface Part {
    readonly scene: THREE.Object3D;
    readonly material: THREE.Material;
    readonly things: Drawable[];
    /** Layers of the things before they were hidden. */
    readonly masks: number[];
    /** Pictures of the original game may be wanted at any time, the ground of the classic view only by those who go back to it. */
    readonly order: number;
}
/**
 * Prepares what a match may show only later, or never: storms, superweapons, other weather. These are more than half of all shaders on
 * the lower levels. The loading screen does not wait for them, they come one after the other while the match is on. Until its shader is
 * there such a thing stays hidden: a rain that begins two seconds late is better than a picture that stands still for two seconds.
 */
export class LateRehearsal {
    private readonly parts: Part[];
    private readonly stage = new THREE.Scene();
    private readonly camera = new THREE.Camera();
    private readonly target = new THREE.WebGLRenderTarget(SIZE, SIZE);
    private current?: Part;
    /** Shaders that the driver builds for it. */
    private readonly open: Program[] = [];
    private wait = 0;
    private since = -Infinity;
    /**
     * @param scenes All that make up the picture. Only their late things count, see `setLate`
     * @param withSpare Is there time for what only those need who go back to the classic view?
     */
    constructor(private readonly renderer: THREE.WebGLRenderer, scenes: readonly THREE.Object3D[], camera: THREE.Camera, withSpare = true) {
        const parts = new Map<THREE.Material, Part>(), late = new Set<THREE.Object3D>(), spare = new Set<THREE.Object3D>();
        this.stage.matrixWorldAutoUpdate = false;
        visitDrawables(scenes, camera, (scene, thing) => {
            const { material } = thing;
            if (!isWithin(thing, late) || Array.isArray(material)) {
                return;
            }
            const part = parts.get(material) ?? { scene, material, things: [], masks: [], order: isWithin(thing, spare) ? SPARE : isRaw(material) ? 1 : 0 };
            parts.set(material, part);
            part.things.push(thing);
            part.masks.push(thing.layers.mask);
            if (part.order < SPARE) {
                thing.layers.mask = 0;
            }
        }, (thing) => {
            isLate(thing) && late.add(thing);
            thing.userData.isSpare && spare.add(thing);
            return !withSpare && spare.has(thing);
        });
        this.parts = [...parts.values()].sort((a, b) => a.order - b.order);
    }
    /** Shaders that are still missing. */
    get rest(): number {
        return this.parts.length + (this.current ? 1 : 0);
    }
    /** Once per frame, before anything else is drawn. */
    advance(now: number): void {
        const { current, open, parts } = this;
        if (current) {
            if (++this.wait % PATIENCE || open.some((program) => isPending(this.renderer, program))) {
                return;
            }
            this.current = undefined;
            this.since = now;
            show(current);
            this.draw(current);
        }
        else if (!(now - this.since < PAUSE)) {
            for (let i = 0; i < MOST_KNOWN && parts.length && !this.current; i++) {
                // What somebody waits for comes first.
                const wanted = parts.findIndex(({ things }) => things.some(isShown)), [part] = parts.splice(Math.max(0, wanted), 1);
                this.request(part);
                if (open.length) {
                    this.current = part;
                    this.wait = 0;
                }
                else {
                    show(part);
                }
            }
        }
    }
    /** Nothing is hidden any more. What is still missing is built when it is drawn. */
    dispose(): void {
        [...this.parts.splice(0), this.current].forEach((part) => part && show(part));
        this.current = undefined;
        this.stage.children = [];
        this.target.dispose();
    }
    /** Asks for its shaders and takes note of those that are not there yet. */
    private request({ scene, material, things }: Part): void {
        const { renderer, stage, camera, open } = this, programs = renderer.info.programs as unknown as Program[], { length } = programs;
        stage.children = [createStandIn(things[0], material)];
        renderer.compile(stage, camera, scene as THREE.Scene);
        things.forEach(({ userData }) => (userData.helper as Cue | undefined)?.(renderer));
        open.splice(0, open.length, ...programs.slice(length));
        const own = programOf(renderer, material);
        if (own && !open.includes(own) && !own.isReady()) {
            open.push(own);
        }
    }
    /** Some cards finish a shader only when something is drawn with it. */
    private draw({ things: [thing], material }: Part): void {
        // Three.js makes another shader out of its own materials where there are other lights, as on this small stage.
        if (isEmpty(thing) || !isRaw(material)) {
            return;
        }
        const { renderer, stage, camera, target } = this, before = renderer.getRenderTarget();
        stage.children = [];
        try {
            renderer.setRenderTarget(target);
            drawWith([{ scene: stage, object: createStandIn(thing, material) }], () => renderer.render(stage, camera));
        }
        finally {
            renderer.setRenderTarget(before);
        }
    }
}
/** Does something with all that the scenes show in the first minutes. */
export function withoutLate(scenes: readonly THREE.Object3D[], action: () => void): void {
    const changed = new Map<THREE.Object3D, THREE.Object3D[]>();
    scenes.forEach((scene) => scene.traverse((object) => {
        const { parent } = object;
        if (parent && !changed.has(parent) && isLate(object)) {
            changed.set(parent, parent.children);
        }
    }));
    try {
        changed.forEach((children, parent) => (parent.children = children.filter((child) => !isLate(child))));
        action();
    }
    finally {
        changed.forEach((children, parent) => (parent.children = children));
    }
}
function isRaw(material: THREE.Material): boolean {
    return !!(material as THREE.RawShaderMaterial).isRawShaderMaterial;
}
function show({ things, masks }: Part): void {
    things.forEach((thing, i) => (thing.layers.mask = masks[i]));
}
function isShown(thing: Drawable): boolean {
    if (isIdle(thing as THREE.Mesh)) {
        return false;
    }
    for (let object: THREE.Object3D | null = thing; object; object = object.parent) {
        if (!object.visible) {
            return false;
        }
    }
    return true;
}
function isWithin(thing: THREE.Object3D, group: ReadonlySet<THREE.Object3D>): boolean {
    for (let object: THREE.Object3D | null = thing; object; object = object.parent) {
        if (group.has(object)) {
            return true;
        }
    }
    return false;
}
