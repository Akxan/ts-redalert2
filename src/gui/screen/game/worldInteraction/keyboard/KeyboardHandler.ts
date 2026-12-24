import { KeyCommandType } from './KeyCommandType';
import { TriggerMode, KeyCommand } from './KeyCommand';
export class KeyboardHandler {
    static anyModifierCommands = [KeyCommandType.PlanningMode];
    /** Orders that wait for a click. Shift is often down already, because it adds the click to the others. */
    static shiftCommands = [KeyCommandType.ToggleAlliance, KeyCommandType.ForceMove];
    private keyBinds: any;
    private devMode: boolean;
    private commands: Map<string, any>;
    /** Commands that wait until their key is released, by key code. By then other keys may be down, like Shift. */
    private readonly heldCommands = new Map<number, KeyCommand>();
    /** While the player types a message. */
    isPaused: boolean;
    constructor(keyBinds: any, devMode: boolean) {
        this.keyBinds = keyBinds;
        this.devMode = devMode;
        this.commands = new Map();
        this.isPaused = false;
    }
    registerCommand(commandType: string, command: any): void {
        if (this.commands.has(commandType))
            throw new Error("Duplicate command " + commandType);
        this.commands.set(commandType, command);
    }
    unregisterCommand(commandType: string): void {
        this.commands.delete(commandType);
    }
    executeCommand(commandType: string): void {
        const command = this.commands.get(commandType);
        if (command && !this.isPaused) {
            if (typeof command === "function") {
                command();
            }
            else if (command.triggerMode !== TriggerMode.KeyDownUp) {
                command.execute(command.triggerMode === TriggerMode.KeyUp);
            }
            else {
                command.execute(false);
                command.execute(true);
            }
        }
    }
    handleKeyDown(keyEvent: KeyboardEvent): void {
        if (keyEvent.key === "Backspace") {
            keyEvent.preventDefault();
            keyEvent.stopPropagation();
        }
        if (!(keyEvent.repeat ||
            (["F5", "F12"].includes(keyEvent.key) && this.devMode))) {
            let commandType = this.keyBinds.getCommandType(keyEvent);
            if (commandType === undefined) {
                commandType = this.getNoModCmdType(keyEvent.keyCode, keyEvent.shiftKey && !keyEvent.ctrlKey && !keyEvent.altKey && !keyEvent.metaKey);
            }
            if (commandType !== undefined) {
                keyEvent.preventDefault();
                keyEvent.stopPropagation();
                const command = this.commands.get(commandType);
                if (command && !this.isPaused) {
                    if (typeof command === "function") {
                        command();
                    }
                    else if (command.triggerMode !== TriggerMode.KeyUp) {
                        command.execute(false);
                        if (command.triggerMode === TriggerMode.KeyDownUp) {
                            this.heldCommands.set(keyEvent.keyCode, command);
                        }
                    }
                }
            }
        }
    }
    handleKeyUp(keyEvent: KeyboardEvent): void {
        if (keyEvent.key === "Alt") {
            keyEvent.preventDefault();
            keyEvent.stopPropagation();
        }
        else if (this.heldCommands.has(keyEvent.keyCode)) {
            this.release(keyEvent.keyCode);
        }
        else if (!this.isPaused) {
            let commandType = this.keyBinds.getCommandType(keyEvent);
            if (commandType === undefined) {
                commandType = this.getNoModCmdType(keyEvent.keyCode);
            }
            if (commandType !== undefined) {
                const command = this.commands.get(commandType);
                if (command && typeof command !== "function" && command.triggerMode === TriggerMode.KeyUp) {
                    command.execute(true);
                }
            }
        }
    }
    /** Nobody tells when a key is released while another window has the focus. */
    releaseAll(): void {
        [...this.heldCommands.keys()].forEach((keyCode) => this.release(keyCode));
    }
    private release(keyCode: number): void {
        const command = this.heldCommands.get(keyCode)!;
        this.heldCommands.delete(keyCode);
        command.execute(true);
    }
    getNoModCmdType(keyCode: number, isOnlyShift = false): string | undefined {
        const commandType = this.keyBinds.getCommandType({
            keyCode: keyCode,
            altKey: false,
            ctrlKey: false,
            shiftKey: false,
            metaKey: false,
        });
        if (commandType) {
            const command = this.commands.get(commandType);
            if (command &&
                (isOnlyShift && KeyboardHandler.shiftCommands.includes(commandType) ||
                    typeof command !== "function" && KeyboardHandler.anyModifierCommands.includes(commandType))) {
                return commandType;
            }
        }
    }
    pause(): void {
        this.isPaused = true;
    }
    unpause(): void {
        this.isPaused = false;
    }
    dispose(): void {
        this.heldCommands.clear();
        this.commands.clear();
    }
}
