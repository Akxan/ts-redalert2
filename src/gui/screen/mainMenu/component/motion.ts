/** False if the player, the system or a weak device asks for a calm interface. */
export function motionAllowed(): boolean {
    const root = document.getElementById("ra2web-root");
    return root?.dataset.uiMotion !== "off" && document.documentElement.dataset.uiMotion !== "off" &&
        !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}
