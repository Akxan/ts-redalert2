import { jsx } from '../../jsx/jsx';
import { HtmlView } from '../../jsx/HtmlView';
import StorageExplorer from './component/StorageExplorer';
import { NoticePanel } from '../../component/NoticePanel';
import { MainMenuScreen } from '../mainMenu/MainMenuScreen';
import { Strings } from '../../../data/Strings';
import { JsxRenderer } from '../../jsx/JsxRenderer';
import { MessageBoxApi } from '../../component/MessageBoxApi';
import { Engine } from '../../../engine/Engine';
export class StorageScreen extends MainMenuScreen {
    private strings: Strings;
    private messageBoxApi: MessageBoxApi;
    private appVersion: string;
    private storageEnabled: boolean;
    private quickMatchEnabled: boolean;
    declare title: string;
    constructor(strings: Strings, messageBoxApi: MessageBoxApi, appVersion: string, storageEnabled: boolean = false, quickMatchEnabled: boolean = false) {
        super();
        this.strings = strings;
        this.messageBoxApi = messageBoxApi;
        this.appVersion = appVersion;
        this.storageEnabled = storageEnabled;
        this.quickMatchEnabled = quickMatchEnabled;
        this.title = this.strings.get("GUI:Storage") || "Storage";
    }
    onEnter(params?: any): void {
        console.log('[StorageScreen] Entering storage screen');
        if (this.controller) {
            this.controller.setSidebarButtons([
                {
                    label: this.strings.get("GUI:Back") || "Back",
                    isBottom: true,
                    isWayBack: true,
                    onClick: () => {
                        console.log('[StorageScreen] Back button clicked');
                        this.controller?.leaveCurrentScreen();
                    },
                },
            ]);
            this.controller.showSidebarButtons();
            const mainMenuController = this.controller as any;
            const jsxRenderer = mainMenuController.mainMenu?.jsxRenderer;
            const rfs = Engine.rfs;
            if (!jsxRenderer) {
                console.error('[StorageScreen] JSX renderer not available from main menu');
                return;
            }
            const storageDirHandle = rfs?.getRootDirectoryHandle();
            if (!storageDirHandle) {
                console.error('[StorageScreen] No storage directory handle available');
                const [errorElement] = jsxRenderer.render(jsx(HtmlView, {
                    width: "100%",
                    height: "100%",
                    component: NoticePanel,
                    props: {
                        title: this.strings.get('TS:FileNoStorage'),
                        text: this.strings.get('TS:FileNoStorageDesc')
                    }
                }));
                this.controller.setMainComponent(errorElement);
                return;
            }
            const messageBoxApi = this.messageBoxApi;
            const [element] = jsxRenderer.render(jsx(HtmlView, {
                width: "100%",
                height: "100%",
                component: StorageExplorer,
                props: {
                    strings: this.strings,
                    messageBoxApi: messageBoxApi,
                    storageDirHandle: storageDirHandle,
                    startIn: params?.startIn,
                    onFileSystemChange: () => {
                        console.log('[StorageScreen] File system changed, updating sidebar');
                        this.controller?.setSidebarButtons([
                            {
                                label: this.strings.get("GUI:ExitAndReload") || "Exit and Reload",
                                isBottom: true,
                                onClick: () => {
                                    console.log('[StorageScreen] Exit and Reload clicked');
                                    location.reload();
                                },
                            },
                        ]);
                    },
                },
            }));
            this.controller.setMainComponent(element);
        }
    }
    async onLeave(): Promise<void> {
        console.log('[StorageScreen] Leaving storage screen');
        if (this.controller) {
            await this.controller.hideSidebarButtons();
        }
    }
}
