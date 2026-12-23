/**
 * How blocks look: colors, fonts and sizes, set for the vault in settings and for a
 * block in its own lines, over the vault's. Each is a CSS variable on the block, which
 * styles.css reads with the theme's look as the fallback, so anything left unset
 * follows the vault's and then the theme. Plain code, no Obsidian.
 */

import { readFrameSlice } from "../kit/frames";
import { PatternSpec, patternTile } from "./pattern";

/**
 * A block line's value without the quotes around it: only when one pair wraps it all,
 * so a font list such as "Palatino Linotype", Georgia keeps its own.
 */
export function unquote(text: string): string {
	const value = text.trim();
	const quote = value[0];
	if (value.length >= 2 && (quote === '"' || quote === "'") && value.endsWith(quote) && !value.slice(1, -1).includes(quote)) return value.slice(1, -1);
	return value;
}

export type LookKind = "color" | "size" | "font" | "choice" | "percent" | "count" | "picture" | "slice";

export const LOOK_KEYS = [
	"font",
	"heading-font",
	"text-size",
	"heading-size",
	"text-color",
	"muted-color",
	"heading-color",
	"heading-case",
	"event-color",
	"event-weight",
	"date-color",
	"holiday-color",
	"grid-color",
	"grid-width",
	"header-background",
	"weekday-color",
	"cell-background",
	"cell-height",
	"cell-gap",
	"chip-background",
	"events-per-day",
	"today-color",
	"today-background",
	"highlight-color",
	"moons",
	"moon-detail",
	"timeline-layout",
	"date-place",
	"list-spacing",
	"card-background",
	"card-border",
	"line-color",
	"line-width",
	"line-style",
	"line-gap",
	"axis-gap",
	"line-edge-color",
	"dot-color",
	"dot-size",
	"dot-shape",
	"dot-fill",
	"dot-border-color",
	"dot-border-width",
	"span-color",
	"bar-border-color",
	"bar-height",
	"row-height",
	"event-names",
	"label-background",
	"axis-background",
	"axis-text-color",
	"rule-color",
	"now-color",
	"now-width",
	"now-style",
	"picked-line",
	"picked-color",
	"picked-width",
	"picked-style",
	"scale-direction",
	"axis-place",
	"axis-padding",
	"scale-height",
	"background",
	"picture",
	"picture-fit",
	"picture-fade",
	"pattern",
	"pattern-style",
	"pattern-hex",
	"pattern-size",
	"pattern-color",
	"pattern-width",
	"pattern-opacity",
	"border-color",
	"border-width",
	"border-style",
	"radius",
	"padding",
	"shadow",
	"strip-background",
	"frame-picture",
	"frame-slice",
	"frame-repeat",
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
	/** For a size, a percent or a count: the numbers allowed. */
	min?: number;
	max?: number;
	/** What it follows when nothing sets it, in words. */
	theme: string;
	/** The views it changes. */
	places: LookPlace[];
	/** For a choice: each value as written, and as the menu shows it. */
	choices?: Array<[string, string]>;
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

const choice = (key: LookKey, group: string, name: string, desc: string, choices: Array<[string, string]>, theme: string, places: LookPlace[] = ALL): LookField => ({
	key,
	group,
	name,
	desc,
	kind: "choice",
	variable: `--ac-${key}`,
	theme,
	places,
	choices,
});

export const LOOK_FIELDS: LookField[] = [
	{ key: "font", group: "Text", name: "Text font", desc: "All the text in the block, unless the title font is set.", kind: "font", variable: "--ac-font", theme: "the note's font", places: ALL },
	{ key: "heading-font", group: "Text", name: "Title font", desc: "The block's title, the month or year at its top, and a year's month names.", kind: "font", variable: "--ac-heading-font", theme: "the text font", places: ALL },
	size("text-size", "Text", "Text size", "In pixels. Titles and small text grow and shrink with it.", 8, 40, "the theme's small text", ALL),
	size("heading-size", "Text", "Title size", "In pixels: the block's title and the month or year at its top.", 8, 72, "a little larger than the text", ALL),
	color("text-color", "Text", "Text color", "Text that isn't a link, a date or a title.", "the theme's text color", "--ac-text", ALL),
	color("muted-color", "Text", "Label color", "The quieter text: dates beside events, weekday names, day numbers, moons, and a timeline's years.", "the theme's muted text", "--anvil-muted", ALL),
	color("heading-color", "Text", "Title color", "The block's title, and the month or year at its top.", "the theme's text color", "--ac-heading", ALL),
	choice(
		"heading-case",
		"Text",
		"Title letter case",
		"How the block's title and the month or year at its top are written.",
		[
			["normal", "As written"],
			["uppercase", "Capitals"],
			["small-caps", "Small capitals"],
			["capitalize", "Each word capitalized"],
		],
		"as written"
	),
	color("event-color", "Text", "Event color", "The names of events, which open their notes. On timelines, dots take this color too, unless the dot color is set. A note's own event color comes first.", "the theme's link color", "--ac-event", ALL),
	choice(
		"event-weight",
		"Text",
		"Event text weight",
		"How heavy the names of events are.",
		[
			["normal", "Regular"],
			["medium", "Medium"],
			["bold", "Bold"],
		],
		"regular"
	),
	color("date-color", "Text", "Event date color", "The dates beside events on a timeline, in a day, and above a month.", "the label color", "--ac-date", ["day", "week", "month", "list"]),
	color("holiday-color", "Text", "Holiday color", "A calendar's holidays, when a holiday has no color of its own.", "the theme's link color", "--ac-holidays", ["day", "week", "month"]),

	color("grid-color", "Calendars", "Divider color", "The lines between days, and between a day's events.", "the theme's border color", "--ac-grid", CALENDARS),
	size("grid-width", "Calendars", "Divider thickness", "In pixels: the lines between days; 0 for none.", 0, 8, "1 pixel", ["week", "month"]),
	color("header-background", "Calendars", "Header color", "Behind the weekday names, festival days, and days from the month before or after.", "the theme's panel color", "--anvil-panel", ["week", "month"]),
	color("weekday-color", "Calendars", "Weekday name color", "The names of the days of the week, above a month, a week and a year's months.", "the label color", "--ac-weekday", ["week", "month", "year"]),
	color("cell-background", "Calendars", "Day color", "Behind each day of a month or a week.", "none", "--ac-cell", ["week", "month"]),
	size("cell-height", "Calendars", "Day height", "In pixels: the least height of a day in a month or a week. Days with more events grow.", 20, 400, "a height to suit the view", ["week", "month"]),
	size("cell-gap", "Calendars", "Day spacing", "In pixels: room between the days of a month or a week, each then a tile of its own; 0 for none.", 0, 24, "none", ["week", "month"]),
	color("chip-background", "Calendars", "Event background color", "Behind each event's name in a day of a month or a week, as a tag.", "none", "--ac-chip", ["week", "month"]),
	{ key: "events-per-day", group: "Calendars", name: "Events shown per day", desc: "How many events a day of a month lists before + more.", kind: "count", variable: "", min: 1, max: 12, theme: "3", places: ["month"] },
	color("today-color", "Calendars", "Today color", "The ring around today, and its day number.", "the theme's accent color", "--ac-today", ["week", "month", "year"]),
	color("today-background", "Calendars", "Today background color", "Behind today, in a month, a week or a year.", "none", "--ac-today-back", ["week", "month", "year"]),
	color("highlight-color", "Calendars", "Event day color", "The fill of a year's days that have events, and of a note's own days in the sidebar.", "the theme's accent color, faint", "--ac-highlight", ["year"]),
	choice(
		"moons",
		"Calendars",
		"Moon visibility",
		"The calendar's moons, beside each day.",
		[
			["show", "Shown"],
			["hide", "Hidden"],
		],
		"shown",
		["day", "week", "month"]
	),
	choice(
		"moon-detail",
		"Calendars",
		"Moon detail",
		"What a day's moons show besides themselves, in a month or a week.",
		[
			["hover", "Magnified with its phase, when pointed at"],
			["magnify", "Magnified, when pointed at"],
			["always", "Its phase written beside it"],
			["none", "Nothing more"],
		],
		"magnified with its phase, when pointed at",
		["week", "month"]
	),

	choice(
		"timeline-layout",
		"Timelines",
		"Timeline layout",
		"Where the line runs, and which side its events sit on.",
		[
			["left", "Line on the left"],
			["right", "Line on the right"],
			["alternate", "Line in the middle, events on alternating sides"],
		],
		"line on the left",
		["list"]
	),
	choice(
		"date-place",
		"Timelines",
		"Event date placement",
		"Where each event's date sits.",
		[
			["above", "Above its name"],
			["beside", "Beside its name"],
			["hidden", "Hidden"],
		],
		"above its name",
		["list"]
	),
	size("list-spacing", "Timelines", "Event spacing", "In pixels: room between one event and the next.", 0, 80, "a little", ["list"]),
	color("card-background", "Timelines", "Event card color", "Each event in a card of its own, filled with this color.", "none", "--ac-card", ["list"]),
	color("card-border", "Timelines", "Event card border color", "A line around each event's card.", "none", "--ac-card-border", ["list"]),
	color("line-color", "Timelines", "Line color", "The line down a timeline; on a timeline to scale, the line under the dates, the year marks and the frame.", "the theme's border color", "--ac-line", TIMELINES),
	size("line-width", "Timelines", "Line thickness", "In pixels: the line down a timeline or along a timeline to scale's dates, and its year marks.", 0, 40, "2 pixels", TIMELINES),
	choice(
		"line-style",
		"Timelines",
		"Line style",
		"How the line down a timeline, and along a timeline to scale's dates, is drawn. Double wants a thickness of 3 pixels or more.",
		[
			["solid", "Solid"],
			["dashed", "Dashed"],
			["dotted", "Dotted"],
			["double", "Double"],
		],
		"solid",
		TIMELINES
	),
	size("line-gap", "Timelines", "Line to events spacing", "In pixels: room between the line and its events.", 0, 120, "a little", TIMELINES),
	size("axis-gap", "Timelines", "Line to dates spacing", "In pixels: room between the line and the strip of dates on a timeline to scale.", 0, 120, "none", ["scale"]),
	color("line-edge-color", "Timelines", "Line edge color", "A thin edge along both sides of the line, so it stands out from what's behind it.", "none", "--ac-line-edge", TIMELINES),
	color("dot-color", "Timelines", "Dot color", "Each event's dot, and the bar of an event that lasted (its edge, on a timeline to scale).", "the event color", "--ac-dot-color", TIMELINES),
	size("dot-size", "Timelines", "Dot size", "In pixels: each event's dot. A timeline makes room beside its line for big dots.", 4, 40, "10 pixels", TIMELINES),
	choice(
		"dot-shape",
		"Timelines",
		"Dot shape",
		"The shape of each event's dot.",
		[
			["circle", "Circle"],
			["square", "Square"],
			["diamond", "Diamond"],
		],
		"circle",
		TIMELINES
	),
	choice(
		"dot-fill",
		"Timelines",
		"Dot fill",
		"A ring with the page showing through, or solid.",
		[
			["hollow", "Hollow"],
			["filled", "Filled"],
		],
		"hollow",
		TIMELINES
	),
	color("dot-border-color", "Timelines", "Dot border color", "The ring around each dot. Filled dots are the dot color inside it.", "the dot color", "--ac-dot-border", TIMELINES),
	size("dot-border-width", "Timelines", "Dot border thickness", "In pixels: the ring around each dot.", 0, 20, "the line thickness, up to 6 pixels", TIMELINES),
	color("span-color", "Timelines", "Bar color", "Inside the bar of an event that lasted, on a timeline to scale.", "the theme's accent color, faint", "--ac-span", ["scale"]),
	color("bar-border-color", "Timelines", "Bar border color", "A line around the bar of an event that lasted.", "none", "--ac-bar-border", TIMELINES),
	size("bar-height", "Timelines", "Bar thickness", "In pixels: the bar of an event that lasted, on a timeline to scale.", 2, 60, "its row's height, less a little", ["scale"]),
	size("row-height", "Timelines", "Row spacing", "In pixels: the height of each row of events on a timeline to scale.", 16, 120, "26 pixels", ["scale"]),
	choice(
		"event-names",
		"Timelines",
		"Event names",
		"Whether each event's name is written beside it on a timeline to scale, or shows as a label when its dot or bar is pointed at, clicked or tapped.",
		[
			["shown", "Shown beside each event"],
			["hover", "Hidden until pointed at or tapped"],
		],
		"shown beside each event",
		["scale"]
	),
	color("label-background", "Timelines", "Event name background color", "Behind each event's name on a timeline to scale, so it reads over a picture or a grid.", "none", "--ac-label-back", ["scale"]),
	color("axis-background", "Timelines", "Date strip color", "Behind the dates along the top of a timeline to scale.", "the header color", "--ac-axis", ["scale"]),
	color("axis-text-color", "Timelines", "Date strip text color", "The dates along the top of a timeline to scale.", "the label color", "--ac-axis-text", ["scale"]),
	color("rule-color", "Timelines", "Year line color", "The dashed lines down a timeline to scale at each year, or each month or day as it's zoomed.", "the line color", "--ac-rule", ["scale"]),
	color("now-color", "Timelines", "Today line color", "The line for today on a timeline to scale.", "the today color", "--ac-now", ["scale"]),
	size("now-width", "Timelines", "Today line thickness", "In pixels: the line for today on a timeline to scale.", 1, 40, "2 pixels", ["scale"]),
	choice(
		"now-style",
		"Timelines",
		"Today line style",
		"How the line for today is drawn. Double wants a thickness of 3 pixels or more.",
		[
			["solid", "Solid"],
			["dashed", "Dashed"],
			["dotted", "Dotted"],
			["double", "Double"],
		],
		"solid",
		["scale"]
	),
	choice(
		"picked-line",
		"Timelines",
		"Selected line",
		"A line like today's at the event you've clicked or tapped on a timeline to scale, or picked out in the block editor; for one that lasted, at its end too.",
		[
			["shown", "Shown"],
			["hidden", "Hidden"],
		],
		"shown",
		["scale"]
	),
	color("picked-color", "Timelines", "Selected line color", "The line at the selected event.", "the theme's accent color", "--ac-picked", ["scale"]),
	size("picked-width", "Timelines", "Selected line thickness", "In pixels: the line at the selected event.", 1, 40, "2 pixels", ["scale"]),
	choice(
		"picked-style",
		"Timelines",
		"Selected line style",
		"How the line at the selected event is drawn. Double wants a thickness of 3 pixels or more.",
		[
			["solid", "Solid"],
			["dashed", "Dashed"],
			["dotted", "Dotted"],
			["double", "Double"],
		],
		"dashed",
		["scale"]
	),
	choice(
		"scale-direction",
		"Timelines",
		"Time direction",
		"Which way time runs on a timeline to scale.",
		[
			["across", "Across, left to right"],
			["down", "Down, top to bottom"],
		],
		"across, left to right",
		["scale"]
	),
	choice(
		"axis-place",
		"Timelines",
		"Date strip placement",
		"Where the strip of dates and its line sit on a timeline to scale, and so which side its events are on.",
		[
			["start", "At the top, or on the left when time runs down"],
			["middle", "In the middle, events on both sides"],
			["end", "At the bottom, or on the right when time runs down"],
		],
		"at the top",
		["scale"]
	),
	size("axis-padding", "Timelines", "Date strip padding", "In pixels: room inside the strip of dates on a timeline to scale, around them.", 0, 60, "a little", ["scale"]),
	size("scale-height", "Timelines", "Timeline height", "In pixels: how tall a timeline to scale is when time runs down. It can run past the bottom of the screen: the page scrolls past it.", 160, 20000, "480 pixels", ["scale"]),

	color("background", "Background", "Background color", "Behind the calendar or timeline itself: not the block's title and toolbar.", "none", "--ac-background", ALL),
	{ key: "picture", group: "Background", name: "Picture", desc: "A picture from the vault behind the calendar or timeline, such as a map or parchment.", kind: "picture", variable: "--ac-picture", theme: "none", places: ALL },
	choice("picture-fit", "Background", "Picture fit", "How the picture fills the block.", [["fill", "Fill, cropping the edges"], ["fit", "Fit, whole"], ["tile", "Tile, repeated"]], "fill"),
	{ key: "picture-fade", group: "Background", name: "Picture fade", desc: "How far the picture fades into the background color, so text over it reads: 0 shows it as it is.", kind: "percent", variable: "--ac-picture-opacity", min: 0, max: 95, theme: "0", places: ALL },
	choice("pattern", "Background", "Grid", "A grid behind the block, as on an Anvil-Landmarks scene.", [["none", "None"], ["squares", "Squares"], ["hexes", "Hexes"], ["triangles", "Triangles"]], "none"),
	choice("pattern-style", "Background", "Grid drawn as", "Its lines, or dots where the lines meet.", [["lines", "Lines"], ["dots", "Dots"]], "lines"),
	choice("pattern-hex", "Background", "Hex grid", "Which way up a grid of hexes sits.", [["flat", "Flat side up"], ["pointy", "Point up"]], "flat side up"),
	size("pattern-size", "Background", "Grid cell size", "In pixels: across a square, a hex from corner to corner, or a triangle's side.", 8, 400, "40 pixels", ALL),
	color("pattern-color", "Background", "Grid color", "The background grid's lines or dots.", "the theme's faint text color", "--ac-pattern-color", ALL),
	size("pattern-width", "Background", "Grid thickness", "In pixels: its lines, or the width of its dots.", 1, 12, "1 pixel", ALL),
	{ key: "pattern-opacity", group: "Background", name: "Grid strength", desc: "How strongly the grid shows, from 5 (barely) to 100 (solid).", kind: "percent", variable: "--ac-pattern-opacity", min: 5, max: 100, theme: "30", places: ALL },
	color("border-color", "Frame", "Border color", "A line around the whole block. Setting its color, thickness or line draws it, in the theme's border color unless this is set.", "none", "--ac-border", ALL),
	size("border-width", "Frame", "Border thickness", "In pixels: the line around the block; 0 for none.", 0, 48, "1 pixel", ALL),
	choice(
		"border-style",
		"Frame",
		"Border line",
		"How the line is drawn. Double, groove and ridge want a thickness of 3 pixels or more.",
		[
			["solid", "Solid"],
			["dashed", "Dashed"],
			["dotted", "Dotted"],
			["double", "Double"],
			["groove", "Groove"],
			["ridge", "Ridge"],
		],
		"solid"
	),
	size("radius", "Frame", "Corners", "In pixels: how round corners are, the block's, its days' and its bars'.", 0, 60, "the theme's", ALL),
	size("padding", "Frame", "Padding", "In pixels: room between the block's edge and what's in it.", 0, 120, "none", ALL),
	choice(
		"shadow",
		"Frame",
		"Block shadow",
		"A shadow under the whole block, lifting it off the page. Left out of PDF exports.",
		[
			["none", "None"],
			["soft", "Soft"],
			["medium", "Medium"],
			["strong", "Strong"],
		],
		"none"
	),
	color("strip-background", "Frame", "Title bar color", "Behind the strip with the block's title and toolbar.", "none", "--ac-strip", ALL),
	{
		key: "frame-picture",
		group: "Frame",
		name: "Frame picture",
		desc: "A picture drawn around the block as its frame: an ornate border, a photo mount, a torn edge. Its corners stay as they are and its edges fill the sides. With a border thickness set, it's drawn that wide; else 24 pixels.",
		kind: "picture",
		variable: "--ac-frame",
		theme: "none",
		places: ALL,
	},
	{
		key: "frame-slice",
		group: "Frame",
		name: "Frame corners",
		desc: "How far in from the picture's edges its corners end: in its own pixels (30), or as a share of it (33%).",
		kind: "slice",
		variable: "--ac-frame-slice",
		theme: "30",
		places: ALL,
	},
	choice(
		"frame-repeat",
		"Frame",
		"Frame edges",
		"How the picture's edges fill the sides between its corners.",
		[
			["stretch", "Stretch"],
			["repeat", "Repeat"],
			["round", "Repeat, whole pieces"],
			["space", "Repeat, spaced"],
		],
		"stretch"
	),
];

/**
 * Whether a field changes anything, given what else is set: the grid's own fields only
 * with a grid, its hexes' only with hexes, the picture's only with a picture. A style
 * window hides the others. `under` is what unset fields follow: the vault's style.
 */
export function lookFieldApplies(key: LookKey, look: Look, under: Look | null = null): boolean {
	const get = (k: LookKey): string | undefined => look[k] ?? under?.[k];
	if (key === "picture-fit" || key === "picture-fade") return Boolean(get("picture"));
	if (key === "frame-slice" || key === "frame-repeat") return Boolean(get("frame-picture"));
	if (key === "pattern-hex") return get("pattern") === "hexes";
	if (key === "scale-height") return get("scale-direction") === "down";
	if (key === "picked-color" || key === "picked-width" || key === "picked-style") return get("picked-line") !== "hidden";
	if (key.startsWith("pattern-")) return ["squares", "hexes", "triangles"].includes(get("pattern") ?? "");
	return true;
}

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
	const value = unquote(text);
	if (!value) return { problem: `${field.name} is empty.` };
	if (field.kind === "size") {
		const n = Number(value.replace(/px$/i, "").trim());
		const { min = 0, max = 1000 } = field;
		if (!Number.isFinite(n) || n < min || n > max) return { problem: `${field.name} should be a number of pixels from ${min} to ${max}.` };
		return { value: String(n) };
	}
	if (field.kind === "count") {
		const n = Number(value);
		const { min = 0, max = 100 } = field;
		if (!Number.isInteger(n) || n < min || n > max) return { problem: `${field.name} should be a whole number from ${min} to ${max}.` };
		return { value: String(n) };
	}
	if (field.kind === "percent") {
		const n = Number(value.replace(/%$/, "").trim());
		const { min = 0, max = 100 } = field;
		if (!Number.isFinite(n) || n < min || n > max) return { problem: `${field.name} should be a number from ${min} to ${max}.` };
		return { value: String(n) };
	}
	if (field.kind === "slice") {
		const slice = readFrameSlice(value);
		return slice ? { value: slice } : { problem: `${field.name} should be a number of the picture's pixels, such as 30, or a share up to 50%, such as 33%.` };
	}
	if (field.kind === "choice") {
		const said = value.toLowerCase();
		const found = field.choices?.find(([v, label]) => v === said || label.toLowerCase() === said || label.toLowerCase().startsWith(`${said},`));
		if (!found) return { problem: `${field.name} should be one of: ${(field.choices ?? []).map(([v]) => v).join(", ")}.` };
		return { value: found[0] };
	}
	if (/[;{}<>]/.test(value)) return { problem: `"${value}" isn't a ${field.kind === "font" ? "font" : field.kind === "picture" ? "picture" : "color"}.` };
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
export const COMPACT_KEYS: LookKey[] = LOOK_FIELDS.filter((f) => f.kind === "color" && f.group !== "Background" && f.key !== "border-color").map((f) => f.key);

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
		} else if (key === "picture" || PATTERN_PARTS.includes(key) || FRAME_PARTS.includes(key) || CLASS_KEYS.includes(key) || field.kind === "count") {
			// The pictures' addresses are the block's to find; the grid is drawn whole below;
			// some are classes on the block (lookClasses), and a count is the views' to read.
		} else if (key === "heading-case") {
			vars["--ac-heading-transform"] = value === "uppercase" || value === "capitalize" ? value : "none";
			vars["--ac-heading-variant"] = value === "small-caps" ? "small-caps" : "normal";
		} else if (key === "event-weight") {
			vars["--ac-event-weight"] = value === "bold" ? "700" : value === "medium" ? "500" : "400";
		} else if (key === "dot-shape") {
			vars["--ac-dot-radius"] = value === "circle" ? "50%" : "1px";
			vars["--ac-dot-turn"] = value === "diamond" ? "45deg" : "0deg";
			// A diamond is a square turned: a little smaller, to stand as tall as a circle.
			vars["--ac-dot-scale"] = value === "diamond" ? "0.78" : "1";
		} else if (key === "line-gap") {
			// Down a timeline, the room beside the line is exactly this, not at least the usual.
			vars[field.variable] = `${value}px`;
			vars["--ac-gutter-least"] = "0px";
		} else if (key === "shadow") {
			const shadow = SHADOWS[value];
			if (shadow) vars["--ac-shadow"] = shadow;
		} else if (key === "picture-fit") {
			vars["--ac-picture-size"] = value === "fit" ? "contain" : value === "tile" ? "auto" : "cover";
			vars["--ac-picture-repeat"] = value === "tile" ? "repeat" : "no-repeat";
		} else if (key === "picture-fade") vars[field.variable] = String(1 - Number(value) / 100);
		else if (key === "pattern-opacity") vars[field.variable] = String(Number(value) / 100);
		else if (field.kind === "size") vars[field.variable] = `${value}px`;
		else if (field.kind === "font") vars[field.variable] = /^var\(|,|^["']/.test(value) ? value : `"${value}"`;
		else vars[field.variable] = value;
		// Fills that want room around what they're behind.
		for (const [variable, room] of PADDED[key] ?? []) vars[variable] = room;
	}
	const pattern = patternOf(vault, block);
	if (pattern && keys.includes("pattern")) {
		const tile = patternTile(pattern);
		vars["--ac-pattern"] = tile.image;
		vars["--ac-pattern-size"] = `${tile.width}px ${tile.height}px`;
	}
	return vars;
}

/** Choices drawn as a class on the block, `ac-<key>-<value>`, rather than as a variable. */
/**
 * Keys drawn as classes on the block. `dot-fill` among them: a filled dot takes its own
 * event's color, which a variable set on the block would fix to the block's.
 */
export const CLASS_KEYS: LookKey[] = ["moons", "moon-detail", "timeline-layout", "date-place", "scale-direction", "axis-place", "event-names", "picked-line", "dot-fill"];

/** A block's shadow, as each choice draws it. */
const SHADOWS: Record<string, string> = {
	soft: "0 1px 3px rgba(0, 0, 0, 0.12), 0 1px 2px rgba(0, 0, 0, 0.08)",
	medium: "0 4px 12px rgba(0, 0, 0, 0.16), 0 2px 4px rgba(0, 0, 0, 0.1)",
	strong: "0 12px 32px rgba(0, 0, 0, 0.26), 0 4px 10px rgba(0, 0, 0, 0.14)",
};

/** Colors filling something that then wants room inside: the variable for that room, and how much. */
const CARD: Array<[string, string]> = [
	["--ac-card-pad", "8px 12px"],
	["--ac-card-top", "8px"],
];
const PADDED: Partial<Record<LookKey, Array<[string, string]>>> = {
	"chip-background": [
		["--ac-chip-pad", "1px 5px"],
		["--ac-chip-gap", "2px"],
	],
	"card-background": CARD,
	"card-border": CARD,
	"label-background": [["--ac-label-pad", "0 6px"]],
	"strip-background": [["--ac-strip-pad", "6px 10px"]],
};

/** The classes a look puts on its block: its class choices, and spacing between days. */
export function lookClasses(vault: Look, block: Look): string[] {
	const get = (key: LookKey): string | undefined => block[key] ?? vault[key];
	const classes: string[] = [];
	for (const key of CLASS_KEYS) {
		const value = get(key);
		if (value) classes.push(`ac-${key}-${value}`);
	}
	if (Number(get("cell-gap") ?? 0) > 0) classes.push("has-cell-gap");
	if (get("line-edge-color")) classes.push("has-line-edge");
	return classes;
}

/** The frame picture's keys, which the block draws as a border picture (kit pictureFrameCss). */
const FRAME_PARTS: LookKey[] = ["frame-picture", "frame-slice", "frame-repeat"];

/** The grid keys drawn together, as one tile. */
const PATTERN_PARTS: LookKey[] = ["pattern", "pattern-style", "pattern-hex", "pattern-size", "pattern-width"];

/** The background grid a look asks for, or null for none. */
export function patternOf(vault: Look, block: Look): PatternSpec | null {
	const get = (key: LookKey): string | undefined => block[key] ?? vault[key];
	const shape = get("pattern");
	if (shape !== "squares" && shape !== "hexes" && shape !== "triangles") return null;
	return {
		shape,
		style: get("pattern-style") === "dots" ? "dots" : "lines",
		hex: get("pattern-hex") === "pointy" ? "pointy" : "flat",
		size: Number(get("pattern-size") ?? 40),
		width: Number(get("pattern-width") ?? 1),
	};
}

/** A key of a look as written: the block's, else the vault's. */
export function lookValue(vault: Look, block: Look, key: LookKey): string | undefined {
	return block[key] ?? vault[key];
}

/** A size of a look, as a number, or null when nothing sets it. */
export function lookNumber(vault: Look, block: Look, key: LookKey): number | null {
	const value = block[key] ?? vault[key];
	return value === undefined ? null : Number(value);
}

/**
 * A block's lines with its style written in: its other lines kept as they were, its
 * style lines taken out, and the new style's added at the end, its saved style first
 * and then its own keys in the fields' order. A `style: list` or `style: scale` line,
 * which says how a timeline is drawn, stays.
 */
export function writeLookLines(source: string, look: Look, savedStyle = ""): string {
	const kept = source.split("\n").filter((line) => {
		const colon = line.indexOf(":");
		if (colon < 1) return true;
		const key = line.slice(0, colon).trim().toLowerCase();
		if (key === "style") return ["list", "scale"].includes(line.slice(colon + 1).trim().replace(/["']/g, "").toLowerCase());
		return !isLookKey(key);
	});
	while (kept.length && !kept[kept.length - 1].trim()) kept.pop();
	if (savedStyle.trim()) kept.push(`style: ${savedStyle.trim()}`);
	for (const field of LOOK_FIELDS) {
		const value = look[field.key];
		if (value !== undefined) kept.push(`${field.key}: ${value}`);
	}
	return kept.join("\n");
}
