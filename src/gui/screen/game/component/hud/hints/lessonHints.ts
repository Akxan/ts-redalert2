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
const icon: HintPart = (painter, x) => painter.paintRepeat(x);
const map: HintPart = (painter, x) => painter.paintMap(x);
const twice: HintPart = (painter, x) => painter.write("× 2", x);
const plus: HintPart = (painter, x) => painter.write("+", x);
const or: HintPart = (painter, x) => painter.write("/", x);
const upTo: HintPart = (painter, x) => painter.write("–", x);
/** One after the other. */
const then: HintPart = (painter, x) => painter.write("→", x);
export function getLessonHints(): Record<Lesson, LessonHint> {
    return {
        [Lesson.Zoom]: { label: "TS:HintZoom", parts: [mouse(Gesture.Wheel)] },
        [Lesson.Turn]: { label: "TS:HintTurn", parts: [mouse(Gesture.Turn)] },
        [Lesson.Reset]: { label: "TS:HintReset", parts: [mouse(Gesture.Middle)] },
        [Lesson.Minimap]: { label: "TS:HintMinimap", parts: [map, mouse(Gesture.Drag)] },
        [Lesson.LastEvent]: { label: "TS:HintLastEvent", parts: [command(KeyCommandType.CenterOnRadarEvent)] },
        [Lesson.SameKind]: { label: "TS:HintSameKind", parts: [mouse(Gesture.Click), twice] },
        [Lesson.Roster]: { label: "TS:HintRoster", parts: [tile, mouse(Gesture.Click)] },
        [Lesson.Pause]: { label: "TS:HintPause", parts: [command(KeyCommandType.TogglePause)] },
        [Lesson.Speed]: { label: "TS:HintSpeed", parts: [command(KeyCommandType.SlowDown), or, command(KeyCommandType.SpeedUp)] },
        [Lesson.PlayerView]: { label: "TS:HintPlayerView", parts: [command(KeyCommandType.TeamSelect_1), upTo, command(KeyCommandType.TeamSelect_8)] },
        [Lesson.IdleMiner]: { label: "TS:HintIdleMiner", parts: [command(KeyCommandType.NextIdleMiner)] },
        [Lesson.Repeat]: { label: "TS:HintRepeat", parts: [key("Alt"), plus, icon, mouse(Gesture.Click)] },
        [Lesson.Queue]: { label: "TS:HintQueue", parts: [key("Shift"), plus, mouse(Gesture.Click)] },
        [Lesson.Breach]: { label: "TS:HintBreach", parts: [key("Ctrl"), plus, mouse(Gesture.Click)] },
        [Lesson.AttackMove]: { label: "TS:HintAttackMove", parts: [command(KeyCommandType.ToggleAlliance), then, mouse(Gesture.Click)] },
    };
}
/** @returns The right edge */
export function paintHint({ parts }: LessonHint, painter: HintPainter, x: number): number {
    return parts.reduce((left, paint) => paint(painter, left) + PART_GAP, x) - PART_GAP;
}
