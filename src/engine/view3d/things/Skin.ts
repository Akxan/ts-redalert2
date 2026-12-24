import type { Vector3Like } from 'three';
import type { TerrainSurface } from '@/engine/vfx/core/Terrain';
import type { Traction } from '@/engine/vfx/traction/Traction';
import type { ViewArea } from '../camera/ViewArea';
import type { PressField } from '../ground/PressField';
import type { Lamps } from '../light/Lamps';
import { SHADOW_REACH } from '../light/Sun';
import type { Figure } from '../model/Figure';
import type { FigureField } from '../model/FigureField';
import type { ModelLibrary } from '../model/ModelLibrary';
import type { ModelDef } from '../model/ModelPack';
import { Cover, createClimate } from './Cover';
import type { Rotors } from './Rotors';
/** World units outside the picture from which on a thing is looked after in every frame: it has found into its movement when one sees it. */
const MARGIN = 512;
/** Seconds between two looks at something further away, times another number from 0.75 to 1.25 every time. So they never come all at once. */
const PAUSE = 0.2;
const GOLDEN = 0.618034;
let looks = 0;
/** The time of a frame as the match sees it. */
export interface Moment {
    /** Seconds since the beginning of the match. Stand still while it is paused. */
    time: number;
    /** Seconds since the last frame. */
    dt: number;
    /** Number of the tick that is shown, and the share of it that has passed. */
    tick: number;
    progress: number;
}
/** Of something that has rested: more time has passed for it than for all others. */
const late: Moment = { time: 0, dt: 0, tick: 0, progress: 1 };
/** Follows a thing of the match and shows it as a model in place of its picture. */
export interface Skin {
    /** What is shown right now. Undefined while the thing still has its picture. */
    readonly model?: Figure;
    update(moment: Moment): void;
    /** Somebody wants to know where it is exactly, though nobody can see it. */
    wake?(): void;
    /** The thing stays and gets its picture back. */
    takeOff(): void;
    /** The thing is gone, and its picture with it. */
    dispose(): void;
}
/** Hands out figures and fetches their packs in the background. */
export class Wardrobe {
    /** How dark it is, 0..1. */
    night = 0;
    readonly climate = createClimate();
    /** Snow, ice, water and dust on the things of the match. */
    readonly covers = new Map<object, Cover>();
    /** Until the first picture: what is there now has been there for long. */
    isBeginning = true;
    private readonly ordered = new Set<string>();
    /**
     * @param terrain The ground as the fight has changed it
     * @param rotors Draws blades at full speed
     * @param traction Grip of the units on the screen, by their id
     * @param area What the camera sees in this frame. Without it everything is looked after in every frame
     */
    constructor(readonly figures: FigureField, readonly library: ModelLibrary, readonly lamps: Lamps,
        readonly terrain: Pick<TerrainSurface, 'reliefAt' | 'waterAt'>, readonly press: Pick<PressField, 'press' | 'pressAlong' | 'roll'> & Partial<PressField>, readonly rotors?: Rotors,
        readonly traction?: ReadonlyMap<number, Traction>, private readonly area?: Pick<ViewArea, 'isNear'>) { }
    /** Can something at this place be seen? */
    isNear(place: Readonly<Vector3Like>, reach: number): boolean {
        return !this.area || this.area.isNear(place, reach);
    }
    /**
     * Lets the weather gather on a thing.
     * @param stood It has been outside for long, so it looks like everything around it
     * @param most Snow that it can carry
     */
    expose(thing: object, stood: boolean, most?: number): Cover {
        const cover = new Cover(this.climate, stood, most);
        this.covers.set(thing, cover);
        return cover;
    }
    /** The thing is gone. */
    forget(thing: object, cover: Cover): void {
        if (this.covers.get(thing) === cover) {
            this.covers.delete(thing);
        }
    }
    has(name: string): boolean {
        return this.library.has(name);
    }
    /**
     * @param name Image name of the game in upper case
     * @param color Colour of the owner, 0xRRGGBB
     * @returns undefined if there is no such model, or as long as it is on its way
     */
    make(name: string, color?: number): Figure | undefined {
        if (!this.library.has(name)) {
            return undefined;
        }
        const figure = this.figures.add(name, color);
        if (!figure && !this.ordered.has(name)) {
            this.ordered.add(name);
            this.library.need([name]).catch((error) => console.error(`No model for "${name}"`, error));
        }
        return figure;
    }
}
/** A skin with one figure. Which model that is can change at any time. */
export abstract class FigureSkin implements Skin {
    protected figure?: Figure;
    /** World units from the origin of the model to the end of its shadow, in its own size. */
    private reach = 0;
    /** Seconds since it was dressed last, and until it is dressed again if nobody can see it. */
    private waited = 0;
    private pause = 0;
    private lastMoment?: Moment;
    private isWanted = false;
    constructor(protected readonly wardrobe: Wardrobe) { }
    get model(): Figure | undefined {
        return this.figure;
    }
    update(moment: Moment): void {
        this.lastMoment = moment;
        this.waited += moment.dt;
        if (!this.figure || !this.canWait(this.figure, this.waited)) {
            this.catchUp(moment);
        }
    }
    wake(): void {
        const { lastMoment } = this;
        if (!lastMoment || !this.waited) {
            return;
        }
        this.isWanted = true;
        try {
            this.catchUp(lastMoment);
        }
        catch (error) {
            // It is asked for in the middle of a tick, where an error would end the match.
            console.error('A thing stays as it was seen last', error);
        }
        this.isWanted = false;
    }
    /** Where the match has the thing now. What has no such place is looked after in every frame. */
    protected get whereabouts(): Readonly<Vector3Like> | undefined {
        return undefined;
    }
    /** @param waited Seconds since it was looked after @returns Whether it can stay as it is in this frame */
    protected canWait({ isInView, scale }: Figure, waited: number): boolean {
        const { whereabouts } = this;
        return !isInView && !!whereabouts && waited < this.pause && !this.wardrobe.isNear(whereabouts, this.reach * scale + MARGIN);
    }
    /** Will it be in the picture of this frame, or does somebody ask for it? Only then do its parts have to move. */
    protected isSeen({ isInView, place, scale }: Figure): boolean {
        return isInView || this.isWanted || this.wardrobe.isNear(place, this.reach * scale);
    }
    private catchUp(moment: Moment): void {
        // For something new only this frame has passed.
        const waited = this.figure ? this.waited : moment.dt;
        this.waited = 0;
        this.pause = PAUSE * (0.75 + 0.5 * (++looks * GOLDEN % 1));
        const name = this.findName();
        if (name !== this.figure?.model.name) {
            // Whatever was shown until now stays until the new model is there.
            const figure = name === undefined ? undefined : this.wardrobe.make(name, this.color);
            if (figure || name === undefined) {
                this.remove();
                this.figure = figure;
                this.reach = figure ? measureReach(figure.model.def) : 0;
                this.showPicture(!figure);
            }
        }
        if (this.figure) {
            this.dress(this.figure, waited === moment.dt ? moment : delay(moment, waited));
        }
    }
    takeOff(): void {
        if (this.figure) {
            this.showPicture(true);
        }
        this.dispose();
    }
    dispose(): void {
        this.remove();
    }
    protected get color(): number | undefined {
        return undefined;
    }
    /** Name of the model that suits right now. Undefined leaves the picture of the classic view. */
    protected abstract findName(): string | undefined;
    protected abstract showPicture(isShown: boolean): void;
    /** Puts the figure where the thing is and moves its parts. */
    protected abstract dress(figure: Figure, moment: Moment): void;
    private remove(): void {
        if (this.figure) {
            this.wardrobe.figures.remove(this.figure);
            this.figure = undefined;
        }
    }
}
function delay({ time, tick, progress }: Moment, dt: number): Moment {
    late.time = time;
    late.dt = dt;
    late.tick = tick;
    late.progress = progress;
    return late;
}
function measureReach({ bounds: [x0, y0, z0, x1, y1, z1] }: ModelDef): number {
    return Math.hypot(x0 + x1, y0 + y1, z0 + z1) / 2 + Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + (y1 - y0) * SHADOW_REACH;
}
