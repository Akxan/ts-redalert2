import { EventDispatcher } from '@/util/event';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
import { Glides } from './Glides';
import { clamp, type Place } from './geo';
import { MapCamera } from './MapCamera';
import { nations, type NationId, type NationSide } from './nations';
import { loadOutlines, trace, type Outlines, type Shape } from './outlines';
import type { Box, MapFlag, MapLabel, MapPoint, MapView, Point, WorldMap } from './WorldMap';
const SIDES: Record<NationSide, string> = { allied: '#3f74b4', soviet: '#a8402f', neutral: '#5f6f88' };
/** First version of the map, only its outlines: the pages can already be laid over it. The painted one takes its place. */
export class OutlineMap implements WorldMap {
    readonly element = document.createElement('div');
    private readonly canvas = document.createElement('canvas');
    private readonly note = document.createElement('div');
    private readonly pen = this.canvas.getContext('2d');
    private readonly camera = new MapCamera();
    private readonly glides = new Glides();
    private readonly moved = new EventDispatcher<WorldMap, void>();
    readonly onMove = this.moved.asEvent();
    private outlines?: Outlines;
    private view?: MapView;
    private free?: Box;
    private lit: readonly { id: NationId; side: NationSide }[] = [];
    private place?: Place;
    private from?: Point | Box;
    private flagList: readonly MapFlag[] = [];
    private pointList: readonly MapPoint[] = [];
    private unit = 2;
    private request = 0;
    private last = 0;
    private isPaused = false;
    private isStill = false;
    constructor() {
        this.element.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none;background:#050a18';
        this.canvas.style.cssText = 'display:block;image-rendering:pixelated';
        this.note.style.cssText = 'position:absolute;padding-left:1.1rem;border-left:2px solid #f5b548;color:#bccbe1;white-space:pre;text-shadow:0 0 6px #0a1226,0 0 6px #0a1226';
        this.note.hidden = true;
        this.element.append(this.canvas, this.note);
        this.resize();
        void loadOutlines().then((outlines) => { this.outlines = outlines; this.wake(); });
    }
    flyTo(view: MapView, ms = 0): void {
        this.view = view;
        const { camera } = this;
        const width = this.element.clientWidth || window.innerWidth, height = this.element.clientHeight || window.innerHeight;
        const free = this.free ?? { x: 0, y: 0, width, height };
        const span = view.span ?? (view.freeSpan !== undefined ? view.freeSpan * height / free.height : Math.max(view.minSpan ?? 0, camera.spanFor(view.width, free.width / this.unit)));
        const at = view.at ?? { x: (free.x + free.width / 2) / width, y: (free.y + free.height / 2) / height };
        this.glides.start(camera.pose, { lon: camera.nearest(view.lon), lat: view.lat, span: clamp(span, 0.02, 1.6), tilt: view.tilt ?? 36, x: at.x, y: at.y }, this.isStill ? 0 : ms, { isQuick: view.isQuick });
        this.wake();
    }
    setFreePart(rect?: Box): void {
        this.free = rect;
        if (this.view) {
            this.flyTo(this.view);
        }
    }
    light(list: readonly { id: NationId; side: NationSide }[]): void { this.lit = list; this.wake(); }
    ring(place?: Place, label?: MapLabel): void {
        this.place = place;
        this.note.hidden = !place || !label;
        this.note.textContent = label ? [label.title, label.text].filter(Boolean).join('\n') : '';
        this.wake();
    }
    lead(from?: Point | Box): void { this.from = from; this.wake(); }
    flags(list: readonly MapFlag[]): void { this.flagList = list; this.wake(); }
    points(list: readonly MapPoint[]): void { this.pointList = list; this.wake(); }
    setDaylight(): void { }
    leanTo(): void { }
    pointOf({ lon, lat }: Place): Point {
        const { x, y } = this.camera.project(lon, lat);
        return { x: x * this.unit, y: y * this.unit };
    }
    placeAt(x: number, y: number): Place & { turn: number } { return this.camera.placeAt(x / this.unit, y / this.unit); }
    setQuality(level: EffectsQuality): void { this.isStill = level === EffectsQuality.Minimal; }
    pause(isPaused: boolean): void { this.isPaused = isPaused; this.wake(); }
    resize(): void {
        const width = this.element.clientWidth || window.innerWidth, height = this.element.clientHeight || window.innerHeight;
        this.unit = Math.max(2, Math.round(height / 480));
        this.camera.width = this.canvas.width = Math.ceil(width / this.unit);
        this.camera.height = this.canvas.height = Math.ceil(height / this.unit);
        this.canvas.style.width = this.canvas.width * this.unit + 'px';
        this.canvas.style.height = this.canvas.height * this.unit + 'px';
        if (this.view) {
            this.flyTo(this.view);
        }
        this.wake();
    }
    dispose(): void {
        cancelAnimationFrame(this.request);
        this.isPaused = true;
        this.element.remove();
    }
    private wake(): void {
        if (!this.request && !this.isPaused) {
            this.last = performance.now();
            this.request = requestAnimationFrame(this.step);
        }
    }
    private readonly step = (now: number): void => {
        this.request = 0;
        this.glides.advance(Math.min(100, Math.max(1, now - this.last)), () => { });
        this.draw();
        this.moved.dispatch(this);
        if (this.glides.isBusy) {
            this.last = now;
            this.request = requestAnimationFrame(this.step);
        }
    };
    private draw(): void {
        const { pen, camera, outlines, place, from, unit } = this;
        if (!pen) {
            return;
        }
        pen.fillStyle = '#081128';
        pen.fillRect(0, 0, camera.width, camera.height);
        if (outlines) {
            this.fill(outlines.land, '#1a2a3c');
            this.lit.forEach(({ id, side }) => this.fill(outlines.nations[id], SIDES[side]));
        }
        const dot = (at: Place, size: number, color: string) => {
            const p = camera.project(at.lon, at.lat);
            pen.fillStyle = color;
            pen.fillRect(Math.round(p.x - size / 2), Math.round(p.y - size / 2), size, size);
        };
        this.pointList.forEach((point) => dot(point, 2, point.isOfficial ? '#d99a36' : '#9fb4d4'));
        this.flagList.forEach((flag) => dot(flag, 5, flag.colour ?? SIDES[nations[flag.nation].side]));
        if (place) {
            const p = camera.project(place.lon, place.lat);
            pen.strokeStyle = '#ffdc93';
            pen.beginPath();
            if (from) {
                pen.moveTo(from.x / unit, from.y / unit);
                pen.lineTo(p.x, p.y);
            }
            pen.moveTo(p.x + 7, p.y);
            pen.arc(p.x, p.y, 7, 0, Math.PI * 2);
            pen.stroke();
            this.note.style.left = p.x * unit + 34 + 'px';
            this.note.style.top = p.y * unit - 20 + 'px';
        }
    }
    private fill(shape: Shape, color: string): void {
        const { pen, camera } = this, lens = camera.lens, eye = lens.focus / lens.scale;
        pen!.fillStyle = color;
        pen!.beginPath();
        trace(shape, (u, v, isFirst) => {
            const depth = Math.max((lens.v - v) * lens.sin + eye, eye * 0.05);
            const x = lens.anchorX + lens.focus * (u - lens.u) / depth, y = camera.height - (lens.anchorY + lens.focus * (lens.v - v) * lens.cos / depth);
            isFirst ? pen!.moveTo(x, y) : pen!.lineTo(x, y);
        });
        pen!.fill('evenodd');
    }
}
