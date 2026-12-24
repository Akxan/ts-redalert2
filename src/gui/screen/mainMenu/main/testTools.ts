/** Leads to the menu of the test pages, followed by one of its groups. */
export const TEST_MENU_ROUTE = '/tests';
export type TestGroup = 'asset' | 'mechanic' | 'scene';
/** Icon of the pixel font, text key, address of the tool. */
type TestTool = [
    string,
    string,
    string
];
export const testTools: Record<TestGroup, TestTool[]> = {
    asset: [
        ['\uE01D', 'TS:TestVxl', '/vxltest'],
        ['\uE01F', 'TS:TestShp', '/shptest'],
        ['\uE00F', 'TS:TestSound', '/soundtest'],
    ],
    mechanic: [
        ['\uE023', 'TS:TestBuildings', '/buildtest'],
        ['\uE024', 'TS:TestVehicles', '/vehicletest'],
        ['\uE015', 'TS:TestInfantry', '/inftest'],
        ['\uE025', 'TS:TestAircraft', '/airtest'],
    ],
    scene: [
        ['\uE022', 'TS:TestLobby', '/lobbytest'],
        ['\uE01E', 'TS:TestWorld', '/worldscenetest'],
        ['\uE012', 'TS:TestMovement', '/unitmovementtest'],
        ['\uE026', 'TS:TestSandbox', '/scenesandbox'],
        ['\uE013', 'TS:TestSpeed', '/perftest'],
        ['\uE01D', 'TS:TestParts', '/tests/parts'],
    ],
};
export const testGroups: [
    string,
    string,
    TestGroup
][] = [
    ['\uE01D', 'TS:TestAssets', 'asset'],
    ['\uE024', 'TS:TestMechanics', 'mechanic'],
    ['\uE01E', 'TS:TestScenes', 'scene'],
];
export function isTestGroup(name: string | undefined): name is TestGroup {
    return testGroups.some(([, , group]) => group === name);
}
/** The way back from a test page to the list it was opened from, undefined if it is in none. */
export function getTestMenuRoute(toolRoute: string): string | undefined {
    const group = testGroups.map(([, , name]) => name).find((name) => testTools[name].some(([, , route]) => route === toolRoute));
    return group && `${TEST_MENU_ROUTE}/${group}`;
}
