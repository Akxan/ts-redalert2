import { viewFrame } from "../../core/ViewFrame";
import type { VfxWorld } from "../../core/VfxContext";
import type { Blast, Ruin } from "../../core/VfxSignals";
import type { Spot } from "../lookAround";
import type { SoundTools } from "../SoundTools";
import { Ear, type Way } from "./Ear";
import { Fronts } from "./Fronts";
import { GroundAnswers } from "./groundAnswer";
import { GroundRush } from "./GroundRush";
import { LooseThings } from "./LooseThings";
import { Passing } from "./Passing";
import { RunningDown } from "./RunningDown";
import { WindPlaces } from "./WindPlaces";
import { WindSides } from "./WindSides";
/** Rushing below a rotor that no bird endures. */
const STARTLING = 0.3;
/** Everything one hears of moving air. All of it asks the same field that also moves the grass, the dust and the smoke. */
export class AirSound {
    private readonly ear: Ear;
    private readonly answers: GroundAnswers;
    private readonly things: LooseThings;
    private readonly rush: GroundRush;
    private readonly fronts: Fronts;
    private readonly passing: Passing;
    private readonly landed: RunningDown;
    private readonly places: WindPlaces;
    private readonly sides: WindSides;
    constructor(private tools: SoundTools) {
        const { ctx } = tools;
        this.ear = new Ear(ctx, tools.listener);
        this.answers = new GroundAnswers(ctx);
        this.things = new LooseThings(tools, this.answers);
        this.rush = new GroundRush(tools, this.answers, this.things);
        this.fronts = new Fronts(tools, this.ear, this.answers, this.things);
        this.passing = new Passing(tools, this.ear, this.rush, this.things);
        this.landed = new RunningDown(tools, this.ear);
        this.places = new WindPlaces(tools, this.things);
        this.sides = new WindSides(ctx);
    }
    /** Different grounds that answer at the same time. */
    set limit(limit: number) {
        this.rush.limit = limit;
    }
    /** Side from which the wind is louder right now, -1 to 1. */
    get windPan(): number {
        return this.sides.pan;
    }
    /** How much stronger or weaker than usual it blows right now, 1 = as usual. */
    get windWave(): number {
        return this.sides.wave;
    }
    /** How much of the wind gets to where one looks, 1 = as over an open meadow. */
    get windShare(): number {
        return this.sides.share;
    }
    /** Animals fall silent in the storm below a rotor. */
    get isStartling(): boolean {
        return this.rush.loudness > STARTLING;
    }
    connect(world: VfxWorld): void {
        this.things.connect(world);
        this.fronts.scan = this.passing.scan = this.landed.scan = this.places.scan = world.scan;
    }
    /** @param seconds Match time, @param hasWeather False if the player switched the weather off */
    update(seconds: number, realSeconds: number, hasWeather: boolean): void {
        const { isSolid } = viewFrame;
        this.ear.update();
        this.answers.update(seconds);
        this.sides.update(realSeconds, this.ear.y);
        if (isSolid) {
            this.fronts.update(seconds);
            this.passing.update(seconds);
            this.landed.update(seconds);
        }
        this.rush.update(seconds, realSeconds, isSolid);
        this.places.update(seconds, realSeconds, this.sides, hasWeather && isSolid);
    }
    blast(blast: Blast): void {
        if (viewFrame.isSolid) {
            this.fronts.blast(blast);
        }
    }
    /** A heavy gun fires. */
    shoot(place: Spot, strength: number): void {
        if (viewFrame.isSolid) {
            this.fronts.shoot(place, strength);
        }
    }
    /** The exhaust of a rocket hits the ground from which it rises. */
    launch({ x, y, z }: Spot, strength: number): void {
        if (viewFrame.isSolid) {
            this.tools.voices.play("exhaustHit", { x, y, z }, 0.5 + 0.5 * strength, this.ear.getWayInView(x, z));
        }
    }
    /** Something becomes a wreck. */
    ruin(ruin: Ruin): void {
        this.places.addWreck(ruin);
    }
    /** What the way from a place to the middle of the view does to a sound of the game. */
    getWay(x: number, z: number): Way {
        return this.ear.getWay(x, z);
    }
    stop(): void {
        this.rush.stop();
        this.places.stop();
    }
}
