export class ShpImage {
    public width: number;
    public height: number;
    public x: number;
    public y: number;
    private pixels?: Uint8Array;
    /** Unpacks the frame of a file when somebody looks at it for the first time: most frames of a match are never drawn. */
    private unpack?: () => Uint8Array;
    static fromPacked(unpack: () => Uint8Array, width: number, height: number, x: number, y: number): ShpImage {
        const image = new ShpImage(undefined, width, height, x, y);
        image.unpack = unpack;
        image.pixels = undefined;
        return image;
    }
    constructor(imageData?: Uint8Array, width?: number, height?: number, x?: number, y?: number) {
        this.pixels = imageData ?? new Uint8Array(0);
        this.width = width ?? (imageData ? Math.sqrt(imageData.length) : 1);
        this.height = height ?? (imageData ? imageData.length / this.width : 1);
        this.x = x ?? 0;
        this.y = y ?? 0;
    }
    get imageData(): Uint8Array {
        if (!this.pixels) {
            this.pixels = this.unpack!();
            this.unpack = undefined;
        }
        return this.pixels;
    }
    /** Without unpacking it: nothing can be seen here. */
    get isEmpty(): boolean {
        return this.pixels ? !this.pixels.length : !(this.width * this.height);
    }
    clip(clipWidth: number, clipHeight: number): ShpImage {
        const newWidth = Math.min(this.width, clipWidth);
        const newHeight = Math.min(this.height, clipHeight);
        const { imageData } = this;
        const clippedImageData = new Uint8Array(newWidth * newHeight);
        for (let r = 0; r < newHeight; r++) {
            for (let c = 0; c < newWidth; c++) {
                const sourceIndex = r * this.width + c;
                const destIndex = r * newWidth + c;
                if (sourceIndex < imageData.length) {
                    clippedImageData[destIndex] = imageData[sourceIndex];
                }
                else {
                    clippedImageData[destIndex] = 0;
                }
            }
        }
        return new ShpImage(clippedImageData, newWidth, newHeight, this.x, this.y);
    }
}
