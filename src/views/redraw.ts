/**
 * Whether a change of events reaches a block: one it shows, or might show, was added,
 * changed or went. Blocks that none reaches aren't drawn again. Plain code.
 */

import type { Calendar } from "../calendar/model";
import { shiftBetween } from "../calendar/world";
import { ChronicleEvent, matchesFilter } from "../events/events";

/** What a block drew last, as far as events go. */
export interface DrawnFor {
	calendar: Calendar;
	folders: string[];
	tags: string[];
	/** Whether it shows the other calendars of its world's events. */
	others: boolean;
	/** The days a day, week, month or year view showed, end exclusive; null for a timeline, which shows them all. */
	span: { start: number; end: number } | null;
}

/**
 * Whether any of these events, each as it was or as it is now, is one the block shows:
 * in its folders and tags, in its calendar or (when it shows them) another of its
 * world, and on the days it shows. A repeating event may fall on any day, so it
 * always counts; one of a calendar that can't be found counts too, to be safe.
 */
export function changeReaches(drawn: DrawnFor, changed: readonly ChronicleEvent[], calendarNamed: (name: string) => Calendar | null): boolean {
	const own = drawn.calendar.name.toLowerCase();
	return changed.some((event) => {
		if (!matchesFilter(event, { calendar: event.calendar, folders: drawn.folders, tags: drawn.tags })) return false;
		let shift = 0;
		if (event.calendar.toLowerCase() !== own) {
			if (!drawn.others) return false;
			const from = calendarNamed(event.calendar);
			if (!from) return true;
			const found = shiftBetween(from, drawn.calendar);
			if (found === null) return false;
			shift = found;
		}
		const span = drawn.span;
		if (!span || event.repeat) return true;
		return event.to + shift > span.start && event.from + shift < span.end;
	});
}
