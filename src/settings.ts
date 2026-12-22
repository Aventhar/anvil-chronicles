/**
 * Anvil-Chronicles' saved settings, and reading older or damaged ones. Each new
 * setting gets a default here; `dataVersion` rises only when an old value needs
 * changing. Plain code, no Obsidian.
 */

import { DEFAULT_ANVIL_FOLDER, cleanAnvilFolder } from "./kit/folders";
import { SUITE_PREFIX, prefixProblem } from "./kit/properties";
import { Look, cleanLook } from "./views/look";
import { SavedStyle, cleanSavedStyles } from "./saved-styles";

export { SUITE_PREFIX, prefixProblem };

export const DATA_VERSION = 2;

/** Where the block editor opens, as Anvil-Landmarks' scene editor. */
export type EditorMode = "modal" | "window" | "tab";

const EDITOR_MODES: EditorMode[] = ["modal", "window", "tab"];

/** The properties a note gives its dates in. Each is a list: the first found is used. */
export interface PropertyNames {
	date: string[];
	end: string[];
	calendar: string[];
	/** How a note's event repeats: "every year" for a birthday. */
	repeat: string[];
	/** The color of a note's event, over the block's event color. */
	color: string[];
}

export interface ChroniclesData {
	dataVersion: number;
	/** Follow Anvil-Tools' Anvil folder, as SUITE.md asks of every plugin. On by default. */
	useToolsFolder: boolean;
	/** The Anvil folder: Anvil-Tools' while following it, else this plugin's own. */
	folder: string;
	/** The calendar a note or block without one is in, by name. Empty: the first there is. */
	defaultCalendar: string;
	properties: PropertyNames;
	/** What the properties Chronicles owns start with, as in every Anvil plugin. */
	propertyPrefix: string;
	/** Where every block's toolbar sits. */
	toolbar: "above" | "below";
	/** Where the block editor opens: a dialog, a window of its own, or a tab. */
	editorMode: EditorMode;
	/** How every block looks, unless it says otherwise. Empty: the theme's. */
	look: Look;
	/** Named styles a block picks with `style: Name`, over the style of every block. */
	styles: SavedStyle[];
}

/** Each property's name after the prefix. */
export const PROPERTY_ENDS: Record<keyof PropertyNames, string> = { date: "date", end: "end", calendar: "calendar", repeat: "repeat", color: "color" };

export const DEFAULT_PROPERTIES: PropertyNames = { date: ["anv-date"], end: ["anv-end"], calendar: ["anv-calendar"], repeat: ["anv-repeat"], color: ["anv-color"] };

/**
 * Changes the prefix. A property whose first name is the old prefix's takes the new
 * one first, and keeps the old one after it, still read: no note is left behind.
 */
export function setPropertyPrefix(data: ChroniclesData, given: string): string | null {
	const prefix = given.trim();
	if (prefix === data.propertyPrefix) return null;
	const problem = prefixProblem(prefix);
	if (problem) return problem;
	for (const key of Object.keys(PROPERTY_ENDS) as (keyof PropertyNames)[]) {
		const list = data.properties[key];
		if (list[0] !== data.propertyPrefix + PROPERTY_ENDS[key]) continue;
		const now = prefix + PROPERTY_ENDS[key];
		data.properties[key] = [now, ...list.filter((n) => n.toLowerCase() !== now.toLowerCase())];
	}
	data.propertyPrefix = prefix;
	return null;
}

/** Version 1's defaults, before the anv- prefix: still these, they become the new ones. */
const FIRST_DEFAULTS: Omit<PropertyNames, "repeat" | "color"> = { date: ["date"], end: ["end"], calendar: ["calendar"] };

export function defaultData(): ChroniclesData {
	return {
		dataVersion: DATA_VERSION,
		useToolsFolder: true,
		folder: DEFAULT_ANVIL_FOLDER,
		defaultCalendar: "",
		properties: structuredClone(DEFAULT_PROPERTIES),
		propertyPrefix: SUITE_PREFIX,
		toolbar: "above",
		editorMode: "modal",
		look: {},
		styles: [],
	};
}

/** Property names as typed: "date, fc-date" → ["date", "fc-date"], each once, none empty. */
export function parsePropertyNames(text: string): string[] {
	const names: string[] = [];
	for (const raw of text.split(/[,\n]/)) {
		const name = raw.trim();
		if (name && !names.some((n) => n.toLowerCase() === name.toLowerCase())) names.push(name);
	}
	return names;
}

const names = (value: unknown, fallback: string[]): string[] => {
	const list = Array.isArray(value) ? parsePropertyNames(value.filter((v) => typeof v === "string").join(",")) : [];
	return list.length ? list : [...fallback];
};

/**
 * Settings as saved, over the defaults. Anything unreadable gets its default; keys this
 * version doesn't know, saved by a newer one, are kept, since this is what's written back.
 */
export function loadSettings(saved: unknown): ChroniclesData {
	const data = defaultData();
	if (typeof saved !== "object" || saved === null) return data;
	const s = saved as Partial<Record<keyof ChroniclesData, unknown>>;
	if (typeof s.useToolsFolder === "boolean") data.useToolsFolder = s.useToolsFolder;
	data.folder = cleanAnvilFolder(s.folder);
	if (typeof s.defaultCalendar === "string") data.defaultCalendar = s.defaultCalendar;
	const props = (typeof s.properties === "object" && s.properties !== null ? s.properties : {}) as Partial<Record<keyof PropertyNames, unknown>>;
	data.properties = {
		date: names(props.date, DEFAULT_PROPERTIES.date),
		end: names(props.end, DEFAULT_PROPERTIES.end),
		calendar: names(props.calendar, DEFAULT_PROPERTIES.calendar),
		repeat: names(props.repeat, DEFAULT_PROPERTIES.repeat),
		color: names(props.color, DEFAULT_PROPERTIES.color),
	};
	if (typeof s.propertyPrefix === "string" && !prefixProblem(s.propertyPrefix)) {
		data.propertyPrefix = s.propertyPrefix;
		// A property added since the prefix was changed takes the prefix too.
		if (props.color === undefined) data.properties.color = [`${data.propertyPrefix}color`];
	}
	if (s.toolbar === "above" || s.toolbar === "below") data.toolbar = s.toolbar;
	if (EDITOR_MODES.includes(s.editorMode as EditorMode)) data.editorMode = s.editorMode as EditorMode;
	data.look = cleanLook(s.look);
	data.styles = cleanSavedStyles(s.styles);
	const saidVersion = typeof s.dataVersion === "number" ? s.dataVersion : DATA_VERSION;
	if (saidVersion < 2) {
		for (const key of ["date", "end", "calendar"] as const) {
			if (data.properties[key].join() === FIRST_DEFAULTS[key].join()) data.properties[key] = [...DEFAULT_PROPERTIES[key]];
		}
	}
	data.dataVersion = Math.max(typeof s.dataVersion === "number" ? s.dataVersion : DATA_VERSION, DATA_VERSION);
	return Object.assign({}, saved, data);
}
