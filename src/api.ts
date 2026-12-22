/**
 * What Anvil-Chronicles offers the rest of the suite (anvil-kit's contracts/chronicles):
 * dates in the vault's calendars, read and written in each calendar's own words.
 */

import type { Component } from "obsidian";
import { AnvilChroniclesApi, CHRONICLES_API_VERSION, CHRONICLES_PLUGIN_ID, ChroniclesDate } from "./kit/contracts/chronicles";
import type { StoredCalendar } from "./calendar/store";
import { Moment, formatDate, parseDate, todayIn } from "./calendar/dates";

export interface ChroniclesApiHost {
	version: string;
	/** The vault's calendars. */
	all(): StoredCalendar[];
	/** The default calendar, or null with none. */
	defaultCalendar(): StoredCalendar | null;
	/** A calendar by name; the default for an empty name. */
	calendarNamed(name: string): StoredCalendar | null;
	/** Calls back when calendars or the default change; returns a function that stops it. */
	onChange(callback: () => void): () => void;
}

const dateOf = (stored: StoredCalendar, moment: Moment): ChroniclesDate => ({
	calendar: stored.calendar.name,
	day: moment.day,
	precision: moment.precision,
	...(moment.minutes !== undefined ? { minutes: moment.minutes } : {}),
	text: formatDate(stored.calendar, moment),
});

export function chroniclesApi(host: ChroniclesApiHost): AnvilChroniclesApi {
	const named = (name?: string): StoredCalendar | null => host.calendarNamed(name?.trim() ?? "");
	return {
		plugin: CHRONICLES_PLUGIN_ID,
		pluginVersion: host.version,
		apiVersion: CHRONICLES_API_VERSION,
		calendars: () => {
			const first = host.defaultCalendar();
			const names = host.all().map((s) => s.calendar.name);
			return first ? [first.calendar.name, ...names.filter((n) => n !== first.calendar.name)] : names;
		},
		defaultCalendar: () => host.defaultCalendar()?.calendar.name ?? null,
		parseDate: (text, calendar) => {
			const stored = named(calendar);
			const moment = stored ? parseDate(stored.calendar, text) : null;
			return stored && moment ? dateOf(stored, moment) : null;
		},
		formatDay: (day, calendar) => {
			const stored = named(calendar);
			return stored && Number.isFinite(day) ? formatDate(stored.calendar, { day: Math.floor(day), precision: "day" }) : null;
		},
		today: (calendar) => {
			const stored = named(calendar);
			const moment = stored ? todayIn(stored.calendar) : null;
			return stored && moment ? dateOf(stored, moment) : null;
		},
		onCalendarsChanged: (callback: () => void, owner: Component) => owner.register(host.onChange(callback)),
	};
}
