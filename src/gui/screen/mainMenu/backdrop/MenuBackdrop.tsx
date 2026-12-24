import React from "react";
import { WeatherKind } from "@/engine/vfx/WeatherInfo";
import { WeatherMode } from "@/performance/quality/VisualQuality";
import type { BoxedVar } from "@/util/BoxedVar";
import type { OriginalSounds } from "@/engine/sound/OriginalSounds";
import type { AudioOutput } from "@/engine/vfx/sound/SoundDesk";
import { MenuVideo } from "../component/MenuVideo";
import { BackdropPlayer, PIXEL_SCALE, type PlayerSettings } from "./BackdropPlayer";
import { SoundHint } from "./SoundHint";
const PREF_KEY = "_r_menuBackdrop";
const MIN_WIDTH = 160;
const MIN_HEIGHT = 140;
/** The part of the graphics options that the scene follows. */
export interface BackdropOptions {
    readonly weather: BoxedVar<WeatherMode>;
    readonly gore: BoxedVar<boolean>;
    readonly screenShake: BoxedVar<boolean>;
}
export interface BackdropPrefs {
    getItem(key: string): string | undefined;
    setItem(key: string, value: string): boolean;
}
/** The part of the audio system that the scene uses. */
export interface BackdropAudio extends AudioOutput {
    /** False until the browser lets the page be heard. */
    readonly isAwake: BoxedVar<boolean>;
}
export interface MenuBackdropProps {
    /** Size of the picture area in CSS pixels. */
    width: number;
    height: number;
    /** False while another screen covers the picture area. */
    active: boolean;
    videoSrc?: string | File;
    strings?: { get(key: string): string };
    prefs?: BackdropPrefs;
    options?: BackdropOptions;
    audio?: BackdropAudio;
    /** What the player has himself. */
    originals?: OriginalSounds;
}
interface MenuBackdropState {
    showVideo: boolean;
    failed: boolean;
}
interface DebugWindow extends Window {
    __ra2debug?: Record<string, unknown>;
}
const PINNED: Partial<Record<WeatherMode, WeatherKind>> = {
    [WeatherMode.Off]: WeatherKind.Clear,
    [WeatherMode.Rain]: WeatherKind.Rain,
    [WeatherMode.Storm]: WeatherKind.Storm,
    [WeatherMode.Fog]: WeatherKind.Fog,
    [WeatherMode.Snow]: WeatherKind.Snow,
    [WeatherMode.Sand]: WeatherKind.Sand,
    [WeatherMode.Gale]: WeatherKind.Gale,
    [WeatherMode.Hail]: WeatherKind.Hail,
    [WeatherMode.Blizzard]: WeatherKind.Blizzard,
    [WeatherMode.FreezingRain]: WeatherKind.FreezingRain,
    [WeatherMode.Heat]: WeatherKind.Heat,
    [WeatherMode.SunShower]: WeatherKind.SunShower,
    [WeatherMode.Tornado]: WeatherKind.Tornado,
    [WeatherMode.Aurora]: WeatherKind.Aurora,
};
/** Picture area of the main menu: the living battlefield, or the original video if the player prefers it. */
export class MenuBackdrop extends React.Component<MenuBackdropProps, MenuBackdropState> {
    private readonly canvas = React.createRef<HTMLCanvasElement>();
    private player: BackdropPlayer | undefined;
    /** The player that has got its sounds. */
    private hearing: BackdropPlayer | undefined;
    constructor(props: MenuBackdropProps) {
        super(props);
        this.state = { showVideo: !!props.videoSrc && props.prefs?.getItem(PREF_KEY) === "video", failed: false };
    }
    componentDidMount(): void {
        const { options } = this.props;
        options?.weather.onChange.subscribe(this.applySettings);
        options?.gore.onChange.subscribe(this.applySettings);
        options?.screenShake.onChange.subscribe(this.applySettings);
        this.props.audio?.isAwake.onChange.subscribe(this.addSound);
        this.syncPlayer();
    }
    componentDidUpdate(): void {
        this.syncPlayer();
    }
    componentWillUnmount(): void {
        const { options } = this.props;
        options?.weather.onChange.unsubscribe(this.applySettings);
        options?.gore.onChange.unsubscribe(this.applySettings);
        options?.screenShake.onChange.unsubscribe(this.applySettings);
        this.props.audio?.isAwake.onChange.unsubscribe(this.addSound);
        this.dropPlayer();
    }
    private get settings(): PlayerSettings {
        const { options } = this.props;
        return {
            gore: options?.gore.value ?? true,
            shake: options?.screenShake.value ?? true,
            weather: options ? PINNED[options.weather.value] : undefined,
        };
    }
    private readonly applySettings = (): void => {
        this.player?.apply(this.settings);
    };
    /** Creates the player when the scene is first seen and drops it as soon as the video takes over. */
    private syncPlayer(): void {
        const canvas = this.canvas.current;
        if (!canvas || this.state.showVideo || this.state.failed) {
            this.dropPlayer();
            return;
        }
        if (!this.player && this.props.active) {
            try {
                this.player = new BackdropPlayer(canvas, this.settings, this.fail, this.addSound);
                this.debug = this.player;
            }
            catch (error) {
                console.error("The menu backdrop is not available", error);
                this.fail();
                return;
            }
        }
        this.player?.setActive(this.props.active);
    }
    /** Loads the sounds as soon as there is a picture to hear and somebody who can hear it. */
    private readonly addSound = async (): Promise<void> => {
        const { player, props: { audio, originals } } = this;
        if (!player?.isShown || !audio?.isAwake.value || this.hearing === player) {
            return;
        }
        this.hearing = player;
        try {
            const { createMenuSound } = await import("./sound/MenuSound");
            if (this.player === player) {
                player.listen(createMenuSound(audio, originals));
            }
        }
        catch (error) {
            console.warn("The menu backdrop stays silent", error);
        }
    };
    private dropPlayer(): void {
        if (this.player) {
            this.player.dispose();
            this.player = undefined;
            this.debug = undefined;
        }
    }
    private set debug(player: BackdropPlayer | undefined) {
        const root = ((window as DebugWindow).__ra2debug ??= {});
        root.menuBackdrop = player;
    }
    private readonly fail = (): void => {
        this.setState({ failed: true });
    };
    private readonly toggle = (): void => {
        const showVideo = !this.state.showVideo;
        this.props.prefs?.setItem(PREF_KEY, showVideo ? "video" : "scene");
        this.setState({ showVideo });
    };
    private column(event: React.PointerEvent<HTMLElement> | React.MouseEvent<HTMLElement>): number {
        const box = event.currentTarget.getBoundingClientRect();
        return box.width > 0 ? Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) : 0.5;
    }
    render(): React.ReactNode {
        const { width, height, active, videoSrc, strings, audio } = this.props;
        const { showVideo, failed } = this.state;
        const columns = Math.ceil(width / PIXEL_SCALE);
        const rows = Math.ceil(height / PIXEL_SCALE);
        const sceneFits = columns >= MIN_WIDTH && rows >= MIN_HEIGHT;
        const label = strings?.get(showVideo ? "TS:MenuShowScene" : "TS:MenuShowVideo") ?? "";
        return (
            <div className="menu-backdrop" style={{ width, height }}>
                {!showVideo && !failed && sceneFits && (
                    <canvas
                        ref={this.canvas}
                        className="menu-backdrop-scene"
                        width={columns}
                        height={rows}
                        style={{ width: columns * PIXEL_SCALE, height: rows * PIXEL_SCALE }}
                        onPointerMove={(event) => this.player?.lookAt(this.column(event))}
                        onPointerLeave={() => this.player?.lookAt(0.5)}
                        onClick={(event) => this.player?.strike(this.column(event))}
                    />
                )}
                {(showVideo || (failed && !!videoSrc)) && active && <MenuVideo src={videoSrc} width={width} height={height} />}
                {audio && active && <SoundHint isAwake={audio.isAwake} text={strings?.get("TS:MenuClickForSound") ?? ""} />}
                {videoSrc && !failed && sceneFits && (
                    <button
                        type="button"
                        className={"menu-backdrop-switch " + (showVideo ? "to-scene" : "to-video")}
                        data-r-tooltip={label}
                        aria-label={label}
                        onClick={this.toggle}
                    />
                )}
            </div>
        );
    }
}
