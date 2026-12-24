import React, { useState } from "react";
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
/** Different tips in random order. Touch screens get none about the keyboard. */
export function pickTips(count: number, touch: boolean, random: () => number = Math.random): string[] {
    const pool = touch ? [...generalTips] : [...loadingTips];
    const picked: string[] = [];
    while (picked.length < count && pool.length) {
        picked.push(...pool.splice(Math.floor(random() * pool.length), 1));
    }
    return picked;
}
interface LoadingTipsProps {
    strings: { get(key: string): string };
}
/** A few tips in turn. The change is a style sheet animation, because loading keeps the main thread busy. */
export const LoadingTips: React.FC<LoadingTipsProps> = React.memo(({ strings }) => {
    const [tips] = useState(() => pickTips(SHOWN, !!window.matchMedia?.("(pointer: coarse)")?.matches));
    return (<div className="loading-plate loading-tips">
      <div className="loading-tips-title">{strings.get("TS:LoadingTip")}</div>
      <div className="loading-tips-list">
        {tips.map((tip, i) => (<p key={tip} style={{ animationDelay: `${(i - SHOWN) * SECONDS_EACH}s` }}>{strings.get(tip)}</p>))}
      </div>
    </div>);
});
