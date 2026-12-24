import type { Vector3Like } from 'three';
import { EntityContainer } from '@/engine/gfx/EntityContainer';
import { World } from '@/game/World';
import { WorldScene } from '@/engine/renderable/WorldScene';
import { Camera } from '@/engine/gfx/Camera';
import { RenderableFactory } from '@/engine/renderable/entity/RenderableFactory';
import { GameObject } from '@/game/gameobject/GameObject';
import { Renderable } from '@/engine/renderable/Renderable';
import { UnitGlide } from '@/engine/renderable/UnitGlide';
/** Is told about everything that is drawn for the match. */
export interface RenderableObserver {
    created(gameObject: GameObject, renderable: Renderable): void;
    /** It is no longer drawn. Somebody who dies is drawn until the body lies there. */
    removed(gameObject: GameObject, renderable: Renderable): void;
}
export class RenderableManager {
    /** Finds where a place on the ground is seen. The effects set it: they know the craters, the match does not. */
    locateGround?: (place: Readonly<Vector3Like>) => Readonly<Vector3Like> | undefined;
    /** Moves a muzzle from where the match has it to where the model of the shooter has it. The 3D view sets it. Returns whether there is one. */
    locateMuzzle?: (shooter: object, muzzle: { x: number; y: number; z: number }, isMissile: boolean) => boolean;
    /** True for animations that are only heard, because the effects show the same in a better way. */
    isPainted?: (name: string) => boolean;
    /** The first of the two places that a weapon asks for, and the picture that marks it, until the player has chosen the second one. */
    choice?: { readonly place: Readonly<Vector3Like>; readonly picture: { isOnlyHeard: boolean } };
    private world: World;
    private worldScene: WorldScene;
    private camera: Camera;
    private renderableFactory: RenderableFactory;
    private container: EntityContainer;
    private renderablesByGameObject: Map<GameObject, Renderable>;
    private renderablesById: Map<string, Renderable>;
    private positionListeners: Map<GameObject, Function>;
    private glide?: UnitGlide;
    private readonly observers = new Set<RenderableObserver>();
    private onWorldObjectSpawned: (gameObject: GameObject) => void;
    private onWorldObjectRemoved: (gameObject: GameObject) => void;
    /** @param match Lets units glide from tick to tick. Without it they are drawn where they are set. */
    constructor(world: World, worldScene: WorldScene, camera: Camera, renderableFactory: RenderableFactory, match?: { readonly currentTick: number }) {
        this.world = world;
        this.worldScene = worldScene;
        this.camera = camera;
        this.renderableFactory = renderableFactory;
        this.renderablesByGameObject = new Map();
        this.renderablesById = new Map();
        this.positionListeners = new Map();
        this.glide = match && new UnitGlide(match);
        this.onWorldObjectSpawned = (gameObject: GameObject) => {
            const isLightpost = gameObject.isTechno() && gameObject.rules.isLightpost;
            const renderable = this.createRenderable(gameObject, isLightpost ? this.worldScene : this.container);
            if (renderable.onCreate) {
                renderable.onCreate(this);
            }
            this.observers.forEach((observer) => observer.created(gameObject, renderable));
            const positionListener = () => this.onObjectPositionChanged(gameObject);
            this.positionListeners.set(gameObject, positionListener);
            gameObject.position.onPositionChange.subscribe(positionListener);
        };
        this.onWorldObjectRemoved = (gameObject: GameObject) => {
            gameObject.position.onPositionChange.unsubscribe(this.positionListeners.get(gameObject));
            this.positionListeners.delete(gameObject);
            const renderable = this.renderablesByGameObject.get(gameObject);
            if (!renderable) {
                return;
            }
            if (renderable.onRemove) {
                const result = renderable.onRemove(this);
                if (result) {
                    result
                        .then(() => this.removeAndDisposeRenderable(renderable, gameObject))
                        .catch(error => console.error(error));
                }
                else {
                    this.removeAndDisposeRenderable(renderable, gameObject);
                }
            }
            else {
                this.removeAndDisposeRenderable(renderable, gameObject);
            }
        };
    }
    init(): void {
        this.container = new EntityContainer(this.camera as any);
        this.worldScene.add(this.container);
        if (this.glide) {
            this.container.add(this.glide);
        }
        this.world.getAllObjects().forEach(gameObject => this.onWorldObjectSpawned(gameObject));
        this.world.onObjectSpawned.subscribe(this.onWorldObjectSpawned);
        this.world.onObjectRemoved.subscribe(this.onWorldObjectRemoved);
    }
    /**
     * Hears about what is there already as well.
     * @returns Call it to hear nothing more
     */
    observe(observer: RenderableObserver): () => void {
        this.observers.add(observer);
        this.renderablesByGameObject.forEach((renderable, gameObject) => observer.created(gameObject, renderable));
        return () => this.observers.delete(observer);
    }
    /** Share of the current tick that has passed on the screen. */
    get tickProgress(): number {
        return this.glide?.progress ?? 1;
    }
    getRenderableById(id: string): Renderable {
        return this.renderablesById.get(id);
    }
    getRenderableByGameObject(gameObject: GameObject): Renderable {
        return this.renderablesByGameObject.get(gameObject);
    }
    getRenderableContainer(): EntityContainer {
        return this.container;
    }
    onObjectPositionChanged(gameObject: GameObject): void {
        const renderable = this.renderablesByGameObject.get(gameObject);
        const { worldPosition } = gameObject.position;
        if (this.glide && gameObject.isUnit()) {
            this.glide.follow(renderable as any, worldPosition);
        }
        else {
            renderable.setPosition(worldPosition);
        }
    }
    /** Shows something higher than the match has it, because the ground below it is still on its way down. */
    lift(gameObject: GameObject, height: number): void {
        const renderable = this.renderablesByGameObject.get(gameObject);
        if (renderable) {
            const { x, y, z } = this.glide?.placeOf(renderable as any) ?? gameObject.position.worldPosition;
            renderable.setPosition({ x, y: y + height, z });
        }
    }
    /** See `UnitGlide.rebase`. */
    rebase(gameObject: GameObject, levelAt: (x: number, z: number) => number): void {
        this.glide?.rebase(this.renderablesByGameObject.get(gameObject) as any, levelAt);
    }
    removeAndDisposeRenderable(renderable: Renderable, gameObject: GameObject): void {
        const container = gameObject.isTechno() && gameObject.rules.isLightpost
            ? this.worldScene
            : this.container;
        this.observers.forEach((observer) => observer.removed(gameObject, renderable));
        container.remove(renderable as any);
        this.glide?.forget(renderable as any);
        renderable.dispose?.();
        this.renderablesByGameObject.delete(gameObject);
        this.renderablesById.delete(gameObject.id as any);
    }
    createTransientAnim(anim: any, callback?: (renderable: Renderable) => void): Renderable {
        const renderable = this.renderableFactory.createTransientAnim(anim, this.container);
        renderable.facesViewer = true;
        renderable.isOnlyHeard = this.isPainted?.(anim) ?? false;
        if (callback) {
            callback(renderable);
        }
        this.container.add(renderable);
        return renderable;
    }
    createAnim(anim: any, callback?: (renderable: Renderable) => void, skipAdd: boolean = false): Renderable {
        const renderable = this.renderableFactory.createAnim(anim);
        renderable.facesViewer = !skipAdd;
        if (callback) {
            callback(renderable);
        }
        if (!skipAdd) {
            this.container.add(renderable);
        }
        return renderable;
    }
    addEffect(effect: any): void {
        effect.setContainer(this.worldScene);
        this.worldScene.add(effect);
    }
    dispose(): void {
        this.worldScene.remove(this.container);
        this.container = undefined;
        this.world.onObjectSpawned.unsubscribe(this.onWorldObjectSpawned);
        this.world.onObjectRemoved.unsubscribe(this.onWorldObjectRemoved);
        this.onWorldObjectRemoved = undefined;
        this.onWorldObjectSpawned = undefined;
        this.positionListeners.forEach((listener, gameObject) => {
            gameObject.position.onPositionChange.unsubscribe(listener);
        });
        this.positionListeners.clear();
        this.renderablesById.forEach(renderable => renderable.dispose?.());
    }
    createRenderable(gameObject: GameObject, container: any): Renderable {
        const renderable = this.renderableFactory.create(gameObject as any);
        (renderable as any).setPosition(gameObject.position.worldPosition);
        container.add(renderable);
        this.renderablesByGameObject.set(gameObject, renderable);
        this.renderablesById.set(gameObject.id as any, renderable);
        return renderable;
    }
    updateLighting(): void {
        for (const renderable of this.renderablesById.values()) {
            renderable.updateLighting();
        }
    }
}
