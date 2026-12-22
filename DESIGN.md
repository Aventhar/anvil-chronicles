# Anvil-Chronicles design

Calendars for invented worlds, timelines of the events in a vault's notes, and (later)
day-to-day time for the stories told in those worlds. Part of the Anvil suite: it
follows anvil-kit's SUITE.md and looks and behaves like Layouts, Tools and Landmarks.

## Goals

1. **Calendars.** Any number of months of any length, weeks of any length, leap rules,
   festival days that stand outside the week, eras, moons, and hours in a day.
2. **Timelines.** Events are notes. A note's properties say when it happened, in its
   world's calendar; a timeline draws every event its source finds.
3. **Story time** (after 1.0). Journals, quest lists and the parts of a modern calendar
   app a campaign or a novel needs: a "today" that moves, day and week views, things
   due on a day.

The first release covers 1 and 2. Everything in 3 is built on the same calendar and
date code, so nothing in 1 and 2 may assume dates are only years and days.

## Calendars

### Where they live

One JSON file per calendar, `<Anvil folder>/Calendars/<name>.json`, beside the suite's
palette and units. A calendar travels with the vault, can be shared by copying one
file, and another Anvil plugin can read it: Landmarks could, say, show travel in days
of a world's calendar. The `Calendars` subfolder joins anvil-kit's `ANVIL_SUBFOLDERS`
when a second plugin reads calendars; until then it is Chronicles' own constant.

### What a calendar holds

```jsonc
{
  "chronicles": 1,                 // file format version
  "name": "Reckoning of the Reach",
  "months": [
    { "name": "Thawmoot", "short": "Thaw", "days": 30 },
    { "name": "Lanternfall", "days": 1, "festival": true }   // outside the week
  ],
  "weekdays": [{ "name": "Firstday", "short": "Fi" }],
  "firstWeekday": 0,               // weekday of the first day of year 1
  "leap": [{ "month": 4, "days": 1, "every": 4, "offset": 0, "skip": 100, "keep": 400 }],
  "eras": [
    { "name": "Before the Founding", "short": "BF", "before": true },
    { "name": "After the Founding", "short": "AF", "start": 1 }
  ],
  "moons": [{ "name": "Varn", "cycle": 29.5, "shift": 0, "color": "#c9c3b0" }],
  "hoursPerDay": 24,
  "minutesPerHour": 60,
  "format": "{d} {month} {y} {era}"
}
```

- **Leap rules.** A rule adds `days` to `month` in a year `y` when `(y - offset)` is a
  multiple of `every`, unless it is a multiple of `skip`, unless it is a multiple of
  `keep`. The Gregorian rule is `every: 4, skip: 100, keep: 400`.
- **Festival months** (`festival: true`) are days between months that belong to no
  week: the weekday doesn't move through them. A one-day festival reads as a date on
  its own: "Lanternfall 1042".
- **Eras.** Years are counted internally as plain integers, year 1 being the first day
  of the calendar. Each forward era begins at an internal year and counts up from 1.
  One era may be `before`: it counts down from 1 for the years before the first forward
  era (as BCE does). A year with no era written is read in the calendar's first
  forward era. A `quiet` era is left out when dates are written but read when given,
  as CE usually is: "July 20, 1969", but "March 15, 44 BCE".
- **Moons.** A phase is `((day - shift) mod cycle) / cycle`. Cycles needn't be whole.
- Files are read leniently: what can't be used is dropped and reported, the rest of the
  calendar still works (as with the palette).

### Days

Every date is a whole **day number**: day 0 is the first day of year 1; earlier days
are negative. All arithmetic (differences, weekdays, moons, timeline positions) is on
day numbers; years, months and eras are only for reading and writing. A year's first
day comes from counting leap years with floor division, so the year 1,000,000 is as
quick as the year 1.

A time of day, when given, is minutes after midnight, in the calendar's own hours.

## Dates in notes

A note says when it happened in properties:

| Property       | Meaning                                                  |
|----------------|----------------------------------------------------------|
| `anv-date`     | When it happened, or began.                              |
| `anv-end`      | When it ended, for something that lasted.                |
| `anv-calendar` | Which calendar, by name. Missing: the default calendar.  |
| `anv-repeat`   | How it repeats: see "Repeating dates".                   |
| `anv-color`    | The event's own color, over a block's event color.       |

Every property the suite adds to or reads from notes by default starts with `anv-`, so
it never meets a vault's own (a plain `date` is common for when a note was written).
Property names can be renamed in settings, as Tools lets for its properties. Settings
saved before the prefix (data version 1) still holding the old defaults are read as
the new ones.

Dates are written in the calendar's own words, and read leniently:

- `15 Thawmoot 1042 AF`, `Thawmoot 15, 1042`, `the 15th of Thawmoot, 1042 AF`
- `Thawmoot 1042` (a month), `1042 AF` (a year): a date knows how precise it is, and a
  timeline draws a month or a year as a span.
- `1042-3-15`, `-43-3-15`: numbers, year first, counted on from the first forward era
  without a gap, so year 0 is the year before its year 1: `-43-3-15` is March 15,
  44 BCE, as astronomers number years.
- A time after the date: `15 Thawmoot 1042 14:30`.

## Repeating dates

Birthdays, anniversaries and holidays share one rule, in words (`src/calendar/repeat.ts`).
A rule reads into a unit (year, month, week or day), an interval ("every 3"), a pick
(the event's own day; a day of a month; a day of every month; the nth weekday of a
month, of every month or of the year; the nth phase of a moon, the same) and an
optional `from` and `until`. A note gives its rule in `anv-repeat` and repeats from its
own date; a calendar's `holidays` list (name, when, days, color) has no date, so its
rule must pick a day, or give one with `from`.

- A phase falls on the day nearest its moment, `round(shift + cycle × (k + phase))`,
  which is the day a month view draws the moon at that phase (for cycles over 8 days).
- Weeks run on across festival days, which belong to none (`weekOf`), so "every other
  Restday" keeps its step through a festival.
- "Every month" counts only months that aren't festivals.
- A note's day a year lacks (a leap day) falls on its month's last; a holiday's is
  skipped that year.
- Expansion happens per view span (`occurrencesBetween`): day, month and year views
  show every time; timelines show each note once, at its own date, as history. One
  call returns at most 2,000 days.


## Blocks

A block is a code block, `anvil-chronicles`, whose lines say its view, its calendar,
which notes (folder and tag) and its style (`src/views/spec.ts`). A timeline is drawn
one of two ways, `timeline: list` or `timeline: scale` (before 0.6 this was
`style:`, still read for `list` and `scale`; `style:` now names a saved style):

- **list** (default): events down the page in order, a bar for what lasted.
- **scale**: across the page, to scale, under an axis whose marks suit the zoom: years
  in round steps counted the right way in each era (500 BCE, 400 BCE … 1900, 2000),
  months, or days, festivals by name. Events go in the first row with room, their
  names included; a name near the right edge goes before its dot. Dragged to move,
  zoomed with buttons, Ctrl/Cmd + wheel, or a pinch, from all events ×100 down to
  three days. The zoom is the block's own and isn't saved. (src/views/scale.ts)

Blocks also show a **day**: weekday, moons, and the events it's part of. Day numbers
in a month or year open the day; a day's or month's title opens the level above.

### Code

`src/views/render.ts` holds `ChronicleBlock`: its state (the view, the day, the zoom,
what shows, none of it saved), its style layers and frame, and which view to draw.
Each view is a module of its own, given a `DrawContext` (parts.ts: the calendar, the
spec, how to move the block, links and the header): `calendar-views.ts` (day, week,
month, year), `timeline-list.ts`, `timeline-scale.ts` (with its zoom and drag), and
`block-toolbar.ts` (the view, today and what shows; the editor's pencil and the
own-tab button). The sidebar's small calendar, a block's own tab (`block-view.ts`) and
the block editor's preview use the same class. A note's `anv-color` is set on what
draws its event (`paintEvent`) as `--ac-event` and `--ac-dot-color`.

### The block editor

`src/editor/block-editor.ts`, opened by the pencil: a list (Block, Style, the events
the block shows), the pane of the one picked, and the block drawn with the editor's
draft. Decisions:

- **Hosted as Landmarks' scene editor** (`editor-hosts.ts`, setting `editorMode`): a
  dialog as large as it, guarded by the kit's `guardUnsaved`; or a tab
  (`anvil-chronicles-editor`), or a tab in a window of its own (the kit's
  `openFloatingOverFullScreen`, moved there from Layouts and Landmarks when this
  became its third user; on mobile, a tab). A tab's state is the note and the block's
  place among its blocks, so it writes the block by that place, finds an open tab
  rather than opening a second, and survives a restart (without its unsaved changes).
  A tab can't refuse to close: closed with changes, it hands the plugin a snapshot,
  and the question comes after; Save runs an editor that's never built on it, Keep
  editing opens a tab restored from it.

- **One window for the block and its events.** The pencil replaced the toolbar's
  separate style and settings windows; their fields are shared panes
  (`block-settings-pane.ts`, `style-pane.ts`), the second also used by the style
  window for the vault's style and saved styles.
- **A draft until Save.** Event changes are `EventDraft`s (`editor/draft.ts`, plain
  code): a note's date properties as text, read with `readEvent` as the note will be,
  laid over the index's events for the preview (`applyDrafts`). The preview's host is
  the plugin's, with an `EventSource` giving those events.
- **Edit hooks, not a second renderer.** `DrawContext.edit` makes links select rather
  than open; a month's and week's event names drag to other days, a scaled timeline's
  dots and bars drag (moved by whole days on release) and its bars' ends stretch;
  double-clicks add events. Repeating events, holidays and those of no note don't drag.
  All of it is pointer events, with `touch-action: none` on what drags, so a finger
  drags as a mouse does (HTML drag and drop doesn't work on touch screens). A day's
  event is dragged as a copy above the block (`.ac-drag-ghost`), since days clip what's
  in them; the day under the pointer is found with `elementFromPoint` and its
  `data-day`.
- **The timeline to scale's layout** is worked out in `scale.ts` (`crossLayout`, plain
  code): rows (or, when time runs down, columns as wide as their widest name) stack
  away from the strip of dates on one side of it, or take turns either side in the
  middle; the strip's line sits on the events' side, or both. Everything in the frame
  is placed absolutely from it. Down, the frame has a set height, drags vertically, and
  scrolls sideways when the columns need more room, first showing the strip.
  Every event is given its row or column, not only those in sight, so the timeline
  keeps its size as it's moved along and changes only as it's zoomed; a down strip's
  width only grows, and a spacer keeps its scroll width with no event in sight.
- **Moon detail** (`moonsWithDetail` in `parts.ts`): a moon pointed at is drawn again,
  magnified, in a popup above the block, since days clip what's in them. Each moon's
  own icon size is the calendar's (`Moon.size`).
- **Keyboard moves**: in the preview, the arrow keys move the focused event (left and
  right a day, up and down a week of the block's calendar), and with Shift its end.
  Focus goes back to the event after it's drawn again, and the view follows it.
- **Moving keeps precision**: a month or a year moves to the month or year the day
  lands in (`shiftDate`), in the event's own calendar, written as that calendar writes
  dates. An end can't go before its start.
- **New events** are made on Save in the block's first folder (else the note's), with
  its first tag and calendar, so the block shows them. Until then they have stand-in
  paths in that folder (`.anvil-new-event-N.md`), which keep the folder filter true.
- **Saving** writes the block's lines first (`writeSpecLines`, `writeLookLines`, only
  what changed, and only if the block is still as drawn: from the note through
  `getSectionInfo`, from its own tab by its place among the note's blocks), then each
  changed note's properties with `processFrontMatter`, under the name the note already
  uses for each, else the first in settings; empty takes it out. A new name renames
  the note through `fileManager.renameFile`. A changed event whose date can't be read
  stops the save, picked out to fix.
- **Undo** is whole snapshots of the draft, typing in one field within a second being
  one change; Cmd/Ctrl+Z outside text fields.

### Redrawing

The event index tells its listeners what changed: every note read again (a calendar
or the property names changed), or the events of the notes that changed, as they were
and as they are. A note read the same as before (its body typed in) changes nothing.
A block draws again only when a changed event is one it shows or might
(`src/views/redraw.ts`): in its folders and tags, in its calendar or another of its
world it shows, and, for a day, week, month or year, on the days it shows, unless it
repeats. The settings tab draws again only when it's open and what "Notes with dates"
says has changed.

### Own tab

`block-view.ts` shows a block in a tab (`anvil-chronicles-block`), as Landmarks shows a
scene: its state is the note and the block's place among the note's blocks
(`fences.ts`), so it survives a restart, follows a rename, and draws again only when
the block's own lines change. Its pencil opens the block editor, which writes the
block by that place.

### Windows

A block with a `show:` line is a window (`show.ts`, `show-block.ts`): it reads the
linked note, picks a block by title, heading or `^id` (the first without one), and
draws it with the window's other lines laid over its settings and style, so one
timeline can be shown in many notes and changed in one. It draws again when the
linked note changes, is renamed or is deleted. A window has no pencil, and a window
of a window isn't drawn, so there's no loop. In a tab, a window draws what it shows. Reading the
link and rewriting it when its note is renamed (`keepShowLinks`) are the kit's
(`show-links.ts`), shared with the suite's other windows.

## Worlds

Calendars of one world (`world`, matched without capitals) count the same days. Each
holds `worldOffset`, its day 0 in the world's count, so a day converts by the two
offsets alone (`src/calendar/world.ts`) and lining one calendar up with any other of
its world is enough. The calendar window sets the offset from one shared day.

A block's events are its calendar's, and with `other-calendars` on (the default) the
other world calendars', converted (`worldEvents`): days shift; a month or year there
becomes its days here; a time stays only when both count hours alike. A converted
event keeps its calendar and its own dates (`source`), shown beside it, and a
repeating one is expanded in its own calendar, then shifted. Moons stay per calendar.

## Views

Day, week, month and year show a span of days; timelines show every event.

- **Week** (`weekSpan` in layout.ts): weeks run on across festival days, which belong
  to none (`weekOf`). A week page is the days of one week, festival days inside it,
  and festival days after its last day (those between two weeks go with the earlier).
  So pages tile the year with no gaps. A calendar without weeks pages by seven days.

## Styles

A block's style is a set of keys (`src/views/look.ts`), each written as a line in the
block and set for the vault in settings. It's laid in layers: the vault's style, then
the saved style the block names with `style:`, then its own lines; what none sets falls
back to the theme in styles.css. Each key becomes CSS variables on the block:
its own `--ac-*`, or one of the kit's tokens that every rule already reads
(`--anvil-muted`, `--anvil-panel`, `--anvil-radius-s/m`, the `--anvil-text-*` sizes
from `text-size`), so styling needs no rule written twice. Row height is read in
code, for the scaled timeline's layout. Values are checked: sizes in range, colors and
fonts with nothing that could leave the declaration.

A block's own style is changed in the block editor's Style pane (`style-pane.ts`, its
fields in `look-fields.ts`, after Landmarks' look fields, with the kit's swatch,
picture and reset buttons); Settings → Blocks → Block style opens the style window
(`look-modal.ts`) with the same pane on the vault's style, every block previewing it. Fields that change nothing as things stand (the
grid's without a grid, a picture's without a picture: `lookFieldApplies`) are
hidden. Each field says what it follows when unset, naming the layer it comes from. The block previews each change; Save rewrites the block's lines through
`getSectionInfo`, only if the block is still where and as it was drawn, keeping its
other lines, with the kit's `processNote`, so typing not yet saved in an open note is
kept. The sidebar's small calendar takes the vault's colors only.

**Saved styles** (`src/saved-styles.ts`) are `{ name, look }` in settings' `styles`,
named by blocks, so a name never changes once made (Duplicate makes another name);
`list` and `scale` are refused, as old `style:` lines mean the timeline's drawing by
them. The block editor's Style picks one and saves what it shows as a new one; settings
list them with Edit (the style window, blocks that follow it previewing), Duplicate,
Export and Delete, and export and import them all through the kit exchange
(`anvil-chronicles/saved-styles`, "(imported)" names on a clash, the same skipped).
Deleting one leaves blocks naming it to say so and follow the vault's style.

**Kinds of key.** Most keys are one CSS variable. Some set several (`heading-case`,
`dot-shape`, `shadow`, and fills that want room inside, such as `card-background`,
which also set a padding variable); `moons`, `timeline-layout` and `date-place` are
classes on the block (`lookClasses`, `ac-<key>-<value>`), as is `has-cell-gap` for
spaced days, whose borders change model; `events-per-day` is a count the month view
reads. The alternating timeline is CSS alone: odd events to the left of a centered
line, even to the right.

**Frame**: a border (color, thickness, line; any one set draws it, the rest from the
theme, as Landmarks' Box), corners, padding, and a frame picture drawn with the kit's
`pictureFrameCss`, set on the block as border-image: as wide as the border's thickness
when set, else the kit's 24 pixels in an invisible border.

**Printing**: `.print` rules hide the toolbar, the header's arrows and Today, and the
scaled timeline's hint, and draw nothing with a shadow (Landmarks' rule: a PDF prints
it as a gray box): today's ring is an outline, a border a real border.

## The Anvil sidebar

A **Chronicles** section (order 25: after scene and layout, before Tools' note
section), shown while there's a calendar. For the note in front: its date in words and
how long it lasted, or why its date can't be read, or a button to date it today; a
small Day / Month / Year calendar of its calendar (the same block class, compact) with
the note's days picked out, the view chosen kept as notes change; and "Around then",
the two events before and after it in that calendar.

## Presets

- **Gregorian**: the real-world calendar, with BCE and a quiet CE, its leap rule, and
  the Moon's real phases. For real dates and history; the test vault uses real
  historical events while Chronicles is being built.
- **Reckoning of the Reach**: an invented calendar showing what a calendar can hold.

## Samples

examples/Anvil-Chronicles Examples: seventeen event notes of an invented history of the
Reach (the world of Anvil-Landmarks' Ashen Reach sample: Port Halloway, Lantern Rock)
and a guide note with every kind of block. Text only and small, so they're built into
main.js (scripts/example-files.mjs, esbuild `define`) rather than downloaded as
Landmarks' pictures are: installing works offline and needs no public repository.
Installed from Settings into `<Anvil>/Samples/Anvil-Chronicles Examples` or a folder
chosen (both it and the older `Samples/Chronicles` move with the Anvil folder); the
blocks' `folder:` lines are pointed at it; existing files are kept; the Reckoning of
the Reach is added when the vault has no calendar of that name. Tests check that every
sample date reads and every block is valid.

## For other Anvil plugins

Anvil-Chronicles publishes an API through the suite's registry (`src/api.ts`, typed by
anvil-kit's `contracts/chronicles.ts`, version 1): the vault's calendars by name, the
default one, a date read from text in a calendar (`parseDate`, giving its day number,
precision and the date in the calendar's own words), a day written in a calendar's
words (`formatDay`), today in a calendar, and a callback when calendars or the default
change. Days are counted from a calendar's first day, so another plugin can compare
them and add days to them (travel times in Anvil-Landmarks, dates in Anvil-Layouts'
fill-in form) without knowing how the calendar is built.

## Not yet

- Story time (goal 3): journals, quests, a moving "today".
