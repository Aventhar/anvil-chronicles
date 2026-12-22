import { describe, expect, it } from "vitest";
import { firstWeekdayAfterRemoving, firstWeekdayAfterSwapping, freeCalendarName, readCalendar } from "../src/calendar/model";
import { weekdayOf } from "../src/calendar/reckon";
import { loadSettings } from "../src/settings";
import { dateProblem } from "../src/views/spec";
import { lookFieldApplies } from "../src/views/look";
import { GREGORIAN } from "../src/calendar/samples";

describe("the week, as weekdays are taken out or moved", () => {
	const week = (names: string[], first: number) =>
		readCalendar({ name: "W", months: [{ name: "Only", days: 30 }], weekdays: names.map((name) => ({ name })), firstWeekday: first }).calendar;
	const firstDayName = (names: string[], first: number): string => {
		const calendar = week(names, first);
		return calendar.weekdays[weekdayOf(calendar, 0) ?? 0].name;
	};

	it("keeps year 1 on its weekday when one before it goes", () => {
		const names = ["Sun", "Mon", "Tue", "Wed"];
		expect(firstDayName(names, 2)).toBe("Tue");
		const first = firstWeekdayAfterRemoving(2, 0, 3);
		expect(firstDayName(["Mon", "Tue", "Wed"], first)).toBe("Tue");
	});

	it("keeps it when one after it goes, and gives it the next when its own goes", () => {
		expect(firstWeekdayAfterRemoving(1, 3, 3)).toBe(1);
		expect(firstWeekdayAfterRemoving(1, 1, 3)).toBe(1);
		expect(firstWeekdayAfterRemoving(3, 3, 3)).toBe(0);
		expect(firstWeekdayAfterRemoving(0, 0, 0)).toBe(0);
	});

	it("follows its weekday when two change places", () => {
		expect(firstWeekdayAfterSwapping(2, 1, 2)).toBe(1);
		expect(firstWeekdayAfterSwapping(1, 1, 2)).toBe(2);
		expect(firstWeekdayAfterSwapping(4, 1, 2)).toBe(4);
	});
});

describe("a new calendar's name", () => {
	it("is one not taken, capitals ignored", () => {
		expect(freeCalendarName("Gregorian", [])).toBe("Gregorian");
		expect(freeCalendarName("Gregorian", ["gregorian", "Gregorian 2"])).toBe("Gregorian 3");
	});
});

describe("settings saved by a newer version", () => {
	it("keep what this version doesn't know", () => {
		const data = loadSettings({ dataVersion: 9, toolbar: "below", somethingNew: { a: 1 } }) as unknown as Record<string, unknown>;
		expect(data.somethingNew).toEqual({ a: 1 });
		expect(data.dataVersion).toBe(9);
		expect(data.toolbar).toBe("below");
	});
});

describe("a block's date", () => {
	const calendar = readCalendar(structuredClone(GREGORIAN)).calendar;
	it("is said at once when its calendar can't read it", () => {
		expect(dateProblem(calendar, "")).toBeNull();
		expect(dateProblem(calendar, "July 1969")).toBeNull();
		expect(dateProblem(calendar, "Thawmoot 3")).toMatch(/isn't a date in Gregorian/);
	});
});

describe("the style window's fields", () => {
	it("shows a grid's and a picture's own fields only with a grid or a picture", () => {
		expect(lookFieldApplies("pattern-size", {})).toBe(false);
		expect(lookFieldApplies("pattern-size", { pattern: "squares" })).toBe(true);
		expect(lookFieldApplies("pattern-hex", { pattern: "squares" })).toBe(false);
		expect(lookFieldApplies("pattern-hex", {}, { pattern: "hexes" })).toBe(true);
		expect(lookFieldApplies("pattern-color", { pattern: "none" }, { pattern: "hexes" })).toBe(false);
		expect(lookFieldApplies("picture-fade", {})).toBe(false);
		expect(lookFieldApplies("picture-fit", {}, { picture: "map.png" })).toBe(true);
		expect(lookFieldApplies("pattern", {})).toBe(true);
	});
});
