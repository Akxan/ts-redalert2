import * as THREE from "three";
import { jsx } from "@/gui/jsx/jsx";
import { UiObject } from "@/gui/UiObject";
import { HtmlContainer } from "@/gui/HtmlContainer";
import { HtmlView } from "@/gui/jsx/HtmlView";
import type { UiComponentProps } from "@/gui/jsx/UiComponent";
import { isUiMotionOn } from "@/engine/gfx/pixel/UiMotion";
import { HudPart } from "@/gui/screen/game/component/hud/HudPart";
import { SidebarMenuButton } from "@/gui/screen/game/component/hud/SidebarMenuButton";
type MenuButtonConfig = {
    label: string;
    disabled?: boolean;
    tooltip?: string;
    isBottom?: boolean;
    onClick?: () => void;
};
type SidebarMenuProps = UiComponentProps & {
    buttons: MenuButtonConfig[];
    buttonImg: {
        width: number;
        height: number;
    };
    buttonPal?: any;
    menuHeight: number;
};
interface MenuPlate {
    sprite?: any;
    hovered: boolean;
    pressed: boolean;
    light: number;
}
const HOVER_LIGHT = 1.25;
/** The plates light up one after the other when the menu opens. */
const ENTRY_LIGHTS = [0.25, 0.55, 0.8, 1.3];
const ENTRY_INTERVAL = 35;
export class SidebarMenu extends HudPart<SidebarMenuProps> {
    private readonly plates: MenuPlate[] = [];
    private openedAt?: number;
    private readonly handleRelease = (): void => {
        for (const plate of this.plates) {
            if (plate.pressed) {
                plate.pressed = false;
                plate.sprite.setFrame(0);
            }
        }
        this.removeReleaseListeners();
    };
    createUiObject(): UiObject {
        return new UiObject(new THREE.Object3D(), new HtmlContainer());
    }
    defineChildren() {
        return this.props.buttons.map((button, index) => this.createButton(button, index));
    }
    private createButton({ label, disabled, tooltip, isBottom, onClick }: MenuButtonConfig, index: number) {
        const { buttonImg, buttonPal, menuHeight } = this.props;
        const { width, height } = buttonImg;
        const plate: MenuPlate = { hovered: false, pressed: false, light: 1 };
        this.plates.push(plate);
        return jsx("container", { y: isBottom ? menuHeight - height : index * height }, jsx("sprite", {
            image: buttonImg,
            palette: buttonPal,
            ref: (sprite: any) => (plate.sprite = sprite),
        }), jsx(HtmlView, {
            component: SidebarMenuButton,
            props: {
                label,
                disabled: !!disabled,
                tooltip,
                width,
                height,
                onHover: (hovered: boolean) => (plate.hovered = hovered),
                onPress: () => this.press(plate),
                onClick: () => onClick?.(),
            },
        }));
    }
    private press(plate: MenuPlate): void {
        plate.pressed = true;
        plate.sprite.setFrame(1);
        document.addEventListener("pointerup", this.handleRelease);
        document.addEventListener("pointercancel", this.handleRelease);
    }
    protected animate(now: number): void {
        this.openedAt ??= isUiMotionOn() ? now : -Infinity;
        for (let i = 0; i < this.plates.length; i++) {
            const plate = this.plates[i];
            const step = Math.floor((now - this.openedAt) / ENTRY_INTERVAL) - i;
            const light = step < ENTRY_LIGHTS.length ? ENTRY_LIGHTS[Math.max(0, step)] : plate.hovered ? HOVER_LIGHT : 1;
            if (light !== plate.light) {
                plate.light = light;
                plate.sprite.setLightMult(light);
            }
        }
    }
    private removeReleaseListeners(): void {
        document.removeEventListener("pointerup", this.handleRelease);
        document.removeEventListener("pointercancel", this.handleRelease);
    }
    onDispose(): void {
        this.removeReleaseListeners();
    }
}
export default SidebarMenu;
