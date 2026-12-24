import { isAppleKeyboard } from "@/util/keyboard";
import { Lesson } from "@/gui/screen/game/ControlLessons";
import { KeyCommandType } from "@/gui/screen/game/worldInteraction/keyboard/KeyCommandType";
import { Gesture, type HintPainter } from "@/gui/screen/game/component/hud/hints/HintPainter";
/** Paints a part of a hint from its left to its right edge. */
type HintPart = (painter: HintPainter, x: number) => number;
export interface LessonHint {
    /** Name of the text. */
    readonly label: string;
    readonly parts: readonly HintPart[];
}
const PART_GAP = 4;
const key = (name: string): HintPart => (painter, x) => painter.paintCap(name, x);
/** The key that the player has set. */
const command = (type: KeyCommandType): HintPart => (painter, x) => painter.paintCap(painter.getKeyName(type) ?? "?", x);
const mouse = (gesture: Gesture): HintPart => (painter, x) => painter.paintMouse(gesture, x);
const tile: HintPart = (painter, x) => painter.paintTile(x);
const map: HintPart = (painter, x) => painter.paintMap(x);
const twice: HintPart = (painter, x) => painter.write("× 2", x);
const plus: HintPart = (painter, x) => painter.write("+", x);
const or: HintPart = (painter, x) => painter.write("/", x);
/** One after the other. */
const then: HintPart = (painter, x) => painter.write("→", x);
/** Any one of these keys. */
const oneOf = (names: readonly string[]): HintPart[] => names.flatMap((name, i) => i ? [or, key(name)] : [key(name)]);
export function getLessonHints(): Record<Lesson, LessonHint> {
    const isApple = isAppleKeyboard();
    return {
        [Lesson.Zoom]: { label: "TS:HintZoom", parts: [key("Tab"), plus, mouse(Gesture.Wheel)] },
        [Lesson.Turn]: { label: "TS:HintTurn", parts: [...oneOf(isApple ? ["fn", "⌘", "⌥"] : ["Alt"]), plus, mouse(Gesture.Move)] },
        [Lesson.Reset]: { label: "TS:HintReset", parts: oneOf(isApple ? ["⌫"] : ["Delete", "⌫"]) },
        [Lesson.Minimap]: { label: "TS:HintMinimap", parts: [map, mouse(Gesture.Drag)] },
        [Lesson.LastEvent]: { label: "TS:HintLastEvent", parts: [command(KeyCommandType.CenterOnRadarEvent)] },
        [Lesson.SameKind]: { label: "TS:HintSameKind", parts: [mouse(Gesture.Click), twice] },
        [Lesson.Roster]: { label: "TS:HintRoster", parts: [tile, mouse(Gesture.Click)] },
        [Lesson.Pause]: { label: "TS:HintPause", parts: [command(KeyCommandType.TogglePause)] },
        [Lesson.Speed]: { label: "TS:HintSpeed", parts: [command(KeyCommandType.SlowDown), or, command(KeyCommandType.SpeedUp)] },
        [Lesson.IdleMiner]: { label: "TS:HintIdleMiner", parts: [command(KeyCommandType.NextIdleMiner)] },
        [Lesson.Queue]: { label: "TS:HintQueue", parts: [key("Shift"), plus, mouse(Gesture.Click)] },
        [Lesson.AttackMove]: { label: "TS:HintAttackMove", parts: [command(KeyCommandType.ToggleAlliance), then, mouse(Gesture.Click)] },
    };
}
export function paintHint({ parts }: LessonHint, painter: HintPainter, x: number): void {
    parts.reduce((left, paint) => paint(painter, left) + PART_GAP, x);
}
