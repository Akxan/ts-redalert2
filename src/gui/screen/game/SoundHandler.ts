import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import { EventType } from '@/game/event/EventType';
import { SoundKey } from '@/engine/sound/SoundKey';
import { ChannelType } from '@/engine/sound/ChannelType';
import { Coords } from '@/game/Coords';
import { PowerupType } from '@/game/type/PowerupType';
import { SuperWeaponType } from '@/game/type/SuperWeaponType';
import { VeteranLevel } from '@/game/gameobject/unit/VeteranLevel';
import { aiUiNames } from '@/game/gameopts/constants';
import { reportFailure } from '@/engine/gfx/pixel/reportFailure';
import type { Message } from './component/hud/viewmodel/MessageList';
import { Announcer } from './sound/Announcer';
import { MapScriptSounds } from './sound/MapScriptSounds';
import { ProductionAnnouncer } from './sound/ProductionAnnouncer';
import { getSelectionText } from './sound/selectionText';
import { UnitVoices } from './sound/UnitVoices';
import { WorldEventSounds } from './sound/WorldEventSounds';

const superWeaponReadyEvaByType = new Map([
    [SuperWeaponType.MultiMissile, 'EVA_NuclearMissileReady'],
    [SuperWeaponType.IronCurtain, 'EVA_IronCurtainReady'],
    [SuperWeaponType.ChronoSphere, 'EVA_ChronosphereReady'],
    [SuperWeaponType.LightningStorm, 'EVA_LightningStormReady'],
    [SuperWeaponType.ParaDrop, 'EVA_ReinforcementsReady'],
    [SuperWeaponType.AmerParaDrop, 'EVA_ReinforcementsReady'],
]);

const superWeaponActivateEvaByType = new Map([
    [SuperWeaponType.MultiMissile, 'EVA_NuclearMissileLaunched'],
    [SuperWeaponType.IronCurtain, 'EVA_IronCurtainActivated'],
    [SuperWeaponType.ChronoSphere, 'EVA_ChronosphereActivated'],
    [SuperWeaponType.LightningStorm, 'EVA_LightningStormCreated'],
]);

const superWeaponActivateSoundByType = new Map([
    [SuperWeaponType.MultiMissile, SoundKey.DigSound],
]);

const superWeaponActivateMessageByType = new Map([
    [SuperWeaponType.LightningStorm, 'TXT_LIGHTNING_STORM_APPROACHING'],
]);

const crateSoundByType = new Map([
    [PowerupType.Veteran, SoundKey.CratePromoteSound],
    [PowerupType.Money, SoundKey.CrateMoneySound],
    [PowerupType.Reveal, SoundKey.CrateRevealSound],
    [PowerupType.Firepower, SoundKey.CrateFireSound],
    [PowerupType.Armor, SoundKey.CrateArmourSound],
    [PowerupType.Speed, SoundKey.CrateSpeedSound],
    [PowerupType.Unit, SoundKey.CrateUnitSound],
]);

const crateEvaByType = new Map([
    [PowerupType.Armor, 'EVA_UnitArmorUpgraded'],
    [PowerupType.Firepower, 'EVA_UnitFirePowerUpgraded'],
    [PowerupType.Speed, 'EVA_UnitSpeedUpgraded'],
]);

/** Listens to the match and passes on what is to be heard: sounds of the map, voices of units and the announcer. */
export class SoundHandler {
    private disposables = new CompositeDisposable();
    private worldEventSounds: WorldEventSounds;
    private mapScriptSounds: MapScriptSounds;
    /** Only for a player who takes part. */
    private unitVoices?: UnitVoices;
    private announcer?: Announcer;
    private productionAnnouncer?: ProductionAnnouncer;
    constructor(private game: any, private worldSound: any, private eva: any, private sound: any, private gameEvents: any, private messageList: any, private strings: any, private player: any) {
        this.worldEventSounds = new WorldEventSounds(game, worldSound);
        this.mapScriptSounds = new MapScriptSounds(worldSound, sound, eva, player);
        if (player && !player.isObserver) {
            this.unitVoices = new UnitVoices(sound, worldSound, player);
            this.announcer = new Announcer(game, eva, sound, player);
            this.productionAnnouncer = new ProductionAnnouncer(eva, player.production.getAvailableObjects());
        }
    }
    init(): void {
        this.disposables.add(this.gameEvents.subscribe((event: any) => {
            // Events come from the middle of a game turn, an error here would end the match.
            try {
                this.handleGameEvent(event);
            }
            catch (error) {
                reportFailure('Sounds', error);
            }
        }));
        this.messageList.onNewMessage.subscribe(this.handleNewMessage);
        this.disposables.add(() => this.messageList.onNewMessage.unsubscribe(this.handleNewMessage));
    }
    dispose(): void {
        this.disposables.dispose();
    }
    private handleGameEvent(event: any): void {
        this.worldEventSounds.handle(event);
        this.mapScriptSounds.handle(event);
        this.announcer?.handle(event);
        switch (event.type) {
            case EventType.Cheer:
                this.sound.play(SoundKey.CheerSound, ChannelType.Effect);
                break;
            case EventType.InflictDamage:
                this.unitVoices?.cry(event);
                break;
            case EventType.SuperWeaponReady:
                this.handleSuperWeaponReadySound(event);
                break;
            case EventType.SuperWeaponActivate:
                this.handleSuperWeaponActivateSound(event);
                break;
            case EventType.LightningStormManifest:
                this.handleLightningStormManifestSound(event);
                break;
            case EventType.PlayerDefeated:
                this.handlePlayerDefeatedSound(event);
                break;
            case EventType.UnitPromote:
                this.handleUnitPromoteSound(event);
                break;
            case EventType.CratePickup:
                this.handleCratePickupSound(event);
                break;
            case EventType.TriggerText:
                // Some maps have labels that the player's files do not know.
                if (this.strings.has(event.label)) {
                    this.messageList.addSystemMessage(this.strings.get(event.label), this.player ?? 'grey');
                }
                break;
            default:
                break;
        }
    }
    private handleNewMessage = (message: Message): void => {
        if (message.animate) {
            this.sound.play(SoundKey.IncomingMessage, ChannelType.Ui);
        }
    };
    private handleSuperWeaponReadySound(event: any): void {
        if (event.target.owner === this.player) {
            const eva = event.target.rules?.type !== undefined
                ? superWeaponReadyEvaByType.get(event.target.rules.type)
                : undefined;
            if (eva) {
                this.eva.play(eva);
            }
        }
    }
    private handleSuperWeaponActivateSound(event: any): void {
        if (!event.noSfxWarning) {
            const eva = superWeaponActivateEvaByType.get(event.target);
            if (eva) {
                this.eva.play(eva, true);
            }
            const sound = superWeaponActivateSoundByType.get(event.target);
            if (sound) {
                this.worldSound.playEffect(sound, Coords.tile3dToWorld(event.atTile.rx, event.atTile.ry, event.atTile.z), event.owner);
            }
        }
        const message = superWeaponActivateMessageByType.get(event.target);
        if (message) {
            this.messageList.addSystemMessage(this.strings.get(message), this.player ?? 'grey');
        }
    }
    private handleLightningStormManifestSound(event: any): void {
        this.messageList.addSystemMessage(this.strings.get('TXT_LIGHTNING_STORM'), this.player ?? 'grey');
        this.worldSound.playEffect(SoundKey.StormSound, Coords.tile3dToWorld(event.target.rx, event.target.ry, event.target.z));
    }
    private handlePlayerDefeatedSound(event: any): void {
        const player = event.target;
        if (player === this.player && !this.player.isObserver) {
            return;
        }
        if (!player.resigned) {
            if (player.isHorde) {
                // The page and the messages of the waves tell about the victory.
                return;
            }
            const playerName = player.isAi
                ? this.strings.get(aiUiNames.get(player.aiDifficulty) || 'GUI:AIDummy')
                : player.name;
            this.eva.play(player !== this.player ? 'EVA_PlayerDefeated' : 'EVA_YouHaveLost');
            this.messageList.addSystemMessage(this.strings.get('TXT_PLAYER_DEFEATED', playerName), player);
        }
    }
    private handleUnitPromoteSound(event: any): void {
        if (event.target.owner === this.player) {
            const isElite = event.target.veteranLevel === VeteranLevel.Elite;
            this.sound.play(isElite ? SoundKey.UpgradeEliteSound : SoundKey.UpgradeVeteranSound, ChannelType.Effect);
            this.eva.play('EVA_UnitPromoted', true);
        }
    }
    private handleCratePickupSound(event: any): void {
        const crateType = event.target?.type;
        let sound = crateSoundByType.get(crateType);
        if (!sound && crateType === PowerupType.HealBase) {
            sound = this.game.rules.crateRules.healCrateSound;
        }
        const eva = crateEvaByType.get(crateType);
        const isHostilePickup = this.player &&
            !this.player.isObserver &&
            event.player !== this.player &&
            !this.game.alliances.areAllied(event.player, this.player);
        if (isHostilePickup) {
            return;
        }
        if (sound) {
            const position = Coords.tile3dToWorld(event.tile.rx, event.tile.ry, event.tile.z);
            this.worldSound.playEffect(sound, position, event.player);
        }
        if (eva) {
            this.eva.play(eva);
        }
    }
    handleOrderPushed(unit: any, orderType: any, feedbackType: any): void {
        this.unitVoices?.answerOrder(unit, orderType, feedbackType);
    }
    handleSelectionChangeEvent(event: any): void {
        this.unitVoices?.answerSelection(event.selection);
        const text = getSelectionText(event);
        if (text) {
            this.messageList.addUiFeedbackMessage(this.strings.get(text, event.selection.length));
        }
    }
    handleAvailableObjectsUpdate(availableObjects: any[]): void {
        this.productionAnnouncer?.handleAvailableObjects(availableObjects);
    }
    /** @param isRepeated Whether the queue grew by itself */
    handleProductionQueueUpdate(queue: any, isRepeated = false): void {
        this.productionAnnouncer?.handleQueue(queue, isRepeated);
    }
    /** Units that are built again and again are not announced one by one. */
    set repeats(repeats: { isOn(rules: any): boolean }) {
        if (this.announcer) {
            this.announcer.repeats = repeats;
        }
    }
}
