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
	"header-background",
	"cell-background",
	"cell-height",
	"today-color",
	"highlight-color",
	"event-color",
	"span-color",
	"holiday-color",
	"line-color",
	"dot-color",
	"line-width",
	"dot-size",
	"row-height",
	"background",
	"border-color",
	"padding",
	"radius",
] as const;

export type LookKey = (typeof LOOK_KEYS)[number];

/** A look: the keys it sets, each as written. What it leaves out follows what's under it. */
export type Look = Partial<Record<LookKey, string>>;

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
}

const color = (key: LookKey, group: string, name: string, desc: string, theme: string, variable = `--ac-${key.replace(/-color$/, "")}`): LookField => ({
	key,
	group,
	name,
	desc,
	kind: "color",
	variable,
	theme,
});

const size = (key: LookKey, group: string, name: string, desc: string, min: number, max: number, theme: string): LookField => ({
	key,
	group,
	name,
	desc,
	kind: "size",
	variable: `--ac-${key}`,
	min,
	max,
	theme,
});

export const LOOK_FIELDS: LookField[] = [
	{ key: "font", group: "Text", name: "Font", desc: "The font of everything in the block.", kind: "font", variable: "--ac-font", theme: "the note's font" },
	size("text-size", "Text", "Text size", "In pixels.", 8, 40, "the theme's small text"),
	color("text-color", "Text", "Text color", "Event names in lists, and other plain text.", "the theme's text color", "--ac-text"),
	color("muted-color", "Text", "Quiet text color", "Dates, weekday names, day numbers and moons.", "the theme's muted text", "--anvil-muted"),
	color("heading-color", "Text", "Heading color", "The block's title, and the month or year at the top.", "the theme's text color"),

	color("header-background", "Days", "Header background", "Behind weekday names, festival days, days outside the month and a scaled timeline's axis.", "the theme's panel color", "--anvil-panel"),
	color("cell-background", "Days", "Day background", "Behind each day of a month or week.", "none", "--ac-cell"),
	size("cell-height", "Days", "Day height", "The least height of a day in a month or week, in pixels.", 20, 400, "a height to suit the view"),
	color("today-color", "Days", "Today", "The ring around today, and a scaled timeline's line for now.", "the theme's accent color"),
	color("highlight-color", "Days", "Highlight", "Days with events in a year, and a note's own days in the sidebar.", "the theme's accent color, faint"),

	color("event-color", "Events", "Event color", "Links to events, and their dots and bars unless Dot color says otherwise.", "the theme's link color"),
	color("span-color", "Events", "Lasting events", "The bars of events that lasted, on a scaled timeline.", "the theme's accent color, faint"),
	color("holiday-color", "Events", "Holidays", "A calendar's holidays without a color of their own.", "the theme's link color", "--ac-holidays"),

	color("line-color", "Lines", "Line color", "A timeline's line, a scaled timeline's axis and marks, and the lines between days.", "the theme's border color"),
	color("dot-color", "Lines", "Dot color", "The dots and bars of events on timelines.", "the event color", "--ac-dot-color"),
	size("line-width", "Lines", "Timeline line width", "In pixels: a timeline's line or axis, and the rings of its dots.", 0, 12, "2 pixels"),
	size("dot-size", "Lines", "Dot size", "In pixels: the dots of events on timelines.", 4, 40, "10 pixels"),
	size("row-height", "Lines", "Row height", "In pixels: each row of a scaled timeline.", 16, 120, "26 pixels"),

	color("background", "Frame", "Background", "Behind the whole block.", "none", "--ac-background"),
	color("border-color", "Frame", "Border", "A line around the whole block.", "none", "--ac-border"),
	size("padding", "Frame", "Padding", "Space inside the block's edge, in pixels.", 0, 120, "none"),
	size("radius", "Frame", "Corners", "How round the block's and bars' corners are, in pixels.", 0, 60, "the theme's"),
];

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
