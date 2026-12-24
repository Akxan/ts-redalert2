import type { ModelSource } from '@/engine/vfx/core/ModelPlaces';
import type { VfxContext } from '@/engine/vfx/core/VfxContext';
import { Figure } from '@/engine/view3d/model/Figure';
import { ModelLibrary, type LoadedModel } from '@/engine/view3d/model/ModelLibrary';
import type { Body } from '@/engine/view3d/things/Body';
import { Cover, createClimate } from '@/engine/view3d/things/Cover';
import { addFinished, hasFinished } from '../view3d/finishedPacks';

/** The models of the game as they are, without their colours. */
const library = new ModelLibrary();
addFinished(library, 'people', 'animals');
/** Without their packs nobody can be tested whom a model shows. */
export const hasPeople = hasFinished('people', 'animals');
export const getModel = (name: string): LoadedModel => library.get(name)!;

/** A 3D view that knows only what the tests put into it. */
export class FakeView implements ModelSource {
    /** Everybody it shows, alive or dead. */
    readonly figures = new Set<Figure>();
    /** Torn off limbs and whatever else flies about. */
    readonly pieces = new Set<Figure>();
    readonly climate = createClimate();
    readonly isSimple = false;
    private readonly living = new Map<object, Figure>();
    /** Everybody whose figure was handed over. */
    taken = 0;
    constructor(private ctx: VfxContext) {
        ctx.models.source = this;
    }
    /** Somebody walks about on the map. */
    enter(thing: { position: { worldPosition: { x: number; y: number; z: number } } }, name = 'GI', angle = 0): Figure {
        const figure = this.make(name)!, { x, y, z } = thing.position.worldPosition;
        figure.place.set(x, y, z);
        figure.face(angle);
        this.living.set(thing, figure);
        return figure;
    }
    close(): void {
        this.figures.clear();
        this.pieces.clear();
        this.living.clear();
        this.ctx.models.source = undefined;
    }
    get = (name: string): LoadedModel | undefined => library.get(name);
    show(model: LoadedModel): Figure {
        const figure = new Figure(model, 1, 0);
        this.pieces.add(figure);
        return figure;
    }
    forget(): void { }
    flatten(): void { }
    expose = (most?: number): Cover => new Cover(this.climate, false, most);
    whirl(): void { }
    make(name: string): Figure | undefined {
        const model = library.get(name);
        const figure = model && new Figure(model, 1, 0);
        if (figure) {
            this.figures.add(figure);
        }
        return figure;
    }
    find(thing: object): Figure | undefined {
        return this.living.get(thing);
    }
    findSite(): undefined { }
    takeBody(thing: object): Body | undefined {
        const figure = this.living.get(thing);
        if (!figure) {
            return undefined;
        }
        this.living.delete(thing);
        this.taken++;
        return this.wrap(figure, 0);
    }
    makeBody(name: string, _color: number | undefined, angle: number): Body | undefined {
        const figure = this.make(name);
        figure?.face(angle);
        return figure && this.wrap(figure, angle);
    }
    remove(figure: Figure): void {
        this.figures.delete(figure);
        this.pieces.delete(figure);
    }
    /** Every figure that one can see, with the names of its parts that are still there. */
    look(): { figure: Figure; parts: string[] }[] {
        return [...this.figures].filter(({ isVisible }) => isVisible).map((figure) => {
            const { matrices } = figure.pose;
            return { figure, parts: figure.model.def.parts.flatMap(({ name }, i) => matrices.subarray(i * 12, i * 12 + 3).some((v) => v !== 0) ? name : []) };
        });
    }
    private wrap(figure: Figure, angle: number): Body {
        return { figure, angle, cover: new Cover(this.climate, false), press: { press: () => { } } };
    }
}
