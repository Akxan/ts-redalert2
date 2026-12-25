import { PointerLock } from "../util/PointerLock";
import { clamp } from "../util/math";
import { CompositeDisposable } from "../util/disposable/CompositeDisposable";
import { PointerSprite } from "./PointerSprite";
import { ClickFeedback } from "./ClickFeedback";
import { PointerEvents } from "./PointerEvents";
import { PointerType } from "../engine/type/PointerType";
import { SimpleRunner } from "../engine/animation/SimpleRunner";
import { Animation } from "../engine/Animation";
import { AnimProps } from "../engine/AnimProps";
import { IniSection } from "../data/IniSection";
import { BoxedVar } from "../util/BoxedVar";
import { CanvasMetrics } from "./CanvasMetrics";
import { passOnEscape } from "./passOnEscape";
/** Milliseconds after a touch in which mouse events come from the finger. */
const TOUCH_ECHO = 1000;
interface Position {
    x: number;
    y: number;
}
export class Pointer {
    private pointerLock: PointerLock;
    private sprite: PointerSprite;
    private document: Document;
    private canvas: HTMLCanvasElement;
    private canvasMetrics: CanvasMetrics;
    private mouseAcceleration: BoxedVar<boolean>;
    private userLockMode: boolean = false;
    private userPointerVisible: boolean = true;
    private userPermissionGranted: boolean = false;
    /** The mouse rests on the battlefield itself, not on a page above it. Only known while the browser moves the pointer. */
    private isOverCanvas = false;
    private hasLeft = false;
    private lastTouch = -Infinity;
    private position: Position = { x: 0, y: 0 };
    private disposables: CompositeDisposable = new CompositeDisposable();
    private pointerType: PointerType = PointerType.Default;
    private pointerSubFrame: number = 0;
    public pointerEvents?: PointerEvents;
    static factory(shpFile: any, palette: any, canvasContainer: any, document: Document, canvasMetrics: CanvasMetrics, mouseAcceleration: BoxedVar<boolean>): Pointer {
        const sprite = PointerSprite.fromShpFile(shpFile, palette);
        sprite.setVisible(false);
        const canvas = canvasContainer.getCanvas();
        const pointerLock = new PointerLock(canvas, document);
        const pointer = new Pointer(pointerLock, sprite, document, canvas, canvasMetrics, mouseAcceleration);
        pointer.pointerEvents = new PointerEvents(canvasContainer, pointer.getPosition(), document, canvasMetrics);
        pointer.disposables.add(pointer.pointerEvents);
        return pointer;
    }
    constructor(pointerLock: PointerLock, sprite: PointerSprite, document: Document, canvas: HTMLCanvasElement, canvasMetrics: CanvasMetrics, mouseAcceleration: BoxedVar<boolean>) {
        this.pointerLock = pointerLock;
        this.sprite = sprite;
        this.document = document;
        this.canvas = canvas;
        this.canvasMetrics = canvasMetrics;
        this.mouseAcceleration = mouseAcceleration;
        this.onMouseMove = this.onMouseMove.bind(this);
    }
    private onMouseMove = (event: MouseEvent): void => {
        const position = this.position;
        if (this.pointerLock.isActive()) {
            position.x = position.x + event.movementX;
            position.y = position.y + event.movementY;
        }
        else {
            const pointerPosition = this.canvasMetrics.toCanvasPosition(event.pageX, event.pageY);
            position.x = pointerPosition.x;
            position.y = pointerPosition.y;
            this.hasLeft = false;
            // Browsers send mouse events after a touch as well.
            this.setOverCanvas(event.target === this.canvas && event.timeStamp - this.lastTouch > TOUCH_ECHO);
        }
        position.x = clamp(position.x, 0, this.canvasMetrics.width - 1);
        position.y = clamp(position.y, 0, this.canvasMetrics.height - 1);
        this.updateSpritePosition();
    };
    getPosition(): Position {
        return this.position;
    }
    /** The mouse has left the page. Where it was last is not where it is. */
    get isAway(): boolean {
        return this.hasLeft && !this.pointerLock.isActive();
    }
    init(): void {
        this.listenForFirstCanvasClick();
        this.pointerLock.onChange.subscribe((isActive: boolean) => {
            this.updateVisibility();
            if (!isActive) {
                this.canvas.addEventListener("click", this.requestLock, { once: true });
            }
            else if (!this.userLockMode && this.userPermissionGranted) {
                // A menu has opened while the browser was still thinking about it.
                this.unlock();
            }
        });
        this.disposables.add(() => this.canvas.removeEventListener("click", this.requestLock));
        this.document.addEventListener("mousemove", this.onMouseMove, true);
        this.disposables.add(() => this.document.removeEventListener("mousemove", this.onMouseMove, true));
        const handleMouseOut = (event: MouseEvent): void => {
            if (!event.relatedTarget) {
                this.hasLeft = true;
                this.setOverCanvas(false);
            }
        };
        const handleTouch = (event: TouchEvent): void => {
            this.lastTouch = event.timeStamp;
            this.setOverCanvas(false);
        };
        this.document.addEventListener("mouseout", handleMouseOut);
        this.document.addEventListener("touchstart", handleTouch, { capture: true, passive: true });
        this.document.addEventListener("touchend", handleTouch, { capture: true, passive: true });
        this.disposables.add(() => {
            this.document.removeEventListener("mouseout", handleMouseOut);
            this.document.removeEventListener("touchstart", handleTouch, true);
            this.document.removeEventListener("touchend", handleTouch, true);
            this.canvas.style.cursor = "";
        });
        this.disposables.add(passOnEscape(this.pointerLock, this.document));
        this.listenForClicks();
    }
    /** One and the same listener, however often the mouse has been lost: a click asks once. */
    private readonly requestLock = (): void => {
        if (this.userLockMode) {
            this.pointerLock
                .request({
                unadjustedMovement: !this.mouseAcceleration.value,
            })
                .catch((error) => {
                console.warn("Couldn't acquire pointer lock.", error);
                this.canvas.addEventListener("click", this.requestLock, { once: true });
            });
        }
    };
    private listenForClicks(): void {
        const feedback = new ClickFeedback({
            getPosition: () => this.position,
            getPointerType: () => this.pointerType,
            toCanvasPosition: (pageX, pageY) => this.canvasMetrics.toCanvasPosition(pageX, pageY),
            getParent: () => this.sprite.getHtmlContainer().getElement()?.parentElement,
        }, PointerSprite.HTML_ZINDEX - 1);
        this.sprite.setFrameListener(feedback);
        this.disposables.add(feedback.listen(this.document, this.canvas), () => {
            this.sprite.setFrameListener(undefined);
            feedback.dispose();
        });
    }
    private listenForFirstCanvasClick(): void {
        const handleClick = async (): Promise<void> => {
            if (!this.userPermissionGranted) {
                try {
                    await this.pointerLock.request();
                    if (!this.userLockMode) {
                        await this.pointerLock.exit();
                    }
                    this.userPermissionGranted = true;
                }
                catch (error) {
                    console.warn("Couldn't acquire initial pointer lock", error);
                    this.canvas.addEventListener("click", handleClick, { once: true });
                }
            }
        };
        this.canvas.addEventListener("click", handleClick, { once: true });
        this.disposables.add(() => this.canvas.removeEventListener("click", handleClick));
    }
    private setOverCanvas(isOverCanvas: boolean): void {
        if (this.isOverCanvas !== isOverCanvas) {
            this.isOverCanvas = isOverCanvas;
            this.updateVisibility();
        }
    }
    /**
     * In a match the pointer of the game tells what a click does. The browser often refuses to lock the mouse, for example
     * for a while after Esc. The pointer of the game then follows the free mouse, instead of leaving the player with an arrow.
     */
    private updateVisibility(): void {
        const isLocked = this.pointerLock.isActive();
        const isFollowing = !isLocked && this.userLockMode && this.isOverCanvas;
        this.sprite.setVisible(this.userPointerVisible && (isLocked || isFollowing));
        this.canvas.style.cursor = this.userPointerVisible && isFollowing ? "none" : "";
    }
    lock(): void {
        this.userLockMode = true;
        this.updateVisibility();
        if (this.userPermissionGranted) {
            this.pointerLock
                .request({
                unadjustedMovement: !this.mouseAcceleration.value,
            })
                .catch((error) => {
                console.warn("Couldn't reacquire pointer lock. Will attempt to require lock on next click", error);
                this.userPermissionGranted = false;
                this.listenForFirstCanvasClick();
            });
        }
    }
    unlock(): void {
        this.userLockMode = false;
        this.updateVisibility();
        this.pointerLock
            .exit()
            .catch((error) => console.error("Couldn't release pointer lock. This should never happen", error));
    }
    setVisible(visible: boolean): void {
        this.userPointerVisible = visible;
        this.updateVisibility();
    }
    getUserLockMode(): boolean {
        return this.userLockMode;
    }
    getSprite(): PointerSprite {
        return this.sprite;
    }
    setPointerType(type: PointerType, subFrame: number = 0): void {
        if (this.pointerType !== type || this.pointerSubFrame !== subFrame) {
            this.pointerType = type;
            this.pointerSubFrame = subFrame;
            this.sprite.setAnimationRunner(undefined);
            if ([
                PointerType.Scroll,
                PointerType.NoScroll,
                PointerType.Pan,
            ].includes(type)) {
                this.sprite.setFrame(type + subFrame);
            }
            else {
                const startFrame = type;
                const endFrame = (Object.keys(PointerType)
                    .map(Number)
                    .find((value) => !Number.isNaN(value) && type < value) ??
                    this.sprite.getFrameCount()) - 1;
                this.sprite.setFrame(startFrame);
                if (startFrame < endFrame) {
                    const runner = new SimpleRunner();
                    const animProps = new AnimProps(new IniSection("dummy"), this.sprite.getFrameCount());
                    animProps.loopCount = -1;
                    animProps.start = startFrame;
                    animProps.loopStart = startFrame;
                    animProps.loopEnd = endFrame;
                    const animation = new Animation(animProps, new BoxedVar(1.5));
                    runner.animation = animation;
                    this.sprite.setAnimationRunner(runner);
                }
            }
            this.updateSpritePosition();
        }
    }
    private updateSpritePosition(): void {
        const position = { ...this.position };
        const size = this.sprite.getSize();
        const halfWidth = Math.floor(size.width / 2);
        const halfHeight = Math.floor(size.height / 2);
        if (this.pointerType > PointerType.Mini) {
            position.x -= halfWidth;
            position.y -= halfHeight;
        }
        if ([
            PointerType.Scroll,
            PointerType.NoScroll,
            PointerType.Pan,
        ].includes(this.pointerType)) {
            position.x = clamp(position.x, 0, this.canvasMetrics.width - 1 - size.width);
            position.y = clamp(position.y, 0, this.canvasMetrics.height - 1 - size.height);
        }
        this.sprite.setPosition(position.x, position.y);
    }
    dispose(): void {
        this.disposables.dispose();
    }
}
