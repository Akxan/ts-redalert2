import React, { useRef } from 'react';
import classNames from 'classnames';
import { availability, type Available } from './available';
import type { IconName } from './icons';
import { Icon } from './Icon';
import { playPartSound } from './sounds';
export interface Tab<T> extends Available {
    id: T;
    label: string;
    icon?: IconName;
}
export interface TabsProps<T> {
    label: string;
    tabs: readonly Tab<T>[];
    value: T;
    onChange(id: NoInfer<T>): void;
    className?: string;
}
/** Arrow keys go from tab to tab; at the ends they are left to the page, which knows what lies beside the tabs. */
function TabRow<T extends string | number>({ label, tabs, value, onChange, className, isColumn }: TabsProps<T> & { isColumn?: boolean }): React.ReactElement {
    const row = useRef<HTMLDivElement>(null), [before, after] = isColumn ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
    return (<div ref={row} className={classNames(isColumn ? 'th-tabs' : 'th-words', className)} role="tablist" aria-label={label} aria-orientation={isColumn ? 'vertical' : 'horizontal'} onKeyDown={(event) => {
            const step = event.key === before ? -1 : event.key === after ? 1 : 0, all = [...row.current!.children] as HTMLElement[];
            const next = step ? all[all.indexOf(event.target as HTMLElement) + step] : undefined;
            if (next) {
                event.preventDefault();
                event.stopPropagation();
                playPartSound('hover');
                next.focus();
            }
        }}>
      {tabs.map((tab) => (<button key={tab.id} type="button" role="tab" className={isColumn ? 'th-tab' : 'th-word'} aria-selected={tab.id === value} data-part-sound="tab" {...availability(tab, tab.label)} onClick={() => !tab.disabled && tab.id !== value && onChange(tab.id)}>
          {tab.icon && <Icon name={tab.icon}/>}
          <span>{tab.label}</span>
        </button>))}
    </div>);
}
/** The parts of a page, in a column at its left. */
export function Tabs<T extends string | number>(props: TabsProps<T>): React.ReactElement {
    return <TabRow {...props} isColumn/>;
}
/** What a list shows: words beside each other, a line below the chosen one. */
export function Words<T extends string | number>(props: TabsProps<T>): React.ReactElement {
    return <TabRow {...props}/>;
}
