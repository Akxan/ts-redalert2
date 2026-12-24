import * as THREE from "three";
import { jsx } from "@/gui/jsx/jsx";
import { UiObject } from "@/gui/UiObject";
import type { UiComponentProps } from "@/gui/jsx/UiComponent";
import type { Rect } from "@/gui/screen/game/alarm/alarmPlaces";
import { HudPart } from "@/gui/screen/game/component/hud/HudPart";
import { HtmlContainer } from "@/gui/HtmlContainer";
import { HtmlView } from "@/gui/jsx/HtmlView";
import { HudChat } from "./HudChat";
import { MessageRow } from "./MessageRow";
import { isUiMotionOn } from "@/engine/gfx/pixel/UiMotion";
import { ChatRecipientType } from "@/network/chat/ChatMessage";
import { RECIPIENT_ALL } from "@/network/gservConfig";
import type { Message } from "@/gui/screen/game/component/hud/viewmodel/MessageList";
type MessagesProps = UiComponentProps & {
    x?: number;
    y?: number;
    width: number;
    zIndex?: number;
    strings: any;
    messages: {
        getAll: () => Message[];
        prune: () => void;
        isComposing: boolean;
    };
    chatHistory: any;
    localPlayer?: any;
    onMessageSubmit: (e: any) => void;
    onMessageCancel: () => void;
    onMessageTick?: () => void;
};
const UPDATE_INTERVAL = 1000 / 30;
const MAX_ROW_WIDTH = 640;
const ROW_SPACING = 2;
const INPUT_HEIGHT = 30;
export class Messages extends HudPart<MessagesProps> {
    private readonly rows: MessageRow[] = [];
    private readonly hint: Message = { text: this.props.strings.get("TS:ChatCycleHint", "Tab"), color: "#8f9ea3", time: 0, animate: false };
    private inputContainer: any;
    private inputComponent: any;
    private lastUpdate?: number;
    private composing = false;
    private justCreated = true;
    createUiObject(): UiObject {
        const obj = new UiObject(new THREE.Object3D(), new HtmlContainer());
        obj.setPosition(this.props.x || 0, this.props.y || 0);
        return obj;
    }
    defineChildren() {
        const { strings, chatHistory, localPlayer, onMessageSubmit, onMessageCancel } = this.props;
        return jsx("container", { hidden: true, ref: (e: any) => (this.inputContainer = e) }, jsx(HtmlView, {
            component: HudChat,
            props: {
                strings,
                chatHistory,
                localPlayer,
                isComposing: false,
                onSubmit: onMessageSubmit,
                onCancel: onMessageCancel,
            },
            innerRef: (e: any) => (this.inputComponent = e),
        }));
    }
    protected animate(now: number): void {
        if (this.lastUpdate !== undefined && now - this.lastUpdate < UPDATE_INTERVAL) {
            return;
        }
        this.lastUpdate = now;
        const { messages } = this.props;
        messages.prune();
        if (messages.isComposing !== this.composing) {
            this.setComposing(messages.isComposing);
        }
        const motion = isUiMotionOn() && !this.justCreated;
        this.justCreated = false;
        this.addRows(messages.getAll(), motion);
        this.updateRows(now, messages.getAll(), motion);
    }
    /** On the screen. */
    getBounds(): Rect | undefined {
        const { x, y } = this.getUiObject().getPosition(), { rows } = this;
        const height = rows.reduce((sum, row) => sum + row.height + ROW_SPACING, this.composing ? INPUT_HEIGHT : 0);
        return height ? { x, y, width: Math.max(...rows.map((row) => row.width), 0), height } : undefined;
    }
    private setComposing(composing: boolean): void {
        this.composing = composing;
        this.inputContainer.setVisible(composing);
        this.inputComponent.applyOptions((options: any) => (options.isComposing = composing));
    }
    private isHintVisible(): boolean {
        const target = this.composing ? this.props.chatHistory?.lastComposeTarget.value : undefined;
        return !!target && !(target.type === ChatRecipientType.Channel && target.name === RECIPIENT_ALL);
    }
    private addRows(messages: readonly Message[], motion: boolean): void {
        if (this.isHintVisible() && this.rows[0]?.message !== this.hint) {
            this.addRow(this.hint, 0, motion);
        }
        for (const message of messages) {
            if (!this.rows.some((row) => row.message === message)) {
                this.addRow(message, this.rows.length, motion);
            }
        }
    }
    private addRow(message: Message, index: number, motion: boolean): void {
        const row = new MessageRow(message, Math.min(MAX_ROW_WIDTH, this.props.width), motion);
        row.object.setZIndex(this.props.zIndex ?? 0);
        this.rows.splice(index, 0, row);
        this.getUiObject().add(row.object);
    }
    private updateRows(now: number, messages: readonly Message[], motion: boolean): void {
        const wallTime = Date.now();
        const showHint = this.isHintVisible();
        let y = this.composing ? INPUT_HEIGHT : 0;
        let typing = false;
        for (let i = 0; i < this.rows.length; i++) {
            const row = this.rows[i];
            const closing = row.message === this.hint ? !showHint : !messages.includes(row.message);
            if (closing && (!motion || row.isClosed)) {
                this.rows.splice(i--, 1);
                this.getUiObject().remove(row.object);
                row.object.destroy();
                row.dispose();
                continue;
            }
            if (!motion) {
                row.settle(y);
            }
            row.update(now, wallTime, y, closing);
            typing ||= row.isTyping;
            y += row.height + ROW_SPACING;
        }
        if (typing) {
            this.props.onMessageTick?.();
        }
    }
    onDispose() {
        this.rows.forEach((row) => row.dispose());
    }
}
export default Messages;
