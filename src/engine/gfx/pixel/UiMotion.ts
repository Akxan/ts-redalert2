import { getVisualQuality } from "@/performance/quality/QualityManager";
const RECHECK_INTERVAL = 1000;
let motionOn = true;
let lastCheck: number | undefined;
function readMotionSetting(): boolean {
    if (!getVisualQuality().profile.value.uiMotion) {
        return false;
    }
    if (typeof document === "undefined") {
        return true;
    }
    const root = document.getElementById("ra2web-root") ?? document.documentElement;
    if (root.dataset.uiMotion === "off" || document.documentElement.dataset.uiMotion === "off") {
        return false;
    }
    return !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}
/** Decorative motion switch. The setting is read once a second, so this is cheap enough for every frame. */
export function isUiMotionOn(): boolean {
    const now = performance.now();
    if (lastCheck === undefined || now - lastCheck >= RECHECK_INTERVAL) {
        lastCheck = now;
        motionOn = readMotionSetting();
    }
    return motionOn;
}
