import { Vector3, type Camera } from 'three';
import { element } from '@/tools/models/elements';
import { setText } from '@/tools/ToolPanel';
import type { LiveSide } from './liveEvents';
export interface Tag {
    text: string;
    /** Place in the world on the ground, and how far above it the text floats. */
    position: { x: number; y: number; z: number };
    height: number;
    side: LiveSide;
    isBase?: boolean;
}
/** Colours of the theme. */
const THEMES: Record<LiveSide, string> = { red: 'soviet', blue: 'allied' };
/** Pixels beyond the edge of the map at which a text is certainly out of sight. */
const BEYOND = 120;
/** Pixels of a letter, and of what surrounds a text. */
const LETTER = { wide: 13, narrow: 7.5 }, FRAME = { width: 18, height: 6 }, LINE = 18;
interface Box {
    left: number;
    top: number;
    right: number;
    bottom: number;
}
/** Asking the browser for the size of every text would cost more than drawing them. */
function frame(text: string, x: number, y: number): Box {
    const lines = text.split('\n'), width = Math.max(...lines.map((line) => [...line].reduce((sum, letter) => sum + (letter > '\u2e7f' ? LETTER.wide : LETTER.narrow), FRAME.width)));
    return { left: x - width / 2, top: y - lines.length * LINE - FRAME.height, right: x + width / 2, bottom: y };
}
/** Texts that float over the map and go with what they belong to. */
export class LiveTags {
    readonly element = element('div', 'live-tags');
    private readonly nodes: HTMLElement[] = [];
    private readonly point = new Vector3();
    /** @param tags The important ones first. Those that would cover one of them are left out. */
    draw(tags: readonly Tag[], camera: Camera, { x: left, y: top, width, height: depth }: { x: number; y: number; width: number; height: number }): void {
        const taken: Box[] = [];
        let count = 0;
        for (const { text, position, height, side, isBase } of tags) {
            const { x, y } = this.point.set(position.x, position.y + height, position.z).project(camera), across = (x + 1) / 2 * width, down = (1 - y) / 2 * depth;
            if (across < -BEYOND || across > width + BEYOND || down < 0 || down > depth + BEYOND) {
                continue;
            }
            const box = frame(text, across, down);
            if (taken.some((other) => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top)) {
                continue;
            }
            taken.push(box);
            const node = this.nodes[count] ??= element('div'), className = isBase ? 'live-tag live-tag-base' : 'live-tag';
            count++;
            if (node.className !== className) {
                node.className = className;
            }
            if (node.dataset.uiSide !== THEMES[side]) {
                node.dataset.uiSide = THEMES[side];
            }
            setText(node, text);
            node.style.transform = `translate(${Math.round(2 * (left + across)) / 2}px, ${Math.round(2 * (top + down)) / 2}px) translate(-50%, -100%)`;
            if (!node.isConnected) {
                this.element.append(node);
            }
        }
        this.nodes.splice(count).forEach((node) => node.remove());
    }
}
