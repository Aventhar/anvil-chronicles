/**
 * What Anvil-Chronicles exports and imports: calendars, the vault's style for blocks,
 * and saved block styles. The files' kinds, and what an import adds, in plain code so it's tested on
 * its own; the settings tab writes and reads the files.
 */

import { ExchangeKind, importedName } from "./kit/exchange";
import { sameValue } from "./kit/same";
import { Calendar, readCalendar, writeCalendar } from "./calendar/model";
import { Look, cleanLook } from "./views/look";
import type { SavedStyle } from "./saved-styles";

const PLUGIN = "Anvil-Chronicles";

export const CALENDARS_EXCHANGE: ExchangeKind = { kind: "anvil-chronicles/calendars", format: 1, what: "calendars", plugin: PLUGIN };
export const STYLE_EXCHANGE: ExchangeKind = { kind: "anvil-chronicles/style", format: 1, what: "block styles", plugin: PLUGIN };
export const SAVED_STYLES_EXCHANGE: ExchangeKind = { kind: "anvil-chronicles/saved-styles", format: 1, what: "saved styles", plugin: PLUGIN };

/** Saved styles as they travel: each by its name, with the keys it sets. What an import adds is savedStylesToImport's. */
export function packSavedStyles(styles: SavedStyle[]): Record<string, unknown> {
	return { styles: styles.map((s) => ({ name: s.name, look: s.look })) };
}

/** Calendars as they travel: each as its file holds it. */
export function packCalendars(calendars: Calendar[]): Record<string, unknown> {
	return { calendars: calendars.map(writeCalendar) };
}

/**
 * The calendars an import adds, each as its file will hold it. One the vault has
 * already, the same, is skipped; one whose name is taken by another comes in as
 * "Name (imported)", so yours keeps its name and the notes dated in it.
 */
export function calendarsToImport(have: Calendar[], incoming: unknown): { add: Array<Record<string, unknown>>; same: number; renamed: string[] } {
	const add: Array<Record<string, unknown>> = [];
	const renamed: string[] = [];
	let same = 0;
	const names = new Set(have.map((c) => c.name.toLowerCase()));
	for (const raw of Array.isArray(incoming) ? incoming : []) {
		if (typeof raw !== "object" || raw === null) continue;
		const { calendar } = readCalendar(raw);
		const written = writeCalendar(calendar);
		const mine = have.find((c) => c.name.toLowerCase() === calendar.name.toLowerCase());
		if (mine && sameValue(writeCalendar(mine), written)) {
			same++;
			continue;
		}
		const name = importedName(calendar.name, (n) => names.has(n.toLowerCase()));
		if (name !== calendar.name) renamed.push(name);
		names.add(name.toLowerCase());
		add.push({ ...written, name });
	}
	return { add, same, renamed };
}

/** A style from a file: the lines it sets that this version knows. */
export function readStyle(raw: unknown): Look {
	return cleanLook(raw);
}
