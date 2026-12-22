/**
 * The block editor's changes to events, before they're saved: each event changed is a
 * draft of its note's date properties, read as the note would be, so the preview shows
 * it as it will be. Moving and stretching dates by days, in an event's own calendar.
 * Plain code, no Obsidian.
 */

import type { Calendar } from "../calendar/model";
import { Moment, formatDate, parseDate, spanOf } from "../calendar/dates";
import { fromDay, toDay, yearStart } from "../calendar/reckon";
import { ChronicleEvent, EventProblem, ResolvedCalendar, propertyText, readEvent } from "../events/events";
import type { PropertyNames } from "../settings";

/** What the editor changes of an event: its note's name and date properties, as written. */
export interface EventFields {
	title: string;
	date: string;
	end: string;
	/** The calendar's name; empty for the default. */
	calendar: string;
	repeat: string;
	color: string;
}

export interface EventDraft extends EventFields {
	/** The note's path; for a new event, a stand-in in its folder until it's saved. */
	path: string;
	isNew: boolean;
	/** Taken off every calendar and timeline: its date properties go when it's saved. */
	removed: boolean;
	/** Its note's tags, lowercase, without "#": a block showing some tags shows it by them. */
	tags: string[];
	/** As its note had them, to tell what changed; null for a new event. */
	original: EventFields | null;
}

const FIELDS: Array<keyof EventFields> = ["title", "date", "end", "calendar", "repeat", "color"];

/** Calendar names as properties give them: "[[Gregorian]]" and "Gregorian" alike. */
const bareName = (text: string): string => text.replace(/^\[\[|\]\]$/g, "").split("|")[0].trim();

/** An event's fields as its note gives them. */
export function fieldsOf(title: string, frontmatter: Record<string, unknown> | undefined, properties: PropertyNames): EventFields {
	return {
		title,
		date: propertyText(frontmatter, properties.date),
		end: propertyText(frontmatter, properties.end),
		calendar: bareName(propertyText(frontmatter, properties.calendar)),
		repeat: propertyText(frontmatter, properties.repeat),
		color: propertyText(frontmatter, properties.color),
	};
}

export const sameFields = (a: EventFields, b: EventFields): boolean => FIELDS.every((key) => a[key].trim() === b[key].trim());

/** Whether saving a draft changes anything. */
export const draftChanged = (draft: EventDraft): boolean => draft.isNew || draft.removed || !draft.original || !sameFields(draft, draft.original);

/** A draft read as its note will be, once it's saved: its event, why it can't be one, or null when it has no date. */
export function readDraft(draft: EventDraft, properties: PropertyNames, resolve: (name: string) => ResolvedCalendar | null): { event: ChronicleEvent } | { problem: EventProblem } | null {
	if (draft.removed) return null;
	const frontmatter: Record<string, unknown> = {};
	const put = (names: string[], value: string): void => {
		if (value.trim() && names[0]) frontmatter[names[0]] = value.trim();
	};
	put(properties.date, draft.date);
	put(properties.end, draft.end);
	put(properties.calendar, draft.calendar);
	put(properties.repeat, draft.repeat);
	put(properties.color, draft.color);
	return readEvent({ path: draft.path, title: draft.title.trim() || "Untitled", frontmatter, tags: draft.tags.map((t) => t.toLowerCase()) }, properties, resolve);
}

/** Every event, with the drafts' in place of their notes': each as saving it will make it. */
export function applyDrafts(events: readonly ChronicleEvent[], drafts: readonly EventDraft[], read: (draft: EventDraft) => ChronicleEvent | null): ChronicleEvent[] {
	const drafted = new Set(drafts.map((d) => d.path));
	const shown = events.filter((e) => !drafted.has(e.path));
	for (const draft of drafts) {
		const event = read(draft);
		if (event) shown.push(event);
	}
	return shown;
}

/**
 * A date moved by a number of days, in its calendar, written as the calendar writes
 * dates: a month or a year moves to the month or year that day falls in. Null when
 * the date can't be read.
 */
export function shiftDate(calendar: Calendar, text: string, days: number): string | null {
	const moment = parseDate(calendar, text);
	if (!moment) return null;
	const day = moment.day + days;
	let moved: Moment;
	if (moment.precision === "day") moved = { ...moment, day };
	else {
		const date = fromDay(calendar, day);
		moved = { day: moment.precision === "month" ? toDay(calendar, { year: date.year, month: date.month, day: 1 }) : yearStart(calendar, date.year), precision: moment.precision };
	}
	return formatDate(calendar, moved);
}

/**
 * An event's end moved by a number of days: its end, or for one without, its start.
 * Null when it can't be read, or would end before it starts.
 */
export function stretchEnd(calendar: Calendar, start: string, end: string, days: number): string | null {
	const from = parseDate(calendar, start);
	const moved = shiftDate(calendar, end.trim() || start, days);
	const to = moved ? parseDate(calendar, moved) : null;
	if (!from || !to || spanOf(calendar, to).end <= spanOf(calendar, from).start) return null;
	return moved;
}

/** Characters a note's name can't have, on some system or in a link. */
const NOT_IN_NAMES = /[\\/:*?"<>|#^[\]]/g;

/** A name a note can take: what can't be in one left out, spaces tidied. */
export const noteName = (title: string): string => title.replace(NOT_IN_NAMES, " ").replace(/\s+/g, " ").trim();

/** "New event", or "New event 2" and on when that's taken. */
export function freeTitle(taken: (title: string) => boolean, base = "New event"): string {
	if (!taken(base)) return base;
	for (let n = 2; ; n++) if (!taken(`${base} ${n}`)) return `${base} ${n}`;
}

/** Where a new event's note goes: the block's first folder, or the folder of the note it's in. */
export function newEventFolder(folders: readonly string[], notePath: string): string {
	const first = folders.map((f) => f.trim().replace(/^\/+|\/+$/g, "")).find(Boolean);
	if (first) return first;
	const slash = notePath.lastIndexOf("/");
	return slash > 0 ? notePath.slice(0, slash) : "";
}

/** A stand-in path for a new event, in its folder, until it's saved: no note has it. */
export const standInPath = (folder: string, n: number): string => `${folder ? `${folder}/` : ""}.anvil-new-event-${n}.md`;
