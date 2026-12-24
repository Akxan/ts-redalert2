import { clamp, mix, toLat, toLon, toRadians, toU, toV, turnTo, wrapLon, type Place } from './geo';
/** Where the camera stands: over a place that lies at (`x`, `y`) of the window, in parts of its size. */
export interface CameraPose {
    lon: number;
    lat: number;
    /** Part of the world square in the height of the window. */
    span: number;
    /** Degrees from looking straight down. */
    tilt: number;
    x: number;
    y: number;
}
/** The numbers of a pose for a picture of a certain size. Everything is in picture pixels, y grows upwards as on the graphics card. */
export interface Lens {
    /** Pixels round the world. */
    scale: number;
    /** From the eye to the picture plane. */
    focus: number;
    sin: number;
    cos: number;
    anchorX: number;
    anchorY: number;
    u: number;
    v: number;
    /** Height of the highest mountain. */
    tall: number;
}
/** A place in the picture, y grows downwards. `nearness` is above 1 in front of the place of the camera and below 1 behind it. */
export interface Projected {
    x: number;
    y: number;
    nearness: number;
}
/** Size of the picture for which the design was drawn. */
const DESIGN_HEIGHT = 430;
export class MapCamera {
    readonly pose: CameraPose = { lon: 8, lat: 38, span: 0.28, tilt: 34, x: 0.5, y: 0.5 };
    /** Size of the picture in its own pixels. */
    width = 1;
    height = 1;
    /** Whole picture pixels by which everything is pushed aside: the camera leans over a little. */
    lean = 0;
    /** Height of the land at a place, 0..1. */
    heightAt: (lon: number, lat: number) => number = () => 0;
    /** As of the last `aim`. */
    readonly lens: Lens = { scale: 1, focus: 1, sin: 0, cos: 1, anchorX: 0, anchorY: 0, u: 0, v: 0, tall: 0 };
    /** To be called when the pose or the size has changed. */
    aim(): void {
        const { pose, width, height, lens } = this, angle = toRadians(pose.tilt);
        lens.scale = height / pose.span;
        lens.focus = height * 1.7;
        lens.sin = Math.sin(angle);
        lens.cos = Math.cos(angle);
        lens.anchorX = pose.x * width + this.lean;
        lens.anchorY = (1 - pose.y) * height;
        lens.u = toU(pose.lon);
        lens.v = toV(pose.lat);
        // From high above the mountains are lower, or they would hide what lies behind them.
        lens.tall = mix(13, 30, clamp((0.3 - pose.span) / 0.22, 0, 1)) * height / DESIGN_HEIGHT;
    }
    /** Where a place lies in the picture; `up` picture pixels above the ground. */
    project(lon: number, lat: number, up = 0, out: Projected = { x: 0, y: 0, nearness: 1 }): Projected {
        const { lens } = this;
        let du = toU(lon) - lens.u;
        du -= Math.round(du);
        const dv = lens.v - toV(lat);
        const eye = lens.focus / lens.scale;
        const high = (this.heightAt(lon, lat) * lens.tall + up) / lens.scale;
        const depth = Math.max(dv * lens.sin - high * lens.cos + eye, eye * 0.05);
        out.x = lens.anchorX + lens.focus * du / depth;
        out.y = this.height - (lens.anchorY + lens.focus * (dv * lens.cos + high * lens.sin) / depth);
        out.nearness = eye / depth;
        return out;
    }
    /** The place under a point of the picture. */
    placeAt(x: number, y: number): Place & { turn: number } {
        const { lens } = this;
        const right = x - lens.anchorX, up = this.height - y - lens.anchorY;
        const eye = lens.focus / lens.scale;
        const far = eye * lens.cos / Math.max(lens.focus * lens.cos - up * lens.sin, lens.focus * 0.06);
        const turn = toLon(lens.u + right * far);
        return { turn, lon: wrapLon(turn), lat: toLat(lens.v - (far * (lens.focus * lens.sin + up * lens.cos) - eye * lens.sin)) };
    }
    /** The part of the world square in the height of the window that shows so many degrees in a part of its width (picture pixels). */
    spanFor(degrees: number, width: number): number {
        return degrees / 360 * this.height / Math.max(1, width);
    }
    /** The longitude of the pose that is nearest to where the camera is now. */
    nearest(lon: number): number {
        return this.pose.lon + turnTo(this.pose.lon, lon);
    }
}
