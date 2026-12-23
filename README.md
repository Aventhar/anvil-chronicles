# Anvil-Chronicles

Anvil-Chronicles gives the worlds you build calendars of their own. Their months, weeks,
festivals, leap years, eras and moons can be whatever you like. Date your notes in those
calendars, and it shows them as months, years and timelines. It comes with the real-world
Gregorian calendar too, so real history works the same way.

![A timeline of an invented realm's history in a gilded frame: event cards alternate either side of a double line on parchment, each with a colored diamond, its date and its name](docs/chronicle-of-the-reach.jpg)

<table>
<tr>
<td width="50%"><img src="docs/month-with-moons.jpg" alt="A month of an invented calendar as tiles, six days to a week, two moons' phases on every day and a moon's phase shown large"></td>
<td width="50%"><img src="docs/year-of-the-siege.jpg" alt="A whole year of an invented calendar in crimson, the days of a siege marked and its festival days named below their months"></td>
</tr>
<tr>
<td>A month with two moons. Point at a moon to see its phase.</td>
<td>A year, with the days that have events marked.</td>
</tr>
<tr>
<td><img src="docs/wars-of-the-reach.jpg" alt="A timeline of only the notes tagged as wars, on a dark red double line with square dots"></td>
<td><img src="docs/founding-day.jpg" alt="One day on parchment: both moons' phases and the two events that day is part of"></td>
</tr>
<tr>
<td>A timeline of only the notes with one tag.</td>
<td>A day, with its moons and events.</td>
</tr>
</table>

> **Coming later:** journals, quest lists and a moving "today", for the stories you
> set in your worlds.

## Contents

- [Installing](#installing)
- [Getting started](#getting-started)
- [Calendars](#calendars)
  - [Add a calendar](#add-a-calendar)
  - [Change a calendar](#change-a-calendar)
  - [Festivals, leap years, eras and moons](#festivals-leap-years-eras-and-moons)
  - [Holidays](#holidays)
  - [Calendars of one world](#calendars-of-one-world)
  - [Take calendars to another vault](#take-calendars-to-another-vault)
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
  - [The block editor](#the-block-editor)
  - [A block in its own tab](#a-block-in-its-own-tab)
  - [A block in another note](#a-block-in-another-note)
  - [Choosing which notes](#choosing-which-notes)
  - [Every setting of a block](#every-setting-of-a-block)
- [Styling blocks](#styling-blocks)
  - [Saved styles](#saved-styles)
  - [Every style setting](#every-style-setting)
- [Printing and PDF](#printing-and-pdf)
- [Settings](#settings)
- [Commands](#commands)
- [What it changes in your vault](#what-it-changes-in-your-vault)
- [Using it with the other Anvil plugins](#using-it-with-the-other-anvil-plugins)

## Installing

### From Community plugins

1. Open **Settings → Community plugins**. If asked, turn off Restricted mode.
2. Select **Browse** and search for **Anvil-Chronicles**.
3. Select **Install**, then **Enable**.

Updates arrive the same way as for any community plugin: **Settings → Community
plugins → Check for updates**.

### With BRAT

Use BRAT only if you want to try a version before it reaches the community list. BRAT
installs plugins straight from GitHub.

1. In **Settings → Community plugins → Browse**, search for **BRAT**, then install and
   enable it.
2. Open **Settings → BRAT** and select **Add beta plugin**.
3. Type `Aventhar/anvil-chronicles` and select **Add plugin**.
4. In **Settings → Community plugins**, make sure **Anvil-Chronicles** is turned on.

BRAT keeps the plugin up to date for you, pre-releases included.

### By hand

1. Open the [latest release](https://github.com/Aventhar/anvil-chronicles/releases/latest)
   on GitHub.
2. Download three files: `main.js`, `manifest.json` and `styles.css`.
3. In your vault, open the hidden `.obsidian` folder, then `plugins`. Make a folder
   called `anvil-chronicles` there and put the three files in it.
4. Restart Obsidian, or open **Settings → Community plugins** and select the reload
   button.
5. Turn on **Anvil-Chronicles** in the list.

### Requirements

- Obsidian 1.14.0 or later.
- Works on desktop (Windows, macOS, Linux) and on phones and tablets.

## Getting started

1. Open **Settings → Anvil-Chronicles**.
2. Under **Calendars**, choose **Gregorian** or **Reckoning of the Reach**, select
   **Add…**, then **Save** in the window that opens. The Reckoning of the Reach is an
   invented calendar to start yours from.
3. Give a note a date, as a property:

   ```yaml
   ---
   anv-date: July 20, 1969
   ---
   ```

4. In another note, run **Anvil-Chronicles: Insert month calendar** from the command
   palette, and change the block's date to `July 1969`. Your note is on the 20th.

## Samples

To see everything at once, open **Settings → Anvil-Chronicles → Samples** and select
**Install…**. You get a small invented history of the Reach: thirty-two event notes,
from the Last of the Old Kings to the Spring Tide, each colored by its kind, and notes
that show them in every view and style:

- **The Reach**: the whole chronicle, on parchment in a gilded frame.
- **Timelines of the Reach**: the wars, twelve centuries to scale, names shown when
  pointed at, and time running down the page.
- **Calendars of the Reach**: a year, a month of tiles with its moons, a week, a
  festival month and a day.
- **Two calendars, one world**: the sailors' calendar, with the Reckoning's events.
- **Birthdays, fairs and holidays**: events that repeat, and the calendar's holidays.
- **Siege of Hollow Keep**: an event note showing another note's block with `show:`.

The parchment and the frame are pictures in **Pictures**. The Reckoning of the Reach and
the Sailors' Count are added to your calendars if you don't have them.

They go in `Samples/Anvil-Chronicles Examples` in your Anvil folder unless you choose
another folder.
A file already there by the same name is kept, not replaced. The samples come with
the plugin, so installing them needs no connection.

## Calendars

Each calendar is a file in your Anvil folder's `Calendars` folder. Calendars sync with
your vault, and you can share one by copying its file, or [export it](#take-calendars-to-another-vault).

### Add a calendar

In **Settings → Anvil-Chronicles → Calendars**, choose what to start from and select
**Add…**. The **New calendar** window opens on a copy to change; the calendar is made
when you select **Save**, and **Cancel** leaves nothing behind. You can start from:

- **Gregorian**: the real-world calendar, with real dates, BCE and CE, leap years and
  the Moon's phases. Its today is your computer's date.
- **Reckoning of the Reach**: an invented calendar with 12 months of 30 days, a festival
  day between each season, a 6-day week, a leap festival every fourth year and two
  moons.
- **Blank**: 12 months of 30 days and a 7-day week, to build your own from.

### Change a calendar

Select the pencil beside a calendar to edit it, or the copy button to start a new one
from it. At the top, a summary shows how long its year is, its week, and today in it.
It changes as you edit. Change what you need, then select **Save**. Closing the window
with changes not saved asks first. In order:

- **Name**: notes and blocks name their calendar by this.
- **How dates are written**: a pattern such as `{d} {month} {y} {era}`. You can use
  `{d}` (day), `{do}` (1st, 2nd), `{dd}` (two-digit day), `{month}`, `{mon}` (short
  name), `{m}` (month number), `{y}` (year), `{era}`, `{Era}` (the era's full name),
  `{weekday}` and `{wd}` (short weekday).
- **Today**: the date month and year views open on. Type `system` to use your
  computer's date.
- **Months**, **Leap years** and **Week**: names, short names and lengths, in order,
  each field named above it. Use the arrows to reorder them. Taking out or moving a
  weekday keeps year 1 on the weekday it started on.
- **Eras**, **Holidays**, **Moons**, **Time of day** and **World**: see below.

### Festivals, leap years, eras and moons

- **Festivals.** Turn on a month's festival switch to make it days that belong to no
  week, such as a midwinter feast. The weekday doesn't move through them. A month view
  shows them in a strip of their own, after the month before them.

  ![A month of an invented calendar with a festival: the days of Reaping, then Lanternfall in a strip of its own below them with the event that falls on it](docs/festival-month.jpg)

- **Leap years.** A rule adds days to a month every few years. A year gets them when the
  year, less the **Offset**, divides by **Every**. It doesn't when it also divides by
  **Skip**, unless it also divides by **Keep**. The Gregorian rule is every 4, skip
  100, keep 400.
- **Eras.** Each era counts its years from 1. **Starts** is the year it begins, in the
  calendar's own count. One era can count down, for the years before the first, as BCE
  does. A quiet era is left out when dates are written but read when you write it, as
  CE usually is: "July 20, 1969", but "March 15, 44 BCE".
- **Moons.** A moon's **Cycle** is the days from one new moon to the next; it doesn't
  need to be a whole number. **Shift** moves its first new moon. **Icon size** is how
  big it's drawn beside each day, in pixels (12 unless set), so a large moon can stand
  out from a small one. Month views show each moon's phase every day.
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
- **Convert date**, from the command palette, shows a date of one calendar in all the
  others of its world.

To set it up, change each calendar and, under **World**, give them the same world name.
The first needs nothing more. For each of the others, choose a calendar under **Lines up
with** and give one **Same day** in both: "1 Ebb 1 TC is 1 Thawmoot 600 AF". Any two
calendars of the world then convert, though you only lined each up with one.

![A month of the sailors' calendar of the same world: the siege and the relief fleet from the court's calendar, on the days they fall in the sailors' count](docs/second-calendar.jpg)

A repeating event repeats by its own calendar's months and years, wherever it's shown.
A month or a year of one calendar becomes the days it covers in another. Moons are a
calendar's own: give the same moons to each calendar of a world, with their new moons
shifted to its count, and they'll agree.

### Take calendars to another vault

1. In **Settings → Anvil-Chronicles**, under **Calendars**, select the download button
   beside a calendar to export it, or **Export** beside **Export and import
   calendars**. A file is saved in the `Exports` folder inside your Anvil folder.
2. In the other vault, put the file anywhere in the vault, select **Import…** beside
   **Export and import calendars**, and choose it.

Importing adds the file's calendars. One that vault has already, the same, is skipped.
One whose name it uses for a different calendar comes in as "Name (imported)", so its
own keeps its name, and the notes dated in it.

## Dating notes

A note is an event when it has a date property. These properties do it:

| Property       | What it says                                         |
|----------------|------------------------------------------------------|
| `anv-date`     | When it happened, or began.                          |
| `anv-end`      | When it ended, for something that lasted.            |
| `anv-calendar` | Which calendar. Without it, the default calendar.    |
| `anv-repeat`   | How it repeats: `every year`. See below.             |
| `anv-color`    | A color of its own on every calendar and timeline: `#c80`, `crimson`. |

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

![A year of an invented calendar in gold: the queen's birthday, the Harbor Fair that comes every third year and the year's other events marked, its festival days named below their months](docs/year-of-holidays.jpg)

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

A note whose date can't be read is listed in **Settings → Anvil-Chronicles → Notes with
dates**, with what's wrong.

### Notes from Calendarium

Calendarium keeps dates in `fc-date` and `fc-end`. In **Settings → Anvil-Chronicles →
Note properties**, set **Date** to `anv-date, fc-date` and **End** to `anv-end, fc-end`, and
both kinds of notes are read. Each name is taken when you leave its field.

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
without weeks shows seven days at a time. On a phone, or anywhere narrow, the days stack,
each with its weekday's name.

![A week of six days in dark green: each day with both moons' phases in words and the events it's part of](docs/week-of-the-muster.jpg)

### A month

`view: month` shows a month as weeks, each day with its moons and events. Events that
last several days are marked with a bar. Use the arrows to step through months, and
**Today** to go back to today. Select a day's number to see that day, or the month's
name to see its whole year. On a phone, or anywhere narrow, each day shows its events
as short bars in their colors; select the day to see their names.

### A year

`view: year` shows every month of a year. Days with events are marked. Select a day to
see it, or a month's name to open that month.

### A timeline

`view: timeline` lists events in order, each with when it was and how long it lasted.
Add `timeline: scale` to draw it across the page instead, to scale: each event a dot, or
a bar as long as it lasted, under an axis of years, months or days. (Blocks from before
0.6 say `style: scale`, which still works.)

![Twelve centuries of an invented history to scale on a dark blue hex-dot background: dots and bars above and below a gold axis of centuries, a selected event marked with a dotted line](docs/twelve-centuries-to-scale.jpg)

- Drag it sideways to move through time.
- Zoom with the buttons above it, or hold **Ctrl** (or **⌘**) and scroll, or pinch. It
  zooms from thousands of years down to single days.
- **Fit every event** zooms back out to fit them all; **Go to today** centers on today.
- Drag these buttons onto each other to put them in the order you like, or
  right-click one for **Move left**, **Move right** and **Reset toolbar order**. Every
  timeline follows the same order.

With `event-names: hover`, events pack closer and a name shows only when its dot or
bar is pointed at, with its date below it. With `scale-direction: down`, time runs down
the page.

![Three years to scale on a light grid with the names hidden: one event pointed at shows its name and dates](docs/names-on-hover.jpg)

<img src="docs/timeline-running-down.jpg" width="520" alt="One year to scale with time running down the page: the months in a strip at the left, the events' diamonds, bars and names beside them">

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
  it, use the block editor.
- **Today**: go to today, when its calendar has one.
- **Zoom out**, **Zoom in** and **Fit every event**, on a timeline to scale.
- **Choose what shows**: the calendar's holidays, and the events of the other calendars
  of its world.
- **Edit block** (the pencil): the block editor, for its settings, its style and its
  events. See below.
- **Open in tab**: the block in a tab of its own. See below.

### The block editor

**Edit block**, the pencil in a block's toolbar, opens the block editor: everything
about the block in one place, and the block itself beside it, showing each change as
you make it. It opens as a dialog over Obsidian, unless you choose **A separate
window** (to keep it beside the note) or **A tab** in **Settings → Anvil-Chronicles →
Blocks → Open the block editor as**. Pressing the pencil again shows the window or tab
already open on that block. Nothing is written until you select **Save**. Closing a
dialog with changes asks first; closing a tab or window with changes asks straight
after: **Save**, **Discard**, or **Keep editing**, which opens it again as it was.

On the left is a list: **Block**, **Style**, then every event the block shows, with
its date. Select one to change it in the pane below the list. Past eight events, a box
finds one by name.

- **Block**: its title, view (and a timeline's style), calendar, the date it opens on
  (or a timeline's start and end dates), the folders and tags its events come from,
  and whether holidays and the other calendars' events show.
- **Style**: the saved style it follows and its own style settings, as described in
  [Styling blocks](#styling-blocks). It lists the settings that change the view the
  block shows; turn on **Every view's style** for the rest.
- **An event**: its name, start date, end date, calendar, repeat rule and color.
  Renaming an event renames its note. **Take date out** takes it off every calendar
  and timeline by taking its date out of the note; the note stays.

In the block on the right:

- **Select** an event to change it. Events don't open their notes here.
- **Drag** an event to another day of a week or a month, or along a timeline to scale,
  to move it by as many days, its end too. It drags with a finger on a touch screen
  too. On a timeline to scale, drag the end of an event's bar to change when it ends.
  A month or a year moves to the month or year it's dragged into. Events that repeat
  move by their dates in the pane.
- **Arrow keys** move the event you've selected, or reached with Tab: left and right
  a day, up and down a week. Hold Shift to move its end instead.
- **Double-click** a day, or an empty spot on a timeline to scale, to add an event
  there. **+** beside **Events** in the list adds one today. A new event's note is
  made when you save, in the block's first folder (or else this note's folder), with
  its first tag, in its calendar.

**Ctrl+Z** (or **⌘Z**) undoes a change, outside a text field, and **Ctrl+Shift+Z**
(or **⌘⇧Z**) redoes it. **Save** writes the block's lines (its other lines and comments
stay) and each changed note's date properties, under the property names the note
already uses. If the block's lines changed in the note while the editor was open,
nothing is saved, so nothing is lost; open the editor again.

The pencil is in a block's own tab too.

### A block in its own tab

**Open in tab** on a block's toolbar, or **Open block in its own tab** from the command
palette with the cursor in a block, shows it in a tab of its own, with room for a long
timeline or a big month. The tab follows the note: change the block's lines and it's
drawn again; rename the note and it keeps up. Its pencil opens the block editor, as
in the note.

### A block in another note

To show a calendar or timeline from one note in another, without copying it, write a
block with a `show:` line that links to it:

````markdown
```anvil-chronicles
show: "[[The Reach#The whole history]]"
```
````

After the `#` comes which of the note's blocks to show:

- **A block's title**, as its `title:` line gives it.
- **A heading**: the first block under it.
- **`^` and a block id**: the block with that id on the line after it, as Obsidian
  writes `^years` after a block you link to.
- **Nothing**: the note's first block.

`[[#The whole history]]` shows a block of the same note. The window draws the block as
it is, with its style, and draws it again when it changes. Any other line of the window
is laid over it: `view: year`, `date: 1200` or `title: The early years` shows the same
events another way, and a style setting changes only the window. Change the block
itself in its own note: a window has no pencil. Rename or move the note and its
windows follow it: their `show:` lines change to match.

![A month of a siege in an event's own note: a window onto the year calendar of another note, shown as a month with its own title](docs/siege-month-window.jpg)

### Choosing which notes

Without more, a block shows every event in its calendar. To show fewer:

- `folder: History` shows notes in that folder, and in the folders inside it.
- `tag: #war` shows notes with that tag, or a tag inside it such as `#war/naval`.

Use commas between several folders or tags. Select an event to open its note; hold
**Ctrl** (or **⌘**) to open it in a new tab. Hover over it for a preview.

### Every setting of a block

| Setting    | What it does                                                        |
|------------|---------------------------------------------------------------------|
| `show`     | Another block to show: see [A block in another note](#a-block-in-another-note). |
| `view`     | `day`, `week`, `month`, `year` or `timeline`. Month without one.     |
| `timeline` | For a timeline: `list` (the default) or `scale`.                     |
| `style`    | A saved style's name: see [Saved styles](#saved-styles).            |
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

Every calendar and timeline block can have colors, a font, sizes, a background and a
frame of its own. A block's style is laid in three layers: the style of every block,
then the saved style it follows, if any, then its own lines.

- **One block:** select the pencil in its toolbar, then **Style** in the block editor's
  list. It lists the settings that change the view the block shows now; turn on
  **Every view's style** to set the others too. The block changes as you go. **Save**
  writes the style into the block as lines such as `event-color: #c8873a`. **Clear
  style** returns every setting of its own to what's under it.
- **One event:** select it in the block editor and set its **Event color**, or give its
  note an `anv-color` property. Its name, dot and bar take it, over the block's colors.
- **Every block:** in **Settings → Anvil-Chronicles → Blocks**, select **Edit…** beside
  **Block style**. The **Edit block style** window lists every setting, with the views
  each changes, and every block shows your changes as you make them until you save or
  cancel. Saved styles and a block's own lines win over it. Beside it, **Export** saves
  the vault's style to a file in the `Exports` folder, and **Import…** replaces it with
  a file's, asking first, to take a style from one vault to another.

Each setting has a reset button while it's set. A grid's settings show once a grid is
chosen, a picture's once there's a picture, and a frame picture's once there's one.

### Saved styles

A saved style is a named style kept in settings, for blocks to share: "Parchment" for
your history's timelines, "Night sky" for its moons. A block follows one with a line:

````markdown
```anvil-chronicles
view: timeline
style: Parchment
dot-color: #8a3b12
```
````

The block's own lines, here `dot-color`, are laid over the saved style. Change the
saved style and every block that follows it changes.

- **In the block editor's Style**, **Saved style** picks the one it follows. **Save as new
  style…** keeps what the block shows (its saved style and its own settings) as a new
  saved style, which the block then follows with no settings of its own.
- **In Settings → Anvil-Chronicles → Blocks**, each saved style has **Edit** (its style
  window; blocks that follow it show your changes as you make them), **Duplicate**,
  **Export** and **Delete**. **New…** makes one. **Export and import saved styles**
  takes them all to another vault: one you have already is skipped, and one whose name
  is taken comes in as "Name (imported)".

Blocks name a saved style by its name, so a name isn't changed once it's made:
duplicate it to make one of another name. A block naming a style that's been deleted
says so, and follows the style of every block. `list` and `scale` can't be names: before
0.6 `style:` said how a timeline is drawn.

### Every style setting

Anything left unset follows what's under it, and then your theme. Colors can be any
CSS color, one of your saved colors, or a theme color that follows light and dark mode.
Sizes are in pixels. The small calendar in the Anvil sidebar takes the vault's colors,
but not its sizes or font.

**Text**, in every view:

| Line            | Setting          | What it styles                                                     |
|-----------------|------------------|--------------------------------------------------------------------|
| `font`          | Text font        | All the text in the block, unless `heading-font` is set for titles. |
| `heading-font`  | Title font       | The block's title, the month or year at its top, a year's month names. |
| `text-size`     | Text size        | The text; titles and small text grow and shrink with it. Timelines to scale make their rows taller to fit. |
| `heading-size`  | Title size       | The block's title and the month or year at its top.                |
| `text-color`    | Text color       | Text that isn't a link, a date or a title.                         |
| `muted-color`   | Label color      | Dates beside events, weekday names, day numbers, moons, a timeline's years. |
| `heading-color` | Title color      | The block's title, and the month or year at its top.               |
| `heading-case`  | Title letter case | `normal`, `uppercase`, `small-caps` or `capitalize`.              |
| `event-color`   | Event color      | The names of events. Timeline dots take it too, unless `dot-color` is set. A note's own `anv-color` comes first. |
| `event-weight`  | Event text weight | `normal`, `medium` or `bold`.                                     |
| `date-color`    | Event date color | The dates beside events on a timeline, in a day, and above a month. Unset, it follows `muted-color`. |
| `holiday-color` | Holiday color    | Holidays without a color of their own (day, week and month).       |

**Calendars**, the day, week, month and year views:

| Line                | Setting           | What it styles                                                 |
|---------------------|-------------------|----------------------------------------------------------------|
| `grid-color`        | Divider color     | The lines between days, and between a day's events.            |
| `grid-width`        | Divider thickness | The lines between days; `0` for none.                          |
| `header-background` | Header color      | Weekday names, festival days, and days from the month before or after. |
| `weekday-color`     | Weekday name color | The names of the days of the week.                            |
| `cell-background`   | Day color         | Each day of a month or a week.                                 |
| `cell-height`       | Day height        | The least height of a day in a month or a week.                |
| `cell-gap`          | Day spacing       | Room between days, each then a tile with its own border.       |
| `chip-background`   | Event background color | Behind each event's name in a month or a week, as a tag.  |
| `events-per-day`    | Events shown per day | How many events a day of a month lists before **+ more**: 1 to 12, 3 unless set. |
| `today-color`       | Today color       | The ring around today, and its day number.                     |
| `today-background`  | Today background color | Behind today.                                             |
| `highlight-color`   | Event day color   | A year's days that have events, and a note's own days in the sidebar. |
| `moons`             | Moon visibility   | `hide` leaves the calendar's moons out; shown unless set.      |
| `moon-detail`       | Moon detail       | In a month or a week: `hover` (the default) magnifies a moon you point at, with its name and phase; `magnify` magnifies it alone; `always` writes each moon's phase beside it; `none` shows only the moon, its phase in a tooltip. |

**Timelines**, both styles unless it says otherwise:

| Line              | Setting               | What it styles                                             |
|-------------------|-----------------------|------------------------------------------------------------|
| `timeline-layout` | Timeline layout       | `left` (the line on the left, the default), `right`, or `alternate`: the line down the middle, events on either side in turn (list only). |
| `date-place`      | Event date placement  | `above` its name (the default), `beside` it, or `hidden` (list only). |
| `list-spacing`    | Event spacing         | Room between one event and the next (list only).            |
| `card-background` | Event card color      | Each event in a card of its own, filled with this color (list only). |
| `card-border`     | Event card border color | A line around each event's card (list only).              |
| `line-color`      | Line color            | The line down a timeline; on a timeline to scale, the line along the dates, the year marks and the frame. |
| `line-width`      | Line thickness        | That line, 0 to 40 pixels, and the year marks.              |
| `line-style`      | Line style            | `solid`, `dashed`, `dotted` or `double` (3 pixels or more). |
| `line-gap`        | Line to events spacing | Room between the line and its events.                      |
| `axis-gap`        | Line to dates spacing | Room between the line and the strip of dates (to scale only). |
| `line-edge-color` | Line edge color       | A thin edge along both sides of the line, its dashes and dots included. |
| `dot-color`       | Dot color             | Each event's dot, and the bar of an event that lasted.      |
| `dot-size`        | Dot size              | Each event's dot; the timeline makes room for big dots.     |
| `dot-shape`       | Dot shape             | `circle`, `square` or `diamond`.                            |
| `dot-fill`        | Dot fill              | `hollow` (a ring, the default) or `filled`.                 |
| `dot-border-color` | Dot border color     | The ring around each dot; a filled dot is the dot color inside it. |
| `dot-border-width` | Dot border thickness | That ring. Unset, it's the line thickness, up to 6 pixels.  |
| `span-color`      | Bar color             | Inside the bar of an event that lasted (to scale only).     |
| `bar-border-color` | Bar border color     | A line around the bar of an event that lasted.             |
| `bar-height`      | Bar thickness         | The bar of an event that lasted (to scale only).            |
| `row-height`      | Row spacing           | Each row of events (to scale only). Unset, rows fit the text and dots. |
| `event-names`     | Event names           | `shown` beside each event (the default), or `hover`: hidden, so events pack closer, and shown as a label when a dot or bar is pointed at. A click or a tap pins it; another, or one elsewhere, lets it go. In the block editor, the event picked out shows its name (to scale only). |
| `label-background` | Event name background color | Behind each event's name, so it reads over a picture or grid (to scale only). |
| `axis-background` | Date strip color      | Behind the strip of dates (to scale only). Unset, it follows `header-background`. |
| `axis-text-color` | Date strip text color | The dates in the strip (to scale only).                     |
| `axis-padding`    | Date strip padding    | Room inside the strip, around its dates (to scale only).    |
| `axis-place`      | Date strip placement  | `start` (at the top, or on the left when time runs down; the default), `middle` (events on both sides of it, in turn), or `end` (at the bottom, or on the right) (to scale only). |
| `scale-direction` | Time direction        | `across` (left to right, the default) or `down` (top to bottom). Down, a timeline is as tall as `scale-height`, and scrolls sideways when its events need more room than it has. Drag it up and down with a mouse, or hold Shift and scroll; the scroll wheel alone, and a finger, scroll the page past it (to scale only). |
| `scale-height`    | Timeline height       | How tall a timeline to scale is when time runs down: 480 pixels unless set, up to 20,000. It can run past the bottom of the screen. |
| `rule-color`      | Year line color       | The dashed lines at each year, month or day mark (to scale only). Unset, it follows `line-color`. |
| `now-color`       | Today line color      | The line for today (to scale only). Unset, it follows `today-color`. |
| `picked-line`     | Selected line         | `shown` (the default) or `hidden`: a line like today's at the event you click or tap, or pick out in the block editor, and at its end for one that lasted. A click on empty space lets it go (to scale only). |
| `picked-color`    | Selected line color   | Unset, the theme's accent color (to scale only).            |
| `picked-width`    | Selected line thickness | 1 to 40 pixels; 2 unless set (to scale only).             |
| `picked-style`    | Selected line style   | `solid`, `dashed` (the default), `dotted` or `double` (to scale only). |
| `now-width`       | Today line thickness  | 1 to 40 pixels; 2 unless set (to scale only).               |
| `now-style`       | Today line style      | `solid`, `dashed`, `dotted` or `double` (to scale only).    |

**Background**, in every view: a color, a picture and a grid, one over the other, behind the calendar or timeline itself. The block's title and toolbar stay outside them.

| Line              | Setting          | What it does                                              |
|-------------------|------------------|-----------------------------------------------------------|
| `background`      | Background color | Behind the calendar or timeline, and what a faded picture fades into. |
| `picture`         | Picture          | A picture from the vault, by its path or a `[[link]]`: a map, parchment, a painting. |
| `picture-fit`     | Picture fit      | `fill` (the default, cropping its edges), `fit` (whole) or `tile` (repeated). |
| `picture-fade`    | Picture fade     | 0 to 95: how far it fades, so text over it reads.          |
| `pattern`         | Grid             | `squares`, `hexes` or `triangles`, as on an Anvil-Landmarks scene; `none` for none. |
| `pattern-style`   | Grid drawn as    | `lines`, or `dots` where the lines meet.                   |
| `pattern-hex`     | Hex grid         | `flat` side up or `pointy` (point up).                     |
| `pattern-size`    | Grid cell size   | Pixels across a square, a hex from corner to corner, or a triangle's side. |
| `pattern-color`   | Grid color       | Its lines or dots.                                         |
| `pattern-width`   | Grid thickness   | Its lines, or the width of its dots.                       |
| `pattern-opacity` | Grid strength    | 5 to 100: how strongly it shows. 30 unless set.            |

Over a light picture in a dark theme, set a darker **Text color** too, or fade the picture.

**Frame**, in every view, as an Anvil-Landmarks scene's box: a border, a frame picture,
or both. Setting the border's color, thickness or line draws it; the others follow the
theme's border (1 pixel, solid) until set.

| Line            | Setting          | What it styles                                    |
|-----------------|------------------|---------------------------------------------------|
| `border-color`  | Border color     | The line around the whole block.                  |
| `border-width`  | Border thickness | Its thickness in pixels; `0` for none.            |
| `border-style`  | Border line      | `solid`, `dashed`, `dotted`, `double`, `groove` or `ridge`. |
| `radius`        | Corners          | How round corners are: the block's, its days' and its bars'. |
| `padding`       | Padding          | Room between the block's edge and what's in it.   |
| `shadow`        | Block shadow     | `none`, `soft`, `medium` or `strong`. Left out of PDF exports. |
| `strip-background` | Title bar color | Behind the strip with the block's title and toolbar. |
| `frame-picture` | Frame picture    | A picture drawn around the block as its frame: an ornate border, a photo mount, a torn edge. Drawn as wide as the border thickness, if set; else 24 pixels. |
| `frame-slice`   | Frame corners    | How far in from the picture's edges its corners end: its own pixels (`30`, the default) or a share (`33%`). |
| `frame-repeat`  | Frame edges      | `stretch` (the default), `repeat`, `round` (whole pieces) or `space`. |

The frame picture is cut and drawn as in every Anvil plugin, so a frame made for an
Anvil-Layouts block or an Anvil-Landmarks scene fits here too.

```anvil-chronicles
view: week
event-color: #c8873a
cell-height: 120
border-color: #c8873a
radius: 8
```

## Printing and PDF

Blocks print, and export to PDF with **Export to PDF**, as they are on the page, with
the view and day they show then. What's only for the screen is left out: the toolbar,
the arrows and **Today** beside a month's name, and the hint under a timeline to scale.
Nothing is drawn with a shadow, which a PDF prints as a gray box: today's ring is an
outline, a border is a real border, and a **Block shadow** is left out.

- A timeline to scale prints at the zoom it shows: **Fit every event** first to print
  the whole of it.
- A background picture or grid prints when **Background graphics** is on in the print
  window; a frame picture and border always print.
- A wide month or a long timeline may need **Landscape**, or a smaller **Scale**.

## The Anvil sidebar

The **Chronicles** section of the Anvil sidebar follows the note you're in:

- Its date in its calendar, how long it lasted, and how it repeats; and the same days in
  every other calendar of its world.
- A small calendar of that day, month or year: switch with **Day**, **Month** and
  **Year**, and select a day or a month to open it. The note's own days are picked out.
- **Around then**: the events just before and after it, to open.

A note with no date shows today in the default calendar, with a button to give the
note today's date. Open the sidebar with **Show Anvil sidebar** from the command
palette, or the anvil icon in the ribbon. The gear at the right of the **Chronicles**
heading opens Anvil-Chronicles' settings.

## Settings

- **Calendars**: edit, duplicate, export and delete each calendar; add one; choose the
  **Default calendar** for notes and blocks that don't name one; and, last, export
  every calendar or import a file's.
- **Note properties**: the property prefix, and the property names for a date, an end,
  a calendar, a repeat and an event color. Each is taken when you leave its field.
- **Notes with dates**: how many events there are, and the notes whose dates can't be
  read, to open.
- **Blocks**: where every block's toolbar sits, above or below it; whether the block
  editor opens as a dialog, a window or a tab; the **Block style**
  every block follows: **Edit…**, **Export** and **Import…**; and the saved styles,
  each with **Edit**, **Duplicate**, **Export** and **Delete**, then **New…** and
  **Export and import saved styles**. See [Styling blocks](#styling-blocks).
- **Colors**: the named colors every Anvil plugin shares, with **Export** and
  **Import…** last.
- **Samples**: install the sample history.
- **Files**: the Anvil folder, shared with the other Anvil plugins.

## Commands

- **Convert date** shows a date of one calendar in every other calendar of its world.
- **Insert day calendar**, **Insert week calendar**, **Insert month calendar**, **Insert
  year calendar** and **Insert timeline** put a block at the cursor.
- **Open block in its own tab**, with the cursor in a block, shows it in a tab of its
  own.

## What it changes in your vault

Anvil-Chronicles writes calendar files in your Anvil folder's `Calendars` folder, and
the samples where you choose when you install them. It
reads your notes' properties, and changes a note only when you ask it to: the
sidebar's button to give a note a date adds its date property. Saving the block
editor writes the block's lines, the date properties of the events you changed (and
renames a note whose event you renamed), and makes a note for each event you added.
When you rename or move a note that windows show, it changes their `show:` lines to
match, as Obsidian does for links outside code blocks. It sends nothing anywhere.

## Using it with the other Anvil plugins

- **Anvil-Tools** sets the Anvil folder that every Anvil plugin uses.
- **Colors** you save in any Anvil plugin's color picker are offered for moons and
  styles too. Fonts from Anvil-Tools' Import fonts tool come first in the font picker.
- **Anvil-Layouts**: put a Chronicles block inside a layout block's text, and it's drawn
  there like anywhere else.
