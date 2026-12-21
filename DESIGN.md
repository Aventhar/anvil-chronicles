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


A timeline is a code block, `anvil-chronicles`, whose source picks the notes by folder
and tag. Two styles:

- **list** (default): events down the page in order, a bar for what lasted.
- **scale**: across the page, to scale, under an axis whose marks suit the zoom: years
  in round steps counted the right way in each era (500 BCE, 400 BCE … 1900, 2000),
  months, or days, festivals by name. Events go in the first row with room, their
  names included; a name near the right edge goes before its dot. Dragged to move,
  zoomed with buttons, Ctrl/Cmd + wheel, or a pinch, from all events ×100 down to
  three days. The zoom is the block's own and isn't saved. (src/views/scale.ts)

Blocks also show a **day**: weekday, moons, and the events it's part of. Day numbers
in a month or year open the day; a day's or month's title opens the level above.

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

## Looks

A block's look is a set of keys (`src/views/look.ts`), each written as a line in the
block and set for the vault in settings; a block's own win, and what neither sets
falls back to the theme in styles.css. Each key becomes CSS variables on the block:
its own `--ac-*`, or one of the kit's tokens that every rule already reads
(`--anvil-muted`, `--anvil-panel`, `--anvil-radius-s/m`, the `--anvil-text-*` sizes
from `text-size`), so styling needs no rule written twice. Row height is read in
code, for the scaled timeline's layout. Values are checked: sizes in range, colors and
fonts with nothing that could leave the declaration.

The paintbrush on a block opens its style window (`look-modal.ts`, the fields shared
with Settings in `look-fields.ts`, after Landmarks' look fields). The block previews
each change; Save rewrites the block's lines through `getSectionInfo`, only if the
block is still where and as it was drawn, keeping its other lines. The sidebar's
small calendar takes the vault's colors only.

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
Installed from Settings into `<Anvil>/Samples/Chronicles` or a folder chosen; the
blocks' `folder:` lines are pointed at it; existing files are kept; the Reckoning of
the Reach is added when the vault has no calendar of that name. Tests check that every
sample date reads and every block is valid.

## Not yet

- Story time (goal 3): journals, quests, a moving "today".
