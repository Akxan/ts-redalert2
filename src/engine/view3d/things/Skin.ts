import type { Vector3 } from 'three';
import type { GroundModel } from '@/engine/vfx/core/GroundModel';
import type { TerrainSurface } from '@/engine/vfx/core/Terrain';
import type { Traction } from '@/engine/vfx/traction/Traction';
import type { ViewArea } from '../camera/ViewArea';
import type { PressField } from '../ground/PressField';
import type { Lamps } from '../light/Lamps';
import type { Figure } from '../model/Figure';
import type { FigureField } from '../model/FigureField';
import type { Surroundings } from './Surroundings';
import type { LoadedModel, ModelLibrary } from '../model/ModelLibrary';
import { createClimate, type Cover } from './Cover';
import { Crowd } from './Crowd';
import { Covers } from './Covers';
import type { Rotors } from './Rotors';
import type { Sites } from './site/Sites';
/** World units outside the picture from which on a unit is looked after in every frame: it has found into its movement when one sees it. */
const MARGIN = 512;
/** Seconds between two looks at something further away, times another number from 0.75 to 1.25 every time. So they never come all at once. */
const PAUSE = 0.2;
const GOLDEN = 0.618034;
let looks = 0;
/** Of something that has waited: more time has passed for it than for all others. */
const late: Moment = { time: 0, dt: 0, tick: 0, progress: 1 };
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
    /** Buildings that go up or come down. */
    sites?: Sites;
    readonly climate = createClimate();
    /** Everybody who walks. */
    readonly crowd = new Crowd();
    /** Snow, ice, water and dust on the things of the match. */
    readonly covers = new Covers(this.climate);
    /** World units, 0 or less, that something stands lower next to a bank than the match says. Missing on maps without water. */
    sinkAt?: (x: number, z: number, floats: boolean) => number;
    /** What the camera sees in this frame. Without it everything is looked after in every frame. */
    area?: Pick<ViewArea, 'isNear'>;
    /** Until the first picture: what is there now has been there for long. */
    isBeginning = true;
    /** Rain, soot and earth that come down on what stays where it is. The battlefield brings it along before it dresses anything. */
    surroundings!: Surroundings;
    private readonly ordered = new Set<string>();
    /**
     * @param terrain The ground as the fight has changed it
     * @param rotors Draws blades at full speed
     * @param traction Grip of the units on the screen, by their id
     * @param ground The map below them, whose rock can break
     */
    constructor(readonly figures: FigureField, readonly library: ModelLibrary, readonly lamps: Lamps,
        readonly terrain: Pick<TerrainSurface, 'reliefAt' | 'waterAt' | 'mudAt'>, readonly press: Pick<PressField, 'press' | 'pressAlong' | 'roll' | 'moves'>, readonly rotors?: Rotors,
        readonly traction?: ReadonlyMap<number, Traction>, readonly ground?: GroundModel) { }
    /**
     * Lets the weather gather on a thing.
     * @param stood It has been outside for long, so it looks like everything around it
     * @param most Snow that it can carry
     */
    expose(thing: object, stood: boolean, most?: number): Cover {
        return this.covers.expose(thing, stood, most);
    }
    /** The thing is gone. */
    forget(thing: object, cover: Cover): void {
        this.covers.forget(thing, cover);
    }
    has(name: string): boolean {
        return this.library.has(name);
    }
    /**
     * @param name Image name of the game in upper case
     * @returns undefined if there is no such model, or as long as it is on its way
     */
    find(name: string): LoadedModel | undefined {
        const { library, ordered } = this, model = library.get(name);
        if (!model && library.has(name) && !ordered.has(name)) {
            ordered.add(name);
            library.need([name]).catch((error) => console.error(`No model for "${name}"`, error));
        }
        return model;
    }
    /** The same as a figure on the map. @param color Colour of the owner, 0xRRGGBB */
    make(name: string, color?: number): Figure | undefined {
        const model = this.find(name);
        return model && this.figures.show(model, color);
    }
}
/** A skin with one figure. Which model that is can change at any time. */
export abstract class FigureSkin implements Skin {
    protected figure?: Figure;
    /** Somebody wants to know where it is exactly, though nobody can see it. */
    protected isWanted = false;
    /** Seconds since it was dressed last, and until it is dressed again if it can wait. */
    private waited = 0;
    private pause = 0;
    private lastMoment?: Moment;
    constructor(protected readonly wardrobe: Wardrobe) { }
    get model(): Figure | undefined {
        return this.figure;
    }
    update(moment: Moment): void {
        this.lastMoment = moment;
        this.waited += moment.dt;
        if (!this.figure || this.waited >= this.pause || !this.canWait(this.figure)) {
            this.catchUp(moment);
        }
        else {
            this.pass(this.figure, moment.dt);
        }
    }
    /** What still happens to it in a frame in which it waits. */
    protected pass(_figure: Figure, _dt: number): void { }
    /** Brings something that waits up to date. */
    wake(): void {
        const { lastMoment } = this;
        if (!lastMoment || !this.waited || !this.figure) {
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
    /** Can it stay as it is in this frame? Only asked during a short pause after it has been dressed. */
    protected canWait(_figure: Figure): boolean {
        return false;
    }
    /** @param drawn Knows where the match has it now @returns Whether it is so far outside the picture that nobody sees even its shadow */
    protected isFar({ isInView, scale, model: { def: { bounds: [x0, y0, z0, x1, y1, z1] } } }: Figure, drawn: { getPosition(): Readonly<Vector3> }): boolean {
        const { area } = this.wardrobe;
        // Bounds go around the origin of a model, and no shadow is longer than its thing is high.
        return !!area && !isInView && !area.isNear(drawn.getPosition(), (Math.hypot(x1 - x0, y1 - y0, z1 - z0) + Math.abs(y1)) * scale + MARGIN);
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
    /** Goes on with another version of the same model, which has the same parts and maybe more. */
    protected exchange(model: LoadedModel): void {
        this.remove();
        this.figure = this.wardrobe.figures.show(model, this.color);
    }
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
