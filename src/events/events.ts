/**
 * Events: notes whose properties say when something happened, in a calendar. Reading
 * a note's properties into an event, and choosing events for a calendar or timeline.
 * Plain code, no Obsidian. See DESIGN.md, "Dates in notes".
 */

import type { Calendar } from "../calendar/model";
import { Moment, parseDate, spanOf } from "../calendar/dates";
import { Repeat, parseRepeat, repeatDays } from "../calendar/repeat";
import { fromDay } from "../calendar/reckon";
import type { PropertyNames } from "../settings";

export interface ChronicleEvent {
	path: string;
	title: string;
	/** Tags, lowercase, without "#". */
	tags: string[];
	/** The calendar's name, as found. */
	calendar: string;
	start: Moment;
	end: Moment | null;
	/** The days it covers: its start's first day to its end's last, end exclusive. */
	from: number;
	to: number;
	/** How it repeats, for a birthday, an anniversary or a holiday. */
	repeat?: Repeat;
	/** One time a repeating event falls, after its first: how many years since, for "every year". */
	years?: number;
	/** A calendar's holiday, not a note: its color, if it has one. */
	holiday?: { color?: string };
}

/** A note that gives a date that can't be used, and why. */
export interface EventProblem {
	path: string;
	title: string;
	problem: string;
}

export interface NoteInput {
	path: string;
	title: string;
	frontmatter: Record<string, unknown> | undefined;
	tags: string[];
}

export interface ResolvedCalendar {
	name: string;
	calendar: Calendar;
}

/** A property's value as text: a list gives its first item, a number its digits. */
function valueText(value: unknown): string {
	if (Array.isArray(value)) return valueText(value[0]);
	if (typeof value === "string") return value.trim();
	if (typeof value === "number" && Number.isFinite(value)) return String(value);
	return "";
}

/** The first of `names` a note gives a value for, capitals in names ignored. */
export function propertyText(frontmatter: Record<string, unknown> | undefined, names: string[]): string {
	if (!frontmatter) return "";
	const keys = Object.keys(frontmatter);
	for (const name of names) {
		const key = keys.find((k) => k.toLowerCase() === name.toLowerCase());
		const text = key === undefined ? "" : valueText(frontmatter[key]);
		if (text) return text;
	}
	return "";
}

/** Calendar names as properties give them: "[[Gregorian]]" and "Gregorian" alike. */
const bareName = (text: string): string => text.replace(/^\[\[|\]\]$/g, "").split("|")[0].trim();

/**
 * A note's event, or why its date can't be used, or null when it gives no date.
 * `resolve` finds a calendar by name, and an empty name is the default one.
 */
export function readEvent(
	note: NoteInput,
	properties: PropertyNames,
	resolve: (name: string) => ResolvedCalendar | null
): { event: ChronicleEvent } | { problem: EventProblem } | null {
	const dateText = propertyText(note.frontmatter, properties.date);
	if (!dateText) return null;
	const problem = (text: string): { problem: EventProblem } => ({ problem: { path: note.path, title: note.title, problem: text } });
	const calendarName = bareName(propertyText(note.frontmatter, properties.calendar));
	const found = resolve(calendarName);
	if (!found) {
		return problem(calendarName ? `No calendar is named "${calendarName}".` : "There's no calendar yet: add one in Anvil-Chronicles' settings.");
	}
	const { calendar } = found;
	const start = parseDate(calendar, dateText);
	if (!start) return problem(`"${dateText}" isn't a date in ${found.name}.`);
	const endText = propertyText(note.frontmatter, properties.end);
	let end: Moment | null = null;
	if (endText) {
		end = parseDate(calendar, endText);
		if (!end) return problem(`The end, "${endText}", isn't a date in ${found.name}.`);
	}
	const from = spanOf(calendar, start).start;
	const to = end ? spanOf(calendar, end).end : spanOf(calendar, start).end;
	if (to <= from) return problem(`It ends before it starts.`);
	const event: ChronicleEvent = { path: note.path, title: note.title, tags: note.tags, calendar: found.name, start, end, from, to };
	const repeatText = propertyText(note.frontmatter, properties.repeat);
	if (repeatText) {
		const read = parseRepeat(calendar, repeatText, { anchored: true });
		if ("problem" in read) return problem(`It repeats "${repeatText}", which can't be read: ${read.problem}`);
		event.repeat = read.repeat;
	}
	return { event };
}

/** Which events a block shows: those in its calendar, and in its folders and tags if it names any. */
export interface EventFilter {
	calendar: string;
	folders: string[];
	tags: string[];
}

const cleanTag = (tag: string): string => tag.trim().replace(/^#/, "").toLowerCase();

export function matchesFilter(event: ChronicleEvent, filter: EventFilter): boolean {
	if (event.calendar.toLowerCase() !== filter.calendar.toLowerCase()) return false;
	if (filter.folders.length) {
		const inFolder = filter.folders.some((folder) => {
			const clean = folder.trim().replace(/^\/+|\/+$/g, "");
			return !clean || event.path.startsWith(`${clean}/`);
		});
		if (!inFolder) return false;
	}
	if (filter.tags.length) {
		const wanted = filter.tags.map(cleanTag).filter(Boolean);
		const has = event.tags.some((tag) => wanted.some((w) => tag === w || tag.startsWith(`${w}/`)));
		if (!has) return false;
	}
	return true;
}

/** Earliest first; of those starting together, the shorter first, then by title. */
export function byTime(a: ChronicleEvent, b: ChronicleEvent): number {
	return a.from - b.from || a.to - b.to || a.title.localeCompare(b.title);
}

/** Events covering any of the days from `from` to `to` (exclusive). */
export const eventsBetween = (events: ChronicleEvent[], from: number, to: number): ChronicleEvent[] =>
	events.filter((e) => e.from < to && e.to > from);

/**
 * Events covering any of the days from `from` to `to` (exclusive), each time a
 * repeating one falls there included, and a calendar's holidays. Earliest first.
 */
export function occurrencesBetween(calendar: Calendar, events: ChronicleEvent[], from: number, to: number, holidays = true): ChronicleEvent[] {
	const shown: ChronicleEvent[] = [];
	for (const event of events) {
		if (!event.repeat) {
			if (event.from < to && event.to > from) shown.push(event);
			continue;
		}
		const length = event.to - event.from;
		const days = repeatDays(calendar, event.repeat, event.start, from - length + 1, to);
		// Its own date, though the rule may pick other days.
		if (event.from < to && event.to > from && !days.includes(event.from)) shown.push(event);
		const firstYear = fromDay(calendar, event.from).year;
		for (const day of days) {
			const shift = day - event.from;
			const years = event.repeat.unit === "year" ? fromDay(calendar, day).year - firstYear : 0;
			shown.push({
				...event,
				start: { ...event.start, day: event.start.day + shift },
				end: event.end ? { ...event.end, day: event.end.day + shift } : null,
				from: day,
				to: day + length,
				...(years > 0 ? { years } : {}),
			});
		}
	}
	if (holidays) shown.push(...holidaysBetween(calendar, from, to));
	return shown.sort(byTime);
}

/** A calendar's holidays from `from` to `to` (exclusive), as events with no note. */
export function holidaysBetween(calendar: Calendar, from: number, to: number): ChronicleEvent[] {
	const shown: ChronicleEvent[] = [];
	for (const holiday of calendar.holidays) {
		const read = parseRepeat(calendar, holiday.when, { anchored: false });
		if ("problem" in read) continue;
		const length = holiday.days ?? 1;
		for (const day of repeatDays(calendar, read.repeat, null, from - length + 1, to)) {
			shown.push({
				path: "",
				title: holiday.name,
				tags: [],
				calendar: calendar.name,
				start: { day, precision: "day" },
				end: length > 1 ? { day: day + length - 1, precision: "day" } : null,
				from: day,
				to: day + length,
				repeat: read.repeat,
				holiday: holiday.color ? { color: holiday.color } : {},
			});
		}
	}
	return shown;
}
