/** What a match shows for the console of the browser. */
const MATCH_KEYS = [
    'gameScreen', 'worldView', 'worldScene', 'mapRenderable', 'renderableManager', 'worldInteraction', 'localPlayer', 'minimap', 'game', 'theater', 'battlefield3D',
    'entityIntersectHelper', 'mapTileIntersectHelper', 'matchSession', 'actionQueue', 'actionFactory', 'actionsApi', 'unitSelection', 'helpers',
];
/** After a match. Each of them alone would keep all of it in memory until the next one is ready. */
export function forgetMatch(): void {
    const debugRoot = (globalThis as any).window?.__ra2debug;
    for (const key of debugRoot ? MATCH_KEYS : []) {
        delete debugRoot[key];
    }
}
