import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Strings } from '@/data/Strings';
import { Engine } from '@/engine/Engine';
import { Rules } from '@/game/rules/Rules';
import { TestToolSupport, type TestToolRuntimeContext } from '@/tools/TestToolSupport';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import { LobbyPage } from './lobby/LobbyPage';
/** The test page of the room in which players meet before a match. */
export class LobbyFormTester {
    private static readonly disposables = new CompositeDisposable();
    static main(rootElement: HTMLElement, strings: Strings, context: TestToolRuntimeContext = {}): void {
        const element = document.createElement('div');
        element.style.cssText = 'position:absolute;inset:0';
        rootElement.append(element);
        const root = createRoot(element);
        flushSync(() => root.render(createElement(LobbyPage, { strings, rules: new Rules(Engine.getRules()) })));
        this.disposables.add(() => root.unmount(), () => element.remove());
        TestToolSupport.addToolBar(context, 'TS:TestLobby', this.disposables);
        TestToolSupport.setState('lobby', { slotCount: element.querySelectorAll('.th-slot').length });
    }
    static destroy(): void {
        TestToolSupport.clearState('lobby');
        this.disposables.dispose();
    }
}
