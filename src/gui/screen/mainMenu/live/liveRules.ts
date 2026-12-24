import { planWave, type LiveEvent, type LiveSide, type UnitRole, type Wave } from '@/tools/live/liveEvents';
type Deed = Pick<LiveEvent, 'kind'> & Partial<LiveEvent>;
/** What viewers can do, by the key of its words, and an event of that kind. Who comes because of it is asked from the same rule the battle follows. */
const deeds: readonly (readonly [key: string, event: Deed, most?: Deed])[] = [
    ['TS:LiveRuleEnter', { kind: 'room-enter' }],
    ['TS:LiveRuleLike', { kind: 'like', likeCount: 1 }, { kind: 'like', likeCount: 1000 }],
    ['TS:LiveRuleChat', { kind: 'danmaku', message: '' }],
    ['TS:LiveRuleTank', { kind: 'danmaku', message: 'tank' }],
    ['TS:LiveRuleStart', { kind: 'live-start' }],
    ['TS:LiveRuleBlue', { kind: 'danmaku', message: 'blue' }],
    ['TS:LiveRuleGift', { kind: 'gift', totalPrice: 1 }],
    ['TS:LiveRuleGoodGift', { kind: 'gift', totalPrice: 500 }],
    ['TS:LiveRuleBigGift', { kind: 'gift', totalPrice: 2000 }],
    ['TS:LiveRuleGuard', { kind: 'guard' }],
    ['TS:LiveRuleSuper', { kind: 'super-chat' }],
    ['TS:LiveRuleEnd', { kind: 'live-end' }],
];
const NAMES: Record<UnitRole, string> = { soldier: 'TS:LiveSoldier', elite: 'TS:LiveElite', light: 'TS:LiveLight', heavy: 'TS:LiveHeavy' };
export interface LiveRule {
    key: string;
    side: LiveSide;
    /** Text key of a kind of unit and how many of it: `2`, `1-5`. */
    units: readonly { key: string; count: string }[];
    isVeteran: boolean;
}
const plan = (event: Deed): Wave => planWave({ id: '', cmd: '', timestamp: 0, ...event })!;
export function listLiveRules(): LiveRule[] {
    return deeds.map(([key, event, most]) => {
        const { side, units, isVeteran } = plan(event), limit = most && plan(most).units;
        return {
            key, side, isVeteran: !!isVeteran,
            units: (Object.entries(units) as [UnitRole, number][]).map(([role, count]) => ({ key: NAMES[role], count: limit && limit[role] !== count ? `${count}-${limit[role]}` : String(count) })),
        };
    });
}
