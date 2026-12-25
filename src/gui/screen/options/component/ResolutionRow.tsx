import React, { useEffect, useState } from 'react';
import { Select, Setting } from '@/gui/shell/parts';
import type { FullScreen } from '@/gui/FullScreen';
import { findWholeScale, measureInGamePixels } from '@/platform/wholePixels';
import type { BoxedVar } from '@/util/BoxedVar';
import type { Words } from '../OptionsNeeds';
import { isFingerPointer } from './joystick';
import { useValue } from './useValue';
export interface Resolution {
    width: number;
    height: number;
}
const LARGE: readonly Resolution[] = [[3840, 2160], [2560, 1440], [1920, 1080], [1600, 900], [1366, 768], [1280, 1024], [1280, 720], [1024, 768], [800, 600]].map(([width, height]) => ({ width, height }));
const SMALL: readonly Resolution[] = [[1280, 720], [1024, 768], [960, 720], [800, 600]].map(([width, height]) => ({ width, height }));
const write = ({ width, height }: Resolution): string => `${width} × ${height}`;
const windowSize = (): Resolution => {
    const page = { width: window.visualViewport?.width ?? window.innerWidth, height: window.visualViewport?.height ?? window.innerHeight };
    const { width, height } = measureInGamePixels(page, isFingerPointer() ? 1 : findWholeScale(window.devicePixelRatio, page));
    return { width: Math.max(320, width), height: Math.max(240, height) };
};
/** Sizes that fit into the window, the smallest one always. What was chosen in a larger window stays in the list. */
export function listResolutions(room: Resolution, chosen: Resolution | undefined, isSmall: boolean): Resolution[] {
    const all = isSmall ? SMALL : LARGE, fitting = all.filter(({ width, height }, i) => width <= room.width && height <= room.height || i === all.length - 1);
    return chosen && !fitting.some((one) => write(one) === write(chosen)) ? [chosen, ...fitting] : fitting;
}
interface ResolutionRowProps {
    resolution: BoxedVar<Resolution | undefined>;
    fullScreen: Pick<FullScreen, 'isFullScreen' | 'onChange'>;
    strings: Words;
}
/** Size of the picture of a match. The menus always fill the window. */
export const ResolutionRow: React.FC<ResolutionRowProps> = ({ resolution, fullScreen, strings }) => {
    const chosen = useValue(resolution), look = () => ({ room: windowSize(), isFull: fullScreen.isFullScreen(), isSmall: isFingerPointer() }), [{ room, isFull, isSmall }, setScreen] = useState(look);
    useEffect(() => {
        const update = (): void => setScreen(look);
        window.addEventListener('resize', update);
        window.visualViewport?.addEventListener('resize', update);
        fullScreen.onChange.subscribe(update);
        return () => {
            window.removeEventListener('resize', update);
            window.visualViewport?.removeEventListener('resize', update);
            fullScreen.onChange.unsubscribe(update);
        };
    }, [fullScreen]);
    const sizes = listResolutions(room, chosen, isSmall), label = strings.get('TS:Resolution');
    return (<Setting className="options-long" label={label} hint={strings.get('TS:ResolutionHint')}>
      <Select label={label} disabled={isFull} why={strings.get('TS:ResolutionNotFull')} value={isFull || !chosen ? '' : write(chosen)} options={[
            { value: '', text: strings.get(isFull ? 'TS:ResolutionFullScreen' : 'TS:ResolutionFit', write(room)) }, ...sizes.map((size) => ({ value: write(size), text: write(size) })),
        ]} onChange={(text) => (resolution.value = sizes.find((size) => write(size) === text))}/>
    </Setting>);
};
