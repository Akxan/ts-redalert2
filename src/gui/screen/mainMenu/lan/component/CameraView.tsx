import React, { useEffect, useEffectEvent, useRef } from 'react';
import { Icon } from '@/gui/shell/parts';
import type { Strings } from '@/gui/screen/mainMenu/room/Strings';
async function readCode({ data, width, height }: ImageData): Promise<string | undefined> {
    const { default: jsQR } = await import('jsqr');
    return jsQR(data, width, height, { inversionAttempts: 'attemptBoth' })?.data;
}
/** Reads the code from a picture or from the present moment of a film. */
async function readFrom(source: CanvasImageSource, width: number, height: number): Promise<string | undefined> {
    const canvas = document.createElement('canvas');
    Object.assign(canvas, { width, height });
    const pen = canvas.getContext('2d', { willReadFrequently: true })!;
    pen.drawImage(source, 0, 0);
    return readCode(pen.getImageData(0, 0, width, height));
}
/** @returns Nothing if there is no code in it */
export async function readCodeOfFile(file: Blob): Promise<string | undefined> {
    const picture = await createImageBitmap(file);
    return readFrom(picture, picture.width, picture.height);
}
export interface CameraViewProps {
    strings: Strings;
    isOn: boolean;
    /** A code is in the picture. @returns Whether it was the right one: then the camera stops */
    onCode(text: string): Promise<boolean>;
    /** The camera cannot be used. */
    onFail(why: string): void;
}
/** The browser explains it in its own language, so that goes to the console. */
function findCameraTrouble(error: Error): string {
    console.error('[CameraView] The camera failed:', error);
    switch (error.name) {
        case 'NotAllowedError':
            return 'TS:LanCameraBlocked';
        case 'NotFoundError':
            return 'TS:LanCameraMissing';
        default:
            return 'TS:LanCameraFailed';
    }
}
/** What the camera sees, with a frame for the code. */
export const CameraView: React.FC<CameraViewProps> = ({ strings, isOn, onCode, onFail }) => {
    const video = useRef<HTMLVideoElement>(null), handleCode = useEffectEvent(onCode), handleFail = useEffectEvent(onFail);
    useEffect(() => {
        if (!isOn) {
            return;
        }
        let isOver = false, stream: MediaStream | undefined, last: string | undefined;
        const watch = async (): Promise<void> => {
            if (!navigator.mediaDevices) {
                // Only pages with https and this computer itself may ask for a camera.
                throw new DOMException('No camera without https', 'NotAllowedError');
            }
            stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
            if (isOver) {
                return stop();
            }
            video.current!.srcObject = stream;
            await video.current!.play();
            while (!isOver) {
                const { videoWidth, videoHeight, readyState } = video.current!;
                const code = videoWidth && readyState >= HTMLMediaElement.HAVE_CURRENT_DATA ? await readFrom(video.current!, videoWidth, videoHeight) : undefined;
                if (isOver) {
                    return;
                }
                // A wrong code stays in the picture: it is refused only once.
                if (code && code !== last) {
                    last = code;
                    if (await handleCode(code)) {
                        return;
                    }
                }
                await new Promise((resolve) => setTimeout(resolve, LOOK_MS));
            }
        };
        const stop = (): void => stream?.getTracks().forEach((track) => track.stop());
        watch().catch((error: Error) => !isOver && handleFail(strings.get(findCameraTrouble(error))));
        return () => {
            isOver = true;
            stop();
        };
    }, [isOn]);
    return (<div className="lan-camera" data-on={isOn || undefined}>
      {isOn ? <video ref={video} muted playsInline/> : <p><Icon name="eye" size={2}/>{strings.get('TS:LanCameraOff')}</p>}
    </div>);
};
/** Time between two looks at the picture. */
const LOOK_MS = 120;
