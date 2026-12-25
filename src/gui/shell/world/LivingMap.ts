import { EffectsQuality } from '@/performance/quality/VisualQuality';
import { EventDispatcher } from '@/util/event';
import { clamp, type Place } from './geo';
import { MapClock, type Pace } from './MapClock';
import { MapNotes } from './MapNotes';
import { isSame, MapPilot } from './MapPilot';
import { mapPixel } from './mapPixel';
import { MapSky } from './MapSky';
import type { LitNation, MapPainter } from './relief/MapPainter';
import { FEW_STEPS, FULL_STEPS, ReliefPainter } from './relief/ReliefPainter';
import { FLAT_WORLD, StillPainter } from './relief/StillPainter';
import { loadWorldData } from './relief/worldData';
import { MapSketch } from './sketch/MapSketch';
import type { Box, MapFlag, MapLabel, MapPoint, MapView, Point, WorldMap } from './WorldMap';
import './world.css';
/** Words and plates come first: the graphics card is only asked for when the page stands. */
const HEAD_START_MS = 30;
/** The map comes into view. */
const ENTRANCE_MS = 300;
/** Seconds after which a graphics card that has been lost is asked for again. */
const PATIENCE = [1, 4, 15];
/** A menu may take so much of the time of a slow graphics card, and so long may the map stand still for that. */
const SHARE = 0.25, SLOWEST = 1000;
/** The first pictures say nothing about how fast a card is. */
const WARM_UP = 5;
/** Behind the menus: the relief with day and night, on it the war and the marks, and over it the words. */
export class LivingMap implements WorldMap {
    readonly element = document.createElement('div');
    private readonly moved = new EventDispatcher<WorldMap, void>();
    readonly onMove = this.moved.asEvent();
    private readonly pilot = new MapPilot();
    private readonly sky = new MapSky();
    private readonly sketch = new MapSketch();
    private readonly notes = new MapNotes(this.element, () => this.redraw());
    private readonly clock = new MapClock((millis) => this.draw(millis));
    private readonly scene = { lens: this.pilot.camera.lens, light: this.sky.light, lamp: this.sky.lamp, sun: this.sky.sun, time: 40 };
    private painter?: MapPainter;
    /** The last picture, while the graphics card belongs to a match. */
    private frozen?: HTMLCanvasElement;
    private lit: readonly LitNation[] = [];
    private label?: MapLabel;
    /** Upper left corner of the plates that lie over the map. */
    private plates?: Point;
    /** Size of the element and height of a line of words in page pixels, and page pixels per map pixel. */
    private width = 0;
    private height = 0;
    private line = 16;
    private unit = 0;
    private quality = EffectsQuality.High;
    private isStill = false;
    private isPaused = false;
    private isDisposed = false;
    /** The painter has not painted anything yet that fits. */
    private isBlank = true;
    /** Pictures since the last change of size or quality while the camera rests. */
    private calmPictures = 0;
    /** Grows whenever a painter that is still being made is no longer wanted. */
    private order = 0;
    /** What is coming into view, and since when, in ms. It has a clock of its own: on a busy computer an animation of the browser has stood still at nothing. */
    private entering: HTMLElement[] = [];
    private entered = 0;
    private losses = 0;
    private patience?: ReturnType<typeof setTimeout>;
    private readonly calm = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    private readonly observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => this.resize());
    constructor() {
        this.element.className = 'world-map';
        this.element.setAttribute('aria-hidden', 'true');
        this.element.prepend(this.sketch.canvas);
        this.sketch.canvas.style.visibility = 'hidden';
        this.calm?.addEventListener('change', this.applyQuality);
        this.observer?.observe(this.element);
        this.resize();
        this.clock.start();
        ((window as any).__ra2debug ??= {}).worldMap = this;
        void this.prepare();
    }
    flyTo(view: MapView, ms = 0): void {
        const { pilot } = this, isOther = !isSame(pilot.view, view);
        pilot.flyTo(view, ms);
        if (isOther) {
            this.turnLight(view, ms);
            this.followPointer(!!view.isLeaning);
        }
        this.clock.wake();
    }
    setFreePart(rect?: Box, plates?: Point): void {
        this.plates = plates;
        this.pilot.setFreePart(rect);
        this.redraw();
    }
    light(nations: readonly LitNation[], ms?: number): void {
        if (!isSame(nations, this.lit)) {
            this.lit = nations;
            this.painter?.light(nations);
            this.sky.shine(nations.length > 0, ms);
            this.clock.wake();
        }
    }
    ring(place?: Place, label?: MapLabel): void {
        const { marks } = this.sketch;
        if (!isSame(marks.place, place) || !isSame(this.label, label)) {
            marks.place = place;
            this.label = place && label;
            this.notes.label(this.label, this.isStill);
            this.sketch.growLead();
            this.clock.wake();
        }
    }
    lead(from?: Point | Box): void {
        this.sketch.marks.from = from;
        this.redraw();
    }
    flags(list: readonly MapFlag[]): void {
        // Made anew, the names beside them would stand in the corner for a picture.
        if (!isSame(this.sketch.marks.flags, list)) {
            this.sketch.marks.flags = list;
            this.notes.flags(list);
            this.redraw();
        }
    }
    points(list: readonly MapPoint[]): void {
        this.sketch.marks.points = list;
        this.redraw();
    }
    setDaylight(daylight: MapView['daylight'], ms = 720): void {
        const { pilot } = this;
        if (pilot.view && pilot.view.daylight !== daylight) {
            pilot.view = { ...pilot.view, daylight, sun: undefined };
            this.turnLight(pilot.view, ms);
        }
    }
    leanTo(point?: Point): void {
        this.pilot.pointer = point;
    }
    pointOf({ lon, lat }: Place): Point {
        const { x, y } = this.pilot.camera.project(lon, lat);
        return { x: x * this.unit, y: y * this.unit };
    }
    placeAt(x: number, y: number): Place & { turn: number } {
        return this.pilot.camera.placeAt(x / this.unit, y / this.unit);
    }
    setQuality(level: EffectsQuality): void {
        this.quality = level;
        this.applyQuality();
    }
    pause(isPaused: boolean): void {
        if (isPaused === this.isPaused || this.isDisposed) {
            return;
        }
        this.isPaused = isPaused;
        if (isPaused) {
            this.freeze();
            this.release();
            this.clock.stop();
        }
        else {
            this.losses = 0;
            this.clock.start();
            void this.prepare();
        }
    }
    resize(): void {
        const { element, pilot, sketch, painter } = this, width = element.clientWidth || window.innerWidth, height = element.clientHeight || window.innerHeight;
        // The letters have their size only from the moment on when the map stands in the page.
        const unit = mapPixel(height, window.devicePixelRatio || 1), line = parseFloat(getComputedStyle(element).fontSize) || 16, { camera } = pilot;
        if (this.isDisposed || (width === this.width && height === this.height && unit === this.unit && line === this.line)) {
            return;
        }
        Object.assign(this, { width, height, unit, line });
        element.style.setProperty('--px', `${unit}px`);
        pilot.resize(width, height, unit);
        sketch.resize(camera.width, camera.height, unit, line);
        painter?.resize(camera.width, camera.height, unit);
        // Another form of the window: it is only a memory now, and is stretched.
        this.frozen?.removeAttribute('style');
        this.applyQuality();
    }
    dispose(): void {
        if (this.isDisposed) {
            return;
        }
        this.isDisposed = true;
        this.release();
        this.clock.stop();
        this.followPointer(false);
        this.calm?.removeEventListener('change', this.applyQuality);
        this.observer?.disconnect();
        this.notes.dispose();
        this.frozen = undefined;
        this.element.remove();
        const debugRoot = (window as any).__ra2debug;
        if (debugRoot?.worldMap === this) {
            delete debugRoot.worldMap;
        }
    }
    private get free(): Box {
        return this.pilot.free ?? { x: 0, y: 0, width: this.width, height: this.height };
    }
    private redraw(): void {
        this.sketch.isOld = true;
        this.clock.wake();
    }
    private turnLight(view: MapView, ms: number): void {
        this.sky.turnTo(view, ms, this.free, this.height);
        this.sketch.showWar(!!view.hasWar, view.words ?? 0, ms);
        this.clock.wake();
    }
    private readonly applyQuality = (): void => {
        const { clock, pilot, sky, sketch, painter } = this, isLow = this.quality <= EffectsQuality.Low;
        this.isStill = pilot.isStill = sky.isStill = sketch.isStill = this.quality === EffectsQuality.Minimal || !!this.calm?.matches;
        if (this.isStill) {
            [pilot, sky, sketch].forEach((part) => part.settle());
        }
        clock.flying = isLow ? 30 : 12;
        clock.resting = isLow ? 100 : 66;
        if (painter instanceof ReliefPainter) {
            painter.steps = isLow ? FEW_STEPS : FULL_STEPS;
        }
        // It has another size now, or has more to do: it is weighed again.
        this.calmPictures = 0;
        this.isBlank = true;
        this.clock.wake();
    };
    private followPointer(isWanted: boolean): void {
        window.removeEventListener('pointermove', this.handlePointer);
        if (isWanted) {
            window.addEventListener('pointermove', this.handlePointer, { passive: true });
        }
        else {
            this.leanTo();
        }
    }
    private readonly handlePointer = ({ clientX: x, clientY: y, pointerType }: PointerEvent): void => this.leanTo(pointerType === 'touch' ? undefined : { x, y });
    // ------------------------------------------------------------ pictures
    private draw(millis: number): Pace {
        const { painter, pilot, sky, sketch, scene, isStill, isBlank } = this, { camera } = pilot, step = isStill || !painter ? 0 : millis;
        if (painter?.isBusy) {
            return 'busy';
        }
        const hasMoved = pilot.advance(step, !!painter);
        if (painter) {
            sky.advance(step);
            sky.aim(camera);
            sketch.advance(step);
            scene.time += step / 1000;
            painter.paint(scene, hasMoved || isBlank);
            this.isBlank = false;
            this.enter(painter, millis);
            if (sketch.paint(camera, scene.time, hasMoved, this.free)) {
                this.placeNotes();
            }
        }
        if (hasMoved) {
            this.moved.dispatch(this);
        }
        if (!painter || isStill) {
            return 'still';
        }
        if (pilot.isFlying || sky.isChanging || sketch.isChanging || this.entering.length) {
            return 'flying';
        }
        if (++this.calmPictures === WARM_UP) {
            void this.weigh(painter);
        }
        return 'resting';
    }
    private placeNotes(): void {
        const { sketch: { marks }, notes, unit } = this;
        if (marks.place && this.label) {
            notes.placeLabel(this.pointOf(marks.place), this.width, unit, this.line, this.plates);
        }
        if (marks.flags.some(({ name }) => name)) {
            // At the right of the cloth.
            notes.placeNames(marks.flags.map((flag) => this.pointOf(flag)).map(({ x, y }) => ({ x: x + 14 * unit, y: y - 16 * unit })));
        }
    }
    /** With its first picture the map comes into view, over the one that it takes the place of. */
    private enter({ element }: MapPainter, millis: number): void {
        const hidden = [element, this.sketch.canvas].filter(({ style }) => style.visibility);
        if (hidden.length) {
            hidden.forEach(({ style }) => (style.visibility = ''));
            this.entering = hidden;
            this.entered = 0;
        }
        else {
            this.entered += millis;
        }
        if (this.entering.length) {
            const share = this.isStill ? 1 : Math.min(1, this.entered / ENTRANCE_MS);
            this.entering.forEach(({ style }) => (style.opacity = share < 1 ? String(share) : ''));
            if (share === 1) {
                this.entering = [];
                this.frozen?.remove();
                this.frozen = undefined;
            }
        }
    }
    /** How long does the card work on a picture? A slow one gets a longer rest between two. */
    private async weigh(painter: MapPainter): Promise<void> {
        const start = performance.now();
        while (painter.isBusy && painter === this.painter) {
            await new Promise((resolve) => setTimeout(resolve, 4));
        }
        this.clock.resting = clamp((performance.now() - start) / SHARE, this.clock.resting, SLOWEST);
    }
    // ------------------------------------------------------------ the graphics card
    /** @param hasRelief No when the card has been lost too often */
    private async prepare(hasRelief = true): Promise<void> {
        const order = ++this.order, isWanted = (): boolean => order === this.order;
        await new Promise((resolve) => setTimeout(resolve, HEAD_START_MS));
        let painter: MapPainter | undefined;
        try {
            painter = hasRelief ? await ReliefPainter.create(loadWorldData, isWanted, () => this.handleLoss()) : await StillPainter.create();
        }
        catch (error) {
            console.warn('The map of the menus is a ready picture', error);
            painter = isWanted() ? await StillPainter.create() : undefined;
        }
        if (isWanted() && painter) {
            this.take(painter);
        }
        else {
            painter?.dispose();
        }
    }
    private take(painter: MapPainter): void {
        const { pilot, sketch: { canvas } } = this, { camera } = pilot;
        this.painter = painter;
        camera.heightAt = painter.heightAt;
        pilot.setFlat(painter.isFlat ? FLAT_WORLD : undefined);
        painter.element.style.visibility = 'hidden';
        this.element.insertBefore(painter.element, canvas);
        painter.resize(camera.width, camera.height, this.unit);
        painter.light(this.lit);
        this.applyQuality();
    }
    /** The last picture stays when the graphics card is given back. */
    private freeze(): void {
        const { painter, scene, element, frozen, unit, pilot: { camera: { width, height } } } = this;
        if (painter && !this.isBlank) {
            const canvas = document.createElement('canvas'), pen = canvas.getContext('2d', { alpha: false });
            canvas.className = 'world-frozen';
            canvas.width = width;
            canvas.height = height;
            canvas.style.cssText = `width:${width * unit}px;height:${height * unit}px`;
            painter.paint(scene, false);
            if (pen && painter.copyTo(pen)) {
                frozen?.remove();
                this.frozen = canvas;
                element.prepend(canvas);
            }
        }
    }
    private release(): void {
        this.order++;
        clearTimeout(this.patience);
        this.painter?.dispose();
        this.painter = undefined;
    }
    /** The browser has taken the card away, perhaps for a moment only. The sketch stays over a dark sea meanwhile. */
    private handleLoss(): void {
        this.release();
        const wait = PATIENCE[this.losses++] ?? 0;
        this.patience = setTimeout(() => void this.prepare(wait > 0), wait * 1000);
    }
}
