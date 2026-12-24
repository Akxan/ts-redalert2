import { PointerType } from '@/engine/type/PointerType';
import type { Invitation } from '@/engine/renderable/entity/pip/Invitation';
import { OrderType } from '@/game/order/OrderType';
const open = (text: string): Invitation => ({ isOpen: true, text });
const closed = (text: string): Invitation => ({ isOpen: false, text });
const invitations = {
    garrison: open('ts:offergarrison'),
    full: closed('ts:offerfull'),
    heal: open('ts:offerheal'),
    healthy: closed('ts:offerhealthy'),
    recycle: open('ts:offerrecycle'),
    infiltrate: open('ts:offerinfiltrate'),
    capture: open('ts:offercapture'),
    weaken: open('ts:offerweaken'),
    board: open('ts:offerboard'),
    noRoom: closed('ts:offernoroom'),
    dock: open('ts:offerdock'),
    repair: open('ts:offerrepair'),
    closed: closed('ts:offerclosed'),
};
function findEntrance(orderType: OrderType | undefined, target: any, isOpen: boolean): Invitation {
    switch (orderType) {
        case OrderType.EnterTransport:
            return isOpen ? invitations.board : invitations.noRoom;
        case OrderType.Capture:
            return isOpen ? invitations.capture : invitations.closed;
        case OrderType.Dock:
            return isOpen ? invitations.dock : invitations.closed;
        case OrderType.Occupy:
            if (target.rules?.cloning || target.rules?.grinding) {
                return isOpen ? invitations.recycle : invitations.closed;
            }
            if (target.hospitalTrait) {
                return isOpen ? invitations.heal : invitations.healthy;
            }
            if (target.garrisonTrait) {
                return isOpen ? invitations.garrison : invitations.full;
            }
            return isOpen ? invitations.infiltrate : invitations.closed;
        default:
            return isOpen ? invitations.dock : invitations.closed;
    }
}
/** Undefined where the units cannot go in at all. An answer is always the same object, so callers can compare. */
export function findInvitation(pointerType: PointerType, orderType: OrderType | undefined, target: any): Invitation | undefined {
    if (!target) {
        return undefined;
    }
    switch (pointerType) {
        case PointerType.Occupy:
            return findEntrance(orderType, target, true);
        case PointerType.NoOccupy:
            return findEntrance(orderType, target, false);
        case PointerType.EngineerDamage:
            return invitations.weaken;
        case PointerType.RepairMove:
            return invitations.repair;
        default:
            return undefined;
    }
}
