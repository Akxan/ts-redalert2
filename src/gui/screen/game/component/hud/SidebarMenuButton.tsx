import React from "react";
import classNames from "classnames";
interface SidebarMenuButtonProps {
    label: string;
    disabled: boolean;
    tooltip?: string;
    width: number;
    height: number;
    onHover: (hovered: boolean) => void;
    onPress: () => void;
    onClick: () => void;
}
/** Label and hit area of an in-match menu button. The plate below it is a sprite. */
export const SidebarMenuButton: React.FC<SidebarMenuButtonProps> = ({ label, disabled, tooltip, width, height, onHover, onPress, onClick }) => (
    <div
        className={classNames("menu-button", "hud-menu-button", { disabled })}
        style={{ width, height, lineHeight: height + 1 + "px" }}
        data-r-tooltip={tooltip}
        onPointerEnter={(event) => !disabled && event.pointerType === "mouse" && onHover(true)}
        onPointerLeave={() => onHover(false)}
        onPointerDown={(event) => !disabled && event.button === 0 && onPress()}
        onClick={disabled ? undefined : onClick}
    >
        {label}
    </div>
);
