/**
 * What an `anvil-chronicles` code block asks for, read from its lines of
 * `key: value`. Plain code.
 *
 *   view: month            day, week, month, year or timeline
 *   style: scale           a timeline drawn to scale, to zoom and drag; list by default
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
 */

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
	/** How this block looks, over the vault's look. */
	look: Look;
	/** Lines that couldn't be used, in words, shown with the block. */
	problems: string[];
}

const list = (value: string): string[] =>
	value
		.split(",")
		.map((v) => v.trim())
		.filter(Boolean);

const KEYS: Record<string, keyof Omit<BlockSpec, "problems">> = {
	view: "view",
	style: "style",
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

export function readBlockSpec(source: string): BlockSpec {
	const spec: BlockSpec = { view: "month", style: "list", calendar: "", date: "", folders: [], tags: [], from: "", to: "", title: "", holidays: true, others: true, look: {}, problems: [] };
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
		if (isLookKey(name)) {
			const read = readLookValue(name, value);
			if ("value" in read) spec.look[name] = read.value;
			else spec.problems.push(read.problem);
			continue;
		}
		const key = KEYS[name];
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
			else spec.problems.push(`"${value}" isn't a style: use list or scale.`);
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

/** What the block settings window changes: every setting but the look. */
export type BlockSettings = Omit<BlockSpec, "look" | "problems">;

/**
 * A block's lines with its settings written over them: the lines naming them go, and
 * the settings follow in a set order, at the top; its look, comments and anything
 * else stay below. Settings left at their defaults aren't written.
 */
export function writeSpecLines(source: string, settings: BlockSettings): string {
	const kept = source.split("\n").filter((raw) => {
		const line = raw.trim();
		const colon = line.indexOf(":");
		return colon < 1 || !(line.slice(0, colon).trim().toLowerCase() in KEYS);
	});
	while (kept.length && !kept[0].trim()) kept.shift();
	const lines: string[] = [];
	const add = (key: string, value: string): void => {
		if (value.trim()) lines.push(`${key}: ${value.trim()}`);
	};
	add("title", settings.title);
	add("view", settings.view);
	if (settings.view === "timeline" && settings.style !== "list") add("style", settings.style);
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
