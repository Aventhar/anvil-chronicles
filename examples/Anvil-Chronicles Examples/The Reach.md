# The Reach

A small invented history, to show what Anvil-Chronicles does. Every event below is a note in **History of the Reach**, dated in the **Reckoning of the Reach** with three properties:

```yaml
anv-calendar: Reckoning of the Reach
anv-date: 12 Emberwane 1039 AF
anv-end: 20 Emberwane 1039 AF
```

The Reckoning has twelve months of thirty days, four one-day festivals outside the week, a six-day week, two moons (Varn and Sella), and two eras: before and after the Founding of Port Halloway. Open it in **Settings → Anvil-Chronicles → Calendars** to see how it's made.

Select any event to open its note. Change a note's date, and every calendar and timeline here follows.

## The whole history

```anvil-chronicles
view: timeline
calendar: Reckoning of the Reach
folder: Anvil-Chronicles Examples/History of the Reach
title: From the Old Kings to the Envoy
```

## To scale

Drag it sideways, and zoom with the buttons, or Ctrl (or Cmd) and the scroll wheel.

```anvil-chronicles
view: timeline
style: scale
calendar: Reckoning of the Reach
folder: Anvil-Chronicles Examples/History of the Reach
```

## The wars

Only notes tagged `#reach/war`.

```anvil-chronicles
view: timeline
calendar: Reckoning of the Reach
folder: Anvil-Chronicles Examples/History of the Reach
tag: reach/war
```

## A year: 1041 AF

The year of the siege. Days with events are marked; select one to see it.

```anvil-chronicles
view: year
calendar: Reckoning of the Reach
folder: Anvil-Chronicles Examples/History of the Reach
date: 1041 AF
```

## A month with a festival: Reaping 1041 AF

Lanternfall, a festival day outside the week, follows Reaping.

```anvil-chronicles
view: month
calendar: Reckoning of the Reach
folder: Anvil-Chronicles Examples/History of the Reach
date: Reaping 1041 AF
```

## A week, in a style of its own

The week of the Spring Muster. A block can set how it looks with lines of its own: point at it and select the paintbrush to change them without typing. What a block leaves out follows **Settings → Anvil-Chronicles → Style**.

```anvil-chronicles
view: week
calendar: Reckoning of the Reach
folder: Anvil-Chronicles Examples/History of the Reach
date: 10 Thawmoot 1042 AF
heading-color: #c8873a
event-color: #c8873a
header-background: rgba(200, 135, 58, 0.15)
cell-height: 120
border-color: #c8873a
radius: 8
```

## Two calendars of one world

The Reach's sailors keep a calendar of their own, the **Sailors' Count**: thirteen months of 28 days and a seven-day week, counted from 1 Thawmoot 600 AF. Both calendars are in the world **The Reach**, so each shows the other's events on its own days. **The Black Tide** is dated in the Sailors' Count, 5 Spindrift 442 TC, yet the Reckoning's timelines above show it in Hollowmere 1041 AF, in the middle of the siege. Here's the siege's month in the sailors' calendar:

```anvil-chronicles
view: month
calendar: Sailors' Count
folder: Anvil-Chronicles Examples/History of the Reach
date: Spindrift 442 TC
```

To convert any date, use **Convert a date** from the command palette. The Anvil sidebar shows a note's date in every calendar of its world.

## This month

The calendar's today is 1 Thawmoot 1042 AF. Use the arrows to step through the months.

```anvil-chronicles
view: month
calendar: Reckoning of the Reach
folder: Anvil-Chronicles Examples/History of the Reach
```

## Birthdays, fairs and holidays

A note can repeat. **Birth of Queen Aldis** has `anv-repeat: every year`, so each Seedwake shows her birthday, with how many years it's been. **The Harbor Fair** repeats `every 3 years`. A timeline shows each of them once, on its own date.

The Reckoning also keeps holidays of its own, with no note behind them: Founding Day (1 Thawmoot), Muster Day (2nd Marketday of Thawmoot), Varn's Vigil (first full Varn of the year) and the Grand Moot (Turning, every 7 years from 1036). They're in **Settings → Anvil-Chronicles → Calendars**, under Holidays.

```anvil-chronicles
view: year
calendar: Reckoning of the Reach
folder: Anvil-Chronicles Examples/History of the Reach
date: 1042 AF
```

## Today

```anvil-chronicles
view: day
calendar: Reckoning of the Reach
folder: Anvil-Chronicles Examples/History of the Reach
```
