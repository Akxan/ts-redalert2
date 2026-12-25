import { expect, test } from "bun:test";
import { SidebarCard } from "@/gui/screen/game/component/hud/SidebarCard";
const SLOTS = 8;
/** A card that notes what it would show, without canvas and scene. */
function setup() {
    const tabOf = (count: number) => ({ items: Array.from({ length: count }, (_, i) => i), needsUpdate: false });
    const [infantry, vehicles, defences] = [14, 16, 3].map(tabOf), sidebarModel = { activeTab: infantry };
    const card = Object.create(SidebarCard.prototype), object = { visible: true };
    Object.assign(card, {
        props: { sidebarModel, slots: SLOTS }, pagingOffset: 0, lastItemCount: 0, leftAt: new Map(), visible: true, justCreated: false,
        getUiObject: () => ({ get3DObject: () => object }), updateSlots: () => { },
    });
    const open = (tab: typeof infantry): number => {
        sidebarModel.activeTab = tab;
        card.animate(0);
        return card.getItemIndexAtSlot(0);
    };
    return { card, open, infantry, vehicles, defences };
}
test("a list opens at its top although the one before was scrolled", () => {
    const { card, open, infantry, vehicles, defences } = setup();
    open(infantry);
    card.scrollToOffset(6);
    expect(open(vehicles)).toBe(0);
    expect(open(defences)).toBe(0);
});
test("a list is where the player left it, unless it has become shorter", () => {
    const { card, open, infantry, vehicles } = setup();
    open(infantry);
    card.scrollToOffset(6);
    open(vehicles);
    expect(open(infantry)).toBe(6);
    open(vehicles);
    infantry.items.length = 9;
    expect(open(infantry)).toBe(0);
});
