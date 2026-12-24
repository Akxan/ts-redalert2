import { EventType } from '@/game/event/EventType';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import { Coords } from '@/game/Coords';
import { getRandomInt } from '@/util/math';
import * as THREE from 'three';
interface Game {
    events: {
        subscribe: (event: EventType, handler: (event: any) => void) => {
            dispose: () => void;
        };
    };
    rules: {
        audioVisual: {
            weatherConBolts: string[];
        };
    };
    map: {
        tiles: {
            getByMapCoords: (rx: number, ry: number) => {
                z: number;
            } | undefined;
        };
    };
}
interface RenderableManager {
    createTransientAnim: (name: string, callback: (anim: any) => void) => any;
    locateGround?: (place: THREE.Vector3Like) => Readonly<THREE.Vector3Like> | undefined;
}
interface WarheadDetonateEvent {
    explodeAnim?: string;
    position: THREE.Vector3;
    target: {
        rules: {
            bullets?: boolean;
        };
    };
    isLightningStrike?: boolean;
}
export class WarheadDetonateFxHandler {
    /** Finds the place where a detonation is seen, undefined for the place where the match has it. */
    locate?: (event: WarheadDetonateEvent) => Readonly<{ x: number; y: number; z: number }> | undefined;
    private game: Game;
    private renderableManager: RenderableManager;
    private disposables: CompositeDisposable;
    private handleWarheadDetonation: (event: WarheadDetonateEvent) => void;
    constructor(game: Game, renderableManager: RenderableManager) {
        this.game = game;
        this.renderableManager = renderableManager;
        this.disposables = new CompositeDisposable();
        this.handleWarheadDetonation = (event: WarheadDetonateEvent) => {
            let explodeAnim = event.explodeAnim;
            if (explodeAnim) {
                this.renderableManager.createTransientAnim(explodeAnim, (anim) => {
                    const seen = this.locate?.(event);
                    let position = seen ? new THREE.Vector3(seen.x, seen.y, seen.z) : this.getPlace(event.position);
                    if (event.target.rules.bullets && !seen) {
                        const offset = Coords.getWorldTileSize() / 8;
                        position = new THREE.Vector3(getRandomInt(-offset, offset), 0, getRandomInt(-offset, offset)).add(position);
                    }
                    anim.setPosition(position);
                });
            }
            if (event.isLightningStrike) {
                const bolts = this.game.rules.audioVisual.weatherConBolts;
                explodeAnim = bolts[getRandomInt(0, bolts.length - 1)];
                this.renderableManager.createTransientAnim(explodeAnim, (anim) => {
                    anim.setPosition(this.renderableManager.locateGround?.(event.position) ?? event.position);
                });
            }
        };
    }
    init(): void {
        this.disposables.add(this.game.events.subscribe(EventType.WarheadDetonate, this.handleWarheadDetonation));
    }
    /** A shot without any distance to fly has no height. */
    private getPlace(position: THREE.Vector3): THREE.Vector3 {
        const { x, y, z } = position;
        if (Number.isFinite(y)) {
            return position.clone();
        }
        const tile = this.game.map.tiles.getByMapCoords(Math.floor(x / Coords.LEPTONS_PER_TILE), Math.floor(z / Coords.LEPTONS_PER_TILE));
        return new THREE.Vector3(x, Coords.tileHeightToWorld(tile?.z ?? 0), z);
    }
    dispose(): void {
        this.disposables.dispose();
    }
}
