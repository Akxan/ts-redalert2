import type { IconName } from '@/gui/shell/parts';
/** Leads to the menu of the test pages, followed by one of its groups. */
export const TEST_MENU_ROUTE = '/tests';
export type TestGroup = 'asset' | 'mechanic' | 'scene';
/** Text key of its name, with `Desc` that of its sentence, and address of the tool. */
export type TestTool = readonly [key: string, route: string];
export const testTools: Record<TestGroup, readonly TestTool[]> = {
    asset: [['TS:TestVxl', '/vxltest'], ['TS:TestShp', '/shptest'], ['TS:TestSound', '/soundtest']],
    mechanic: [['TS:TestBuildings', '/buildtest'], ['TS:TestVehicles', '/vehicletest'], ['TS:TestInfantry', '/inftest'], ['TS:TestAircraft', '/airtest']],
    scene: [
        ['TS:TestLobby', '/lobbytest'], ['TS:TestWorld', '/worldscenetest'], ['TS:TestMovement', '/unitmovementtest'], ['TS:TestSandbox', '/scenesandbox'], ['TS:TestSpeed', '/perftest'],
        ['TS:TestParts', '/tests/parts'],
    ],
};
export const testGroups: readonly { id: TestGroup; key: string; icon: IconName }[] = [
    { id: 'asset', key: 'TS:TestAssets', icon: 'eye' },
    { id: 'mechanic', key: 'TS:TestMechanics', icon: 'gear' },
    { id: 'scene', key: 'TS:TestScenes', icon: 'globe' },
];
export function isTestGroup(name: string | undefined): name is TestGroup {
    return testGroups.some(({ id }) => id === name);
}
/** The way back from a test page to the list it was opened from, undefined if it is in none. */
export function getTestMenuRoute(toolRoute: string): string | undefined {
    const group = testGroups.map(({ id }) => id).find((id) => testTools[id].some(([, route]) => route === toolRoute));
    return group && `${TEST_MENU_ROUTE}/${group}`;
}
