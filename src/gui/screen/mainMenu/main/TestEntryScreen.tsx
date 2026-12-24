import type { Strings } from '@/data/Strings';
import type { MessageBoxApi } from '@/gui/component/MessageBoxApi';
import { List, ListRow, Plate, Setting, Tabs } from '@/gui/shell/parts';
import { mapViews, type Place } from '@/gui/shell/world';
import type { Screen } from '../../Controller';
import { MainMenuScreenType } from '../../ScreenType';
import type { MainMenuController } from '../MainMenuController';
import './testEntry.css';
import { isTestGroup, TEST_MENU_ROUTE, testGroups, testTools, type TestGroup, type TestTool } from './testTools';
/** The proving ground in the steppe. */
const PLACE: Place = { lon: 77.7, lat: 49.8 };
/** The tool looked at last in each group: whoever comes back from its page finds it again. */
const lastTools: Partial<Record<TestGroup, TestTool>> = {};
let lastGroup: TestGroup = 'asset';
/** The pages on which pictures, units and maps are tried out, in three groups. */
export class TestEntryScreen implements Screen {
    readonly title: string;
    private controller?: MainMenuController;
    private group: TestGroup = 'asset';
    constructor(private readonly strings: Strings, _messageBoxApi: MessageBoxApi, private readonly appVersion: string) {
        this.title = strings.get('TS:TestTools');
    }
    setController(controller: MainMenuController): void {
        this.controller = controller;
    }
    /** @param params `group` is opened at once */
    onEnter(params?: { group?: string }): void {
        this.open(isTestGroup(params?.group) ? params.group : lastGroup);
    }
    onUnstack(): void {
        this.open(this.group);
    }
    onStack(): void { }
    onLeave(): void { }
    private open(group: TestGroup): void {
        this.group = lastGroup = group;
        this.setAddress(`${TEST_MENU_ROUTE}/${group}`);
        this.show();
    }
    /** The back button of the browser returns to the list a test page was opened from. */
    private setAddress(route: string): void {
        window.history.replaceState(window.history.state, '', `#${route}`);
    }
    private show(): void {
        const { controller, strings, group, appVersion } = this, tools = testTools[group], chosen = lastTools[group] ?? tools[0], [key, route] = chosen, name = strings.get(key);
        const choose = (tool: TestTool): void => {
            lastTools[group] = tool;
            this.show();
        };
        const start = (): void => {
            window.location.hash = route;
        };
        controller?.setPage({
            title: this.title,
            work: (<div className="test-tools">
              <Tabs label={this.title} value={group} onChange={(id) => this.open(id)} tabs={testGroups.map(({ id, key: label, icon }) => ({ id, icon, label: strings.get(label), hint: strings.get(`${label}Desc`) }))}/>
              <Plate className="shell-fill">
                <List key={group} label={strings.get(testGroups.find(({ id }) => id === group)!.key)}>
                  {tools.map((tool) => (<ListRow key={tool[0]} title={strings.get(tool[0])} detail={strings.get(`${tool[0]}Desc`)} chosen={tool === chosen} onChoose={() => choose(tool)} onUse={start}/>))}
                </List>
              </Plate>
            </div>),
            side: (<Plate className="shell-pad test-tools-side" title={name}>
              <p>{strings.get(`${key}Desc`)}</p>
              <Setting label={strings.get('TS:TestAddress')}><code>#{route}</code></Setting>
              <Setting label={strings.get('TS:AboutVersion')}><span>v{appVersion}</span></Setting>
            </Plate>),
            primary: { label: strings.get('TS:TestOpen'), onClick: start },
            view: mapViews.battlefield(PLACE),
            mark: PLACE,
            tip: strings.get('TS:TestReturn'),
            keys: [{ key: '↑ ↓', label: strings.get('TS:ShellChoose') }, { key: 'Enter', label: strings.get('TS:TestOpen') }, { key: 'Esc', label: strings.get('GUI:MainMenu') }],
            back: { label: strings.get('GUI:MainMenu'), onClick: this.leave },
        });
        controller?.world.ring(PLACE, { title: strings.get('TS:HomeTestsNote'), text: name });
    }
    private readonly leave = (): void => {
        this.setAddress('/');
        if (this.controller?.hasPreviousScreen) {
            void this.controller.leaveCurrentScreen();
        }
        else {
            this.controller?.goToScreen(MainMenuScreenType.Home);
        }
    };
}
