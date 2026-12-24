import React, { useEffect, useRef, useState } from 'react';
import type { Strings } from '@/gui/screen/mainMenu/room/Strings';
export interface QrCodeProps {
    strings: Strings;
    label: string;
    text: string;
    /** Said as long as there is no code. */
    empty: string;
}
/** Free modules around the code. Cameras look for them. */
const QUIET = 3;
/** The code of a text, as large as there is room. Every module has the same whole number of pixels: uneven ones are what cameras struggle with. */
export const QrCode: React.FC<QrCodeProps> = ({ strings, label, text, empty }) => {
    const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), [size, setSize] = useState(0), [hasFailed, setFailed] = useState(false);
    useEffect(() => {
        let isOver = false;
        const draw = async (): Promise<void> => {
            const { default: QRCode } = await import('qrcode');
            const { modules } = QRCode.create(text, { errorCorrectionLevel: 'L' }), pen = canvas.current?.getContext('2d', { willReadFrequently: true });
            if (isOver || !pen) {
                return;
            }
            const all = modules.size + 2 * QUIET;
            Object.assign(canvas.current!, { width: all, height: all });
            pen.fillStyle = PAPER;
            pen.fillRect(0, 0, all, all);
            pen.fillStyle = '#050608';
            for (let i = 0; i < modules.data.length; i++) {
                if (modules.data[i]) {
                    pen.fillRect(QUIET + (i % modules.size), QUIET + Math.floor(i / modules.size), 1, 1);
                }
            }
            setFailed(false);
            setSize(all);
        };
        setSize(0);
        if (text) {
            draw().catch((error) => {
                console.error('[QrCode] Not drawn', error);
                setFailed(!isOver);
            });
        }
        return () => {
            isOver = true;
        };
    }, [text]);
    useEffect(() => {
        const fit = (): void => {
            const { clientWidth, clientHeight } = box.current!, dots = window.devicePixelRatio || 1, side = Math.min(clientWidth, clientHeight) * dots;
            canvas.current!.style.width = `${(Math.max(1, Math.floor(side / Math.max(1, size))) * size) / dots}px`;
        };
        fit();
        const observer = new ResizeObserver(fit);
        observer.observe(box.current!);
        return () => observer.disconnect();
    }, [size]);
    return (<div ref={box} className="lan-qr">
      <canvas ref={canvas} role="img" aria-label={label} hidden={!size}/>
      {!size && <p>{hasFailed ? strings.get('TS:LanCodeFailed') : text ? '' : empty}</p>}
    </div>);
};
/** White hurts beside the dark plates, and cameras are content with this. */
const PAPER = '#e8efe9';
