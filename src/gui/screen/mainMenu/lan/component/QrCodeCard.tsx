import React, { useEffect, useRef, useState } from 'react';

interface QrCodeCardProps {
    strings: {
        get(key: string, ...args: any[]): string;
    };
    title: string;
    payloadText: string;
}

const QUIET_MODULES = 2;
const MIN_ROOM = 240;
const ROOM_AROUND_CODE = 188;

/** Whole pixels per module: uneven modules are what cameras struggle with. */
function fitModule(moduleCount: number, room: number): number {
    return Math.max(2, Math.floor(room / (moduleCount + 2 * QUIET_MODULES)));
}

export const QrCodeCard: React.FC<QrCodeCardProps> = ({ strings, title, payloadText }) => {
    const artworkRef = useRef<HTMLDivElement>(null);
    const [dataUrl, setDataUrl] = useState<string>();
    const [errorText, setErrorText] = useState<string>();

    useEffect(() => {
        let cancelled = false;

        if (!payloadText) {
            setDataUrl(undefined);
            setErrorText(undefined);
            return;
        }

        const renderCode = async (): Promise<string> => {
            const { default: QRCode } = await import('qrcode');
            const artwork = artworkRef.current;
            const rootHeight = document.getElementById('ra2web-root')?.clientHeight || window.innerHeight;
            const room = Math.max(MIN_ROOM, Math.min(artwork?.clientWidth ?? MIN_ROOM, rootHeight - ROOM_AROUND_CODE));
            const moduleCount = QRCode.create(payloadText, { errorCorrectionLevel: 'L' }).modules.size;
            return QRCode.toDataURL(payloadText, {
                errorCorrectionLevel: 'L',
                margin: QUIET_MODULES,
                scale: fitModule(moduleCount, room),
                color: {
                    dark: '#050608',
                    light: '#e8efe9',
                },
            });
        };

        renderCode()
            .then((nextDataUrl) => {
                if (!cancelled) {
                    setDataUrl(nextDataUrl);
                    setErrorText(undefined);
                }
            })
            .catch((error) => {
                if (!cancelled) {
                    setDataUrl(undefined);
                    console.error('[QrCodeCard] The code could not be drawn:', error);
                    setErrorText(strings.get('TS:LanCodeFailed'));
                }
            });

        return () => {
            cancelled = true;
        };
    }, [payloadText]);

    return (
        <div className="lan-qr-card" data-lan-card="qr">
            <div className={dataUrl ? 'lan-qr-artwork lan-qr-ready' : 'lan-qr-artwork'} ref={artworkRef}>
                {dataUrl ? (
                    <img src={dataUrl} alt={title} />
                ) : (
                    <div className="lan-qr-placeholder">
                        {errorText ?? strings.get('TS:LanNoCode')}
                    </div>
                )}
            </div>
        </div>
    );
};
