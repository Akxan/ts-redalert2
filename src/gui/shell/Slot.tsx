import React, { useLayoutEffect, useRef } from 'react';
export interface SlotProps {
    element: HTMLElement;
    className?: string;
}
/** Shows an element that is not made by React. */
export const Slot: React.FC<SlotProps> = ({ element, className }) => {
    const host = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const place = host.current!;
        place.append(element);
        return () => {
            // The next page may have taken it over already, while this one fades.
            if (element.parentElement === place) {
                element.remove();
            }
        };
    }, [element]);
    return <div ref={host} className={className}/>;
};
