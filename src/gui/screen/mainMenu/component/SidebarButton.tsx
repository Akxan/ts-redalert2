import React from "react";
interface SidebarButtonConfig {
    label: string;
    disabled?: boolean;
    tooltip?: string;
}
interface SidebarButtonProps {
    /** Empty slots have no button. */
    buttonConfig?: SidebarButtonConfig | null;
    box: { x: number; y: number; width: number; height: number };
    onMouseDown?: () => void;
    onClick?: () => void;
}
const NEIGHBOUR: Readonly<Record<string, 1 | -1>> = { ArrowDown: 1, ArrowUp: -1 };
/** Text and highlights on top of one button sprite of the main menu. Works with mouse, touch and keyboard. */
export class SidebarButton extends React.Component<SidebarButtonProps> {
    render(): React.ReactNode {
        const { buttonConfig, box, onMouseDown } = this.props;
        if (!buttonConfig) {
            return null;
        }
        const { label, tooltip, disabled } = buttonConfig;
        return (
            <div
                className={"menu-button side-button" + (disabled ? " disabled" : "")}
                style={{ position: "absolute", left: box.x, top: box.y, width: box.width, height: box.height, lineHeight: box.height + 1 + "px" }}
                role="button"
                tabIndex={disabled ? -1 : 0}
                aria-disabled={!!disabled}
                data-r-tooltip={tooltip}
                onMouseDown={() => !disabled && onMouseDown?.()}
                onClick={this.handleClick}
                onKeyDown={this.handleKey}
            >
                <span className="side-button-scan" />
                <span className="side-button-label">{label}</span>
            </div>
        );
    }
    private readonly handleClick = (event: React.MouseEvent<HTMLElement>): void => {
        if (event.detail > 0) {
            // The same element is another button on the next screen, a stray space bar must not press that one.
            event.currentTarget.blur();
        }
        if (!this.props.buttonConfig?.disabled) {
            this.props.onClick?.();
        }
    };
    private readonly handleKey = (event: React.KeyboardEvent<HTMLElement>): void => {
        const step = NEIGHBOUR[event.key];
        if (step) {
            const buttons = Array.from(document.querySelectorAll<HTMLElement>(".side-button:not(.disabled)")).filter((button) => button.offsetParent !== null);
            buttons[(buttons.indexOf(event.currentTarget) + step + buttons.length) % buttons.length]?.focus();
            event.preventDefault();
        }
        else if ((event.key === "Enter" || event.key === " ") && !event.repeat) {
            event.currentTarget.click();
            event.preventDefault();
        }
    };
}
