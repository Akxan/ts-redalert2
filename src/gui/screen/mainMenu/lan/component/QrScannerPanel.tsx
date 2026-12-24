import React, { useEffect, useEffectEvent, useRef, useState } from 'react';

interface QrScannerPanelProps {
    strings: {
        get(key: string, ...args: any[]): string;
    };
    title: string;
    description: string;
    step?: number;
    onDetected: (payloadText: string) => Promise<void>;
}

async function readQrCode({ data, width, height }: ImageData): Promise<string | undefined> {
    const { default: jsQR } = await import('jsqr');
    return jsQR(data, width, height, { inversionAttempts: 'attemptBoth' })?.data;
}

async function decodeQrFromFile(file: File, readerErrorText: string): Promise<string | undefined> {
    const bitmap = await createImageBitmap(file).catch((error) => console.error('[QrScannerPanel] The picture could not be read:', error));
    if (!bitmap) {
        return undefined;
    }
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;

    const context = canvas.getContext('2d', {
        willReadFrequently: true,
    });
    if (!context) {
        throw new Error(readerErrorText);
    }

    context.drawImage(bitmap, 0, 0);
    return readQrCode(context.getImageData(0, 0, canvas.width, canvas.height));
}

/** The browser explains it in its own language, so that goes to the console. */
function findCameraTrouble(error: unknown): string {
    console.error('[QrScannerPanel] The camera failed:', error);
    switch ((error as Error).name) {
        case 'NotAllowedError':
            return 'TS:LanCameraBlocked';
        case 'NotFoundError':
            return 'TS:LanCameraMissing';
        default:
            return 'TS:LanCameraFailed';
    }
}

export const QrScannerPanel: React.FC<QrScannerPanelProps> = ({ strings, title, description, step, onDetected }) => {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const frameRequestRef = useRef<number | undefined>(undefined);
    const streamRef = useRef<MediaStream | undefined>(undefined);

    const [active, setActive] = useState(false);
    const [busy, setBusy] = useState(false);
    const [errorText, setErrorText] = useState<string>();
    const [lastDetectedText, setLastDetectedText] = useState<string>();
    const handleDetected = useEffectEvent(onDetected);

    const stopScanner = () => {
        if (frameRequestRef.current) {
            cancelAnimationFrame(frameRequestRef.current);
            frameRequestRef.current = undefined;
        }
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = undefined;
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
        setActive(false);
    };

    useEffect(() => stopScanner, []);

    useEffect(() => {
        if (!active) {
            return;
        }

        let cancelled = false;
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d', {
            willReadFrequently: true,
        });
        if (!context) {
            setErrorText(strings.get('TS:LanReaderError'));
            setActive(false);
            return;
        }

        const scanLoop = async () => {
            if (cancelled) {
                return;
            }

            const video = videoRef.current;
            if (video && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
                const width = video.videoWidth || 0;
                const height = video.videoHeight || 0;
                if (width > 0 && height > 0) {
                    canvas.width = width;
                    canvas.height = height;
                    context.drawImage(video, 0, 0, width, height);
                    const text = await readQrCode(context.getImageData(0, 0, width, height));
                    if (cancelled) {
                        return;
                    }
                    if (text && text !== lastDetectedText && !busy) {
                        setBusy(true);
                        setLastDetectedText(text);
                        try {
                            await handleDetected(text);
                            stopScanner();
                            setErrorText(undefined);
                            setBusy(false);
                            return;
                        }
                        catch (error) {
                            setErrorText((error as Error).message);
                        }
                        finally {
                            setBusy(false);
                        }
                    }
                }
            }

            frameRequestRef.current = requestAnimationFrame(() => {
                scanLoop().catch((error) => {
                    setErrorText(strings.get(findCameraTrouble(error)));
                    stopScanner();
                });
            });
        };

        navigator.mediaDevices
            ?.getUserMedia({
                video: {
                    facingMode: 'environment',
                },
                audio: false,
            })
            .then((stream) => {
                if (cancelled) {
                    stream.getTracks().forEach((track) => track.stop());
                    return;
                }

                streamRef.current = stream;
                const video = videoRef.current;
                if (!video) {
                    stopScanner();
                    return;
                }

                video.srcObject = stream;
                video.setAttribute('playsinline', 'true');
                video.play().catch((error) => {
                    setErrorText(strings.get(findCameraTrouble(error)));
                    stopScanner();
                });
                scanLoop().catch((error) => {
                    setErrorText(strings.get(findCameraTrouble(error)));
                    stopScanner();
                });
            })
            .catch((error) => {
                setErrorText(strings.get(findCameraTrouble(error)));
                stopScanner();
            });

        return () => {
            cancelled = true;
            stopScanner();
        };
    }, [active, busy, lastDetectedText]);

    const handleImportImage = async (file: File | undefined) => {
        if (!file) {
            return;
        }
        setBusy(true);
        try {
            const decoded = await decodeQrFromFile(file, strings.get('TS:LanReaderError'));
            if (!decoded) {
                throw new Error(strings.get('TS:LanNoCodeFound'));
            }
            setLastDetectedText(decoded);
            await handleDetected(decoded);
            setErrorText(undefined);
        }
        catch (error) {
            setErrorText((error as Error).message);
        }
        finally {
            setBusy(false);
            if (fileInputRef.current) {
                fileInputRef.current.value = '';
            }
        }
    };

    return (
        <div className="lan-panel lan-scanner-panel" data-lan-card="scanner">
            <div className="lan-panel-header">
                <h3>{step ? <b className="lan-step">{step}</b> : null}{title}</h3>
                <span>{description}</span>
            </div>

            <div className="lan-scanner-preview">
                {active ? (
                    <video ref={videoRef} muted={true} autoPlay={true} />
                ) : (
                    <div className="lan-qr-placeholder">
                        {strings.get('TS:LanCameraOff')}
                    </div>
                )}
            </div>

            <div className="lan-actions">
                <button
                    type="button"
                    className="dialog-button"
                    disabled={busy}
                    data-lan-action={active ? 'stop-scanner' : 'start-scanner'}
                    onClick={() => {
                        if (active) {
                            stopScanner();
                            return;
                        }
                        setErrorText(undefined);
                        setActive(true);
                    }}
                >
                    {strings.get(active ? 'TS:LanCameraStop' : 'TS:LanCameraOn')}
                </button>
                <button
                    type="button"
                    className="dialog-button"
                    disabled={busy}
                    onClick={() => fileInputRef.current?.click()}
                >
                    {strings.get('TS:LanImportPicture')}
                </button>
                <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="lan-hidden-input"
                    onChange={(event) => {
                        handleImportImage(event.target.files?.[0]).catch((error) => {
                            setErrorText((error as Error).message);
                        });
                    }}
                />
            </div>

            {errorText ? (
                <div className="lan-error-text">{errorText}</div>
            ) : null}
        </div>
    );
};
