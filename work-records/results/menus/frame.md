# Frame of the new menus (group frame, workspace `lab/w/shell-frame`, branch `shell-frame`)

## For everybody who converts a page

`this.controller.setPage(page)` in `onEnter`, and again whenever something in it has changed (it is cheap: React only changes what is different). Nothing else is needed: no
`setSidebarButtons`, no `hideSidebarButtons` in `onLeave`, no `setSidebarTitle`. A page that was opened with `setPage` is never touched by the calls of the old frame.

```ts
this.controller.setPage({
    title: strings.get('GUI:Options'),
    work: createElement(Left, props), side: createElement(Right, props),   // or wide: both columns, or whole: the bare window (start page, main menu, result)
    primary: { label, disabled, why, onClick },                             // the amber button at the foot of the right column. Enter presses it when nothing has the focus
    view: mapViews.battlefield(place),                                      // a function if it hangs on the size of the window; the camera flies whenever it changes
    back: { label: strings.get('GUI:Back'), onClick: () => this.controller.leaveCurrentScreen() },  // arrow at the left AND Esc; without label only Esc
    tip, tipTitle, keys: [{ key: 'Enter', label }],                         // foot
});
```

| wanted | how |
| --- | --- |
| first focus | `data-autofocus` on the element, otherwise the amber button, otherwise the first button. Coming back from a deeper page the thing that led away gets it (by its words) |
| tip of a thing | `data-r-tooltip` (+ `data-r-title` for the amber word) on it: the foot shows it while the pointer or the focus is there. No tip at the pointer |
| short word in the foot | `controller.world` is the map, `mainMenu.say(text)` says something for 5 s |
| flags, ring, line, lit country on the map | `controller.world.flags(...)` … in an effect of the page. Every new page finds the map empty: never clean up when leaving |
| sounds | `data-part-sound="press"` … on what is pressed, `playPartSound('tick')` for the rest. The frame plays coming and going of pages itself, once per page |
| Esc | closes an open list, then a question, then goes one step back. Nothing to do in the page |
| arrows | go to the next thing in that direction. Whoever needs them itself (slider, list, text) calls `preventDefault()` |
| page that is only passed | not shown (`goToScreen` over several steps gives one change of page) |

Old pages (`setMainComponent`, `setSidebarButtons`) stand on a plate and are enlarged as a whole, their buttons are at the right, the button at the foot (`isBottom`) is the arrow at the left.
A bottom button that leads on instead of back gets `isPrimary: true`. Pages with nothing but buttons show them like the entries of the main menu.

