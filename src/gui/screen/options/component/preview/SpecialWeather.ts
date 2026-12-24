import { WeatherMode } from "@/performance/quality/VisualQuality";
import { dither, hash, noise, PixelPicture, ramps, type Ramp } from "./PixelPicture";
const { steel, olive, red, blue, fire, smoke, earth, ice } = ramps;
/** Outer to inner, as in the sky. */
const bow = [red[4], fire[4], fire[5], olive[5], blue[4], blue[3]];
export interface GroundTone {
    ramp: Ramp;
    tone: number;
}
/** What the rarer kinds of weather make of the ground. @param patch soft blotches, 0..2.6 */
export function getWeatherGround(weather: WeatherMode, x: number, y: number, isRoad: boolean, patch: number, plain: GroundTone): GroundTone {
    const { ramp, tone } = plain;
    switch (weather) {
        case WeatherMode.Gale:
            return { ramp, tone: tone + Math.sin(x / 11 + y / 4 + patch * 1.5) * .7 };
        case WeatherMode.Hail:
            return hash(x, y) > .94 ? { ramp: ice, tone: 3 } : { ramp, tone: tone - .7 };
        case WeatherMode.Blizzard: {
            // The road is blown bare in streaks.
            const drift = Math.sin((x + y * 3) / 6 + patch * 2);
            return isRoad && drift < -.2 ? plain : { ramp: ice, tone: 1.2 + drift * .8 + patch * .3 };
        }
        case WeatherMode.FreezingRain:
            if (isRoad) {
                return { ramp: steel, tone: Math.sin((x - y) / 9 + patch) * 1.2 - .2 };
            }
            return noise(x / 2.4, y / 1.6) > .58 ? { ramp: ice, tone: patch * .8 } : { ramp, tone: tone - .3 };
        case WeatherMode.Heat:
            return { ramp: earth, tone: isRoad ? tone + 1.2 : 2 + patch * .9 };
        case WeatherMode.SunShower:
            return { ramp, tone: tone + .5 };
        case WeatherMode.Tornado:
            return { ramp, tone: tone - .7 };
        case WeatherMode.Aurora:
            return { ramp: ice, tone: isRoad ? patch * .3 - .3 : patch * .7 - .3 };
        default:
            return plain;
    }
}
/** The air of the rarer kinds of weather in the preview. */
export class SpecialWeather {
    private readonly painters: Partial<Record<WeatherMode, () => void>> = {
        [WeatherMode.Gale]: () => this.drawGale(),
        [WeatherMode.Hail]: () => this.drawHail(),
        [WeatherMode.Blizzard]: () => this.drawBlizzard(),
        [WeatherMode.FreezingRain]: () => this.drawFreezingRain(),
        [WeatherMode.Heat]: () => this.drawHeat(),
        [WeatherMode.SunShower]: () => this.drawSunShower(),
        [WeatherMode.Tornado]: () => this.drawTornado(),
        [WeatherMode.Aurora]: () => this.drawAurora(),
    };
    constructor(private readonly picture: PixelPicture, private readonly density: number, private readonly random: () => number) { }
    draw(weather: WeatherMode): void {
        this.painters[weather]?.();
    }
    /** Calls back for random places, one per `area` pixels at full density. */
    private scatter(area: number, visit: (x: number, y: number, index: number) => void): void {
        const { width, height } = this.picture;
        const count = Math.ceil(width * height / area * Math.max(.2, Math.min(1.2, this.density)));
        for (let index = 0; index < count; index++) {
            visit(Math.floor(this.random() * width), Math.floor(this.random() * height), index);
        }
    }
    private drawGale(): void {
        const { picture } = this;
        this.scatter(260, (x, y) => {
            const length = 6 + this.random() * 12;
            for (let step = 0; step < length; step++) {
                picture.set(x + step, y + Math.sin(step / 4) * 1.4, step < 3 ? earth[4] : earth[5]);
            }
        });
        this.scatter(330, (x, y, index) => {
            const color = [olive[4], earth[4], fire[3], steel[4]][index % 4];
            picture.rect(x, y, 2, 1, color);
            picture.set(x + (index % 3) - 1, y + 1, color);
        });
    }
    private drawHail(): void {
        const { picture } = this;
        this.scatter(70, (x, y, index) => {
            const size = index % 4 ? 1 : 2;
            picture.rect(x + 1, y - 3, 1, 3, ice[1]);
            picture.rect(x, y, size, size, ice[4]);
            picture.set(x + size - 1, y + size, ice[2]);
        });
    }
    private drawBlizzard(): void {
        const { picture } = this;
        this.scatter(26, (x, y, index) => {
            // Waves with clear gaps between them.
            if (noise(x / 26 + y / 14, y / 26) > .42) {
                picture.rect(x, y, 2 + index % 5, 1, ice[index % 3 ? 4 : 3]);
            }
        });
    }
    private drawFreezingRain(): void {
        const { picture } = this;
        this.scatter(64, (x, y, index) => {
            for (let step = 0; step < 4; step++) {
                picture.set(x - step / 2, y + step, step > 1 ? ice[4] : blue[5]);
            }
            if (index % 4 === 0) {
                picture.rect(x - 4, y + 7, 3, 1, ice[4]);
                picture.set(x - 3, y + 6, ice[4]);
            }
        });
    }
    private drawHeat(): void {
        const { picture } = this;
        const row = new Uint32Array(picture.width);
        for (let y = 0; y < picture.height; y++) {
            row.set(picture.pixels.subarray(y * picture.width, (y + 1) * picture.width));
            for (let x = 0; x < picture.width; x++) {
                const shift = Math.round(Math.sin(y * 1.1 + Math.sin(x / 13) * 2) * (noise(x / 24, y / 12) > .4 ? 1.4 : 0));
                picture.set(x, y, row[Math.max(0, Math.min(picture.width - 1, x + shift))]);
            }
        }
    }
    private drawSunShower(): void {
        const { picture } = this;
        const { width, height } = picture;
        const outer = Math.hypot(width / 2, height) * .8;
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const band = Math.floor((outer - Math.hypot(x - width * .62, y - height * .98)) / 2);
                if (bow[band] !== undefined && dither(x, y, .62 * (1 - y / height))) {
                    picture.set(x, y, bow[band]);
                }
            }
        }
        this.scatter(170, (x, y, index) => {
            for (let step = 0; step < 4; step++) {
                picture.set(x - step / 2, y + step, step === 3 || index % 3 === 0 ? fire[6] : ice[3]);
            }
        });
    }
    private drawTornado(): void {
        const { picture } = this;
        const foot = { x: Math.round(picture.width * .47), y: Math.round(picture.height * .33) };
        for (let y = 0; y <= foot.y; y++) {
            const height = 1 - y / Math.max(1, foot.y);
            const middle = foot.x + Math.sin(height * 3) * 5 - height * 9;
            const half = 2 + height * height * 17;
            for (let x = Math.floor(middle - half); x <= middle + half; x++) {
                const across = (x - middle) / half;
                const turn = Math.sin(across * 2.2 + y * .9) * .8;
                picture.set(x, y, smoke[Math.max(1, Math.min(6, Math.round(3.4 - across * 1.7 + turn)))]);
            }
        }
        PixelPicture.ellipse(foot.x, foot.y, 13, 5, (x, y, distance) => {
            if (dither(x, y, 1.6 - distance * 1.5)) {
                picture.set(x, y, earth[noise(x / 3, y / 2) > .5 ? 5 : 4]);
            }
        });
        for (let piece = 0; piece < 12; piece++) {
            const angle = piece * 2.4;
            picture.rect(foot.x + Math.cos(angle) * (9 + piece), foot.y - 6 - piece * 1.6 + Math.sin(angle) * 4, 2, 1, piece % 3 ? earth[1] : olive[4]);
        }
    }
    private drawAurora(): void {
        const { picture } = this;
        const { width, height } = picture;
        for (let x = 0; x < width; x++) {
            const fold = noise(x / 17, 3) * 1.2 + Math.sin(x / 9) * .12;
            const lower = height * (.18 + fold * .22);
            const rays = noise(x / 2.3, 11);
            for (let y = 0; y < lower; y++) {
                const rise = 1 - y / lower;
                if (dither(x, y, rays * 1.5 - .35 - rise * .4)) {
                    picture.set(x, y, rise < .45 ? olive[rays > .6 ? 5 : 4] : blue[rays > .6 ? 4 : 3]);
                }
            }
        }
        this.scatter(420, (x, y) => picture.set(x, y, ice[4]));
    }
}
