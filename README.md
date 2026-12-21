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
- [Dating notes](#dating-notes)
  - [How to write a date](#how-to-write-a-date)
  - [Notes from Calendarium](#notes-from-calendarium)
- [Showing calendars and timelines](#showing-calendars-and-timelines)
  - [A month](#a-month)
  - [A year](#a-year)
  - [A timeline](#a-timeline)
  - [Choosing which notes](#choosing-which-notes)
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

## Dating notes

A note is an event when it has a date property. Three properties do it:

| Property       | What it says                                         |
|----------------|------------------------------------------------------|
| `anv-date`     | When it happened, or began.                          |
| `anv-end`      | When it ended, for something that lasted.            |
| `anv-calendar` | Which calendar. Without it, the default calendar.    |

```yaml
---
anv-calendar: Reckoning of the Reach
anv-date: 12 Emberwane 1039 AF
anv-end: 20 Emberwane 1039 AF
---
```

Every Anvil plugin starts its property names with `anv-`, so they never mix with
properties your notes already have, such as a plain `date`. You can rename them in
settings, or give several names with commas between: the first a note has is used.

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

### Choosing which notes

Without more, a block shows every event in its calendar. To show fewer:

- `folder: History` shows notes in that folder, and in the folders inside it.
- `tag: #war` shows notes with that tag, or a tag inside it such as `#war/naval`.

Use commas between several folders or tags. Select an event to open its note; hold
**Ctrl** (or **⌘**) to open it in a new tab. Hover over it for a preview.

### Every setting of a block

| Setting    | What it does                                                        |
|------------|---------------------------------------------------------------------|
| `view`     | `day`, `month`, `year` or `timeline`. Month without one.             |
| `style`    | For a timeline: `list` (the default) or `scale`.                     |
| `calendar` | A calendar's name. Without one, the default calendar.               |
| `date`     | The day, month or year to open on. Without one, today.              |
| `folder`   | Only notes in these folders.                                        |
| `tag`      | Only notes with these tags.                                         |
| `from`     | A timeline's first date.                                            |
| `to`       | A timeline's last date.                                             |
| `title`    | A heading above the block.                                          |

## The Anvil sidebar

The **Chronicles** section of the Anvil sidebar follows the note you're in:

- Its date in its calendar, and how long it lasted.
- A small calendar of that day, month or year: switch with **Day**, **Month** and
  **Year**, and select a day or a month to open it. The note's own days are picked out.
- **Around then**: the events just before and after it, to open.

A note with no date shows today in the default calendar, with a button to give the
note today's date. Open the sidebar with **Show Anvil sidebar** from the command
palette, or the anvil icon in the ribbon.

## Settings

- **Calendars**: add, edit and delete calendars, and choose the **Default calendar** for
  notes and blocks that don't name one.
- **Events**: the property names for a date, an end and a calendar; how many events
  there are; and the notes whose dates can't be read.
- **Samples**: install the sample history.
- **Files**: the Anvil folder, shared with the other Anvil plugins.

## Commands

- **Insert a month calendar**, **Insert a year calendar** and **Insert a timeline** put
  a block at the cursor.

## What it changes in your vault

Anvil-Chronicles writes calendar files in your Anvil folder's `Calendars` folder, and
the samples where you choose when you install them. It
reads your notes' properties, and changes a note only when you ask it to: the
sidebar's button to give a note a date adds its date property. It sends nothing
anywhere.

## Using it with the other Anvil plugins

- **Anvil-Tools** sets the Anvil folder that every Anvil plugin uses.
- **Colors** you save in any Anvil plugin's color picker are offered for moons too.
