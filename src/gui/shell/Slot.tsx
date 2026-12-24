import React, { useLayoutEffect, useRef } from 'react';
export interface SlotProps {
    element: HTMLElement;
    className?: string;
}
/** Shows an element that is not made by React. */
export const Slot: React.FC<SlotProps> = ({ element, className }) => {
    const host = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        host.current!.append(element);
        return () => element.remove();
    }, [element]);
    return <div ref={host} className={className}/>;
};
