import { Renderer } from "@/engine/gfx/Renderer";
import { Engine } from "@/engine/Engine";
import { getOutputScale } from "@/engine/gfx/OutputScale";
import { ChatHistory } from "@/gui/chat/ChatHistory";
import { UiScene } from "@/gui/UiScene";
import { ChatRecipientType } from "@/network/chat/ChatMessage";
import { LobbyType, SlotType, SlotOccupation, PlayerStatus } from "@/gui/screen/mainMenu/lobby/component/viewmodel/lobby";
import { MainMenu } from "@/gui/screen/mainMenu/component/MainMenu";
import { Rules } from "@/game/rules/Rules";
import { LobbyForm } from "@/gui/screen/mainMenu/lobby/component/LobbyForm";
import { UiAnimationLoop } from "@/engine/UiAnimationLoop";
import { JsxRenderer } from "@/gui/jsx/JsxRenderer";
import { CompositeDisposable } from "@/util/disposable/CompositeDisposable";
import { jsx } from "@/gui/jsx/jsx";
import { HtmlView } from "@/gui/jsx/HtmlView";
import { aiUiNames, RANDOM_START_POS, NO_TEAM_ID } from "@/game/gameopts/constants";
import { AiDifficulty } from "@/game/gameopts/GameOpts";
import { PlayerRankType } from "@/network/ladder/PlayerRankType";
import { LadderType } from "@/network/ladder/wladderConfig";
import { ShpBuilder } from '@/engine/renderable/builder/ShpBuilder';
import { TextureUtils } from '@/engine/gfx/TextureUtils.js';
import { TestToolSupport, type TestToolRuntimeContext } from '@/tools/TestToolSupport';
interface PlayerProfile {
    name: string;
    rank: number;
    rankType: PlayerRankType;
    points: number;
    ladder: {
        id: number;
        name: string;
        divisionName: string;
        type: LadderType;
    };
    wins: number;
    losses: number;
}
interface PlayerSlot {
    name?: string;
    type: SlotType;
    occupation: SlotOccupation;
    country: string;
    color: string;
    startPos: number;
    team: number;
    status: PlayerStatus;
    ping?: number;
    playerProfile?: PlayerProfile;
}
/** Size of a menu of the game, and of the smallest page: the bar keeps its place above the menu. */
const MENU = { width: 800, height: 600 }, LEAST = { width: 800, height: 668 };
const CHANNEL = "Lobby", ME = "Player 1";
/** The test page of the room in which players meet before a match. Whatever is chosen in it is shown, but there is nobody at the other end. */
export class LobbyFormTester {
    private static disposables = new CompositeDisposable();
    private static menu?: MainMenu;
    static main(_container: HTMLElement, strings: any, context: TestToolRuntimeContext = {}): void {
        const viewport = { x: 0, y: 0, ...MENU }, renderer = new Renderer(viewport.width, viewport.height);
        const uiScene = UiScene.factory(viewport), jsxRenderer = new JsxRenderer(Engine.getImages(), Engine.getPalettes(), uiScene.getCamera(), undefined);
        const form = this.createForm(strings);
        const layOut = (width: number, height: number, scale: number) => {
            Object.assign(viewport, { width, height });
            renderer.setSize(width, height, scale);
            const camera = UiScene.createCamera(viewport);
            uiScene.setCamera(camera);
            uiScene.setViewport(viewport);
            jsxRenderer.setCamera(camera);
            this.closeMenu(uiScene);
            const menu = this.menu = new MainMenu({ x: Math.floor((width - MENU.width) / 2), y: Math.floor((height - MENU.height) / 2), ...MENU }, Engine.getImages(), jsxRenderer);
            const [view] = jsxRenderer.render(jsx(HtmlView, { width: 632, height: 568, innerRef: (ref: any) => (form.view = ref), component: LobbyForm, props: form.props }));
            menu.add(view);
            uiScene.add(menu);
        };
        let isReady = false;
        const host = TestToolSupport.fillWindow(context, (width, height, scale) => {
            if (isReady) {
                layOut(width, height, scale);
            }
        }, LEAST);
        renderer.init(host);
        TestToolSupport.placeRendererCanvas(renderer, 0, 0);
        isReady = true;
        layOut(host.clientWidth, host.clientHeight, getOutputScale());
        renderer.addScene(uiScene);
        const loop = new UiAnimationLoop(renderer);
        loop.start();
        const labels = uiScene.getHtmlContainer().getElement()!;
        host.appendChild(labels);
        this.disposables.add(loop, () => this.closeMenu(uiScene), uiScene, () => labels.remove(), () => {
            const gl = renderer.getWebGLRenderer();
            renderer.dispose();
            gl.forceContextLoss();
        });
        TestToolSupport.addToolBar(context, 'TS:TestLobby', this.disposables);
        TestToolSupport.setState('lobby', {
            slotCount: 4,
            lobbyType: LobbyType.MultiplayerHost,
            maxTeams: 4,
        });
    }
    static destroy(): void {
        TestToolSupport.clearState('lobby');
        this.disposables.dispose();
        try {
            if (ShpBuilder?.clearCaches) {
                ShpBuilder.clearCaches();
            }
            if (TextureUtils?.cache) {
                TextureUtils.cache.forEach((tex: any) => tex.dispose?.());
                TextureUtils.cache.clear();
            }
        }
        catch (err) {
            console.warn('[LobbyFormTester] Failed to clear caches during destroy:', err);
        }
    }
    private static closeMenu(uiScene: UiScene): void {
        if (this.menu) {
            uiScene.remove(this.menu);
            this.menu.destroy();
            this.menu = undefined;
        }
    }
    /** The room of a host with one guest. Every choice changes it. */
    private static createForm(strings: any): { props: any; view?: { refresh(): void } } {
        const rules = new Rules(Engine.getRules()), countries = rules.getMultiplayerCountries();
        const slots = createSlots(), form: { props: any; view?: { refresh(): void } } = { props: undefined };
        const set = (name: string) => (value: unknown) => {
            form.props[name] = value;
            form.view?.refresh();
        };
        const setSlot = (name: keyof PlayerSlot) => (value: any, index: number) => {
            Object.assign(slots[index], { [name]: value });
            form.view?.refresh();
        };
        form.props = {
            strings,
            countryUiNames: new Map([
                ["Random", "GUI:RandomEx"],
                ["Observer", "GUI:Observer"],
                ...countries.map(country => [country.name, country.uiName] as [
                    string,
                    string
                ])
            ]),
            countryUiTooltips: new Map<string, string>(),
            availablePlayerCountries: ["Random", ...countries.map(country => country.name)],
            availablePlayerColors: ["", ...[...rules.getMultiplayerColors().values()].map(color => color.asHexString())],
            maxTeams: 4,
            availableAiNames: new Map([...aiUiNames].map(([difficulty, name]) => [AiDifficulty[difficulty], name])),
            availableStartPositions: new Array(8).fill(0).map((_, index) => index),
            activeSlotIndex: 0,
            teamsAllowed: true,
            teamsRequired: false,
            lobbyType: LobbyType.MultiplayerHost,
            playerSlots: slots,
            shortGame: true,
            mcvRepacks: true,
            cratesAppear: true,
            superWeapons: true,
            buildOffAlly: true,
            destroyableBridges: true,
            multiEngineer: false,
            multiEngineerCount: 3,
            noDogEngiKills: false,
            burningTrees: true,
            gameSpeed: 6,
            credits: 10000,
            unitCount: 10,
            localUsername: ME,
            channels: [CHANNEL],
            chatHistory: new ChatHistory(),
            messages: [
                { text: strings.get("TS:LobbyJoined", "Player 2"), time: new Date() },
                { from: "Player 2", to: { type: ChatRecipientType.Channel, name: CHANNEL }, text: strings.get("TS:LobbyHello"), time: new Date() },
            ],
            mpDialogSettings: rules.mpDialogSettings,
            onSendMessage: ({ recipient, value }: any) => {
                form.props.messages = [...form.props.messages, { from: ME, to: recipient ?? { type: ChatRecipientType.Channel, name: CHANNEL }, text: value, time: new Date() }];
                form.view?.refresh();
            },
            onCountrySelect: setSlot("country"),
            onColorSelect: setSlot("color"),
            onStartPosSelect: setSlot("startPos"),
            onTeamSelect: setSlot("team"),
            onSlotChange: (occupation: SlotOccupation, index: number, aiDifficulty?: AiDifficulty) => {
                const isAi = aiDifficulty !== undefined && occupation === SlotOccupation.Occupied;
                Object.assign(slots[index], {
                    occupation, aiDifficulty, ping: undefined, status: PlayerStatus.NotReady, type: slots[index].type === SlotType.Observer ? SlotType.Observer : isAi ? SlotType.Ai : SlotType.Player,
                });
                form.view?.refresh();
            },
            onToggleShortGame: set("shortGame"),
            onToggleMcvRepacks: set("mcvRepacks"),
            onToggleCratesAppear: set("cratesAppear"),
            onToggleSuperWeapons: set("superWeapons"),
            onToggleBuildOffAlly: set("buildOffAlly"),
            onToggleDestroyableBridges: set("destroyableBridges"),
            onToggleMultiEngineer: set("multiEngineer"),
            onToggleNoDogEngiKills: set("noDogEngiKills"),
            onToggleBurningTrees: set("burningTrees"),
            onChangeGameSpeed: set("gameSpeed"),
            onChangeCredits: set("credits"),
            onChangeUnitCount: set("unitCount"),
        };
        return form;
    }
}
function createSlots(): PlayerSlot[] {
    return [
        {
            name: "Player 1",
            type: SlotType.Player,
            occupation: SlotOccupation.Occupied,
            country: "French",
            color: "#2269d4",
            startPos: RANDOM_START_POS,
            team: NO_TEAM_ID,
            status: PlayerStatus.Host,
            ping: 50,
            playerProfile: {
                name: "Player 1",
                rank: 2,
                rankType: PlayerRankType.Private,
                points: 100,
                ladder: {
                    id: 0,
                    name: "1v1",
                    divisionName: "Test ladder",
                    type: LadderType.Solo1v1,
                },
                wins: 0,
                losses: 0,
            },
        },
        {
            name: "Player 2",
            type: SlotType.Player,
            occupation: SlotOccupation.Occupied,
            country: "Russians",
            color: "#ff1818",
            startPos: 1,
            team: 0,
            status: PlayerStatus.Ready,
            ping: 300,
        },
        {
            name: "Open",
            type: SlotType.Player,
            occupation: SlotOccupation.Open,
            country: "Random",
            color: "",
            startPos: RANDOM_START_POS,
            team: NO_TEAM_ID,
            status: PlayerStatus.NotReady,
        },
        {
            type: SlotType.Observer,
            occupation: SlotOccupation.Open,
            country: "Observer",
            color: "",
            startPos: RANDOM_START_POS,
            team: NO_TEAM_ID,
            status: PlayerStatus.NotReady,
        },
    ];
}
