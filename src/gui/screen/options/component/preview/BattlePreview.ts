import { ShadowQuality } from "@/engine/renderable/entity/unit/ShadowQuality";
import { EffectsQuality, PixelFilter, WeatherMode, type QualityProfile } from "@/performance/quality/VisualQuality";
import { dither, hash, noise, PixelPicture, ramps, type Ramp } from "./PixelPicture";
import { getWeatherGround, SpecialWeather } from "./SpecialWeather";
import { VoxelSprite } from "./VoxelSprite";
export interface PreviewSettings {
    profile: QualityProfile;
    detailedModels: boolean;
    shadows: ShadowQuality;
    weather: WeatherMode;
    pixelFilter: PixelFilter;
    gore: boolean;
}
const { ink, steel, olive, red, blue, fire, smoke, earth, ice } = ramps;
/** Share of the pixels on top of things that are white. */
const snowOnThings: Partial<Record<WeatherMode, number>> = { [WeatherMode.Snow]: .8, [WeatherMode.Blizzard]: .9, [WeatherMode.Aurora]: .7, [WeatherMode.FreezingRain]: .35 };
const soldier = [
    "..s..",
    ".sk..",
    ".ggb.",
    "gggbb",
    ".gg..",
    ".gk..",
    "g..k.",
    "k..k.",
];
const soldierColors: Record<string, number> = { s: earth[5], k: ink[1], g: blue[4], b: blue[2] };
/** A few pixels of battlefield that show what the graphics options do. The same settings always give the same picture. */
export class BattlePreview {
    private readonly picture: PixelPicture;
    private readonly cx: number;
    private readonly cy: number;
    private seed = 20001;
    constructor(private readonly settings: PreviewSettings, private readonly width: number, private readonly height: number) {
        this.picture = new PixelPicture(width, height);
        this.cx = Math.floor(width / 2);
        this.cy = Math.floor(height / 2);
    }
    /** The result has twice the size of the scene. */
    render(): PixelPicture {
        const { profile, pixelFilter } = this.settings;
        const props = this.createProps();
        this.drawGround();
        this.drawGroundLight();
        if (this.settings.gore) {
            this.drawBlood();
        }
        const shadows = profile.maxShadowMapSize ? this.settings.shadows : ShadowQuality.Off;
        props.forEach((prop) => prop.castShadow(this.picture, shadows));
        props.forEach((prop) => prop.draw(this.picture, (x, y) => hash(x, y) < (snowOnThings[this.weatherAt(x, y)] ?? 0) ? ice : undefined));
        this.drawSoldiers();
        this.drawShot();
        this.drawExplosion();
        this.drawWeather();
        const filter = profile.postProcess ? pixelFilter : PixelFilter.Off;
        if (filter === PixelFilter.Off) {
            return this.picture.smoothed();
        }
        return this.picture.blocky(filter === PixelFilter.Pixel3 ? 3 : filter === PixelFilter.Pixel2 ? 2 : 1);
    }
    private get tier(): number {
        return this.settings.profile.tier;
    }
    private random(): number {
        this.seed = Math.imul(this.seed, 48271) >>> 0;
        return this.seed / 4294967296;
    }
    /** Random weather is shown as three slices: rain, clear sky, snow. */
    private weatherAt(x: number, y: number): WeatherMode {
        const { weather } = this.settings;
        if (weather !== WeatherMode.Random) {
            return weather;
        }
        const position = (x + (y - this.cy) / 2) / this.width;
        return position < .34 ? WeatherMode.Rain : position < .68 ? WeatherMode.Off : WeatherMode.Snow;
    }
    private createProps(): VoxelSprite[] {
        const { cx, cy } = this;
        const tree = (x: number, y: number, radius: number) => new VoxelSprite(x, y)
            .box(0, 0, 0, 2, 2, 5, earth, 1)
            .ball(1, 1, 5 + radius, radius, olive, 3);
        const props = [
            tree(cx + 6, cy - 26, 5),
            tree(cx - 14, cy - 34, 4),
            tree(cx - 57, cy + 8, 5),
            tree(cx + 52, cy + 27, 5),
            tree(cx + 60, cy - 18, 6),
            this.createTank(cx - 38, cy - 14),
            this.createWreck(cx + 18, cy + 16),
        ];
        if (this.height > 100) {
            props.unshift(tree(cx + 34, cy - 48, 6), tree(cx - 52, cy - 44, 6));
            props.push(tree(cx - 34, cy + 44, 6), tree(cx + 10, cy + 50, 5));
        }
        return props;
    }
    private createTank(x: number, y: number): VoxelSprite {
        const tank = new VoxelSprite(x, y)
            .box(0, 0, 0, 26, 3, 4, smoke, 1)
            .box(0, 11, 0, 26, 3, 4, smoke, 1)
            .box(1, 2, 2, 24, 10, 3, steel, 2)
            .box(7, 3, 5, 11, 8, 4, blue, 3)
            .box(18, 6, 6, 13, 2, 2, steel, 1);
        if (this.settings.detailedModels) {
            for (let wheel = 1; wheel < 25; wheel += 4) {
                tank.box(wheel, 13, 1, 2, 1, 2, steel, 0);
            }
            tank.box(9, 5, 9, 4, 4, 1, steel, 1)
                .box(10, 6, 9, 2, 2, 1, ink, 1)
                .box(7, 9, 9, 1, 1, 8, steel, 1)
                .box(1, 4, 5, 4, 6, 1, smoke, 2)
                .box(12, 10, 6, 3, 1, 2, ice, 2)
                .box(29, 5, 5, 2, 4, 4, ink, 3);
        }
        return tank;
    }
    private createWreck(x: number, y: number): VoxelSprite {
        return new VoxelSprite(x, y)
            .box(0, 0, 0, 18, 3, 3, smoke, 0)
            .box(2, 9, 0, 14, 3, 3, smoke, 0)
            .box(1, 2, 1, 15, 8, 3, smoke, 1)
            .box(4, 3, 4, 6, 6, 2, smoke, 2);
    }
    private drawGround(): void {
        const { cx, cy, picture } = this;
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                const across = y - cy - (x - cx) / 2 - 12;
                const road = Math.abs(across) < 8 + noise(x / 5, y / 4) * 4;
                const patch = noise(x / 15, y / 8) * 1.7 + noise(x / 4, y / 2) * .9;
                const weather = this.weatherAt(x, y);
                let ramp: Ramp = road ? earth : olive;
                let tone = road ? 1 + patch * .8 + (Math.abs(Math.abs(across) - 5) < 1 ? -.7 : 0) : .9 + patch;
                if (weather === WeatherMode.Sand) {
                    ramp = earth;
                    tone += road ? .3 : 1;
                }
                else if (weather === WeatherMode.Snow && dither(x, y, road ? .55 + patch * .15 : .7 + patch * .3)) {
                    ramp = ice;
                    tone = .8 + patch * .8;
                }
                else if (weather === WeatherMode.Storm) {
                    tone -= .8;
                }
                else {
                    ({ ramp, tone } = getWeatherGround(weather, x, y, road, patch, { ramp, tone }));
                }
                const step = Math.floor(tone) + (dither(x, y, tone - Math.floor(tone)) ? 1 : 0);
                picture.set(x, y, ramp[Math.max(0, Math.min(ramp.length - 2, step))]);
                if (!road && ramp !== ice && hash(x, y) > .985) {
                    picture.set(x, y, ramp === earth ? earth[4] : olive[4]);
                }
            }
        }
    }
    private drawGroundLight(): void {
        if (!this.settings.profile.groundLights) {
            return;
        }
        const reach = 26 + this.tier * 4;
        PixelPicture.ellipse(this.cx + 24, this.cy + 22, reach, reach / 2, (x, y, distance) => {
            if (dither(x, y, (1 - distance) * .8)) {
                this.picture.set(x, y, distance < .4 ? fire[4] : distance < .7 ? earth[4] : earth[3]);
            }
        });
    }
    private drawBlood(): void {
        const x = this.cx - 6;
        const y = this.cy + 28;
        PixelPicture.ellipse(x, y, 9, 4, (px, py, distance) => {
            if (dither(px, py, 1.5 - distance * 1.3) && noise(px / 2, py / 2) > distance - .45) {
                this.picture.set(px, py, distance < .5 ? red[2] : red[1]);
            }
        });
        for (let drop = 0; drop < 14; drop++) {
            const away = 8 + this.random() * 14;
            this.picture.set(x - away, y + (this.random() - .5) * away * .7, red[this.random() < .4 ? 3 : 2]);
        }
    }
    private drawSoldiers(): void {
        const { cx, cy } = this;
        const stand = (x: number, y: number) => soldier.forEach((row, line) => [...row].forEach((key, column) => {
            if (soldierColors[key] !== undefined) {
                this.picture.set(x + column, y + line, soldierColors[key]);
            }
        }));
        stand(cx - 46, cy + 16);
        stand(cx - 36, cy + 22);
        // The one that stood too close to the explosion.
        this.picture.rect(cx - 9, cy + 26, 5, 2, blue[3]);
        this.picture.rect(cx - 4, cy + 27, 3, 1, ink[1]);
        this.picture.set(cx - 10, cy + 26, earth[5]);
        if (this.settings.gore) {
            this.picture.rect(cx + 1, cy + 24, 3, 1, ink[1]);
            this.picture.set(cx, cy + 24, red[3]);
            this.picture.rect(cx - 15, cy + 30, 2, 1, blue[4]);
            this.picture.set(cx - 13, cy + 30, red[4]);
            this.picture.set(cx - 5, cy + 27, red[4]);
        }
    }
    private drawShot(): void {
        const x = this.cx - 13;
        const y = this.cy - 2;
        PixelPicture.ellipse(x + 3, y + 1, 5, 3, (px, py, distance) => this.picture.set(px, py, distance < .5 ? fire[6] : distance < .8 ? fire[5] : fire[3]));
        this.picture.rect(x + 2, y - 3, 1, 2, fire[4]);
        this.picture.rect(x + 1, y + 4, 1, 2, fire[4]);
        for (let step = 10; step < 24; step += 2) {
            this.picture.set(x + step, y + step / 2, step % 4 ? fire[5] : fire[4]);
        }
        if (this.tier >= EffectsQuality.Medium) {
            [[-30, 9], [-27, 12], [-33, 12]].forEach(([dx, dy]) => this.picture.rect(this.cx + dx + 8, this.cy + dy, 2, 1, fire[4]));
            this.drawPuff(this.cx - 48, this.cy + 2, 5, earth, 3);
            this.drawPuff(this.cx - 54, this.cy + 1, 4, earth, 2);
        }
        if (this.tier >= EffectsQuality.High) {
            this.drawPuff(x + 7, y - 5, 4, smoke, 5);
            this.drawPuff(x + 1, y - 7, 3, smoke, 4);
        }
    }
    private drawPuff(cx: number, cy: number, radius: number, ramp: Ramp, tone: number): void {
        PixelPicture.ellipse(cx, cy, radius, radius * .85, (x, y, distance) => {
            const light = (cx - x + cy - y) / radius / 1.6;
            if (dither(x, y, 1.9 - distance * 1.5)) {
                this.picture.set(x, y, ramp[Math.max(0, Math.min(ramp.length - 1, Math.round(tone + light + (hash(x >> 1, y >> 1) - .5) * .8)))]);
            }
        });
    }
    private drawExplosion(): void {
        const { tier } = this;
        const x = this.cx + 24;
        const y = this.cy + 15;
        if (tier >= EffectsQuality.Ultra) {
            PixelPicture.ellipse(x, y + 6, 38, 19, (px, py, distance) => {
                if (distance > .9 && dither(px, py, .75)) {
                    this.picture.set(px, py, ice[3]);
                }
            });
        }
        for (let puff = [0, 0, 3, 5, 7, 9][tier] - 1; puff >= 0; puff--) {
            this.drawPuff(x + 2 + puff * 2.4 + Math.sin(puff * 2) * 2, y - 8 - puff * 5.4, 6 + puff * .7, smoke, 1.5 + puff * .35);
        }
        const radius = tier === EffectsQuality.Minimal ? 8 : 11;
        PixelPicture.ellipse(x, y, radius + 2, radius + 1, (px, py, distance) => {
            const angle = Math.atan2(py - y, px - x);
            const edge = distance + noise(angle * 2.5 + 9, distance * 2) * .45;
            if (edge < 1.08) {
                const heat = 6.6 - edge * 5.6;
                this.picture.set(px, py, fire[Math.max(0, Math.min(6, Math.floor(heat) + (dither(px, py, heat - Math.floor(heat)) ? 1 : 0)))]);
            }
        });
        for (let piece = [0, 0, 2, 5, 9, 13][tier]; piece > 0; piece--) {
            const angle = -Math.PI * this.random();
            const away = 13 + this.random() * 20;
            const px = x + Math.cos(angle) * away * 1.3;
            const py = y + Math.sin(angle) * away * .8 + away * away * .012;
            this.picture.rect(px, py, 3, 2, ink[1]);
            this.picture.rect(px, py, 2, 1, piece % 3 ? steel[1] : fire[3]);
            for (let trail = 1; trail < 4 && tier >= EffectsQuality.High; trail++) {
                this.picture.set(px - Math.cos(angle) * trail * 2.4, py - Math.sin(angle) * trail * 2, trail < 3 ? smoke[3] : smoke[2]);
            }
        }
        for (let spark = [0, 5, 12, 22, 34, 50][tier]; spark > 0; spark--) {
            const angle = Math.PI * 2 * this.random();
            const away = radius + this.random() * (10 + tier * 3);
            this.picture.set(x + Math.cos(angle) * away * 1.2, y + Math.sin(angle) * away * .8, fire[3 + Math.floor(this.random() * 4)]);
        }
    }
    private drawWeather(): void {
        const { width, height, picture } = this;
        const density = this.settings.profile.weatherDensity;
        const { fogLayers } = this.settings.profile;
        const drops = Math.round(width * height / 64 * Math.max(.2, density) * (this.settings.weather === WeatherMode.Storm ? 1.5 : 1));
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const weather = this.weatherAt(x, y);
                if (weather === WeatherMode.Fog) {
                    const depth = fogLayers ? .16 + noise(x / 30, y / 9 + fogLayers) * (.2 + fogLayers * .13) : .25;
                    if (dither(x, y, depth)) {
                        picture.set(x, y, steel[depth > .42 ? 3 : 2]);
                    }
                }
                else if (weather === WeatherMode.Sand) {
                    const depth = noise(x / 34, y / 5) * (.25 + density * .3);
                    if (dither(x + (y >> 1), y, depth)) {
                        picture.set(x, y, earth[depth > .3 ? 5 : 4]);
                    }
                }
                else if (weather === WeatherMode.Storm && dither(x, y, .3)) {
                    picture.shade(x, y);
                }
            }
        }
        for (let drop = 0; drop < drops; drop++) {
            const x = Math.floor(this.random() * (width + 10));
            const y = Math.floor(this.random() * (height + 10)) - 6;
            const weather = this.weatherAt(x, y);
            if (weather === WeatherMode.Rain || weather === WeatherMode.Storm) {
                this.drawRainDrop(x, y, weather === WeatherMode.Storm, drop);
            }
            else if (weather === WeatherMode.Snow && drop % 2) {
                picture.rect(x, y, drop % 7 ? 1 : 2, drop % 7 ? 1 : 2, ice[drop % 5 ? 4 : 3]);
            }
        }
        new SpecialWeather(picture, density, () => this.random()).draw(this.settings.weather);
        if (this.settings.weather === WeatherMode.Storm) {
            this.drawLightning();
        }
        if (this.settings.weather === WeatherMode.Random) {
            this.drawSlices();
        }
    }
    private drawRainDrop(x: number, y: number, storm: boolean, index: number): void {
        const length = storm ? 7 : 5;
        for (let step = 0; step < length; step++) {
            this.picture.set(x - (storm ? step * .7 : step / 2), y + step, step > length - 3 ? blue[5] : blue[4]);
        }
        if (index % 3 === 0 && this.settings.profile.weatherDensity > .5) {
            const splashX = Math.floor(this.random() * this.width);
            const splashY = Math.floor(this.random() * this.height);
            if (this.weatherAt(splashX, splashY) !== WeatherMode.Off) {
                this.picture.set(splashX - 1, splashY, blue[4]);
                this.picture.set(splashX + 1, splashY, blue[4]);
            }
        }
    }
    private drawLightning(): void {
        let x = this.cx + 2;
        for (let y = 0; y < this.cy - 12; y++) {
            x += y % 9 < 5 ? -1 : 1.6;
            this.picture.rect(x - 1, y, 4, 1, blue[4]);
            this.picture.rect(x, y, 2, 1, ice[4]);
        }
    }
    private drawSlices(): void {
        for (let y = 0; y < this.height; y++) {
            for (const share of [.34, .68]) {
                this.picture.rect(Math.ceil(share * this.width - (y - this.cy) / 2) - 1, y, 1, 1, ink[0]);
            }
        }
    }
}
