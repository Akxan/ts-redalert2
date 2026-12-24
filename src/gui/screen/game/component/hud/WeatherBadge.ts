import * as THREE from "three";
import { UiObject } from "@/gui/UiObject";
import { HtmlContainer } from "@/gui/HtmlContainer";
import type { UiComponentProps } from "@/gui/jsx/UiComponent";
import type { Rect } from "@/gui/screen/game/alarm/alarmPlaces";
import { HudPart } from "@/gui/screen/game/component/hud/HudPart";
import { getActiveHudTheme } from "@/gui/screen/game/component/hud/HudTheme";
import { CanvasLayer, cropRectGeometry } from "@/engine/gfx/pixel/CanvasLayer";
import { drawPixelIcon, drawPixelPanel, fitText, HUD_FONT } from "@/engine/gfx/pixel/PixelPainter";
import { WeatherIcons, type PixelIcon, type WeatherIconName } from "@/engine/gfx/pixel/PixelIcons";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
import { isUiMotionOn } from "@/engine/gfx/pixel/UiMotion";
import { currentWeather, WeatherKind, type WeatherInfo } from "@/engine/vfx/WeatherInfo";
type WeatherBadgeProps = UiComponentProps & {
    x?: number;
    y?: number;
    zIndex?: number;
    strings: {
        get: (key: string) => string;
    };
};
interface WeatherLook {
    icon: WeatherIconName;
    label: string;
    /** Accent, body and shade of the icon. */
    colors: readonly [
        string,
        string,
        string
    ];
}
/** Room for "Tormenta eléctrica". The panel itself is only as wide as its word. */
export const WEATHER_BADGE_WIDTH = 148;
const MIN_WIDTH = 90;
const HEIGHT = 36;
const ICON_SCALE = 2;
const ICON_SIZE = 11 * ICON_SCALE;
const TEXT_LEFT = 36;
const PADDING = 8;
const WIND_STEPS = 3;
const CALM = 0.08;
const READ_INTERVAL = 250;
const FRAME_INTERVAL = 420;
const REVEAL_STEPS = 5;
const REVEAL_INTERVAL = 40;
const NEWS_TIME = 2600;
const { ink, steel, amber, blue, green, snow, earth } = PixelRamps;
const looks: Record<WeatherKind, WeatherLook> = {
    [WeatherKind.Clear]: { icon: "clear", label: "TS:WeatherClear", colors: [amber[3], amber[4], amber[2]] },
    [WeatherKind.Cloudy]: { icon: "cloudy", label: "TS:WeatherCloudy", colors: [steel[3], steel[3], steel[1]] },
    [WeatherKind.Rain]: { icon: "rain", label: "TS:WeatherRain", colors: [blue[4], steel[2], steel[1]] },
    [WeatherKind.Storm]: { icon: "storm", label: "TS:WeatherStorm", colors: [amber[4], steel[1], steel[0]] },
    [WeatherKind.Fog]: { icon: "fog", label: "TS:WeatherFog", colors: [steel[3], steel[3], steel[1]] },
    [WeatherKind.Snow]: { icon: "snow", label: "TS:WeatherSnow", colors: [snow[3], snow[4], snow[1]] },
    [WeatherKind.Sand]: { icon: "sand", label: "TS:WeatherSand", colors: [earth[4], earth[5], earth[3]] },
    [WeatherKind.Gale]: { icon: "gale", label: "TS:WeatherGale", colors: [steel[2], steel[4], green[3]] },
    [WeatherKind.Hail]: { icon: "hail", label: "TS:WeatherHail", colors: [snow[4], steel[1], snow[0]] },
    [WeatherKind.Blizzard]: { icon: "blizzard", label: "TS:WeatherBlizzard", colors: [snow[4], snow[1], snow[1]] },
    [WeatherKind.FreezingRain]: { icon: "freezing", label: "TS:WeatherFreezingRain", colors: [blue[5], steel[2], snow[2]] },
    [WeatherKind.Heat]: { icon: "heat", label: "TS:WeatherHeat", colors: [amber[2], amber[4], amber[1]] },
    [WeatherKind.SunShower]: { icon: "sunShower", label: "TS:WeatherSunShower", colors: [amber[3], steel[3], blue[4]] },
    [WeatherKind.Tornado]: { icon: "tornado", label: "TS:WeatherTornado", colors: [steel[1], steel[3], earth[4]] },
    [WeatherKind.Aurora]: { icon: "aurora", label: "TS:WeatherAurora", colors: [green[4], blue[4], snow[2]] },
};
const windToRight: PixelIcon = [
    ".....a..",
    ".....aa.",
    "aaaaaaaa",
    ".....aa.",
    ".....a..",
];
const windToLeft: PixelIcon = windToRight.map((row) => [...row].reverse().join(""));
/** Signed wind force in steps, 0 = calm, positive blows to the right. */
export function getWindStep(wind: number): number {
    const force = Math.abs(wind);
    return force < CALM ? 0 : Math.sign(wind) * Math.min(WIND_STEPS, Math.ceil(force * WIND_STEPS));
}
/** Small panel at the edge of the radar: what the sky does and where the wind blows. Hidden while there is no weather. */
export class WeatherBadge extends HudPart<WeatherBadgeProps> {
    declare private layer: CanvasLayer;
    declare private badge: UiObject;
    private kind?: WeatherKind;
    private windStep = 0;
    private frame = 0;
    private lastRead?: number;
    private openStep = 0;
    private lastStep = 0;
    private changedAt = 0;
    private isNews = false;
    private width = MIN_WIDTH;
    createUiObject(): UiObject {
        const { x = 0, y = 0, zIndex = 0 } = this.props;
        const root = new UiObject(new THREE.Object3D(), new HtmlContainer());
        root.setPosition(x, y);
        root.setZIndex(zIndex);
        this.layer = new CanvasLayer(WEATHER_BADGE_WIDTH, HEIGHT);
        this.badge = new UiObject(this.layer.mesh);
        this.badge.setVisible(false);
        root.add(this.badge);
        return root;
    }
    defineChildren() {
        return [];
    }
    protected animate(now: number): void {
        if (this.lastRead === undefined || now - this.lastRead >= READ_INTERVAL) {
            this.lastRead = now;
            this.read(currentWeather.value, now);
        }
        this.slide(now, currentWeather.value?.kind === this.kind && this.kind !== undefined);
    }
    /** On the screen. */
    getBounds(): Rect | undefined {
        const { x, y } = this.getUiObject().getPosition();
        return this.badge.isVisible() ? { x, y, width: WEATHER_BADGE_WIDTH, height: HEIGHT } : undefined;
    }
    private read(weather: WeatherInfo | undefined, now: number): void {
        if (!weather || (weather.kind !== this.kind && this.openStep > 0)) {
            return;
        }
        const frames = WeatherIcons[looks[weather.kind].icon].length;
        const frame = isUiMotionOn() ? Math.floor(now / FRAME_INTERVAL) % frames : 0;
        const windStep = getWindStep(weather.wind);
        if (weather.kind !== this.kind) {
            this.changedAt = now;
        }
        const isNews = now - this.changedAt < NEWS_TIME;
        if (weather.kind !== this.kind || frame !== this.frame || windStep !== this.windStep || isNews !== this.isNews) {
            this.kind = weather.kind;
            this.frame = frame;
            this.windStep = windStep;
            this.isNews = isNews;
            this.paint(looks[weather.kind]);
        }
    }
    /** The badge slides out of the sidebar. New weather first pushes the old badge back in. */
    private slide(now: number, open: boolean): void {
        const target = open ? REVEAL_STEPS : 0;
        if (this.openStep === target) {
            return;
        }
        if (!isUiMotionOn()) {
            this.openStep = target;
        }
        else if (now - this.lastStep >= REVEAL_INTERVAL) {
            this.lastStep = now;
            this.openStep += Math.sign(target - this.openStep);
        }
        const visibleWidth = 2 * Math.round((this.width * this.openStep) / REVEAL_STEPS / 2);
        const isVisible = this.openStep > 0;
        if (isVisible !== this.badge.isVisible()) {
            this.badge.setVisible(isVisible);
        }
        cropRectGeometry(this.layer.mesh.geometry, WEATHER_BADGE_WIDTH, 0, visibleWidth);
        this.badge.setPosition(WEATHER_BADGE_WIDTH - visibleWidth, 0);
        if (this.openStep === 0) {
            this.lastRead = undefined;
        }
    }
    private paint({ icon, label, colors }: WeatherLook): void {
        const { ctx } = this.layer;
        const theme = getActiveHudTheme();
        ctx.font = `500 12px ${HUD_FONT}`;
        const text = fitText(ctx, this.props.strings.get(label), WEATHER_BADGE_WIDTH - TEXT_LEFT - PADDING);
        this.width = 2 * Math.ceil(Math.max(MIN_WIDTH, TEXT_LEFT + ctx.measureText(text).width + PADDING) / 2);
        this.layer.clear();
        drawPixelPanel(ctx, 0, 0, this.width, HEIGHT, this.isNews ? { ...theme.panel, light: theme.accent[4], dark: theme.accent[2] } : theme.panel);
        const art = WeatherIcons[icon][this.frame];
        drawPixelIcon(ctx, art, 8, 7 + Math.floor((ICON_SIZE - art.length * ICON_SCALE) / 2), ICON_SCALE, colors);
        ctx.textBaseline = "middle";
        ctx.fillStyle = theme.text;
        ctx.fillText(text, TEXT_LEFT, 13);
        this.paintWind();
        this.layer.commit();
    }
    private paintWind(): void {
        const { ctx } = this.layer;
        const force = Math.abs(this.windStep);
        drawPixelIcon(ctx, this.windStep < 0 ? windToLeft : windToRight, TEXT_LEFT, 20, 2, [force ? steel[4] : steel[0]]);
        for (let i = 0; i < WIND_STEPS; i++) {
            ctx.fillStyle = i < force ? steel[3] : ink[4];
            ctx.fillRect(TEXT_LEFT + 22 + i * 8, 22, 6, 6);
        }
    }
    onDispose(): void {
        this.layer.dispose();
    }
}
