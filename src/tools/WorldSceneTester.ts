import { TestToolSupport, type TestToolRuntimeContext } from '@/tools/TestToolSupport';
import { MapPage } from '@/tools/world/MapPage';
import { findSightOf } from '@/tools/world/sights';
/** The test page of maps, terrain, weather and light. */
export class WorldSceneTester {
    private static page?: MapPage;
    static async main(strings: any, context: TestToolRuntimeContext = {}): Promise<void> {
        const page = this.page = new MapPage({
            context, strings, title: 'TS:TestWorld', hint: 'TS:WorldHint',
            onOpen: (stage) => {
                const { map } = stage.game, { width, height } = map.mapBounds.getFullSize(), sight = findSightOf(stage.game);
                if (sight) {
                    stage.lookAt(sight);
                }
                TestToolSupport.setState('worldscene', { mapWidth: width, mapHeight: height, startingLocations: map.startingLocations.length, viewport: stage.worldScene.viewport });
            },
        });
        await page.open();
    }
    static destroy(): void {
        this.page?.dispose();
        this.page = undefined;
        TestToolSupport.clearState('worldscene');
    }
}
