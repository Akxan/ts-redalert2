import { HealthLevel } from "@/game/gameobject/unit/HealthLevel";
import { BuildingSite, Facade } from "./Facade";
import { ImageOutline, type GameImage, type Opening } from "./ImageOutline";
import type { LifeBuilding } from "./matchTypes";
import type { Pictures } from "./Pictures";
const LEVEL_PIXELS = 15;
const ANIMATIONS = ["ActiveAnim", "ActiveAnimTwo", "ActiveAnimThree", "ActiveAnimFour"];
/** So many pictures of an animation are looked at, from its first half: the second one shows damage or shadows. */
const SAMPLES = 4;
/** Smoke is at least this high, in widths of the opening, and so far to both sides of its middle it is looked for. */
const SMOKE_RISE = 0.5;
const SMOKE_REACH = 0.7;
/** Rows without a drawn pixel after which the smoke has ended. */
const SMOKE_GAP = 3;
/** Share of its pixels that have to be grey, and how far from grey a colour may be. */
const SMOKE_GREY = 0.8;
const GREY_SPREAD = 44;
/** Steam is brighter than smoke. */
const STEAM_BRIGHTNESS = 140;
/** The same for a whole animation. With less of it something else is there as well, like a crane. */
const NOTHING_ELSE = 0.9;
/** The states a building has pictures for. */
export enum BuildingState {
    Intact = 0,
    Damaged = 1,
    Occupied = 2
}
/** Chooses the same picture as the game does. */
export function getBuildingState({ garrisonTrait, healthTrait, rules }: LifeBuilding): BuildingState {
    if (garrisonTrait?.isOccupied()) {
        return BuildingState.Occupied;
    }
    const worst = rules.canBeOccupied ? HealthLevel.Yellow : HealthLevel.Green;
    return (healthTrait?.level ?? HealthLevel.Green) > worst ? BuildingState.Damaged : BuildingState.Intact;
}
/** The upper end of smoke that the game draws, on the canvas of the building. */
export interface DrawnSmoke {
    readonly x: number;
    readonly y: number;
    readonly isSteam: boolean;
    readonly animation: string;
}
/** Something that moves on a building all the time. */
interface LoopingAnimation {
    readonly name: string;
    readonly samples: readonly GameImage[];
    /** Pixels from the canvas of the building to that of the animation. */
    readonly right: number;
    readonly down: number;
    readonly getColor: (index: number) => number;
}
/** What buildings look like at a moment. A block of the same size takes the place of a missing picture. */
export class BuildingLooks {
    constructor(readonly pictures: Pictures) { }
    getFacade(building: LifeBuilding, state: BuildingState): Facade {
        const { imageName, useTheaterExtension, height = 2 } = building.art;
        const site = getSite(building);
        const outline = this.pictures.getOutline(imageName, useTheaterExtension, state) ??
            this.pictures.getOutline(imageName, useTheaterExtension, BuildingState.Intact);
        return this.build(site, outline, this.pictures.find(imageName, useTheaterExtension), height);
    }
    /** Some chimneys already smoke in the animations of the game. Undefined if this one does not. */
    findDrawnSmoke(building: LifeBuilding, opening: Opening): DrawnSmoke | undefined {
        for (const { name, samples, right, down, getColor } of this.getAnimations(building)) {
            const plumes = samples.map((image) => followSmoke(image, move(opening, right, down), getColor));
            if (plumes.every((plume) => plume)) {
                const mean = (values: number[]) => values.reduce((sum, value) => sum + value) / SAMPLES;
                return {
                    x: Math.round(mean(plumes.map((plume) => plume!.x))) - right, y: Math.round(mean(plumes.map((plume) => plume!.y))) - down,
                    isSteam: mean(plumes.map((plume) => plume!.brightness)) > STEAM_BRIGHTNESS, animation: name,
                };
            }
        }
        return undefined;
    }
    /** Names of the animations that show the smoke of one of these openings and nothing but smoke. */
    findSmokeAnimations(building: LifeBuilding, openings: readonly Opening[]): string[] {
        return [...this.getAnimations(building)].filter(({ samples, right, down, getColor }) => samples.every((image) =>
            openings.some((opening) => followSmoke(image, move(opening, right, down), getColor)) && getGreyShare(image, getColor) >= NOTHING_ELSE))
            .map(({ name }) => name);
    }
    /** How many pictures the build-up has, 0 if there is none. */
    countBuildSteps(building: LifeBuilding): number {
        return Math.floor((this.pictures.find(getBuildupName(building), false)?.numImages ?? 0) / 2);
    }
    /** Undefined where the build-up has no picture or an empty one. */
    getBuildStep(building: LifeBuilding, step: number): Facade | undefined {
        const name = getBuildupName(building);
        const outline = this.pictures.getOutline(name, false, step);
        return outline && this.build(getSite(building), outline, this.pictures.find(name, false), 0);
    }
    /** The bare foundation. */
    getGround(building: LifeBuilding): Facade {
        return this.build(getSite(building), undefined, undefined, 0);
    }
    private *getAnimations({ art: { imageName, useTheaterExtension, paletteType, customPaletteName, art } }: LifeBuilding): Generator<LoopingAnimation> {
        const main = this.pictures.find(imageName, useTheaterExtension);
        const palette = this.pictures.getPalette(paletteType, customPaletteName);
        for (const key of main && palette ? ANIMATIONS : []) {
            const name = art?.getString(key);
            const file = this.pictures.find(name, useTheaterExtension);
            if (file) {
                yield {
                    name: name!, getColor: (index) => palette!.getColorAsHex(index),
                    samples: Array.from({ length: SAMPLES }, (_, i) => file.getImage(Math.floor((file.numImages * i) / (2 * SAMPLES)))),
                    // Both are drawn around the same point.
                    right: Math.floor(file.width / 2) - Math.floor(main!.width / 2) - art!.getNumber(key + "X"),
                    down: Math.floor(file.height / 2) - Math.floor(main!.height / 2) - art!.getNumber(key + "Y"),
                };
            }
        }
    }
    private build(site: BuildingSite, outline: ImageOutline | undefined, file: { width: number; height: number } | undefined, height: number): Facade {
        return outline && file ? new Facade(site, outline, file.width, file.height)
            : new Facade(site, ImageOutline.ofBlock(site.tilesX, site.tilesY, height * LEVEL_PIXELS), 0, 0);
    }
}
function getGreyShare({ imageData }: GameImage, getColor: (index: number) => number): number {
    let drawn = 0, grey = 0;
    for (let i = 0; i < imageData.length; i++) {
        if (imageData[i]) {
            drawn++;
            grey += Number(isGrey(getColor(imageData[i])));
        }
    }
    return grey / (drawn || 1);
}
function isGrey(color: number): boolean {
    const parts = [color >> 16, (color >> 8) & 255, color & 255];
    return Math.max(...parts) - Math.min(...parts) <= GREY_SPREAD;
}
function move({ x, y, width }: Opening, right: number, down: number): Opening {
    return { x: x + right, y: y + down, width };
}
function getSite({ position, art }: LifeBuilding): BuildingSite {
    const { x, y, z } = position.worldPosition;
    return new BuildingSite(x, y, z, art.foundation.width, art.foundation.height);
}
function getBuildupName({ art }: LifeBuilding): string | undefined {
    return art.art?.getString("Buildup");
}
/** Climbs row by row through what is drawn above an opening. Undefined if that is no smoke but a flag, a crane or nothing. */
function followSmoke({ x: left, y: top, width, height, imageData }: GameImage, opening: Opening, getColor: (index: number) => number):
    { x: number; y: number; brightness: number } | undefined {
    const reach = opening.width * SMOKE_REACH;
    const foot = opening.y - top;
    let middle = opening.x - left;
    let end = foot;
    let drawn = 0;
    let grey = 0;
    let brightness = 0;
    for (let row = Math.min(height, foot) - 1; row >= 0 && end - row <= SMOKE_GAP; row--) {
        let count = 0;
        let sum = 0;
        for (let column = Math.max(0, Math.round(middle - reach)); column <= Math.min(width - 1, middle + reach); column++) {
            const index = imageData[column + row * width];
            if (index) {
                const color = getColor(index);
                count++;
                sum += column;
                grey += Number(isGrey(color));
                brightness += Math.max(color >> 16, (color >> 8) & 255, color & 255);
            }
        }
        if (count) {
            end = row;
            drawn += count;
            middle += (sum / count - middle) / 2;
        }
    }
    return foot - end >= opening.width * SMOKE_RISE && grey >= drawn * SMOKE_GREY
        ? { x: left + middle, y: top + end, brightness: brightness / drawn } : undefined;
}
