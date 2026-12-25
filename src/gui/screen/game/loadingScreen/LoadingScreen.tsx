import React from 'react';
import classnames from 'classnames';
import { PlayerConnectionStatus } from '@/network/gamestate/PlayerConnectionStatus';
import { NO_TEAM_ID, OBS_COUNTRY_NAME } from '@/game/gameopts/constants';
import { teamName } from '@/gui/screen/mainMenu/lobby/component/seats';
import { motionAllowed } from '@/gui/screen/mainMenu/component/motion';
import { letterSize } from '@/gui/shell/parts/scale';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { Crest } from './Crest';
import { LoadingTips } from './LoadingTips';
import { PixelLettering } from './PixelLettering';
import { PlayerFlag } from './PlayerFlag';
import { flagOf } from './scenery/effects/flags';
import { getPicture, pictureOf } from './scenery/pictures';
import { isLow } from './scenery/fitPicture';
import { SceneryView } from './scenery/SceneryView';
interface Country {
    name: string;
    uiName?: string;
}
export interface PlayerInfo {
    name: string;
    status: PlayerConnectionStatus;
    loadPercent: number;
    country?: Country;
    color: string;
    team: number;
}
export interface Viewport {
    x: number;
    y: number;
    width: number;
    height: number;
}
export interface LoadingScreenProps {
    playerInfos: PlayerInfo[];
    /** Whose progress the gauge shows. Without a name it is that of the first player. */
    playerName?: string;
    countryName: string;
    /** Colour skin of the interface, none for observers. */
    side?: "allied" | "soviet";
    viewport: Viewport;
    strings: {
        get(key: string, ...args: any[]): string;
    };
    countryUiNames: Map<string, string>;
    mapName: string;
    /** Why it takes long. The tips make room for it. */
    note?: string;
    /** The picture can be seen. */
    onShown?(): void;
    /** With other people one need not wait to the end. */
    onLeave?(): void;
}
interface LoadingScreenState {
    /** Page pixels per pixel of the picture. */
    unit: number;
    /** There is little room above the gauge. */
    low: boolean;
}
const countrySpecialUnits = new Map<string, string>()
    .set("Americans", "Name:Para")
    .set("French", "Name:GTGCAN")
    .set("Germans", "Name:TNKD")
    .set("British", "Name:SNIPE")
    .set("Russians", "Name:TTNK")
    .set("Confederation", "Name:TERROR")
    .set("Africans", "Name:DTRUCK")
    .set("Arabs", "Name:DESO")
    .set("Alliance", "Name:BEAGLE");
const countryBriefings = new Map<string, string>()
    .set("Americans", "LoadBrief:USA")
    .set("French", "LoadBrief:French")
    .set("Germans", "LoadBrief:Germans")
    .set("British", "LoadBrief:British")
    .set("Russians", "LoadBrief:Russia")
    .set("Confederation", "LoadBrief:Cuba")
    .set("Africans", "LoadBrief:Lybia")
    .set("Arabs", "LoadBrief:Iraq")
    .set("Alliance", "LoadBrief:Korea");
/** Online games report the status as a number, which says nothing about trouble. */
const troubles = new Map<PlayerConnectionStatus, string>()
    .set(PlayerConnectionStatus.Lagging, "TS:LoadingLagging")
    .set(PlayerConnectionStatus.Disconnected, "TS:LoadingLost");
/** Rim of the crest from light to dark. */
const GOLD = ['#fff0b4', '#f2c25a', '#b97f2c', '#6f431c'], STEEL = ['#eef2f2', '#a9b6bd', '#66747f', '#343d49'];
/** Letters and crest of the country in pixels of the picture, in windows with little room and in others. */
const LETTERS = [20, 29], CREST = [36, 50];
/** More players than this stand in two columns. */
const ONE_COLUMN = 4;
export class LoadingScreen extends React.Component<LoadingScreenProps, LoadingScreenState> {
    state: LoadingScreenState = { unit: 2, low: false };
    private readonly pictureHost = React.createRef<HTMLDivElement>();
    private readonly gaugeHost = React.createRef<HTMLDivElement>();
    private readonly matchHost = React.createRef<HTMLDivElement>();
    private readonly root = React.createRef<HTMLDivElement>();
    private scenery?: SceneryView;
    componentDidMount(): void {
        const { countryName, playerInfos, onShown } = this.props;
        try {
            this.scenery = new SceneryView({
                picture: pictureOf(countryName),
                host: this.pictureHost.current!,
                gaugeHost: this.gaugeHost.current!,
                roomHost: playerInfos.length > 1 ? this.matchHost.current! : undefined,
                moving: motionAllowed(),
                density: getVisualQuality().profile.value.weatherDensity,
                percent: this.percent,
                onFit: (fit, unit) => {
                    this.root.current!.style.setProperty('--unit', `${unit}px`);
                    this.setState({ unit, low: isLow(fit) });
                },
            });
            void this.scenery.shown.then(() => onShown?.());
        }
        catch (error) {
            // The match has to load without its picture as well.
            console.warn('No loading picture', error);
            onShown?.();
        }
    }
    componentDidUpdate({ viewport }: LoadingScreenProps): void {
        this.scenery?.setProgress(this.percent);
        if (viewport !== this.props.viewport) {
            this.scenery?.resize();
        }
    }
    componentWillUnmount(): void {
        this.scenery?.dispose();
    }
    render(): React.ReactElement {
        const { playerInfos, countryName, countryUiNames, side, strings } = this.props, { unit, low } = this.state;
        const briefingKey = countryBriefings.get(countryName), specialUnitKey = countrySpecialUnits.get(countryName);
        const { scene: { colors } } = getPicture(pictureOf(countryName));
        const flag = flagOf(countryName), alone = playerInfos.length === 1, crowded = playerInfos.length > ONE_COLUMN;
        return (<div ref={this.root} className="loading-screen" data-ui-side={side} style={this.getStyle()}>
        <div ref={this.pictureHost} className="loading-picture"/>
        <div className={classnames("loading-panel", { crowded })}>
          <div className="loading-country">
            {flag && <Crest design={flag} size={CREST[low ? 0 : 1]} unit={unit} metal={side === 'soviet' ? STEEL : GOLD} ink={colors.ink}/>}
            <div>
              <PixelLettering className="country-name" text={strings.get(countryUiNames.get(countryName) ?? countryName)} size={LETTERS[low ? 0 : 1]} unit={unit} tones={titleTones(colors.bright, colors.accent)} shadow={colors.ink}/>
              {specialUnitKey && (<div className="loading-weapon">
                  <span className="special-unit-name">{strings.get(specialUnitKey)}</span>
                  {briefingKey && <span className="briefing-text">{strings.get(briefingKey)}</span>}
                </div>)}
            </div>
          </div>
          <div ref={this.matchHost} className={classnames("loading-match", { room: !alone, crowded })}>
            {this.renderHead()}
            <div className={classnames("loading-players", { many: crowded })} style={{ "--rows": Math.ceil(playerInfos.length / 2) } as React.CSSProperties}>
              {alone ? this.renderSingle(playerInfos[0]) : this.renderRoom(playerInfos)}
            </div>
          </div>
          <div ref={this.gaugeHost} className="loading-gauge" role="progressbar" aria-label={strings.get("GUI:LoadingEx")} aria-valuenow={Math.floor(this.percent)}/>
        </div>
        <LoadingTips strings={strings} note={this.props.note} onLeave={this.props.onLeave}/>
      </div>);
    }
    private get percent(): number {
        const { playerInfos, playerName } = this.props;
        return (playerInfos.find(({ name }) => name === playerName) ?? playerInfos[0])?.loadPercent ?? 0;
    }
    private renderHead(): React.ReactElement {
        const { playerInfos, mapName, strings } = this.props, ready = playerInfos.filter(({ loadPercent }) => loadPercent >= 100).length;
        return (<div className="loading-head">
        <span className="map-name">{mapName}</span>
        {playerInfos.length > 1 && <span className="loading-ready">{strings.get("TS:LoadingReady", ready, playerInfos.length)}</span>}
      </div>);
    }
    private renderSingle({ name, country, color }: PlayerInfo): React.ReactElement {
        return (<div className="player-status single" style={{ "--player": color } as React.CSSProperties}>
        {this.renderFlag(country)}
        <span className="player-name">{name}</span>
      </div>);
    }
    private renderRoom(players: PlayerInfo[]): React.ReactElement[] {
        const showTeams = players.every(player => !player.country || player.team !== NO_TEAM_ID);
        return players.map(player => this.renderRow(player, showTeams));
    }
    private renderRow({ name, country, color, loadPercent, team, status }: PlayerInfo, showTeams: boolean): React.ReactElement {
        const { strings } = this.props, trouble = troubles.get(status), ready = loadPercent >= 100;
        return (<div key={name} className={classnames("player-status", { ready, trouble: !!trouble, lost: status === PlayerConnectionStatus.Disconnected })} style={{ "--player": color } as React.CSSProperties}>
        {showTeams && (<span className="player-team">{country && strings.get("GUI:TeamNo", teamName(team))}</span>)}
        {this.renderFlag(country)}
        <span className="player-name">{name}</span>
        <span className="player-bar"><i style={{ transform: `scaleX(${Math.min(1, loadPercent / 100)})` }}/></span>
        <span className="player-load">{trouble ? strings.get(trouble) : `${Math.floor(loadPercent)}%`}</span>
      </div>);
    }
    private renderFlag(country?: Country): React.ReactElement {
        return <PlayerFlag countryName={country?.name ?? OBS_COUNTRY_NAME} textSize={this.textSize} ink={getPicture(pictureOf(this.props.countryName)).scene.colors.ink}/>;
    }
    /** As in the menus, for the part of the window that the match has. */
    private get textSize(): number {
        const { width, height } = this.props.viewport;
        return letterSize(width, height);
    }
    private getStyle(): React.CSSProperties {
        const { viewport: { x, y, width, height }, countryName } = this.props, { scene: { colors } } = getPicture(pictureOf(countryName));
        return {
            left: x, top: y, width, height,
            fontSize: this.textSize,
            '--ink': colors.ink, '--accent': colors.accent, '--bright': colors.bright, '--text': colors.text,
        } as React.CSSProperties;
    }
}
const knownTones = new Map<string, readonly string[]>();
/** The same array for the same colours, so that the lettering is painted once. */
function titleTones(bright: string, accent: string): readonly string[] {
    const key = bright + accent;
    let tones = knownTones.get(key);
    if (!tones) {
        knownTones.set(key, tones = ['#ffffff', bright, bright, `color-mix(in oklab, ${bright} 55%, ${accent})`, accent]);
    }
    return tones;
}
