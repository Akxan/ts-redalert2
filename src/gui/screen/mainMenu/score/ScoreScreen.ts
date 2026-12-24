import { createElement } from "react";
import { Engine } from "@/engine/Engine";
import { SideType } from "@/game/SideType";
import { MusicType } from "@/engine/sound/Music";
import { getMapTitle } from "@/gui/mapTitle";
import { MainMenuScreen } from "@/gui/screen/mainMenu/MainMenuScreen";
import { mapViews, nationOfCountry, placeOf, type MapFlag, type NationSide, type Place, type WorldMap } from "@/gui/shell/world";
import { Task } from "@puzzl/core/lib/async/Task";
import { OperationCanceledError } from "@puzzl/core/lib/async/cancellation/OperationCanceledError";
import { sleep } from "@puzzl/core/lib/async/sleep";
import { WolGameReportResult, type WolGameReport } from "@/network/WolGameReport";
import { landAt } from "./landAt";
import { ResultPage } from "./ResultPage";
import { summarizeScore, type ScoreGame, type ScorePlayer, type ScoreSummary } from "./scoreSummary";
export interface ScoreScreenParams {
    game: ScoreGame;
    /** Nobody after a recording. */
    localPlayer?: ScorePlayer & {
        country?: {
            side: SideType;
        };
    };
    singlePlayer: boolean;
    tournament: boolean;
    /** Known only of a match of one's own, whose speed may have changed on the way. */
    playedSeconds?: number;
    returnTo: {
        screenType: any;
        params: any;
    };
    /** Resolves to true when the recording of the match is stored. */
    recorded?: Promise<boolean>;
    /** Shows a recording once more. */
    watchAgain?(): void;
}
interface WolService {
    getLastGameReport(): WolGameReport | undefined;
}
/** The end of the match decides, but nothing in there may keep the page from opening. */
function getMusicFor({ game, localPlayer }: ScoreScreenParams): MusicType {
    try {
        const { result } = summarizeScore(game, localPlayer);
        return result === WolGameReportResult.Win ? MusicType.Victory : result === WolGameReportResult.Loss ? MusicType.Defeat : MusicType.Score;
    }
    catch (error) {
        console.warn("The end of the match is unknown to the music", error);
        return MusicType.Score;
    }
}
/** Where the battle was. The same place as on the page where the map was chosen. */
function findPlace({ gameOpts }: ScoreGame): Place {
    const fileName = gameOpts?.mapName ?? "";
    let uiName = `NOSTR:${gameOpts?.mapTitle ?? ""}`;
    try {
        uiName = (fileName && Engine.getMapList()?.getByName(fileName)?.uiName) || uiName;
    }
    catch (error) {
        console.warn("The list of the maps is missing", error);
    }
    return placeOf({ fileName, uiName });
}
/** The table takes the whole width of such a window (`result.css`): the battlefield is shown above it. */
const isNarrow = (): boolean => window.innerWidth / window.innerHeight <= 1.5;
/** What a match has brought: day breaks over the battlefield, or it ends. */
export class ScoreScreen extends MainMenuScreen {
    private reportUpdateTask?: Task<void>;
    private params?: ScoreScreenParams;
    private report?: WolGameReport;
    private isRecorded = false;
    constructor(private readonly strings: any, private readonly wolService?: WolService) {
        super();
        this.musicType = MusicType.Score;
    }
    /** @param newParams missing or the same when the menu draws the screen again */
    async onEnter(newParams?: ScoreScreenParams): Promise<void> {
        const isNew = !!newParams && newParams !== this.params;
        const params = (this.params = newParams ?? this.params);
        if (!params) {
            return;
        }
        if (isNew) {
            this.report = undefined;
            this.isRecorded = false;
            void params.recorded?.then((isRecorded) => {
                if (isRecorded && this.params === params) {
                    this.isRecorded = true;
                    this.showPage(params);
                }
            });
        }
        this.title = params.singlePlayer
            ? this.strings.get("GUI:SkirmishScore")
            : this.strings.get("GUI:MultiplayerScore");
        this.musicType = getMusicFor(params);
        this.showPage(params);
        if (this.awaitsReport(params)) {
            this.loadGameReport(params, this.wolService!);
        }
    }
    private awaitsReport({ singlePlayer, localPlayer }: ScoreScreenParams): boolean {
        return !singlePlayer && !!localPlayer && !!this.wolService && !this.report;
    }
    private showPage(params: ScoreScreenParams): void {
        const { controller, strings, report } = this, { game, localPlayer, tournament, returnTo, watchAgain } = params;
        if (!controller || controller.getCurrentScreen() !== this) {
            return;
        }
        const summary = summarizeScore(game, localPlayer, report, params.playedSeconds), { result } = summary;
        const place = findPlace(game), isDecided = result === WolGameReportResult.Win || result === WolGameReportResult.Loss;
        const isWaiting = this.awaitsReport(params) && (tournament || result === undefined);
        const goOn = () => this.controller?.goToScreen(returnTo.screenType, returnTo.params);
        controller.setPage({
            title: this.title!,
            whole: createElement(ResultPage, {
                summary,
                localPlayer,
                side: localPlayer?.country?.side === SideType.Nod ? "soviet" : "allied",
                mapTitle: game.gameOpts ? getMapTitle(game.gameOpts, strings) : "",
                showsRank: tournament && !!report,
                strings,
            }),
            primary: { label: strings.get("GUI:Continue"), onClick: goOn },
            second: watchAgain && { label: strings.get("TS:ReplayAgain"), icon: "play", onClick: () => watchAgain() },
            view: () => ({
                ...mapViews.result(place, result === WolGameReportResult.Win),
                ...(isDecided ? undefined : { daylight: "night", lamp: 0.9 }),
                ...(isNarrow() ? { at: { x: 0.8, y: 0.17 } } : undefined),
            }),
            mark: place,
            tip: isWaiting ? strings.get("GUI:GameResultWaiting") : this.isRecorded ? strings.get("TS:ScoreRecorded") : undefined,
            tipTitle: isWaiting ? strings.get("TS:ScoreServer") : this.isRecorded ? strings.get("TS:ScoreRecording") : undefined,
            keys: [{ key: "Enter", label: strings.get("GUI:Continue") }],
            back: { onClick: goOn },
        });
        void this.paintOutcome(controller.world, params, summary, place);
    }
    /** The flag of the player stands on the battlefield, after a defeat that of the victor. The country around it lights up in the colour of the side that has it now. */
    private async paintOutcome(world: WorldMap, params: ScoreScreenParams, { result, rows }: ScoreSummary, place: Place): Promise<void> {
        const { localPlayer } = params, hasLost = result === WolGameReportResult.Loss;
        const victor = hasLost || !localPlayer ? rows.find(({ winner }) => winner) ?? rows.find(({ player }) => !player.defeated) : rows.find(({ player }) => player === localPlayer);
        const nation = nationOfCountry(victor?.player.country?.name);
        const flag: MapFlag[] = nation && victor ? [{ ...place, nation, colour: victor.color }] : [];
        world.flags(flag);
        if (result !== WolGameReportResult.Win && !hasLost) {
            return;
        }
        const own: NationSide = localPlayer?.country?.side === SideType.Nod ? "soviet" : "allied", other: NationSide = own === "allied" ? "soviet" : "allied";
        const side = hasLost ? other : own;
        try {
            const land = await landAt(place);
            if (land && this.params === params && this.controller?.getCurrentScreen() === this) {
                world.light([{ id: land, side }]);
            }
        }
        catch (error) {
            console.warn("The countries of the map are missing", error);
        }
    }
    private loadGameReport(params: ScoreScreenParams, wolService: WolService): void {
        this.reportUpdateTask?.cancel();
        const task = (this.reportUpdateTask = new Task(async (cancellationToken) => {
            while (true) {
                if (cancellationToken.isCancelled())
                    return;
                const report = wolService.getLastGameReport();
                if (report?.gameId === params.game.id) {
                    this.report = report;
                    this.showPage(params);
                    return;
                }
                await sleep(1000, cancellationToken);
            }
        }));
        task.start().catch((error) => {
            if (!(error instanceof OperationCanceledError)) {
                console.error(error);
            }
        });
    }
    async onLeave(): Promise<void> {
        this.reportUpdateTask?.cancel();
        this.reportUpdateTask = undefined;
        // The finished match takes a lot of memory. Only a redraw, which enters again, still needs it.
        setTimeout(() => {
            if (this.controller?.getCurrentScreen() !== this) {
                this.params = this.report = undefined;
            }
        });
    }
    async onStack(): Promise<void> {
        await this.onLeave();
    }
    onUnstack(): void {
    }
}
