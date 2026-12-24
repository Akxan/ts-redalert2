import * as THREE from "three";
import { UiObject } from "@/gui/UiObject";
import type { UiComponentProps } from "@/gui/jsx/UiComponent";
import { HtmlContainer } from "@/gui/HtmlContainer";
import { HudPart } from "@/gui/screen/game/component/hud/HudPart";
import { PlayerStatsCard, type StatsPlayer } from "@/gui/screen/game/component/hud/PlayerStatsCard";
type ReplayStatsOverlayProps = UiComponentProps & {
    x?: number;
    y?: number;
    zIndex?: number;
    width: number;
    players: StatsPlayer[];
    strings: {
        get: (key: string) => string;
    };
};
const UPDATE_INTERVAL = 400;
const MIN_CARD_WIDTH = 150;
const MAX_CARD_WIDTH = 210;
const MAX_COLUMNS = 4;
const SPACING = 6;
/** One card per player along the top edge, for observers and replays. */
export class ReplayStatsOverlay extends HudPart<ReplayStatsOverlayProps> {
    private readonly cards: PlayerStatsCard[] = [];
    private lastUpdate = 0;
    private nextCard = 0;
    private columns = 1;
    private cardWidth = MIN_CARD_WIDTH;
    createUiObject() {
        const { x = 0, y = 0 } = this.props;
        const obj = new UiObject(new THREE.Object3D(), new HtmlContainer());
        obj.setPosition(x, y);
        return obj;
    }
    defineChildren() {
        return [];
    }
    protected animate(now: number): void {
        if (!this.cards.length) {
            this.createCards();
            return;
        }
        // The cards take turns, so that reading the players never adds up to one long frame.
        if (now - this.lastUpdate < UPDATE_INTERVAL / this.cards.length) {
            return;
        }
        this.lastUpdate = now;
        this.cards[this.nextCard].update();
        this.nextCard = (this.nextCard + 1) % this.cards.length;
        this.arrange();
    }
    private createCards(): void {
        const { width, players, strings, zIndex = 0 } = this.props;
        const fitting = Math.max(1, Math.floor((width + SPACING) / (MIN_CARD_WIDTH + SPACING)));
        this.columns = Math.min(MAX_COLUMNS, fitting, Math.max(1, players.length));
        this.cardWidth = Math.min(MAX_CARD_WIDTH, Math.floor((width + SPACING) / this.columns) - SPACING);
        for (const player of players) {
            const card = new PlayerStatsCard(player, strings, this.cardWidth);
            card.object.setZIndex(zIndex);
            card.update();
            this.cards.push(card);
            this.getUiObject().add(card.object);
        }
        this.arrange();
    }
    private arrange(): void {
        let column = 0;
        let rowY = 0;
        let rowHeight = 0;
        for (const card of this.cards) {
            if (card.object.isVisible() !== card.isShown) {
                card.object.setVisible(card.isShown);
            }
            if (!card.isShown) {
                continue;
            }
            const x = column * (this.cardWidth + SPACING);
            const position = card.object.getPosition();
            if (position.x !== x || position.y !== rowY) {
                card.object.setPosition(x, rowY);
            }
            rowHeight = Math.max(rowHeight, card.height);
            if (++column === this.columns) {
                column = 0;
                rowY += rowHeight + SPACING;
                rowHeight = 0;
            }
        }
    }
    onDispose() {
        this.cards.forEach((card) => card.dispose());
    }
}
