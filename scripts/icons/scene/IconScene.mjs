import { LOOSE } from '../models/armor.mjs';
import { Model } from '../models/Model.mjs';
import { Camera, EFFECT, HERO, STAGE } from '../render/Tracer.mjs';
import { DEGREE, light, scale3, smooth } from '../render/math.mjs';
import { Sky } from './Sky.mjs';

const TEAMS = {
    allied: { color: light('#2461e6'), dark: light('#141a6a'), light: light('#a4d8ff') },
    soviet: { color: light('#e02318'), dark: light('#5a0618'), light: light('#ffb08c') },
    neutral: { color: light('#e8a818'), dark: light('#6a3208'), light: light('#fff0b0') },
};
const FRAMES = {
    allied: { outer: '#0a0f1c', line: '#5b7fa8', bright: '#b9d4ea' },
    soviet: { outer: '#14090a', line: '#9a4a34', bright: '#f0b48a' },
    neutral: { outer: '#12100a', line: '#8a7848', bright: '#e4d49c' },
};

/** One icon: the subject, what stands around it, light and camera. Drawn by the `Tracer`. */
export class IconScene {
    constructor(name, side, look) {
        this.name = name;
        this.look = look;
        this.team = TEAMS[side];
        this.frame = FRAMES[side];
        this.hero = new Model(name);
        this.stage = new Model(name + ' stage');
        this.effects = new Model(name + ' effects');
        /** { at, reach, radius, color } */
        this.lamps = [];
        /** { at, size, color, rays?, turn?, core? } */
        this.glares = [];
        this.view = {};
        this.grade = { exposure: 1, vignette: 0.4, sharpen: 0.35, saturation: 1.14, contrast: 1.06, ...look.grade };
        this.shadeReach = 60;
    }

    /** Point on the ground, `right` across the picture and `back` away from the camera. */
    place(right, back) {
        const a = (this.view.yaw ?? 35) * DEGREE, c = Math.cos(a), s = Math.sin(a);
        return [-c * back - s * right, -s * back + c * right];
    }

    get layers() {
        return [
            { model: this.stage, kind: STAGE },
            { model: this.hero, kind: HERO },
            { model: this.effects, kind: EFFECT },
        ];
    }

    /** To be called when all models are complete. */
    prepare() {
        const { look } = this;
        const { pos, lay } = this.hero;
        // `view.frame` = points that have to be in the picture, otherwise the whole subject.
        this.camera = new Camera(this.view.frame?.flat() ?? pos.filter((_, i) => lay[Math.floor(i / 9)] !== LOOSE), this.view);
        this.sky = new Sky(look, this.camera);
        // Lights are placed as seen from the camera: 0 = behind it, -60 = from the left, 180 = towards the viewer.
        const from = ({ side, up }) => {
            const a = (this.camera.yaw + side) * DEGREE, b = up * DEGREE;
            return [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)];
        };
        this.light = {
            direction: from(look.sun),
            sun: light(look.sun.color, look.sun.power),
            size: look.sun.size ?? 0.025,
            rim: from(look.rim ?? { side: 150, up: 25 }),
            rimColor: light(look.rim?.color ?? '#bcd4ff', look.rim?.power ?? 0.5),
            ambient: scale3(light(look.fill ?? look.middle), look.ambient ?? 1),
            lamp: look.lamp ?? 2.2,
        };
        this.hazeColor = scale3(light(look.haze?.color ?? look.low), look.brightness ?? 1);
        return this;
    }

    haze(distance) {
        const { haze } = this.look;
        const size = this.camera.size;
        const from = size * (haze?.from ?? 3), to = size * (haze?.to ?? 22);
        return smooth(from, to, distance) * (haze?.most ?? 0.85);
    }
}
