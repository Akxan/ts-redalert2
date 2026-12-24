import { jsx } from "@/gui/jsx/jsx";
import { HtmlView } from "@/gui/jsx/HtmlView";
import { ScoreTable, ScoreTableProps } from "@/gui/screen/mainMenu/score/ScoreTable";
import { SideType } from "@/game/SideType";
import { MusicType } from "@/engine/sound/Music";
import { MainMenuScreen } from "@/gui/screen/mainMenu/MainMenuScreen";
import { Task } from "@puzzl/core/lib/async/Task";
import { OperationCanceledError } from "@puzzl/core/lib/async/cancellation/OperationCanceledError";
import { sleep } from "@puzzl/core/lib/async/sleep";
import type { HtmlReactElement } from "@/gui/HtmlReactElement";
import { WolGameReportResult, type WolGameReport } from "@/network/WolGameReport";
import { summarizeScore, type ScoreGame, type ScorePlayer } from "./scoreSummary";
interface ScoreScreenParams {
    game: ScoreGame;
    localPlayer: ScorePlayer & {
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
}
interface WolService {
    getLastGameReport(): WolGameReport | undefined;
}
interface SideAssets {
    img: string;
    pal: string;
    skin: ScoreTableProps["side"];
}
const alliedAssets: SideAssets = { img: "mpascrnl.shp", pal: "mpascrn.pal", skin: "allied" };
const sideAssets = new Map<SideType, SideAssets>([
    [SideType.GDI, alliedAssets],
    [SideType.Nod, { img: "mpsscrnl.shp", pal: "mpsscrn.pal", skin: "soviet" }],
]);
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
export class ScoreScreen extends MainMenuScreen {
    private strings: any;
    private jsxRenderer: any;
    private wolService?: WolService;
    private scoreTable?: HtmlReactElement<ScoreTableProps>;
    private reportUpdateTask?: Task<void>;
    private params?: ScoreScreenParams;
    constructor(strings: any, jsxRenderer: any, wolService?: WolService) {
        super();
        this.strings = strings;
        this.jsxRenderer = jsxRenderer;
        this.wolService = wolService;
        this.musicType = MusicType.Score;
    }
    /** @param newParams missing or the same when the window changes its size and the menu draws the screen again */
    async onEnter(newParams?: ScoreScreenParams): Promise<void> {
        const isNew = !!newParams && newParams !== this.params;
        const params = (this.params = newParams ?? this.params);
        if (!params) {
            return;
        }
        this.title = params.singlePlayer
            ? this.strings.get("GUI:SkirmishScore")
            : this.strings.get("GUI:MultiplayerScore");
        this.musicType = getMusicFor(params);
        this.controller.toggleMainVideo(false);
        const { wolService } = this;
        const awaitsReport = !params.singlePlayer && !!wolService;
        this.initView(params, awaitsReport, isNew);
        if (awaitsReport) {
            this.loadGameReport(params.game, wolService!);
        }
    }
    private initView({ game, localPlayer, tournament, playedSeconds, returnTo }: ScoreScreenParams, awaitsReport: boolean, animate: boolean): void {
        this.controller.setSidebarButtons([
            {
                label: this.strings.get("GUI:Continue"),
                tooltip: this.strings.get("STT:MPScoreButtonContinue"),
                isBottom: true,
                isWayBack: true,
                onClick: () => {
                    this.controller?.goToScreen(returnTo.screenType, returnTo.params);
                },
            },
        ]);
        this.controller.showSidebarButtons();
        const { img, pal, skin } = sideAssets.get(localPlayer.country?.side ?? SideType.GDI) ?? alliedAssets;
        const props: ScoreTableProps = {
            game,
            localPlayer,
            side: skin,
            tournament,
            playedSeconds,
            awaitsReport,
            animate,
            strings: this.strings,
        };
        const [component] = this.jsxRenderer.render(jsx("container", { width: "100%", height: "100%" }, jsx("sprite", { image: img, palette: pal }), jsx(HtmlView, {
            width: "100%",
            height: "100%",
            component: ScoreTable,
            innerRef: (ref: HtmlReactElement<ScoreTableProps>) => (this.scoreTable = ref),
            props,
        })));
        this.controller.setMainComponent(component);
    }
    private loadGameReport(game: ScoreGame, wolService: WolService): void {
        this.reportUpdateTask?.cancel();
        const task = (this.reportUpdateTask = new Task(async (cancellationToken) => {
            while (true) {
                if (cancellationToken.isCancelled())
                    return;
                const report = wolService.getLastGameReport();
                if (report?.gameId === game.id) {
                    this.scoreTable?.applyOptions(options => {
                        options.gameReport = report;
                    });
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
        if (this.reportUpdateTask) {
            this.reportUpdateTask.cancel();
            this.reportUpdateTask = undefined;
        }
        await this.controller.hideSidebarButtons();
        // The finished match takes a lot of memory. Only a redraw, which enters again, still needs it.
        setTimeout(() => {
            if (this.controller.getCurrentScreen() !== this) {
                this.params = this.scoreTable = undefined;
            }
        });
    }
    async onStack(): Promise<void> {
        await this.onLeave();
    }
    onUnstack(): void {
    }
}
