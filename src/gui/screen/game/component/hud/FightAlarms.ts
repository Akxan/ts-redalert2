import * as THREE from "three";
import * as jsx from "@/gui/jsx/jsx";
import { UiObject } from "@/gui/UiObject";
import { HtmlContainer } from "@/gui/HtmlContainer";
import type { UiComponentProps } from "@/gui/jsx/UiComponent";
import { contains, getRimDistance, placeAtEdge, shrink, type Point, type Rect } from "@/gui/screen/game/alarm/alarmPlaces";
import type { Fight, FightWatch } from "@/gui/screen/game/alarm/FightWatch";
import type { KeyNames } from "@/gui/screen/game/component/hud/ControlHints";
import { ALARM_GAP, ALARM_TILE, AlarmSign, type AlarmText } from "@/gui/screen/game/component/hud/AlarmSign";
import { HudPart } from "@/gui/screen/game/component/hud/HudPart";
import { getSidebarIcons } from "@/gui/screen/game/component/hud/icons/SidebarIcons";
import { RosterIcons, type CameoSource } from "@/gui/screen/game/component/hud/roster/RosterIcons";
import { KeyCommandType } from "@/gui/screen/game/worldInteraction/keyboard/KeyCommandType";
import { isUiMotionOn } from "@/engine/gfx/pixel/UiMotion";
/** More of them would tell the player nothing new. */
const MOST_SIGNS = 4;
/** Milliseconds for which a sign says in words what has happened. */
const TEXT_TIME = 6000;
/** So far inside of the view a place counts as seen. */
const SEEN_EDGE = 36;
/** Milliseconds after which a sign has gone two thirds of its way. */
const GLIDE = 90;
interface PointerInput {
    pointer: Point;
    button: number;
    isTouch: boolean;
}
interface FightAlarmsProps extends UiComponentProps, CameoSource {
    zIndex?: number;
    /** The battlefield on the screen. */
    view: Rect;
    keyNames: KeyNames;
    /** Other parts of the interface that lie on the battlefield. */
    getObstacles: () => Rect[];
    /** Name of the unit and of its build icon. */
    describe: (victim: any) => { name: string; cameo: string };
    /** The player hears of a fight for the first time. */
    onNews: (fight: Fight) => void;
    onSignClick: (fight: Fight) => void;
    strings: {
        get: (key: string, ...args: unknown[]) => string;
    };
}
/** Signs at the edge of the battlefield: there, out of sight, somebody is being attacked. A click leads to the place. */
export class FightAlarms extends HudPart<FightAlarmsProps> {
    declare private board: UiObject;
    private readonly icons = new RosterIcons(this.props);
    private signs: AlarmSign[] = [];
    private watch?: FightWatch;
    private project: (tile: any) => Point = () => ({ x: 0, y: 0 });
    private pointer?: Point;
    private lastPicture?: number;
    createUiObject(): UiObject {
        const root = new UiObject(new THREE.Object3D(), new HtmlContainer());
        root.setZIndex(this.props.zIndex ?? 0);
        return root;
    }
    defineChildren(): jsx.JsxElement[] {
        return [jsx.jsx("container", {
            ref: (board: UiObject) => (this.board = board),
            onClick: ({ pointer, button, isTouch }: PointerInput) => {
                const sign = this.find(pointer);
                if (sign && (button === 0 || isTouch)) {
                    this.props.onSignClick(sign.fight);
                }
            },
            onMouseMove: ({ pointer, isTouch }: PointerInput) => (this.pointer = isTouch ? undefined : { ...pointer }),
            onMouseLeave: () => (this.pointer = undefined),
        })];
    }
    /** @param project Finds a tile on the screen, or beyond its edges */
    setWatch(watch: FightWatch, project: (tile: any) => Point): void {
        this.watch = watch;
        this.project = project;
    }
    /** Whether the battlefield cannot be reached at this point of the screen. */
    covers(point: Point): boolean {
        return this.getUiObject().isVisible() && !!this.find(point);
    }
    private find(point: Point): AlarmSign | undefined {
        return this.signs.find((sign) => sign.contains(point));
    }
    protected animate(now: number): void {
        const { watch } = this, elapsed = now - (this.lastPicture ?? now);
        this.lastPicture = now;
        if (!watch) {
            return;
        }
        watch.update(now);
        this.addSigns(watch, now);
        if (this.signs.length) {
            this.moveSigns(watch, now, isUiMotionOn() ? Math.exp(-elapsed / GLIDE) : 0);
        }
    }
    private addSigns({ fights }: FightWatch, now: number): void {
        for (const fight of fights) {
            if (this.signs.length < MOST_SIGNS && !this.signs.some((sign) => sign.fight === fight) && !contains(this.props.view, this.project(fight.tile))) {
                const sign = new AlarmSign(fight);
                this.signs.push(sign);
                this.board.add(sign.object);
                this.board.get3DObject()!.add(sign.hitArea.mesh);
                if (!fight.isKnown) {
                    fight.isKnown = true;
                    sign.textUntil = now + TEXT_TIME;
                    this.props.onNews(fight);
                }
            }
        }
    }
    /** @param rest Share of its way that every sign still has before it after this picture */
    private moveSigns(watch: FightWatch, now: number, rest: number): void {
        const { view, getObstacles } = this.props, obstacles = getObstacles();
        const newest = watch.fights[watch.fights.length - 1], frame = shrink(view, ALARM_GAP), seen = shrink(view, SEEN_EDGE);
        const hovered = this.pointer && this.find(this.pointer);
        for (const sign of this.signs) {
            const { fight } = sign, target = this.project(fight.tile), isOpen = watch.fights.includes(fight) && !contains(seen, target);
            const place = placeAtEdge(target, frame, ALARM_TILE, obstacles);
            const angle = Math.atan2(target.y - place.y - ALARM_TILE.height / 2, target.x - place.x - ALARM_TILE.width / 2);
            obstacles.push({ x: place.x - ALARM_GAP, y: place.y - ALARM_GAP, width: ALARM_TILE.width + 2 * ALARM_GAP, height: ALARM_TILE.height + 2 * ALARM_GAP });
            this.paint(sign, fight === newest);
            sign.move({ place, angle, rest, isOpen, now, heat: watch.getHeat(fight), rim: getRimDistance(ALARM_TILE, angle), isTextOpen: now < sign.textUntil || sign === hovered, isHovered: sign === hovered, view, hasMotion: isUiMotionOn() });
        }
        if (this.signs.some(({ isGone }) => isGone)) {
            this.signs.filter(({ isGone }) => isGone).forEach((sign) => this.removeSign(sign));
            this.signs = this.signs.filter(({ isGone }) => !isGone);
        }
    }
    private paint(sign: AlarmSign, isNewest: boolean): void {
        const { fight: { victim, victims } } = sign, { describe, strings, keyNames } = this.props, { name, cameo } = describe(victim);
        const health = victim.isDestroyed ? 0 : victim.healthTrait.health / 100;
        sign.paintPicture([cameo, getSidebarIcons().revision].join(), health, (ctx, width, height) => this.icons.draw(ctx, { cameo, branch: undefined }, width, height));
        const others = victims.size - 1, text: AlarmText = {
            title: others ? strings.get("TS:AlarmSeveral", name, others) : strings.get(victim.isDestroyed ? "TS:AlarmLost" : "TS:AlarmOne", name),
            // The key leads to the newest place.
            key: isNewest ? keyNames.get(KeyCommandType.CenterOnRadarEvent) : undefined,
            action: strings.get("TS:AlarmLook"),
        };
        sign.paintText(text);
    }
    private removeSign(sign: AlarmSign): void {
        this.board.remove(sign.object);
        sign.object.destroy();
        sign.dispose();
    }
    onDispose(): void {
        this.signs.forEach((sign) => sign.dispose());
        this.signs = [];
    }
}
