import React, { useEffect, useState } from 'react';
import { motionAllowed } from './motion';
interface MenuTooltipProps {
    monitorContainer: {
        getElement(): HTMLElement | undefined | null;
    };
}
const STEP_MS = 24;
/** Every text is complete after this many steps, long ones just type faster. */
const STEPS = 10;
/** Status line at the bottom of the menu. It explains whatever is under the pointer or has the focus. */
export const MenuTooltip: React.FC<MenuTooltipProps> = ({ monitorContainer }) => {
    const [text, setText] = useState("");
    const [typed, setTyped] = useState(0);
    useEffect(() => {
        const element = monitorContainer.getElement();
        if (!element) {
            return;
        }
        const show = (source: EventTarget | null) => {
            const target = source instanceof Element ? source.closest<HTMLElement>("[data-r-tooltip]") : null;
            const visible = target && element.contains(target) && target.getClientRects().length > 0;
            setText(visible ? target.dataset.rTooltip ?? "" : "");
        };
        const read = (event: Event) => show(event.target);
        // A click may give the control a new text or take it away.
        const refresh = (event: Event) => {
            const { target } = event;
            requestAnimationFrame(() => show(target));
        };
        const clear = () => setText("");
        element.addEventListener("mouseover", read);
        element.addEventListener("mouseleave", clear);
        element.addEventListener("click", refresh);
        element.addEventListener("focusin", read);
        element.addEventListener("focusout", clear);
        return () => {
            element.removeEventListener("mouseover", read);
            element.removeEventListener("mouseleave", clear);
            element.removeEventListener("click", refresh);
            element.removeEventListener("focusin", read);
            element.removeEventListener("focusout", clear);
        };
    }, [monitorContainer]);
    useEffect(() => {
        if (!text || !motionAllowed()) {
            setTyped(text.length);
            return;
        }
        setTyped(0);
        const portion = Math.max(1, Math.ceil(text.length / STEPS));
        const timer = window.setInterval(() => {
            setTyped((count) => {
                if (count >= text.length) {
                    window.clearInterval(timer);
                    return count;
                }
                return count + portion;
            });
        }, STEP_MS);
        return () => window.clearInterval(timer);
    }, [text]);
    return (<div className={text ? "menu-tooltip" : "menu-tooltip empty"}>
      {text && <span className="menu-tooltip-prompt">&gt;</span>}
      <span className="menu-tooltip-text">{text.slice(0, typed)}</span>
      {text && <span className="menu-tooltip-cursor"/>}
    </div>);
};
