import { LobbyType } from './viewmodel/lobby';
import type { LobbyFormModel } from './viewmodel/lobbyForm';
export interface LobbyRule {
    /** Key of its words. */
    label: string;
    /** Key of what the foot says about it. */
    hint: string;
    /** Number in that. */
    count?(form: LobbyFormModel): number | undefined;
    isOn(form: LobbyFormModel): boolean;
    set(form: LobbyFormModel, isOn: boolean): void;
    /** Without it the rule can be chosen in every kind of lobby. */
    isOffered?(form: LobbyFormModel): boolean;
}
/** The rules of a match that are switched on or off. A new one needs a line here and its value and `onToggle…` in the `PregameController`; the plate finds room for it. */
export const lobbyRules: readonly LobbyRule[] = [
    { label: 'TS:ZombieMode', hint: 'TS:ZombieModeHint', isOn: (form) => !!form.zombies, set: (form, isOn) => form.onToggleZombies(isOn) },
    { label: 'GUI:ShortGame', hint: 'STT:HostCBoxShortGame', isOn: (form) => form.shortGame, set: (form, isOn) => form.onToggleShortGame(isOn), isOffered: ({ zombies }) => !zombies },
    { label: 'GUI:DestroyableBridges', hint: 'STT:DestroyableBridges', isOn: (form) => form.destroyableBridges, set: (form, isOn) => form.onToggleDestroyableBridges(isOn) },
    { label: 'TS:BurningTrees', hint: 'TS:BurningTreesHint', isOn: (form) => form.burningTrees, set: (form, isOn) => form.onToggleBurningTrees(isOn) },
    { label: 'TS:BreakableTerrain', hint: 'TS:BreakableTerrainHint', isOn: (form) => form.breakableTerrain, set: (form, isOn) => form.onToggleBreakableTerrain(isOn) },
    { label: 'TS:Conduction', hint: 'TS:ConductionHint', isOn: (form) => form.conduction, set: (form, isOn) => form.onToggleConduction(isOn) },
    { label: 'GUI:SuperWeaponsAllowed', hint: 'STT:HostCBoxSWAllowed', isOn: (form) => form.superWeapons, set: (form, isOn) => form.onToggleSuperWeapons(isOn) },
    { label: 'GUI:CratesAppear', hint: 'STT:HostCBoxCrates', isOn: (form) => form.cratesAppear, set: (form, isOn) => form.onToggleCratesAppear(isOn) },
    { label: 'GUI:MCVRepacks', hint: 'STT:HostCBoxRedeploys', isOn: (form) => form.mcvRepacks, set: (form, isOn) => form.onToggleMcvRepacks(isOn) },
    { label: 'GUI:MultiEngineer', hint: 'STT:MultiEngineer', count: (form) => form.multiEngineerCount, isOn: (form) => form.multiEngineer, set: (form, isOn) => form.onToggleMultiEngineer(isOn) },
    { label: 'GUI:NoDogEngiKills', hint: 'STT:NoDogEngiKills', isOn: (form) => form.noDogEngiKills, set: (form, isOn) => form.onToggleNoDogEngiKills(isOn) },
    { label: 'GUI:BuildOffAlly', hint: 'STT:HostCBoxBuildOffAlly', isOn: (form) => form.buildOffAlly, set: (form, isOn) => form.onToggleBuildOffAlly(isOn) },
    { label: 'GUI:HostTeams', hint: 'STT:HostCBoxHostTeams', isOn: (form) => !!form.hostTeams, set: (form, isOn) => form.onToggleHostTeams(isOn), isOffered: ({ lobbyType, zombies }) => !zombies && lobbyType !== LobbyType.Singleplayer },
];
