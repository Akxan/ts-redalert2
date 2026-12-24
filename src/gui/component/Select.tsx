import React, { useContext, useState, useEffect, useLayoutEffect, useRef } from 'react';
import classNames from 'classnames';
import { contains } from '@/util/dom';
import { SelectRevision } from './SelectRevision';
import { getVisibleSpan, LayerPlacement, placeLayer } from './selectPlacement';
interface SelectProps {
    initialValue: any;
    disabled?: boolean;
    tooltip?: string;
    className?: string;
    onSelect?: (value: any) => void;
    labelStyle?: (value: any) => React.CSSProperties;
    children?: React.ReactNode;
}
interface OptionLikeProps {
    value?: any;
    label?: string;
    disabled?: boolean;
    isAction?: boolean;
}
const OPEN_KEYS = ['Enter', ' ', 'ArrowDown', 'ArrowUp'];
export const Select: React.FC<SelectProps> = ({ initialValue, disabled, tooltip, className, onSelect, labelStyle, children, }) => {
    const [value, setValue] = useState(() => initialValue);
    const [hoverValue, setHoverValue] = useState(() => initialValue);
    const [isOpen, setIsOpen] = useState(false);
    const [placement, setPlacement] = useState<LayerPlacement>();
    const containerRef = useRef<HTMLDivElement>(null);
    const layerRef = useRef<HTMLDivElement>(null);
    const revision = useContext(SelectRevision);
    const options = React.Children.toArray(children).filter((child): child is React.ReactElement<OptionLikeProps> => React.isValidElement(child));
    useEffect(() => {
        if (value !== initialValue) {
            setValue(initialValue);
            setHoverValue(initialValue);
        }
    }, [initialValue, revision]);
    useEffect(() => {
        if (isOpen) {
            setHoverValue(value);
            const handleClickOutside = (e: MouseEvent) => {
                const target = e.target instanceof Element ? e.target : null;
                if (containerRef.current && !contains(containerRef.current, target)) {
                    setIsOpen(false);
                }
            };
            document.addEventListener('click', handleClickOutside);
            return () => {
                document.removeEventListener('click', handleClickOutside);
            };
        }
    }, [isOpen]);
    useLayoutEffect(() => {
        const field = containerRef.current;
        const layer = layerRef.current;
        if (!isOpen || !field || !layer) {
            setPlacement(undefined);
            return;
        }
        // The whole interface can be scaled down with a transform, client rectangles are in scaled pixels.
        const rect = field.getBoundingClientRect();
        const scale = rect.height / field.offsetHeight || 1;
        const visible = getVisibleSpan(field);
        setPlacement(placeLayer({ top: rect.top / scale, bottom: rect.bottom / scale }, { top: visible.top / scale, bottom: visible.bottom / scale }, layer.scrollHeight + layer.offsetHeight - layer.clientHeight));
    }, [isOpen, options.length]);
    useLayoutEffect(() => {
        const layer = layerRef.current;
        const row = layer?.children[options.findIndex((option) => option.props.value === hoverValue)] as HTMLElement | undefined;
        if (layer && row) {
            const top = row.offsetTop;
            const bottom = top + row.offsetHeight;
            if (top < layer.scrollTop || bottom > layer.scrollTop + layer.clientHeight) {
                layer.scrollTop = top < layer.scrollTop ? top : bottom - layer.clientHeight;
            }
        }
    }, [hoverValue, placement]);
    const selectedChild = options.find((option) => option.props.value === value);
    // Names are longer in some languages: what is too wide for its field gets the narrow letters of the labels.
    useLayoutEffect(() => {
        const texts = [...(containerRef.current?.querySelectorAll('.select-value > div, .option > div') ?? [])];
        texts.forEach((text) => text.classList.remove('tight'));
        texts.filter((text) => text.scrollWidth > text.clientWidth).forEach((text) => text.classList.add('tight'));
    }, [selectedChild?.props.label, isOpen, options.length]);
    const choose = (newValue: any) => {
        if (!options.find((option) => option.props.value === newValue)?.props.isAction) {
            setValue(newValue);
            setHoverValue(newValue);
        }
        onSelect?.(newValue);
        setIsOpen(false);
    };
    const moveHover = (step: number) => {
        const enabled = options.filter((option) => !option.props.disabled);
        const index = enabled.findIndex((option) => option.props.value === hoverValue);
        const next = enabled[Math.max(0, Math.min(enabled.length - 1, index + step))];
        next && setHoverValue(next.props.value);
    };
    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (disabled || e.altKey || e.ctrlKey || e.metaKey) {
            return;
        }
        if (!isOpen) {
            if (!OPEN_KEYS.includes(e.key)) {
                return;
            }
            setIsOpen(true);
        }
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            moveHover(e.key === 'ArrowDown' ? 1 : -1);
        }
        else if (e.key === 'Home' || e.key === 'End') {
            moveHover(e.key === 'End' ? options.length : -options.length);
        }
        else if (e.key === 'Enter' || e.key === ' ') {
            choose(hoverValue);
        }
        else if (e.key === 'Escape') {
            setIsOpen(false);
        }
        else {
            e.key === 'Tab' && setIsOpen(false);
            return;
        }
        e.preventDefault();
        e.stopPropagation();
    };
    return (<div style={{ display: 'inline-block', verticalAlign: 'middle' }} className={className}>
      <div className={classNames('select', { disabled, open: isOpen, up: isOpen && placement?.up })} data-r-tooltip={tooltip} ref={containerRef} role="combobox" aria-expanded={isOpen} aria-disabled={disabled} tabIndex={disabled ? undefined : 0} onKeyDown={handleKeyDown}>
        <div className="select-value" onClick={() => !disabled && setIsOpen(!isOpen)}>
          <div style={labelStyle?.(value)}>
            {selectedChild ? selectedChild.props.label : ''}
          </div>
        </div>
        {isOpen && (<div className="select-layer" ref={layerRef} role="listbox" style={{ maxHeight: placement?.maxHeight }}>
            {options.map((option) => {
                const optionValue = option.props.value;
                return (<div key={option.key} onMouseEnter={() => !option.props.disabled && setHoverValue(optionValue)}>
                  {React.cloneElement(option as React.ReactElement<any>, {
                        selected: optionValue === hoverValue,
                        labelStyle: labelStyle?.(optionValue),
                        onClick: () => choose(optionValue),
                    })}
                </div>);
            })}
          </div>)}
      </div>
    </div>);
};
