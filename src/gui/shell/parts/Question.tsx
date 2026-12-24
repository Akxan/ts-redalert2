import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import classNames from 'classnames';
import type { Available } from './available';
import { Button } from './Button';
import { answerKey, focusFirst, holdFocus } from './modal';
import { ProgressRuler } from './ProgressRuler';
import { overElement } from './rootElement';
import { ScrollArea } from './ScrollArea';
import { playPartSound } from './sounds';
export interface QuestionButton extends Available {
    label: string;
    onClick?(): void;
    /** What the question is there for: writes a name, joins a room. It is amber. */
    main?: boolean;
    /** Something is lost by it. */
    danger?: boolean;
}
export type QuestionKind = 'notice' | 'question' | 'input' | 'error' | 'wait';
export interface QuestionProps {
    title?: string;
    /** Words are laid out in paragraphs. */
    children?: React.ReactNode;
    /** The first one is the safe one, it has the focus. Without buttons the player has to wait. */
    buttons: readonly QuestionButton[];
    /** Esc or a click beside it. Without it they press the first button, and do nothing if there is none. */
    onClose?(): void;
    kind?: QuestionKind;
    /** Width in rem, 34 without it. */
    width?: number;
    /** Among other questions: the higher one is on top. */
    zIndex?: number;
    className?: string;
    /** Another number is another question that takes the place of the last one, without a flash between them. */
    turn?: number;
}
/** Paragraphs and lines of a text of the game. */
export function toParagraphs(text: string, format: (line: string) => React.ReactNode = String): React.ReactElement[] {
    return text.trim().split(/\r?\n\s*\r?\n/).map((part, i) => (<p key={i}>{part.split(/\r?\n/).map((line, k) => <React.Fragment key={k}>{k > 0 && <br/>}{format(line)}</React.Fragment>)}</p>));
}
/** Stands in the middle, everything behind it darkens to a third. Also the message box of the whole game. */
export const Question: React.FC<QuestionProps> = ({ title, children, buttons, onClose, kind = 'notice', width, zIndex, className, turn = 0 }) => {
    const [from] = useState(() => document.activeElement), shade = useRef<HTMLDivElement>(null), isPressedBeside = useRef(false), isHeard = useRef(false);
    const close = useRef<() => void>(() => undefined);
    close.current = onClose ?? buttons.find(({ disabled }) => !disabled)?.onClick ?? (() => undefined);
    useLayoutEffect(() => {
        const release = holdFocus(shade.current!, from, () => close.current());
        return () => {
            release();
            isHeard.current && playPartSound('close');
        };
    }, []);
    useLayoutEffect(() => {
        const box = shade.current!;
        if (turn || !box.contains(document.activeElement)) {
            focusFirst(box);
        }
        // Waiting comes and goes by itself, nobody has to listen up.
        isHeard.current = kind !== 'wait';
        isHeard.current && playPartSound('open');
    }, [turn]);
    const handleKey = (event: React.KeyboardEvent): void => {
        // The page and the battle behind it hear nothing of its keys.
        event.stopPropagation();
        if (event.type === 'keydown') {
            answerKey(event.nativeEvent, shade.current!, () => close.current());
        }
    };
    const why = buttons.find(({ disabled }) => disabled)?.why;
    return createPortal(<div ref={shade} className="th-shade" style={{ zIndex }} onKeyDown={handleKey} onKeyUp={handleKey} onPointerDown={(event) => {
            isPressedBeside.current = event.target === event.currentTarget && !document.querySelector('.th-options');
        }} onMouseDown={(event) => {
            // Whoever is writing goes on writing after a click on nothing.
            if (!(event.target as Element).closest('button, input, textarea, a, label, .th-saying')) {
                event.preventDefault();
            }
        }} onClick={(event) => {
            // What has been written shall not be lost by a click that went wrong.
            if (event.target === event.currentTarget && isPressedBeside.current && (kind === 'notice' || kind === 'question')) {
                close.current();
            }
        }}>
      <div className={classNames('th-plate', 'th-question', kind, className)} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} style={width ? { '--wide': `${width}rem` } as React.CSSProperties : undefined}>
        {title && <h2>{title}</h2>}
        <ScrollArea className="th-saying" readable>
          {typeof children === 'string' ? toParagraphs(children) : children}
          {kind === 'wait' && <ProgressRuler label={title ?? ''}/>}
        </ScrollArea>
        {buttons.length > 0 && (<div className="th-answers">
            {why && <p className="th-why">{why}</p>}
            {buttons.map(({ label, onClick, main, ...rest }, i) => <Button key={i} label={label} className={main ? 'main' : undefined} onClick={() => onClick?.()} {...rest}/>)}
          </div>)}
      </div>
    </div>, overElement());
};
