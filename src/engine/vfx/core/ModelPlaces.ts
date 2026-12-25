import type * as THREE from "three";
import type { Outfit } from "@/engine/view3d/garrison/Outfit";
import type { Figure } from "@/engine/view3d/model/Figure";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import type { BladesDef } from "@/engine/view3d/model/ModelPack";
import type { Body } from "@/engine/view3d/things/Body";
import type { Cover } from "@/engine/view3d/things/Cover";
import type { Site } from "@/engine/view3d/things/site/Site";
import type { SolidStage } from "@/engine/view3d/things/StoneField";
import type { HitMark } from "../hits/HitState";
/** What hits have done to a thing. Its wreck still shows it. */
export interface Wounds {
    readonly marks: readonly HitMark[];
    /** Numbers of the parts of its model that it has lost: tracks. */
    readonly lost: readonly number[];
    /** World units above its foot at which something slender was hit last: there it breaks. */
    readonly struckAt?: number;
}
/** The model that stands for a thing of the match in the 3D view. */
export interface PlacedModel {
    /** Its origin in the world, and how much larger it is shown than the match counts it. */
    readonly place: Readonly<{ x: number; y: number; z: number }>;
    readonly scale: number;
    /** How many places of this name it has: "chimney", "lamp", "muzzle", "window", "hatch", ... */
    count(name: string): number;
    /** Where one of them is in the world right now, with everything that moves. Undefined if there is none. */
    locate(name: string, target: THREE.Vector3, number?: number): THREE.Vector3 | undefined;
}
/** Blades that turn too fast for a model. */
export interface Whirl {
    /** Middle of the hub in the world. */
    place: Readonly<THREE.Vector3>;
    /** Around which they turn, and where the first one points. */
    axis: Readonly<THREE.Vector3>;
    along: Readonly<THREE.Vector3>;
    blades: BladesDef;
    /** How much larger than their model they are. */
    scale: number;
    /** Per second, and as a share of the full speed. */
    turns: number;
    speed: number;
}
/** A piece of the snow that hangs over the edge of a roof. Its ends meet those of its neighbours. */
export interface SnowRoll {
    /** Both ends at the edge, in the world. */
    readonly from: Readonly<THREE.Vector3Like>;
    readonly to: Readonly<THREE.Vector3Like>;
    /** 0 to 1, how thick it is at the first end, between them and at the other one. */
    first: number;
    middle: number;
    last: number;
    /** Unit vector away from the house. */
    readonly out: Readonly<THREE.Vector3Like>;
    /** How far the roof goes on behind the edge, and how much it rises there per unit. */
    depth: number;
    slope: number;
    /** `Figure.id` of the house: there is no line between them. */
    id: number;
}
/** What frost and snow leave at the edges of models. It hangs there until it is laid out anew. */
export interface EdgeHangings {
    begin(): void;
    addSnow(roll: Readonly<SnowRoll>): void;
    /** @param place Where it hangs @param length In world units, and so is its radius there @param id See `SnowRoll` */
    addIcicle(place: Readonly<THREE.Vector3Like>, length: number, radius: number, id: number): void;
    end(): void;
}
export interface ModelSource {
    /** Only the big shapes of the models are drawn. */
    readonly isSimple: boolean;
    /** Where an effect puts solid things that are no models. */
    readonly stage: SolidStage;
    find(thing: object): Figure | undefined;
    findSite(thing: object): Site | undefined;
    /** The one that something had which has left the map just now. It is no longer drawn, but tells where it stood and how. */
    findGone(thing: object): Figure | undefined;
    make(name: string, color?: number): Figure | undefined;
    takeBody(thing: object): Body | undefined;
    makeBody(name: string, color: number | undefined, angle: number): Body | undefined;
    /** @returns Whether the building is there. It keeps the outfit until it gets another one or none */
    furnish(building: object, outfit?: Outfit): boolean;
    remove(figure: Figure): void;
    /** The model itself, undefined as long as its pack is on its way. */
    get(name: string): LoadedModel | undefined;
    /** A figure of a model that need not be in any pack. */
    show(model: LoadedModel, color?: number): Figure;
    /** Such a model is not needed any more. */
    forget(model: LoadedModel): void;
    /** Grass bends down below something that lies there. It rises again if that is not repeated. @param angle Direction of the length, see `Figure.face` */
    flatten(x: number, z: number, angle: number, halfLength: number, halfWidth: number): void;
    /** What the weather leaves on something new. @param most Snow that it can carry, 1 = all white, more hides it */
    expose(most?: number): Cover;
    /** For the next picture only. */
    whirl(whirl: Whirl): void;
}
/** Tells the effects where smoke, light and shots belong on the models, and gives them models of their own. */
export class ModelPlaces {
    private current?: ModelSource;
    /** Undefined in the classic view. */
    hangings?: EdgeHangings;
    /** Counts how often the view has changed. Models that were made before are gone. */
    version = 0;
    /** What hits have done to something that is shown right now. Undefined as long as nobody keeps account of it. */
    findWounds?: (thing: object) => Wounds | undefined;
    /** Lets something that stands on one foot swing away from a blow. False if it is not shown as a model. @param strength 1 = the shell of a tank */
    shake?: (thing: object, dirX: number, dirZ: number, strength: number) => boolean;
    /** Pieces of broken things, and the traces of hits that were on the whole. Whoever paints those looks here. */
    readonly scarred = new Map<Figure, readonly HitMark[]>();
    get source(): ModelSource | undefined {
        return this.current;
    }
    /** The 3D view puts itself here. */
    set source(source: ModelSource | undefined) {
        this.current = source;
        this.version++;
    }
    /** Is the battlefield shown with models? */
    get isShown(): boolean {
        return !!this.current;
    }
    /** Whether only the big shapes of the models are drawn, as on weak devices. */
    get isSimple(): boolean {
        return !!this.current?.isSimple;
    }
    /** For solid things of an effect that are no models. Undefined in the classic view. */
    get stage(): SolidStage | undefined {
        return this.current?.stage;
    }
    /** Undefined for everything that is shown as a picture, and that is all in the classic view. */
    find(thing: object): Figure | undefined {
        return this.current?.find(thing);
    }
    /** What goes on at a building that goes up or comes down. Undefined for all others, and in the classic view. */
    findSite(building: object): Site | undefined {
        return this.current?.findSite(building);
    }
    /** The same for the thing that has left the map last: some leave it without dying, and nobody hears of them before. */
    findGone(thing: object): Figure | undefined {
        return this.current?.findGone(thing);
    }
    /**
     * A model that belongs to an effect alone, such as a bird. Whoever makes it has to remove it.
     * @param name Image name of the game in upper case
     * @returns Undefined in the classic view, if there is no such model, or as long as it is on its way
     */
    make(name: string, color?: number): Figure | undefined {
        return this.current?.make(name, color);
    }
    /** The view lets go of somebody who dies, for good. Whoever takes the body moves it and has to remove its figure. */
    takeBody(thing: object): Body | undefined {
        return this.current?.takeBody(thing);
    }
    /** The same for somebody who was not on the map. @param angle Direction he looks to, see `Figure.face()` */
    makeBody(name: string, color: number | undefined, angle: number): Body | undefined {
        return this.current?.makeBody(name, color, angle);
    }
    /** Doors, windows and whoever stands there change with it. Leave the outfit out to take it off again. False in the classic view. */
    furnish(building: object, outfit?: Outfit): boolean {
        return !!this.current?.furnish(building, outfit);
    }
    /** @param version Of the time when it was made */
    remove(figure: Figure, version = this.version): void {
        if (version === this.version) {
            this.current?.remove(figure);
        }
    }
    /** What a model looks like, for whoever wants to measure it or to cut it into pieces. Undefined like `make`. */
    get(name: string): LoadedModel | undefined {
        return this.current?.get(name);
    }
    /** @param model May be a piece that an effect cut out of another one. Undefined in the classic view. */
    show(model: LoadedModel, color?: number): Figure | undefined {
        return this.current?.show(model, color);
    }
    /** Takes such a model off the graphics card. All its figures have to be gone. */
    forget(model: LoadedModel): void {
        this.current?.forget(model);
    }
    /** Bends down the grass below something that lies there, for some seconds. */
    flatten(x: number, z: number, angle: number, halfLength: number, halfWidth: number): void {
        this.current?.flatten(x, z, angle, halfLength, halfWidth);
    }
    /** Snow, ice, water and dust for something new. It begins clean, and whoever has it keeps it up to date. */
    expose(most?: number): Cover | undefined {
        return this.current?.expose(most);
    }
    /** Shows the blades of a rotor as the eye sees them, for the next picture only. */
    whirl(whirl: Whirl): void {
        this.current?.whirl(whirl);
    }
}
