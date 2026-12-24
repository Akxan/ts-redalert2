import type { BuildingRole } from "./buildingRoles";
import type { LifeBuilding, LifeObject, LifePlayer } from "./matchTypes";
export interface ViewerSource {
    /** Undefined while a replay has no player to follow. */
    readonly localPlayer?: LifePlayer;
    readonly game?: { alliances: { haveSharedIntel(a: LifePlayer, b: LifePlayer): boolean } };
}
/** What the person in front of the screen may know. Everything the game itself keeps secret stays secret. */
export class Viewer {
    constructor(private source: ViewerSource = {}) { }
    /** Someone who watches a match or a replay sees everything. */
    get isObserver(): boolean {
        const { localPlayer } = this.source;
        return !localPlayer || !!localPlayer.isObserver;
    }
    /** Own things and those of allies: their plans, primary buildings and rally points. */
    isFriend(owner: LifePlayer | undefined): boolean {
        const { localPlayer, game } = this.source;
        return this.isObserver || (!!owner && (owner === localPlayer || !!game?.alliances.haveSharedIntel(owner, localPlayer!)));
    }
    /** Not even allies show their money to each other. */
    seesMoney(owner: LifePlayer): boolean {
        return this.isObserver || owner === this.source.localPlayer;
    }
    /** False for something that hides from this player, a sign above it would give it away. */
    sees({ owner, cloakableTrait, submergibleTrait, disguiseTrait }: LifeObject): boolean {
        return this.isFriend(owner) ||
            !(cloakableTrait?.isCloaked() || submergibleTrait?.isSubmerged() || disguiseTrait?.isDisguised());
    }
    /** Whether a building may be shown as running. An enemy without power looks as usual, unless the game itself shows it. */
    showsRunning({ owner, poweredTrait }: LifeBuilding, { isPlant }: BuildingRole): boolean {
        if (poweredTrait) {
            return poweredTrait.isPoweredOn();
        }
        const power = owner?.powerTrait;
        if (!power || !this.isFriend(owner)) {
            return true;
        }
        // A plant goes on while the others lack power, only a blackout stops it.
        return isPlant ? power.getBlackoutDuration() <= 0 : !power.isLowPower();
    }
}
