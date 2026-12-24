import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { ClipPlayer } from "@/engine/view3d/things/ClipPlayer";
import type { ModelPlaces } from "../../core/ModelPlaces";
import type { Point } from "../Facade";
/** The models are built with wings of two metres. A bird of that size would look like a condor beside a soldier. */
const SIZE = 0.6;
const euler = new THREE.Euler();
/** One bird of the 3D view. */
export class BirdModel {
    private figure?: Figure;
    /** Of the view that the figure belongs to. */
    private version = -1;
    private readonly player: ClipPlayer;
    /** @param phase 0..1, so that not all of them beat their wings at the same time */
    constructor(private readonly models: ModelPlaces, private readonly name: string, phase: number) {
        this.player = new ClipPlayer(phase);
    }
    /**
     * @param heading See `Figure.face`
     * @param climb Angle at which it flies up, @param lean Angle at which it lies in a turn
     */
    show({ x, y, z }: Point, heading: number, climb: number, lean: number, dt: number, movement: string): void {
        const { models, player } = this;
        if (this.version !== models.version) {
            this.version = models.version;
            this.figure = undefined;
        }
        const figure = this.figure ??= models.make(this.name);
        if (figure) {
            figure.scale = SIZE;
            figure.place.set(x, y, z);
            figure.turn.setFromEuler(euler.set(-lean, heading, climb, "YZX"));
            player.play(figure, movement);
            player.step(dt, 0);
            player.apply(figure);
        }
    }
    dispose(): void {
        if (this.figure) {
            this.models.remove(this.figure, this.version);
            this.figure = undefined;
        }
    }
}
