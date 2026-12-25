import React, { useState } from "react";
import { Button } from "@/gui/shell/parts/Button";
import { commandKeys } from "@/gui/screen/game/worldInteraction/keyboard/commandKeys";
import { KeyCommandType } from "@/gui/screen/game/worldInteraction/keyboard/KeyCommandType";
/** The style sheet shows each of them for eight seconds, one after the other. */
const SHOWN = 5;
const SECONDS_EACH = 8;
const keyboardTips = [
    "TS:TipLastEvent",
    "TS:TipGroups",
    "TS:TipSameType",
    "TS:TipGoHome",
    "TS:TipAllCombat",
    "TS:TipForceFire",
    "TS:TipAttackMove",
    "TS:TipCrush",
    "TS:TipGuardArea",
    "TS:TipHotkeys",
];
const generalTips = [
    "TS:TipLowPower",
    "TS:TipTeslaCharge",
    "TS:TipSpyPower",
    "TS:TipSpyMoney",
    "TS:TipSpyRadar",
    "TS:TipSpyVeteran",
    "TS:TipSpyWeapon",
    "TS:TipDogs",
    "TS:TipOil",
    "TS:TipBridge",
    "TS:TipFactories",
    "TS:TipMirage",
    "TS:TipDepot",
    "TS:TipElite",
    "TS:TipGarrison",
    "TS:TipChronoMiner",
    "TS:TipReplay",
    "TS:TipQuality",
];
export const loadingTips: readonly string[] = [...keyboardTips, ...generalTips];
/** Tips that name a key which the player can change. */
export const tipCommands: Readonly<Record<string, KeyCommandType>> = {
    "TS:TipAttackMove": KeyCommandType.ToggleAlliance,
    "TS:TipCrush": KeyCommandType.ForceMove,
};
/** Different tips in random order. Touch screens get none about the keyboard. */
export function pickTips(count: number, touch: boolean, random: () => number = Math.random): string[] {
    const pool = touch ? [...generalTips] : [...loadingTips];
    const picked: string[] = [];
    while (picked.length < count && pool.length) {
        picked.push(...pool.splice(Math.floor(random() * pool.length), 1));
    }
    return picked;
}
interface TipTexts {
    get(key: string, ...values: string[]): string;
}
/** The words of a tip, with the key the player has chosen for it. */
export function tellTip(strings: TipTexts, tip: string): string {
    const command = tipCommands[tip];
    return command === undefined ? strings.get(tip) : strings.get(tip, commandKeys.get(command) ?? "?");
}
interface LoadingTipsProps {
    strings: TipTexts;
    /** Stands in the place of the tips. */
    note?: string;
    onLeave?(): void;
}
/** A few tips in turn. The change is a style sheet animation, because loading keeps the main thread busy. */
export const LoadingTips: React.FC<LoadingTipsProps> = React.memo(({ strings, note, onLeave }) => {
    const [tips] = useState(() => pickTips(SHOWN, !!window.matchMedia?.("(pointer: coarse)")?.matches));
    const wayOut = onLeave && (<Button className="loading-leave" label={strings.get("TS:LoadingLeave")} onClick={onLeave}/>);
    if (note) {
        return (<div className="loading-tips">
      <div className="loading-tips-title">{strings.get("TS:LoadingWait")}</div>
      <div className="loading-tips-list"><p className="loading-note" role="status">{note}</p></div>
      {wayOut}
    </div>);
    }
    return (<div className="loading-tips">
      <div className="loading-tips-title">{strings.get("TS:LoadingTip")}</div>
      <div className="loading-tips-list">
        {tips.map((tip, i) => (<p key={tip} style={{ animationDelay: `${(i - SHOWN) * SECONDS_EACH}s` }}>{tellTip(strings, tip)}</p>))}
      </div>
      {wayOut}
    </div>);
});
