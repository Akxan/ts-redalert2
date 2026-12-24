import type { MenuShell } from '@/gui/shell/MenuShell';
import type { ShellOptions } from '@/gui/shell/ShellOptions';
import type { GameMenuController } from './GameMenuController';
import type { ScreenType } from './ScreenType';
/** One page of the menu in a match. */
export interface MatchMenuScreen {
    title?: string;
    setController(controller: GameMenuController): void;
    onEnter(params?: any): void | Promise<void>;
    onLeave(): void | Promise<void>;
    onStack?(): void | Promise<void>;
    onUnstack?(): void | Promise<void>;
}
/** Where the frame of the menu stands. */
export interface MatchStage {
    add(shell: MenuShell): void;
    remove(shell: MenuShell): void;
}
/** What the menus of all matches and recordings share: their pages, and what the frame around them needs. */
export interface MatchMenuKit {
    screens: ReadonlyMap<ScreenType, MatchMenuScreen>;
    frame: ShellOptions;
    stage: MatchStage;
}
