/**
 * How blocks look: colors, fonts and sizes, set for the vault in settings and for a
 * block in its own lines, over the vault's. Each is a CSS variable on the block, which
 * styles.css reads with the theme's look as the fallback, so anything left unset
 * follows the vault's and then the theme. Plain code, no Obsidian.
 */

export type LookKind = "color" | "size" | "font";

export const LOOK_KEYS = [
	"font",
	"text-size",
	"text-color",
	"muted-color",
	"heading-color",
	"event-color",
	"holiday-color",
	"grid-color",
	"header-background",
	"cell-background",
	"cell-height",
	"today-color",
	"highlight-color",
	"line-color",
	"line-width",
	"dot-color",
	"dot-size",
	"span-color",
	"row-height",
	"axis-background",
	"now-color",
	"background",
	"border-color",
	"padding",
	"radius",
] as const;

export type LookKey = (typeof LOOK_KEYS)[number];

/** A look: the keys it sets, each as written. What it leaves out follows what's under it. */
export type Look = Partial<Record<LookKey, string>>;

/** What a block shows, as its style sees it: a view, with a timeline's two styles apart. */
export type LookPlace = "day" | "week" | "month" | "year" | "list" | "scale";

export const LOOK_PLACES: LookPlace[] = ["day", "week", "month", "year", "list", "scale"];

export const PLACE_NAMES: Record<LookPlace, string> = {
	day: "Day",
	week: "Week",
	month: "Month",
	year: "Year",
	list: "Timeline",
	scale: "Timeline to scale",
};

export interface LookField {
	key: LookKey;
	/** Settings group it's shown under. */
	group: string;
	name: string;
	desc: string;
	kind: LookKind;
	/** The CSS variable it sets on the block. */
	variable: string;
	/** For a size: pixels allowed. */
	min?: number;
	max?: number;
	/** What it follows when nothing sets it, in words. */
	theme: string;
	/** The views it changes. */
	places: LookPlace[];
}

const ALL = LOOK_PLACES;
const CALENDARS: LookPlace[] = ["day", "week", "month", "year"];
const TIMELINES: LookPlace[] = ["list", "scale"];

const color = (key: LookKey, group: string, name: string, desc: string, theme: string, variable: string, places: LookPlace[]): LookField => ({
	key,
	group,
	name,
	desc,
	kind: "color",
	variable,
	theme,
	places,
});

const size = (key: LookKey, group: string, name: string, desc: string, min: number, max: number, theme: string, places: LookPlace[]): LookField => ({
	key,
	group,
	name,
	desc,
	kind: "size",
	variable: `--ac-${key}`,
	min,
	max,
	theme,
	places,
});

export const LOOK_FIELDS: LookField[] = [
	{ key: "font", group: "Text", name: "Font", desc: "All the text in the block.", kind: "font", variable: "--ac-font", theme: "the note's font", places: ALL },
	size("text-size", "Text", "Text size", "In pixels. Titles and small text grow and shrink with it.", 8, 40, "the theme's small text", ALL),
	color("text-color", "Text", "Text color", "Text that isn't a link, a date or a title.", "the theme's text color", "--ac-text", ALL),
	color("muted-color", "Text", "Dates and labels", "The quieter text: dates beside events, weekday names, day numbers, moons, and a timeline's years.", "the theme's muted text", "--anvil-muted", ALL),
	color("heading-color", "Text", "Title color", "The block's title, and the month or year at its top.", "the theme's text color", "--ac-heading", ALL),
	color("event-color", "Text", "Event links", "The names of events, which open their notes. On timelines, dots take this color too, unless Dot color is set.", "the theme's link color", "--ac-event", ALL),
	color("holiday-color", "Text", "Holiday names", "A calendar's holidays, when a holiday has no color of its own.", "the theme's link color", "--ac-holidays", ["day", "week", "month"]),

	color("grid-color", "Calendars", "Grid lines", "The lines between days, and between a day's events.", "the theme's border color", "--ac-grid", CALENDARS),
	color("header-background", "Calendars", "Header background", "Behind the weekday names, festival days, and days from the month before or after.", "the theme's panel color", "--anvil-panel", ["week", "month"]),
	color("cell-background", "Calendars", "Day background", "Behind each day of a month or a week.", "none", "--ac-cell", ["week", "month"]),
	size("cell-height", "Calendars", "Day height", "In pixels: the least height of a day in a month or a week. Days with more events grow.", 20, 400, "a height to suit the view", ["week", "month"]),
	color("today-color", "Calendars", "Today", "The ring around today, and its day number.", "the theme's accent color", "--ac-today", ["week", "month", "year"]),
	color("highlight-color", "Calendars", "Days with events", "The fill of a year's days that have events, and of a note's own days in the sidebar.", "the theme's accent color, faint", "--ac-highlight", ["year"]),

	color("line-color", "Timelines", "Line color", "The line down a timeline; on a timeline to scale, the line under the dates, the year marks and the frame.", "the theme's border color", "--ac-line", TIMELINES),
	size("line-width", "Timelines", "Line thickness", "In pixels: the line down a timeline or under a timeline to scale's dates, its year marks, and the rings of the dots.", 0, 12, "2 pixels", TIMELINES),
	color("dot-color", "Timelines", "Dot color", "Each event's dot, and the bar of an event that lasted (its edge, on a timeline to scale).", "the event links' color", "--ac-dot-color", TIMELINES),
	size("dot-size", "Timelines", "Dot size", "In pixels: each event's dot. A timeline makes room beside its line for big dots.", 4, 40, "10 pixels", TIMELINES),
	color("span-color", "Timelines", "Bar fill", "Inside the bar of an event that lasted, on a timeline to scale.", "the theme's accent color, faint", "--ac-span", ["scale"]),
	size("row-height", "Timelines", "Row spacing", "In pixels: the height of each row of events on a timeline to scale.", 16, 120, "26 pixels", ["scale"]),
	color("axis-background", "Timelines", "Date strip background", "Behind the dates along the top of a timeline to scale.", "the header background", "--ac-axis", ["scale"]),
	color("now-color", "Timelines", "Today line", "The line for today on a timeline to scale.", "the Today color", "--ac-now", ["scale"]),

	color("background", "Frame", "Background", "Behind the whole block.", "none", "--ac-background", ALL),
	color("border-color", "Frame", "Border", "A line around the whole block.", "none", "--ac-border", ALL),
	size("padding", "Frame", "Padding", "In pixels: room between the block's edge and what's in it.", 0, 120, "none", ALL),
	size("radius", "Frame", "Corners", "In pixels: how round corners are, the block's, its days' and its bars'.", 0, 60, "the theme's", ALL),
];

/** Where a field shows, in words: empty when it's every view. */
export function placesText(field: LookField): string {
	if (field.places.length === LOOK_PLACES.length) return "";
	if (field.places.length === 4 && CALENDARS.every((p) => field.places.includes(p))) return "Day, week, month and year views.";
	if (field.places.length === 2 && TIMELINES.every((p) => field.places.includes(p))) return "Both timeline styles.";
	const names = field.places.map((p, i) => (i ? PLACE_NAMES[p].toLowerCase() : PLACE_NAMES[p]));
	const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
	return `${list} ${field.places.length > 1 ? "views" : "view"}.`;
}

/** The look's place for a view and a timeline's style. */
export const placeOf = (view: string, style: string): LookPlace => (view === "timeline" ? (style === "scale" ? "scale" : "list") : (view as LookPlace));

export const LOOK_GROUPS = [...new Set(LOOK_FIELDS.map((f) => f.group))];

export const fieldOf = (key: LookKey): LookField => LOOK_FIELDS.find((f) => f.key === key) as LookField;

export const isLookKey = (key: string): key is LookKey => (LOOK_KEYS as readonly string[]).includes(key);

/**
 * A value as written, checked: a size as a number in range, a color or font as text
 * CSS can't be broken out of.
 */
export function readLookValue(key: LookKey, text: string): { value: string } | { problem: string } {
	const field = fieldOf(key);
	const value = text.trim().replace(/^["']|["']$/g, "");
	if (!value) return { problem: `${field.name} is empty.` };
	if (field.kind === "size") {
		const n = Number(value.replace(/px$/i, "").trim());
		const { min = 0, max = 1000 } = field;
		if (!Number.isFinite(n) || n < min || n > max) return { problem: `${field.name} should be a number of pixels from ${min} to ${max}.` };
		return { value: String(n) };
	}
	if (/[;{}<>]/.test(value)) return { problem: `"${value}" isn't a ${field.kind === "font" ? "font" : "color"}.` };
	return { value };
}

/** A look's keys, every value checked, those that can't be used left out. */
export function cleanLook(raw: unknown): Look {
	const look: Look = {};
	if (typeof raw !== "object" || raw === null) return look;
	for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
		if (!isLookKey(key) || typeof value !== "string") continue;
		const read = readLookValue(key, value);
		if ("value" in read) look[key] = read.value;
	}
	return look;
}

/** Colors only: what the sidebar's small calendar takes from the vault's look. */
export const COMPACT_KEYS: LookKey[] = LOOK_FIELDS.filter((f) => f.kind === "color" && f.key !== "background" && f.key !== "border-color").map((f) => f.key);

/** The CSS variables a block sets: the vault's look, then the block's over it. */
export function lookVariables(vault: Look, block: Look, keys: readonly LookKey[] = LOOK_KEYS): Record<string, string> {
	const vars: Record<string, string> = {};
	for (const key of keys) {
		const value = block[key] ?? vault[key];
		if (value === undefined) continue;
		const field = fieldOf(key);
		if (key === "text-size") {
			// The kit's text sizes, which every rule uses, scaled from it.
			const n = Number(value);
			vars["--anvil-text-small"] = `${n}px`;
			vars["--anvil-text-smaller"] = `${Math.round(n * 0.875 * 10) / 10}px`;
			vars["--anvil-text-medium"] = `${Math.round(n * 1.15 * 10) / 10}px`;
		} else if (key === "radius") {
			vars["--anvil-radius-s"] = `${value}px`;
			vars["--anvil-radius-m"] = `${value}px`;
		} else if (field.kind === "size") vars[field.variable] = `${value}px`;
		else if (field.kind === "font") vars[field.variable] = /^var\(|,|^["']/.test(value) ? value : `"${value}"`;
		else vars[field.variable] = value;
	}
	return vars;
}

/** A size of a look, as a number, or null when nothing sets it. */
export function lookNumber(vault: Look, block: Look, key: LookKey): number | null {
	const value = block[key] ?? vault[key];
	return value === undefined ? null : Number(value);
}

/**
 * A block's lines with its look written in: its other lines kept as they were, look
 * lines it had taken out, and the new look's added at the end in the fields' order.
 */
export function writeLookLines(source: string, look: Look): string {
	const kept = source.split("\n").filter((line) => {
		const colon = line.indexOf(":");
		return colon < 1 || !isLookKey(line.slice(0, colon).trim().toLowerCase());
	});
	while (kept.length && !kept[kept.length - 1].trim()) kept.pop();
	for (const field of LOOK_FIELDS) {
		const value = look[field.key];
		if (value !== undefined) kept.push(`${field.key}: ${value}`);
	}
	return kept.join("\n");
}
