import React, { useEffect, useRef, useState } from "react";
import classNames from "classnames";
import { onCanvasEmptied } from "@/engine/gfx/recovery/onCanvasEmptied";
import { ModelQuality } from "@/engine/renderable/entity/unit/ModelQuality";
import { BattlePreview } from "@/gui/screen/options/component/preview/BattlePreview";
import { GraphicsOptions } from "@/gui/screen/options/GraphicsOptions";
import { getVisualQuality } from "@/performance/quality/QualityManager";
import { EffectsQuality, getQualityProfile, type QualityTier } from "@/performance/quality/VisualQuality";
import { BoxedVar } from "@/util/BoxedVar";
interface OptionsPreviewProps {
    graphics: GraphicsOptions;
    label: string;
}
const frameSize = 8;
const minRows = 48;
function renderScene(graphics: GraphicsOptions, columns: number, rows: number) {
    const effects = graphics.effects.value;
    return new BattlePreview({
        profile: effects === EffectsQuality.Auto ? getVisualQuality().profile.value : getQualityProfile(effects as QualityTier),
        detailedModels: graphics.models.value === ModelQuality.High,
        shadows: graphics.shadows.value,
        weather: graphics.weather.value,
        pixelFilter: graphics.pixelFilter.value,
        gore: graphics.gore.value,
    }, columns, rows).render();
}
/** Shows what the graphics options do. Drawn once per change, and only where the form has room to spare. */
export const OptionsPreview: React.FC<OptionsPreviewProps> = ({ graphics, label }) => {
    const areaRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [shaking, setShaking] = useState(false);
    useEffect(() => {
        const area = areaRef.current!;
        const canvas = canvasRef.current!;
        const draw = () => {
            const columns = Math.floor((area.clientWidth - frameSize) / 2);
            const rows = Math.min(Math.floor((area.clientHeight - frameSize) / 2), Math.round(columns * .72));
            const context = rows >= minRows ? canvas.getContext("2d") : null;
            area.style.visibility = context ? "" : "hidden";
            if (!context) {
                return;
            }
            const { width, height, pixels } = renderScene(graphics, columns, rows);
            canvas.width = width;
            canvas.height = height;
            const image = context.createImageData(width, height);
            pixels.forEach((color, index) => image.data.set([color >> 16, color >> 8 & 255, color & 255, 255], index * 4));
            context.putImageData(image, 0, 0);
        };
        const cleanups: (() => void)[] = [onCanvasEmptied(canvas, draw)];
        const watch = <T,>(source: BoxedVar<T>, listener: (value: T) => void) => {
            source.onChange.subscribe(listener);
            cleanups.push(() => source.onChange.unsubscribe(listener));
        };
        watch(graphics.models, draw);
        watch(graphics.shadows, draw);
        watch(graphics.effects, draw);
        watch(graphics.weather, draw);
        watch(graphics.pixelFilter, draw);
        watch(graphics.gore, draw);
        watch(getVisualQuality().profile, draw);
        watch(graphics.screenShake, setShaking);
        const observer = new ResizeObserver(draw);
        observer.observe(area);
        return () => {
            observer.disconnect();
            cleanups.forEach((cleanup) => cleanup());
        };
    }, [graphics]);
    return (<div ref={areaRef} className="opts-preview">
      <div className={classNames("opts-preview-frame fc-well", { "opts-preview-shaking": shaking })} onAnimationEnd={() => setShaking(false)}>
        <canvas ref={canvasRef} role="img" aria-label={label}/>
        <span className="opts-preview-tag" aria-hidden={true}>{label}</span>
      </div>
    </div>);
};
