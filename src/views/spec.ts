/**
 * What an `anvil-chronicles` code block asks for, read from its lines of
 * `key: value`. Plain code.
 *
 *   view: month            day, week, month, year or timeline
 *   timeline: scale        a timeline drawn to scale, to zoom and drag; list by default
 *   style: Parchment       a saved style, from settings, under the block's own style keys
 *   calendar: Gregorian    a calendar's name; without one, the default calendar
 *   date: July 1969        where a day, month or year view opens; without one, today
 *   folder: History        only notes in these folders (commas between several)
 *   tag: #war              only notes with these tags
 *   from: 1900             a timeline's first and last dates
 *   to: 2000
 *   title: The Century     a heading above it
 *   holidays: hide         leave out the calendar's holidays; shown by default
 *   other-calendars: hide  leave out events of the other calendars of its world
 *   event-color: #c80      and the other keys of look.ts: how this block looks
 *
 * Before 0.6, `style: scale` said how a timeline is drawn: `style: list` and
 * `style: scale` are still read so, and a saved style can't take either name.
 */

import type { Calendar } from "../calendar/model";
import { parseDate } from "../calendar/dates";
import { Look, isLookKey, readLookValue } from "./look";

export const BLOCK_LANGUAGE = "anvil-chronicles";

export type BlockView = "day" | "week" | "month" | "year" | "timeline";

export const BLOCK_VIEWS: BlockView[] = ["day", "week", "month", "year", "timeline"];

/** How a timeline is drawn: a list down the page, or to scale across it. */
export type TimelineStyle = "list" | "scale";

export const TIMELINE_STYLES: TimelineStyle[] = ["list", "scale"];

export interface BlockSpec {
	view: BlockView;
	style: TimelineStyle;
	calendar: string;
	date: string;
	folders: string[];
	tags: string[];
	from: string;
	to: string;
	title: string;
	/** Whether a day, month or year shows the calendar's holidays. */
	holidays: boolean;
	/** Whether it shows events of the other calendars of its calendar's world, converted. */
	others: boolean;
	/** The saved style it names with `style:`, laid over the vault's style and under its own; empty for none. */
	savedStyle: string;
	/** How this block looks, over its saved style and the vault's style. */
	look: Look;
	/** Lines that couldn't be used, in words, shown with the block. */
	problems: string[];
}

const list = (value: string): string[] =>
	value
		.split(",")
		.map((v) => v.trim())
		.filter(Boolean);

/** Each setting's line name, and what it sets. */
export const KEYS: Record<string, keyof Omit<BlockSpec, "problems">> = {
	view: "view",
	timeline: "style",
	calendar: "calendar",
	date: "date",
	at: "date",
	folder: "folders",
	folders: "folders",
	tag: "tags",
	tags: "tags",
	from: "from",
	to: "to",
	title: "title",
	holidays: "holidays",
	"other-calendars": "others",
	others: "others",
};

/** Whether a `style:` line says how a timeline is drawn, as before 0.6, rather than naming a saved style. */
export const isTimelineStyleWord = (value: string): boolean => (TIMELINE_STYLES as string[]).includes(value.trim().toLowerCase());

/** A block's settings with nothing given: what a new block, and the sidebar's calendar, start from. */
export function emptySpec(): BlockSpec {
	return { view: "month", style: "list", calendar: "", date: "", folders: [], tags: [], from: "", to: "", title: "", holidays: true, others: true, savedStyle: "", look: {}, problems: [] };
}

export function readBlockSpec(source: string): BlockSpec {
	const spec = emptySpec();
	for (const raw of source.split("\n")) {
		const line = raw.trim();
		if (!line || line.startsWith("#") && !line.includes(":")) continue;
		const colon = line.indexOf(":");
		if (colon < 1) {
			spec.problems.push(`"${line}" isn't a setting: write it as name: value.`);
			continue;
		}
		const name = line.slice(0, colon).trim().toLowerCase();
		const value = line.slice(colon + 1).trim().replace(/^["']|["']$/g, "");
		// A window's link: read by show.ts.
		if (name === "show") continue;
		if (name === "style" && !isTimelineStyleWord(value)) {
			if (value) spec.savedStyle = value;
			continue;
		}
		if (isLookKey(name)) {
			const read = readLookValue(name, value);
			if ("value" in read) spec.look[name] = read.value;
			else spec.problems.push(read.problem);
			continue;
		}
		const key = name === "style" ? "style" : KEYS[name];
		if (!key) {
			spec.problems.push(`"${line.slice(0, colon).trim()}" isn't a setting Anvil-Chronicles knows.`);
			continue;
		}
		if (key === "view") {
			const view = value.toLowerCase() as BlockView;
			if (BLOCK_VIEWS.includes(view)) spec.view = view;
			else spec.problems.push(`"${value}" isn't a view: use day, week, month, year or timeline.`);
		} else if (key === "style") {
			const style = value.toLowerCase() as TimelineStyle;
			if (TIMELINE_STYLES.includes(style)) spec.style = style;
			else spec.problems.push(`"${value}" isn't a way to draw a timeline: use list or scale.`);
		} else if (key === "holidays" || key === "others") {
			const word = value.toLowerCase();
			const label = key === "holidays" ? "holidays" : "other calendars";
			if (["show", "yes", "true", "on"].includes(word)) spec[key] = true;
			else if (["hide", "no", "false", "off"].includes(word)) spec[key] = false;
			else spec.problems.push(`"${value}" isn't for ${label}: use show or hide.`);
		} else if (key === "folders" || key === "tags") {
			spec[key].push(...list(value));
		} else {
			spec[key] = value;
		}
	}
	return spec;
}

/** What the block editor's Block pane changes: every setting but the style. */
export type BlockSettings = Omit<BlockSpec, "look" | "savedStyle" | "problems">;

/** Whether a line sets one of the block's settings, not its style: a `style:` line saying how a timeline is drawn does. */
function isSettingLine(raw: string): boolean {
	const line = raw.trim();
	const colon = line.indexOf(":");
	if (colon < 1) return false;
	const name = line.slice(0, colon).trim().toLowerCase();
	if (name === "style") return isTimelineStyleWord(line.slice(colon + 1).replace(/["']/g, ""));
	return name in KEYS;
}

/**
 * A block's lines with its settings written over them: the lines naming them go, and
 * the settings follow in a set order, at the top; its style, comments and anything
 * else stay below. Settings left at their defaults aren't written.
 */
export function writeSpecLines(source: string, settings: BlockSettings): string {
	const kept = source.split("\n").filter((raw) => !isSettingLine(raw));
	while (kept.length && !kept[0].trim()) kept.shift();
	const lines: string[] = [];
	const add = (key: string, value: string): void => {
		if (value.trim()) lines.push(`${key}: ${value.trim()}`);
	};
	add("title", settings.title);
	add("view", settings.view);
	if (settings.view === "timeline" && settings.style !== "list") add("timeline", settings.style);
	add("calendar", settings.calendar);
	add("date", settings.date);
	add("folder", settings.folders.join(", "));
	add("tag", settings.tags.join(", "));
	add("from", settings.from);
	add("to", settings.to);
	if (!settings.holidays) add("holidays", "hide");
	if (!settings.others) add("other-calendars", "hide");
	return [...lines, ...kept].join("\n").replace(/\s+$/, "");
}

/**
 * What's wrong with a block's `date:` in the calendar it's shown in: a date that
 * calendar can't read is said, as the block's other problems are. Null when it's fine
 * or not given.
 */
export function dateProblem(calendar: Calendar, date: string): string | null {
	if (!date.trim() || parseDate(calendar, date)) return null;
	return `"${date}" isn't a date in ${calendar.name}.`;
}
