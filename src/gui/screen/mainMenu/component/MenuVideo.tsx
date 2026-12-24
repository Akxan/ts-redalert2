import React from "react";
const MIME_TYPES = new Map([
    ["mp4", "video/mp4"],
    ["webm", "video/webm"],
]);
const BUFFER_AHEAD = 10;
interface MenuVideoProps {
    src: string | File | undefined;
    width: number;
    height: number;
}
/** The original menu video in an endless loop. */
export class MenuVideo extends React.Component<MenuVideoProps> {
    private readonly video = React.createRef<HTMLVideoElement>();
    private readonly urls: string[] = [];
    private timer = 0;
    private disposed = false;
    componentDidMount(): void {
        this.load();
    }
    componentDidUpdate(previous: MenuVideoProps): void {
        if (previous.src !== this.props.src) {
            this.release();
            this.load();
        }
    }
    componentWillUnmount(): void {
        this.disposed = true;
        this.video.current?.pause();
        this.release();
    }
    private load(): void {
        const { src } = this.props;
        const video = this.video.current;
        if (!src || !video) {
            return;
        }
        const source = document.createElement("source");
        if (typeof src === "string") {
            source.src = src;
            source.type = MIME_TYPES.get(src.split("?")[0].split(".").pop() ?? "") ?? "video/webm";
        }
        else {
            source.src = this.createUrl(src);
            source.type = src.type;
            if ("MediaSource" in window) {
                // Imported files may lack the header data that players need to seek and loop.
                source.addEventListener("error", () => void this.streamFile(video, src), { once: true });
            }
        }
        video.replaceChildren(source);
        video.load();
        video.play().catch(() => undefined);
    }
    private createUrl(source: Blob | MediaSource): string {
        const url = URL.createObjectURL(source);
        this.urls.push(url);
        return url;
    }
    private release(): void {
        window.clearTimeout(this.timer);
        this.urls.splice(0).forEach((url) => URL.revokeObjectURL(url));
    }
    private async streamFile(video: HTMLVideoElement, file: File): Promise<void> {
        try {
            const bytes = await file.arrayBuffer();
            if (this.disposed) {
                return;
            }
            const media = new MediaSource();
            media.addEventListener("sourceopen", () => {
                try {
                    const buffer = media.addSourceBuffer('video/webm; codecs="vp8"');
                    buffer.mode = "sequence";
                    buffer.appendBuffer(bytes);
                    this.feed(buffer, video, bytes);
                }
                catch (error) {
                    if ((error as Error).name !== "NotSupportedError") {
                        console.error("The menu video cannot be played", error);
                    }
                }
            }, { once: true });
            video.src = this.createUrl(media);
        }
        catch (error) {
            console.error("The menu video cannot be read", error);
        }
    }
    /** Appends the file again and again, because a stream has no loop. */
    private feed(buffer: SourceBuffer, video: HTMLVideoElement, bytes: ArrayBuffer): void {
        this.timer = window.setTimeout(() => {
            if (this.disposed) {
                return;
            }
            try {
                if (!buffer.updating && buffer.buffered.length > 0) {
                    if (buffer.buffered.end(buffer.buffered.length - 1) - video.currentTime < BUFFER_AHEAD) {
                        buffer.appendBuffer(bytes);
                    }
                    if (video.paused) {
                        video.play().catch(() => undefined);
                    }
                }
            }
            catch (error) {
                console.error("The menu video has stopped", error);
                return;
            }
            this.feed(buffer, video, bytes);
        }, 1000);
    }
    render(): React.ReactNode {
        const { width, height } = this.props;
        return (
            <div className="video-wrapper" style={{ width, height }}>
                <video ref={this.video} style={{ width, height, outline: "none" }} loop playsInline muted autoPlay />
            </div>
        );
    }
}
