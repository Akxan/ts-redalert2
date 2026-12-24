import type { MainMenuController } from '@/gui/screen/mainMenu/MainMenuController';
/** Another page of the same screen takes the place of the present one, with the same passage as between two screens. To be called before `setPage`. */
export function turnPage(controller: MainMenuController, way: 'in' | 'back'): void {
    controller['mainMenu'].beginVisit?.(way);
}
