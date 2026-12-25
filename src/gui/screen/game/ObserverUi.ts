import { MapPanningHelper } from '@/engine/util/MapPanningHelper';
import { EventType } from '@/game/event/EventType';
import { BoxedVar } from '@/util/BoxedVar';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import { EventDispatcher } from '@/util/event';
import { SoundKey } from '@/engine/sound/SoundKey';
import { ChannelType } from '@/engine/sound/ChannelType';
import { controlLessons, Lesson } from '@/gui/screen/game/ControlLessons';
import { CombatantSidebarModel } from '@/gui/screen/game/component/hud/viewmodel/CombatantSidebarModel';
import { SidebarCategory, SidebarModel } from '@/gui/screen/game/component/hud/viewmodel/SidebarModel';
import { KeyCommandType } from '@/gui/screen/game/worldInteraction/keyboard/KeyCommandType';
import { CenterBaseCmd } from '@/gui/screen/game/worldInteraction/keyboard/command/CenterBaseCmd';
import { GoToCameraLocationCmd } from '@/gui/screen/game/worldInteraction/keyboard/command/GoToCameraLocationCmd';
import { SelectPlayerCmd } from '@/gui/screen/game/worldInteraction/keyboard/command/SelectPlayerCmd';
import { SetCameraLocationCmd } from '@/gui/screen/game/worldInteraction/keyboard/command/SetCameraLocationCmd';
/** For somebody who only watches. He sees the whole map, or what one of the players has before him. */
export class ObserverUi {
    private disposables = new CompositeDisposable();
    /** The player whose view is shown, nobody for the whole map. */
    private readonly viewer = new BoxedVar<any>(undefined);
    private queues?: { subscribe(listener: (queue: any) => void): void; unsubscribe(listener: (queue: any) => void): void };
    /** What he can build may have changed. */
    private isStale = false;
    private _onPlayerChange = new EventDispatcher<ObserverUi, {
        player: any;
        sidebarModel: any;
    }>();
    public worldInteraction?: any;
    get onPlayerChange() {
        return this._onPlayerChange.asEvent();
    }
    constructor(private game: any, player: any, private sidebarModel: any, private replay: any, private renderer: any, private worldScene: any, private sound: any, private worldInteractionFactory: any, private gameMenu: any, private runtimeVars: any, private strings: any, private renderableManager: any, private messageBoxApi: any) {
        this.viewer.value = player;
    }
    init(hud: any): void {
        this.worldInteraction = this.worldInteractionFactory.create();
        this.worldInteraction.init();
        this.disposables.add(this.worldInteraction);
        this.initKeyboardCommands(this.worldInteraction);
        this.initGameEventListeners();
        this.initHudEventListeners(hud);
    }
    handleHudChange(hud: any): void {
        this.initHudEventListeners(hud);
    }
    dispose(): void {
        this.disposables.dispose();
    }
    private initGameEventListeners(): void {
        const { game, renderer, viewer } = this, world = game.getWorld();
        const handleObject = (gameObject: any): void => {
            this.isStale ||= gameObject.owner === viewer.value;
        };
        world.onObjectSpawned.subscribe(handleObject);
        world.onObjectRemoved.subscribe(handleObject);
        viewer.onChange.subscribe(this.handleViewerChange);
        renderer.onFrame.subscribe(this.handleFrame);
        this.disposables.add(() => {
            world.onObjectSpawned.unsubscribe(handleObject);
            world.onObjectRemoved.unsubscribe(handleObject);
            viewer.onChange.unsubscribe(this.handleViewerChange);
            renderer.onFrame.unsubscribe(this.handleFrame);
            this.queues?.unsubscribe(this.handleProductionQueueUpdate);
        }, game.events.subscribe(EventType.PowerChange, (event: any) => {
            if (event.target === viewer.value) {
                this.showPower(event.power, event.drain);
            }
        }), game.events.subscribe(EventType.ObjectOwnerChange, ({ target, prevOwner }: any) => {
            this.isStale ||= prevOwner === viewer.value || target.owner === viewer.value;
        }), game.events.subscribe(EventType.BuildingInfiltration, ({ source }: any) => {
            this.isStale ||= source.owner === viewer.value;
        }));
    }
    /** Many things can change in one turn, the list is made only once for them. */
    private readonly handleFrame = (): void => {
        const { sidebarModel, isStale } = this;
        this.isStale = false;
        if (sidebarModel instanceof CombatantSidebarModel) {
            isStale ? sidebarModel.updateAvailableObjects(this.game.art) : sidebarModel.updateSuperWeapons();
        }
    };
    private readonly handleViewerChange = (player: any): void => {
        const { game, sidebarModel: old } = this;
        this.queues?.unsubscribe(this.handleProductionQueueUpdate);
        this.queues = player?.production?.onQueueUpdate;
        this.queues?.subscribe(this.handleProductionQueueUpdate);
        if (player?.production) {
            controlLessons.learn(Lesson.PlayerView);
            const model = this.sidebarModel = new CombatantSidebarModel(player, game);
            model.updateAvailableObjects(game.art);
            model.selectTab(old.activeTabId);
            this.showPower(player.powerTrait?.power, player.powerTrait?.drain);
        }
        else {
            this.sidebarModel = new SidebarModel(game, this.replay);
            this.sidebarModel.activeTabId = old.activeTabId;
        }
        this.isStale = false;
        this.sidebarModel.topTextLeftAlign = old.topTextLeftAlign;
        this.worldInteraction?.setShroud(player && game.mapShroudTrait.getPlayerShroud(player));
        this._onPlayerChange.dispatch(this, { player, sidebarModel: this.sidebarModel });
    };
    private showPower(generated = 0, drained = 0): void {
        this.sidebarModel.powerGenerated = generated;
        this.sidebarModel.powerDrained = drained;
    }
    private initHudEventListeners(hud: any): void {
        hud.onSidebarTabClick.subscribe(() => {
            this.sound.play(SoundKey.GUITabSound, ChannelType.Ui);
        });
    }
    private initKeyboardCommands(worldInteraction: any): void {
        const unitSelection = worldInteraction.unitSelectionHandler;
        worldInteraction
            .registerKeyCommand(KeyCommandType.Options, () => this.gameMenu.open())
            .registerKeyCommand(KeyCommandType.Scoreboard, () => this.gameMenu.openDiplo())
            .registerKeyCommand(KeyCommandType.ToggleControlHints, () => controlLessons.toggle())
            .registerKeyCommand(KeyCommandType.VeterancyNav, () => unitSelection.selectByVeterancy())
            .registerKeyCommand(KeyCommandType.HealthNav, () => unitSelection.selectByHealth())
            .registerKeyCommand(KeyCommandType.ToggleFps, () => {
            this.runtimeVars.perfTelemetry.value = !this.runtimeVars.perfTelemetry.value;
        });
        const mapPanningHelper = new MapPanningHelper(this.game.map), { cameraPan } = this.worldScene;
        const playerCommands = [
            KeyCommandType.TeamSelect_1,
            KeyCommandType.TeamSelect_2,
            KeyCommandType.TeamSelect_3,
            KeyCommandType.TeamSelect_4,
            KeyCommandType.TeamSelect_5,
            KeyCommandType.TeamSelect_6,
            KeyCommandType.TeamSelect_7,
            KeyCommandType.TeamSelect_8,
            KeyCommandType.TeamSelect_9,
            KeyCommandType.TeamSelect_10,
        ];
        playerCommands.forEach((command, index) => {
            worldInteraction.registerKeyCommand(command, new SelectPlayerCmd(index, this.viewer, mapPanningHelper, cameraPan, this.game));
        });
        const tabCommands = new Map([
            [KeyCommandType.StructureTab, SidebarCategory.Structures],
            [KeyCommandType.DefenseTab, SidebarCategory.Armory],
            [KeyCommandType.InfantryTab, SidebarCategory.Infantry],
            [KeyCommandType.UnitTab, SidebarCategory.Vehicles],
        ]);
        tabCommands.forEach((tabId, command) => {
            worldInteraction.registerKeyCommand(command, () => {
                this.sidebarModel.selectTab(tabId);
            });
        });
        this.initCameraCommands(worldInteraction, mapPanningHelper);
    }
    private initCameraCommands(worldInteraction: any, mapPanningHelper: MapPanningHelper): void {
        const { cameraPan } = this.worldScene, cameraLocations = new Map(), start = cameraPan.getPan();
        [
            KeyCommandType.SetView1,
            KeyCommandType.SetView2,
            KeyCommandType.SetView3,
            KeyCommandType.SetView4,
        ].forEach((command, index) => {
            worldInteraction.registerKeyCommand(command, new SetCameraLocationCmd(cameraPan, cameraLocations, index));
        });
        [
            KeyCommandType.View1,
            KeyCommandType.View2,
            KeyCommandType.View3,
            KeyCommandType.View4,
        ].forEach((command, index) => {
            worldInteraction.registerKeyCommand(command, new GoToCameraLocationCmd(cameraPan, cameraLocations, index, start));
        });
        worldInteraction.registerKeyCommand(KeyCommandType.CenterBase, () => {
            const { value: player } = this.viewer;
            if (player?.production) {
                new CenterBaseCmd(player, this.game.rules, mapPanningHelper, cameraPan).execute();
            }
        });
    }
    private readonly handleProductionQueueUpdate = (queue: any): void => {
        this.sidebarModel.updateFromQueue?.(queue);
    };
}
