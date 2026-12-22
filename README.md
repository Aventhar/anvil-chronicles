# Anvil-Chronicles

Anvil-Chronicles gives the worlds you build calendars of their own. Their months, weeks,
festivals, leap years, eras and moons can be whatever you like. Date your notes in those
calendars, and it shows them as months, years and timelines. It comes with the real-world
Gregorian calendar too, so real history works the same way.

> **Status: beta.** Install it with BRAT for now. Calendars and timelines come first;
> journals, quest lists and a moving "today" for stories come after.

## Contents

- [Installing](#installing)
- [Getting started](#getting-started)
- [Calendars](#calendars)
  - [Add a calendar](#add-a-calendar)
  - [Change a calendar](#change-a-calendar)
  - [Festivals, leap years, eras and moons](#festivals-leap-years-eras-and-moons)
  - [Holidays](#holidays)
  - [Calendars of one world](#calendars-of-one-world)
- [Dating notes](#dating-notes)
  - [How to write a date](#how-to-write-a-date)
  - [Birthdays, anniversaries and other repeating events](#birthdays-anniversaries-and-other-repeating-events)
  - [How to write a repeat](#how-to-write-a-repeat)
  - [Notes from Calendarium](#notes-from-calendarium)
- [Showing calendars and timelines](#showing-calendars-and-timelines)
  - [A day](#a-day)
  - [A week](#a-week)
  - [A month](#a-month)
  - [A year](#a-year)
  - [A timeline](#a-timeline)
  - [The toolbar](#the-toolbar)
  - [Choosing which notes](#choosing-which-notes)
  - [Every setting of a block](#every-setting-of-a-block)
- [Styling blocks](#styling-blocks)
- [Settings](#settings)
- [Commands](#commands)
- [What it changes in your vault](#what-it-changes-in-your-vault)
- [Using it with the other Anvil plugins](#using-it-with-the-other-anvil-plugins)

## Installing

Anvil-Chronicles is in beta and isn't in **Settings → Community plugins** yet. Install
it with [BRAT](https://github.com/TfTHacker/obsidian42-brat): add the beta plugin
`Aventhar/anvil-chronicles`. Or install it by hand: copy `main.js`, `manifest.json` and
`styles.css` from the [latest release](https://github.com/Aventhar/anvil-chronicles/releases)
into `.obsidian/plugins/anvil-chronicles/` in your vault, then turn it on.

Requires Obsidian 1.14.0 or later. Works on desktop, phones and tablets.

## Getting started

1. Open **Settings → Anvil-Chronicles**.
2. Under **Calendars**, choose **Gregorian** or **Reckoning of the Reach** and select
   **Add**. The Reckoning of the Reach is an invented calendar to start yours from.
3. Give a note a date, as a property:

   ```yaml
   ---
   anv-date: July 20, 1969
   ---
   ```

4. In another note, run **Anvil-Chronicles: Insert a month calendar** from the command
   palette, and change the block's date to `July 1969`. Your note is on the 20th.

## Samples

To see everything at once, open **Settings → Anvil-Chronicles → Samples** and select
**Install…**. You get a small invented history: seventeen event notes in the
Reckoning of the Reach, from the Last of the Old Kings to the Spring Muster, and a note
called **The Reach** that shows them as timelines, a year, months and a day. The
Reckoning of the Reach is added to your calendars if you don't have it.

They go in `Samples/Chronicles` in your Anvil folder unless you choose another folder.
A file already there by the same name is kept, not replaced. The samples come with
the plugin, so installing them needs no connection.

## Calendars

Each calendar is a file in your Anvil folder's `Calendars` folder. Calendars sync with
your vault, and you can share one by copying its file.

### Add a calendar

In **Settings → Anvil-Chronicles → Calendars**, choose what to start from and select
**Add**:

- **Gregorian**: the real-world calendar, with real dates, BCE and CE, leap years and
  the Moon's phases. Its today is your computer's date.
- **Reckoning of the Reach**: an invented calendar with 12 months of 30 days, a festival
  day between each season, a 6-day week, a leap festival every fourth year and two
  moons.
- **Blank**: 12 months of 30 days and a 7-day week, to build your own from.

### Change a calendar

Select **Edit** beside a calendar. At the top, a summary shows how long its year is, its
week, and today in it. It changes as you edit. Change what you need, then select
**Save**:

- **Name**: notes and blocks name their calendar by this.
- **How dates are written**: a pattern such as `{d} {month} {y} {era}`. You can use
  `{d}` (day), `{do}` (1st, 2nd), `{dd}` (two-digit day), `{month}`, `{mon}` (short
  name), `{m}` (month number), `{y}` (year), `{era}`, `{Era}` (the era's full name),
  `{weekday}` and `{wd}` (short weekday).
- **Today**: the date month and year views open on. Type `system` to use your
  computer's date.
- **Months** and **Week**: names, short names and lengths, in order. Use the arrows to
  reorder them.
- **Leap years**, **Eras**, **Moons** and **Time of day**: see below.

### Festivals, leap years, eras and moons

- **Festivals.** Turn on a month's festival switch to make it days that belong to no
  week, such as a midwinter feast. The weekday doesn't move through them. A month view
  shows them in a strip of their own, after the month before them.
- **Leap years.** A rule adds days to a month every few years. A year gets them when the
  year, less the **Offset**, divides by **Every**. It doesn't when it also divides by
  **Skip**, unless it also divides by **Keep**. The Gregorian rule is every 4, skip
  100, keep 400.
- **Eras.** Each era counts its years from 1. **Starts** is the year it begins, in the
  calendar's own count. One era can count down, for the years before the first, as BCE
  does. A quiet era is left out when dates are written but read when you write it, as
  CE usually is: "July 20, 1969", but "March 15, 44 BCE".
- **Moons.** A moon's **Cycle** is the days from one new moon to the next; it doesn't
  need to be a whole number. **Shift** moves its first new moon. Month views show each
  moon's phase every day.
- **Time of day.** Hours in a day and minutes in an hour, for dates with a time.

### Holidays

A calendar can keep holidays of its own: days with a name but no note, such as a
harvest feast or a founding day. Add them under **Holidays** when you change a
calendar. Each has a **Name**, a rule for **When** it falls, how many **Days** it lasts,
and a color. Under each one, the window shows when it falls next, or what's wrong with
its rule.

The rule is written as for a note's repeat (see [How to write a
repeat](#how-to-write-a-repeat)), but it must say which day, since a holiday has no date
of its own: `15 Seedwake`, `2nd Marketday of Thawmoot`, `last full moon of the year`,
`Turning every 7 years from 1036 AF`.

Day, month and year views show holidays in italics, in their color. A block with
`holidays: hide` leaves them out. Timelines don't show them.

### Calendars of one world

A world can have several calendars: the court's and the sailors', or an old reckoning
and a new one. They count the same days differently. Put them in one world, and
Anvil-Chronicles converts between them:

- A calendar's month, week, year and timeline views also show the events of the other
  calendars of its world, on the same days, with their own date beside them. A block
  with `other-calendars: hide` shows only its own calendar's.
- The Anvil sidebar gives a note's date in every calendar of its world.
- **Convert a date**, from the command palette, shows a date of one calendar in all the
  others of its world.

To set it up, change each calendar and, under **World**, give them the same world name.
The first needs nothing more. For each of the others, choose a calendar under **Lines up
with** and give one **Same day** in both: "1 Ebb 1 TC is 1 Thawmoot 600 AF". Any two
calendars of the world then convert, though you only lined each up with one.

A repeating event repeats by its own calendar's months and years, wherever it's shown.
A month or a year of one calendar becomes the days it covers in another. Moons are a
calendar's own: give the same moons to each calendar of a world, with their new moons
shifted to its count, and they'll agree.

## Dating notes

A note is an event when it has a date property. Three properties do it:

| Property       | What it says                                         |
|----------------|------------------------------------------------------|
| `anv-date`     | When it happened, or began.                          |
| `anv-end`      | When it ended, for something that lasted.            |
| `anv-calendar` | Which calendar. Without it, the default calendar.    |
| `anv-repeat`   | How it repeats: `every year`. See below.             |

```yaml
---
anv-calendar: Reckoning of the Reach
anv-date: 12 Emberwane 1039 AF
anv-end: 20 Emberwane 1039 AF
---
```

Every Anvil plugin starts its property names with `anv-`, so they never mix with
properties your notes already have, such as a plain `date`. You can change that
**Property prefix** in settings: a property named with the old prefix takes the new
one, and keeps the old name after it so notes that use it still work. You can also
rename each property, or give several names with commas between: the first a note
has is used.

### Birthdays, anniversaries and other repeating events

Give a note an `anv-repeat` property to make its event come round again:

```yaml
---
anv-date: November 3, 1990
anv-repeat: every year
---
```

Day, month and year views show it each time it falls, and for one that repeats in
years, how many it's been: "every year · 32nd". A timeline shows it once, on its own
date. An event that lasts, with an `anv-end`, lasts as long each time.

A note's date is where its repeats start: nothing shows before it.

### How to write a repeat

A rule says how often, which day, or both. Capitals don't matter.

| Rule                                   | Falls on                                          |
|----------------------------------------|---------------------------------------------------|
| `every year`, `yearly`                 | The note's own day each year.                     |
| `every other year`, `every 4 years`    | The same, every second or fourth year.            |
| `every month`, `every 3 months`        | The note's day of the month.                      |
| `every week`, `every other week`       | The note's weekday.                               |
| `every 10 days`, `daily`               | Counted in days from the note's date.             |
| `every Friday`, `every other Friday`   | That weekday.                                     |
| `2nd Thursday of November`             | Once a year. `first` … `fifth`, or `last`.        |
| `last Monday of every month`           | Once a month.                                     |
| `July 4`, `15 Seedwake`                | That day each year. Its month can be a festival: `Lanternfall`. |
| `the 15th of every month`              | That day each month.                              |
| `second full moon of March`            | A moon's phase: `new`, `first quarter`, `full` or `last quarter`. |
| `fifth new moon of the year`           | Counted through the year.                         |
| `first full Sella of Thawmoot`         | A calendar with several moons: name the moon. `moon` alone is the first. |

Add `from` or `until` with a date to start or stop it: `every year until 1990`,
`2nd Thursday of November every 2 years from 2020`.

A note's day that some years don't have, such as February 29, falls on the month's
last day in those years. A holiday on a day a year doesn't have is left out that year.
Months that are festivals don't count in "every month". A rule that can't be read is
listed with the other notes whose dates can't be used, in settings.

### How to write a date

Write dates as you would in that calendar. Order, commas, capitals and endings such as
"15th" don't matter:

- A day: `15 Seedwake 1042 AF`, `Seedwake 15, 1042`, `the 15th of Seedwake, 1042`. A
  short month name works too: `15 Seed 1042`.
- A month or a year: `Seedwake 1042`, `1042 AF`. Events known only to the month or the
  year show for all of it.
- A one-day festival needs no day: `Brightday 1042`.
- Numbers, year first: `1042-2-15`. Obsidian's own date property works this way:
  `1969-07-20`, `1969-07-20T20:17`.
- A time after the date: `15 Seedwake 1042 14:30`.
- A year without an era is in the calendar's first era. In numbers, year 0 is the year
  before year 1, so `-43-3-15` is March 15, 44 BCE.

A note whose date can't be read is listed in **Settings → Anvil-Chronicles → Events**,
with what's wrong.

### Notes from Calendarium

Calendarium keeps dates in `fc-date` and `fc-end`. In **Settings → Anvil-Chronicles →
Events**, set **Date** to `anv-date, fc-date` and **End** to `anv-end, fc-end`, and both kinds
of notes are read.

## Showing calendars and timelines

Calendars and timelines are code blocks in a note:

````markdown
```anvil-chronicles
view: month
calendar: Gregorian
date: July 1969
```
````

### A day

`view: day` shows one day: its weekday, each moon's phase, and every event that day is
part of. Use the arrows to step through days. Select the date to see its whole month.

### A week

`view: week` shows one week, its days side by side, each listing every event it's
part of. Festival days that fall in the week, or right after its last day, are shown
with it, in a column of their own. Use the arrows to step through weeks. Select the
dates at the top to see the whole month, or a day's number to see that day. A calendar
without weeks shows seven days at a time.

### A month

`view: month` shows a month as weeks, each day with its moons and events. Events that
last several days are marked with a bar. Use the arrows to step through months, and
**Today** to go back to today. Select a day's number to see that day, or the month's
name to see its whole year.

### A year

`view: year` shows every month of a year. Days with events are marked. Select a day to
see it, or a month's name to open that month.

### A timeline

`view: timeline` lists events in order, each with when it was and how long it lasted.
Add `style: scale` to draw it across the page instead, to scale: each event a dot, or a
bar as long as it lasted, under an axis of years, months or days.

- Drag it sideways to move through time.
- Zoom with the buttons above it, or hold **Ctrl** (or **⌘**) and scroll, or pinch. It
  zooms from thousands of years down to single days.
- **Show every event** zooms back out to fit them all; **Today** centers on today.
- Drag these buttons onto each other to put them in the order you like, or
  right-click one for **Move left**, **Move right** and **Reset toolbar order**. Every
  timeline follows the same order.

Add `from:` and `to:` to either style to show only part of history:

````markdown
```anvil-chronicles
view: timeline
calendar: Gregorian
from: 1900
to: 1999
title: The twentieth century
```
````

### The toolbar

Every block has a toolbar, above it unless you choose **Below the block** in
**Settings → Anvil-Chronicles → Blocks**. It stays clear of the button Obsidian puts in
a block's corner to edit it. Drag its buttons into the order you like: every block
follows it.

- **The view** (Month, Timeline and so on): show the block as a day, week, month, year,
  timeline or timeline to scale. This lasts until the note is opened again; to keep
  it, use the block's settings.
- **Today**: go to today, when its calendar has one.
- **Zoom out**, **Zoom in** and **Show every event**, on a timeline to scale.
- **What shows**: the calendar's holidays, and the events of the other calendars of
  its world.
- **Style**: the block's colors, font and sizes. See [Styling blocks](#styling-blocks).
- **Block settings**: its title, view, calendar, the date it opens on (or a
  timeline's first and last dates), its folders and tags, and what shows. **Save**
  writes them as the block's lines; its style lines and anything else stay.

### Choosing which notes

Without more, a block shows every event in its calendar. To show fewer:

- `folder: History` shows notes in that folder, and in the folders inside it.
- `tag: #war` shows notes with that tag, or a tag inside it such as `#war/naval`.

Use commas between several folders or tags. Select an event to open its note; hold
**Ctrl** (or **⌘**) to open it in a new tab. Hover over it for a preview.

### Every setting of a block

| Setting    | What it does                                                        |
|------------|---------------------------------------------------------------------|
| `view`     | `day`, `week`, `month`, `year` or `timeline`. Month without one.     |
| `style`    | For a timeline: `list` (the default) or `scale`.                     |
| `calendar` | A calendar's name. Without one, the default calendar.               |
| `date`     | The day, month or year to open on. Without one, today.              |
| `folder`   | Only notes in these folders.                                        |
| `tag`      | Only notes with these tags.                                         |
| `from`     | A timeline's first date.                                            |
| `to`       | A timeline's last date.                                             |
| `title`    | A heading above the block.                                          |
| `holidays` | `hide` leaves out the calendar's holidays. Shown without it.        |
| `other-calendars` | `hide` leaves out events of the other calendars of its world. |

A block can also set how it looks: see [Styling blocks](#styling-blocks).

## Styling blocks

Every calendar and timeline block can have colors, a font and sizes of its own.

- **One block:** select the paintbrush in its toolbar. The **Block
  style** window lists the settings that change the view the block shows now; turn on
  **Every view's settings** to set the others too. The block changes as you go.
  **Save** writes the style into the block as lines such as `event-color: #c8873a`.
  **Cancel** puts the block back. **Clear all** returns every setting to the vault's.
- **Every block:** set the vault's style in **Settings → Anvil-Chronicles**, under the
  **Style** cards. Each setting says which views it changes. A block's own lines win
  over it.

Anything left unset follows the vault's style, and then your theme. Colors can be any
CSS color, one of your saved colors, or a theme color that follows light and dark mode.
Sizes are in pixels. The small calendar in the Anvil sidebar takes the vault's colors,
but not its sizes or font.

**Text**, in every view:

| Line            | Setting          | What it styles                                                     |
|-----------------|------------------|--------------------------------------------------------------------|
| `font`          | Font             | All the text in the block.                                         |
| `text-size`     | Text size        | The text; titles and small text grow and shrink with it. Timelines to scale make their rows taller to fit. |
| `text-color`    | Text color       | Text that isn't a link, a date or a title.                         |
| `muted-color`   | Dates and labels | Dates beside events, weekday names, day numbers, moons, a timeline's years. |
| `heading-color` | Title color      | The block's title, and the month or year at its top.               |
| `event-color`   | Event links      | The names of events. Timeline dots take it too, unless `dot-color` is set. |
| `holiday-color` | Holiday names    | Holidays without a color of their own (day, week and month).       |

**Calendars**, the day, week, month and year views:

| Line                | Setting           | What it styles                                                 |
|---------------------|-------------------|----------------------------------------------------------------|
| `grid-color`        | Grid lines        | The lines between days, and between a day's events.            |
| `header-background` | Header background | Weekday names, festival days, and days from the month before or after. |
| `cell-background`   | Day background    | Each day of a month or a week.                                 |
| `cell-height`       | Day height        | The least height of a day in a month or a week.                |
| `today-color`       | Today             | The ring around today, and its day number.                     |
| `highlight-color`   | Days with events  | A year's days that have events, and a note's own days in the sidebar. |

**Timelines**, both styles unless it says otherwise:

| Line              | Setting               | What it styles                                             |
|-------------------|-----------------------|------------------------------------------------------------|
| `line-color`      | Line color            | The line down a timeline; on a timeline to scale, the line under the dates, the year marks and the frame. |
| `line-width`      | Line thickness        | That line, the year marks, and the rings of the dots.       |
| `dot-color`       | Dot color             | Each event's dot, and the bar of an event that lasted.      |
| `dot-size`        | Dot size              | Each event's dot; the timeline makes room for big dots.     |
| `span-color`      | Bar fill              | Inside the bar of an event that lasted (to scale only).     |
| `row-height`      | Row spacing           | Each row of events (to scale only). Unset, rows fit the text and dots. |
| `axis-background` | Date strip background | Behind the dates along the top (to scale only). Unset, it follows `header-background`. |
| `now-color`       | Today line            | The line for today (to scale only). Unset, it follows `today-color`. |

**Background**, in every view: a color, a picture and a grid, one over the other, behind the calendar or timeline itself. The block's title and toolbar stay outside them.

| Line              | Setting          | What it does                                              |
|-------------------|------------------|-----------------------------------------------------------|
| `background`      | Background color | Behind the calendar or timeline, and what a faded picture fades into. |
| `picture`         | Picture          | A picture from the vault, by its path or a `[[link]]`: a map, parchment, a painting. |
| `picture-fit`     | Picture fit      | `fill` (the default, cropping its edges), `fit` (whole) or `tile` (repeated). |
| `picture-fade`    | Picture fade     | 0 to 95: how far it fades, so text over it reads.          |
| `pattern`         | Background grid  | `squares`, `hexes` or `triangles`, as on an Anvil-Landmarks scene; `none` for none. |
| `pattern-style`   | Grid drawn as    | `lines`, or `dots` where the lines meet.                   |
| `pattern-hex`     | Hexes            | `flat` side up or `pointy` (point up).                     |
| `pattern-size`    | Grid cell size   | Pixels across a square, a hex from corner to corner, or a triangle's side. |
| `pattern-color`   | Grid color       | Its lines or dots.                                         |
| `pattern-width`   | Grid thickness   | Its lines, or the width of its dots.                       |
| `pattern-opacity` | Grid strength    | 5 to 100: how strongly it shows. 30 unless set.            |

Over a light picture in a dark theme, set a darker **Text color** too, or fade the picture.

**Frame**, in every view:

| Line           | Setting    | What it styles                                    |
|----------------|------------|---------------------------------------------------|
| `border-color` | Border     | A line around the whole block.                    |
| `padding`      | Padding    | Room between the block's edge and what's in it.   |
| `radius`       | Corners    | How round corners are: the block's, its days' and its bars'. |

```anvil-chronicles
view: week
event-color: #c8873a
cell-height: 120
border-color: #c8873a
radius: 8
```

## The Anvil sidebar

The **Chronicles** section of the Anvil sidebar follows the note you're in:

- Its date in its calendar, how long it lasted, and how it repeats; and the same days in
  every other calendar of its world.
- A small calendar of that day, month or year: switch with **Day**, **Month** and
  **Year**, and select a day or a month to open it. The note's own days are picked out.
- **Around then**: the events just before and after it, to open.

A note with no date shows today in the default calendar, with a button to give the
note today's date. Open the sidebar with **Show Anvil sidebar** from the command
palette, or the anvil icon in the ribbon.

## Settings

- **Calendars**: add, edit and delete calendars, and choose the **Default calendar** for
  notes and blocks that don't name one.
- **Style**: how every block looks, unless it sets its own. See [Styling blocks](#styling-blocks).
- **Events**: the property prefix, and the property names for a date, an end, a calendar and a repeat; how many events
  there are; and the notes whose dates can't be read.
- **Blocks**: where every block's toolbar sits, above or below it.
- **Samples**: install the sample history.
- **Files**: the Anvil folder, shared with the other Anvil plugins.

## Commands

- **Convert a date** shows a date of one calendar in every other calendar of its world.
- **Insert a week calendar**, **Insert a month calendar**, **Insert a year calendar** and
  **Insert a timeline** put a block at the cursor.

## What it changes in your vault

Anvil-Chronicles writes calendar files in your Anvil folder's `Calendars` folder, and
the samples where you choose when you install them. It
reads your notes' properties, and changes a note only when you ask it to: the
sidebar's button to give a note a date adds its date property. A block's lines change
when you save its style or its settings from its toolbar. It sends nothing
anywhere.

## Using it with the other Anvil plugins

- **Anvil-Tools** sets the Anvil folder that every Anvil plugin uses.
- **Colors** you save in any Anvil plugin's color picker are offered for moons and
  styles too. Fonts from Anvil-Tools' Import fonts tool come first in the font picker.
- **Anvil-Layouts**: put a Chronicles block inside a layout block's text, and it's drawn
  there like anywhere else.
