import { CommandBarButtonType } from "./CommandBarButtonType";
const { AttackMove, Deploy, Guard, Beacon, Stop, PlanningMode } = CommandBarButtonType;
/** What units can be told to do. */
const orders = new Set([Deploy, Guard, Beacon, Stop, PlanningMode]);
export class CommandBarButtonList {
    buttons: CommandBarButtonType[] = [];
    fromIni(iniSection: {
        getString: (key: string) => string | undefined;
    }): this {
        const buttonListStr = iniSection.getString("ButtonList") ?? "";
        const buttonNames = buttonListStr.split(",").map(s => s.trim()).filter(Boolean);
        const validButtonNames = new Set(Object.keys(CommandBarButtonType).filter(key => isNaN(Number(key))));
        const result: CommandBarButtonType[] = [];
        for (const name of buttonNames) {
            if (name === "x") {
                result.push(CommandBarButtonType.Separator);
            }
            else if (validButtonNames.has(name)) {
                const buttonType = CommandBarButtonType[name as keyof typeof CommandBarButtonType];
                if (typeof buttonType === "number") {
                    result.push(buttonType);
                }
            }
            else {
                console.warn(`Unknown command bar button type "${name}"`);
            }
        }
        this.buttons = result;
        this.addAttackMove();
        return this;
    }
    /** The files of the game leave it out, although it is the most important order. */
    private addAttackMove(): void {
        const { buttons } = this;
        if (!buttons.includes(AttackMove)) {
            const place = buttons.findIndex((type) => orders.has(type));
            buttons.splice(place < 0 ? buttons.length : place, 0, AttackMove);
        }
    }
}
