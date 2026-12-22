import { describe, expect, it } from "vitest";
import type { Component } from "obsidian";
import { chroniclesApi } from "../src/api";
import { readCalendar } from "../src/calendar/model";
import { GREGORIAN, REACH } from "../src/calendar/samples";
import type { StoredCalendar } from "../src/calendar/store";

const stored = (raw: unknown, path: string): StoredCalendar => ({ path, ...readCalendar(raw) });
const greg = stored(structuredClone(GREGORIAN), "Calendars/Gregorian.json");
const reach = stored(structuredClone(REACH), "Calendars/Reach.json");

function api(defaultName = "") {
	const listeners = new Set<() => void>();
	const all = [greg, reach];
	const byName = (n: string) => all.find((s) => s.calendar.name.toLowerCase() === n.toLowerCase()) ?? null;
	const def = () => (defaultName ? byName(defaultName) : all[0]);
	return {
		listeners,
		api: chroniclesApi({
			version: "0.0.0",
			all: () => all,
			defaultCalendar: def,
			calendarNamed: (n) => (n ? byName(n) : def()),
			onChange: (cb) => {
				listeners.add(cb);
				return () => listeners.delete(cb);
			},
		}),
	};
}

describe("the Chronicles API", () => {
	it("lists calendars with the default first", () => {
		expect(api(reach.calendar.name).api.calendars()[0]).toBe(reach.calendar.name);
		expect(api().api.defaultCalendar()).toBe(greg.calendar.name);
	});

	it("reads and writes dates in a calendar's own words", () => {
		const { api: a } = api();
		const date = a.parseDate("2024-05-01");
		expect(date?.calendar).toBe(greg.calendar.name);
		expect(date?.precision).toBe("day");
		expect(a.formatDay(date!.day)).toBe(date!.text);
		expect(a.formatDay(date!.day + 1)).not.toBe(date!.text);
		expect(a.parseDate("not a date")).toBeNull();
		expect(a.parseDate("2024-05-01", "No such calendar")).toBeNull();
		expect(a.formatDay(1, "No such calendar")).toBeNull();
	});

	it("stops calling back when its owner unloads", () => {
		const { api: a, listeners } = api();
		const cleanups: Array<() => unknown> = [];
		const owner = { register: (fn: () => unknown) => cleanups.push(fn) } as unknown as Component;
		a.onCalendarsChanged(() => {}, owner);
		expect(listeners.size).toBe(1);
		for (const fn of cleanups) fn();
		expect(listeners.size).toBe(0);
	});
});
