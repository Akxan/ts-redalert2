import React, { useEffect, useRef, useState } from 'react';
import classNames from 'classnames';
import { onCanvasEmptied } from '@/engine/gfx/recovery/onCanvasEmptied';
import { ModelQuality } from '@/engine/renderable/entity/unit/ModelQuality';
import { useScale } from '@/gui/shell/parts';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality, getQualityProfile, type QualityTier } from '@/performance/quality/VisualQuality';
import type { BoxedVar } from '@/util/BoxedVar';
import type { GraphicsOptions } from '../GraphicsOptions';
import { BattlePreview } from './preview/BattlePreview';
/** Below that nothing of the scene can be recognised. */
const LEAST_ROWS = 48;
/** The tank and what it shoots at need so much room. Narrow pictures get smaller pixels for it. */
const LEAST_COLUMNS = 112;
function renderScene({ effects: { value: effects }, models, shadows, weather, pixelFilter, gore }: GraphicsOptions, columns: number, rows: number) {
    return new BattlePreview({
        profile: effects === EffectsQuality.Auto ? getVisualQuality().profile.value : getQualityProfile(effects as QualityTier),
        detailedModels: models.value === ModelQuality.High, shadows: shadows.value, weather: weather.value, pixelFilter: pixelFilter.value, gore: gore.value,
    }, columns, rows).render();
}
interface PreviewPhotoProps {
    graphics: GraphicsOptions;
    label: string;
}
/** A piece of battlefield that shows what the options of the picture do. Drawn once per change, one of its pixels is one of the map if there is room. */
export const PreviewPhoto: React.FC<PreviewPhotoProps> = ({ graphics, label }) => {
    const frame = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), [isShaking, setShaking] = useState(false), { px } = useScale();
    useEffect(() => {
        const box = frame.current!, picture = canvas.current!;
        const draw = (): void => {
            // The scene is painted in half the size and comes out twice as large.
            const dot = box.clientWidth / px / 2 < LEAST_COLUMNS ? px / 2 : px, columns = Math.floor(box.clientWidth / dot / 2), rows = Math.floor(box.clientHeight / dot / 2), pen = rows >= LEAST_ROWS ? picture.getContext('2d') : null;
            box.classList.toggle('empty', !pen);
            if (!pen) {
                return;
            }
            const { width, height, pixels } = renderScene(graphics, columns, rows), image = pen.createImageData(width, height);
            picture.width = width;
            picture.height = height;
            pixels.forEach((colour, i) => image.data.set([colour >> 16, colour >> 8 & 255, colour & 255, 255], i * 4));
            pen.putImageData(image, 0, 0);
        };
        const ends: (() => void)[] = [onCanvasEmptied(picture, draw)];
        const watch = <T,>({ onChange }: Pick<BoxedVar<T>, 'onChange'>, listener: (value: T) => void): void => {
            onChange.subscribe(listener);
            ends.push(() => onChange.unsubscribe(listener));
        };
        [graphics.models, graphics.shadows, graphics.effects, graphics.weather, graphics.pixelFilter, graphics.gore, getVisualQuality().profile].forEach((box) => watch<any>(box, draw));
        watch(graphics.screenShake, setShaking);
        const observer = new ResizeObserver(draw);
        observer.observe(box);
        return () => {
            observer.disconnect();
            ends.forEach((end) => end());
        };
    }, [graphics, px]);
    return (<div ref={frame} className={classNames('th-photo', 'options-preview', { shaking: isShaking })} role="img" aria-label={label} onAnimationEnd={() => setShaking(false)}>
      <canvas ref={canvas} aria-hidden="true"/>
    </div>);
};
