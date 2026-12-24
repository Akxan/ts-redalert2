import { beforeEach, expect, test } from "bun:test";
import { ControlLessons, Lesson, type LessonPage } from "@/gui/screen/game/ControlLessons";
const camera: LessonPage = { title: "camera", lessons: [Lesson.Zoom, Lesson.Turn] }, units: LessonPage = { title: "units", lessons: [Lesson.Roster] };
let lessons: ControlLessons, stored: Map<string, string>;
const start = (): ControlLessons => {
    const next = new ControlLessons();
    next.remember({ getItem: (key) => stored.get(key), setItem: (key, value) => !!stored.set(key, value) });
    next.begin([camera, units]);
    return next;
};
beforeEach(() => {
    stored = new Map();
    lessons = start();
});
test("shows the first page with something new on it, and nothing by itself once all is known", () => {
    expect([lessons.isOpen, lessons.page]).toEqual([true, 0]);
    lessons.learn(Lesson.Zoom);
    lessons.learn(Lesson.Turn);
    expect(lessons.isPageFinished).toBe(true);
    lessons = start();
    expect([lessons.isOpen, lessons.page]).toEqual([true, 1]);
    lessons.learn(Lesson.Roster);
    lessons = start();
    expect([lessons.isOpen, lessons.page]).toEqual([false, 0]);
    expect(lessons.knows(Lesson.Zoom)).toBe(true);
});
test("goes on to the next page with something new, then folds up", () => {
    expect(lessons.goOn()).toBe(true);
    expect(lessons.page).toBe(1);
    expect(lessons.goOn()).toBe(false);
    lessons.close();
    expect(lessons.isOpen).toBe(false);
});
test("the player turns the pages in a circle, and then only the player folds the panel", () => {
    lessons.turnPage(-1);
    expect(lessons.page).toBe(1);
    lessons.turnPage(1);
    expect(lessons.page).toBe(0);
    lessons.close();
    expect(lessons.isOpen).toBe(true);
    lessons.toggle();
    expect(lessons.isOpen).toBe(false);
});
test("what does not work in this match cannot be learned, and a missing page is left", () => {
    lessons.turnPage(1);
    lessons.offer([camera]);
    expect(lessons.page).toBe(0);
    const { version } = lessons;
    lessons.learn(Lesson.Roster);
    expect([lessons.knows(Lesson.Roster), lessons.version]).toEqual([false, version]);
    lessons.end();
    expect(lessons.lessons).toEqual([]);
});
