import React, { useLayoutEffect, useRef } from "react";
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
/** The plate has a lamp at either end. The same as the padding in pixel-hud.css. */
const LAMP_WIDTH = 12;
/** Label and hit area of an in-match menu button. The plate below it is a sprite. */
export const SidebarMenuButton: React.FC<SidebarMenuButtonProps> = ({ label, disabled, tooltip, width, height, onHover, onPress, onClick }) => {
    const buttonRef = useRef<HTMLDivElement>(null);
    const labelRef = useRef<HTMLSpanElement>(null);
    // After every render: a change of the other classes takes this one away.
    useLayoutEffect(() => {
        buttonRef.current?.classList.remove("tight");
        buttonRef.current?.classList.toggle("tight", (labelRef.current?.offsetWidth ?? 0) > width - 2 * LAMP_WIDTH);
    });
    return (<div
        ref={buttonRef}
        className={classNames("menu-button", "hud-menu-button", { disabled })}
        style={{ width, height, lineHeight: height + 1 + "px" }}
        data-r-tooltip={tooltip}
        onPointerEnter={(event) => !disabled && event.pointerType === "mouse" && onHover(true)}
        onPointerLeave={() => onHover(false)}
        onPointerDown={(event) => !disabled && event.button === 0 && onPress()}
        onClick={disabled ? undefined : onClick}
    >
        <span ref={labelRef}>{label}</span>
    </div>);
};
