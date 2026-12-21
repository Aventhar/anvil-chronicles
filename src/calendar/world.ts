/**
 * Calendars of one world: the same days, counted and named differently. Each says
 * where its day 0 falls in the world's count (`worldOffset`), so any two of a world
 * convert days by those offsets alone, without every pair lined up. Plain code. See
 * DESIGN.md, "Worlds".
 */

import type { Calendar } from "./model";

/** Whether two calendars belong to one world, and so can convert dates. */
export function sameWorld(a: Calendar, b: Calendar): boolean {
	return a.world.trim() !== "" && a.world.trim().toLowerCase() === b.world.trim().toLowerCase();
}

/** How many days to add to a day of `from` to get the same day in `to`; null across worlds. */
export function shiftBetween(from: Calendar, to: Calendar): number | null {
	if (from === to || from.name === to.name) return 0;
	return sameWorld(from, to) ? from.worldOffset - to.worldOffset : null;
}

/** A day of one calendar as the same day of another of its world; null across worlds. */
export function convertDay(day: number, from: Calendar, to: Calendar): number | null {
	const shift = shiftBetween(from, to);
	return shift === null ? null : day + shift;
}

/**
 * The offset that lines a calendar up with another of its world: `here`, a day of this
 * calendar, is the same day as `there`, a day of `other`.
 */
export function offsetFor(here: number, other: Calendar, there: number): number {
	return there + other.worldOffset - here;
}
