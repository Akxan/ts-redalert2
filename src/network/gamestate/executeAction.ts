import type { ActionType } from '@/game/action/ActionType';

/**
 * Runs an order that came from outside. A broken one stops at the same place on every computer and in
 * every replay, so it is dropped instead of ending the match.
 */
export function executeAction(actionFactory: any, actionType: ActionType, payload: Uint8Array, player: any): any | undefined {
    try {
        const action = actionFactory.create(actionType);
        action.unserialize(payload);
        action.player = player;
        action.process();
        return action;
    }
    catch (error) {
        console.warn(`Order ${actionType} of ${player?.name} failed`, error);
        return undefined;
    }
}
