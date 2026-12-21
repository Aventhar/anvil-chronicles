import { describe, expect, it } from "vitest";
import { readCalendar } from "../src/calendar/model";
import { formatDate, parseDate, type Moment } from "../src/calendar/dates";
import { moonPhase, phaseIndex, toDay, weekdayOf, yearStart } from "../src/calendar/reckon";
import { parseRepeat, repeatDays, type Repeat } from "../src/calendar/repeat";
import { GREGORIAN, REACH } from "../src/calendar/samples";
import { occurrencesBetween, type ChronicleEvent } from "../src/events/events";

const greg = readCalendar(GREGORIAN).calendar;
const reach = readCalendar(REACH).calendar;

const rule = (calendar = greg, text: string, anchored = true): Repeat => {
	const read = parseRepeat(calendar, text, { anchored });
	if ("problem" in read) throw new Error(read.problem);
	return read.repeat;
};
const problemOf = (calendar = greg, text: string, anchored = true): string => {
	const read = parseRepeat(calendar, text, { anchored });
	return "problem" in read ? read.problem : "";
};
const day = (calendar = greg, text: string): Moment => {
	const moment = parseDate(calendar, text);
	if (!moment) throw new Error(text);
	return moment;
};
/** Every day a rule falls on in a span, written out. */
const fallsOn = (calendar = greg, text: string, from: string, to: string, anchor: string | null = null): string[] => {
	const start = day(calendar, from).day;
	const end = day(calendar, to).day;
	return repeatDays(calendar, rule(calendar, text, anchor !== null), anchor ? day(calendar, anchor) : null, start, end).map((d) =>
		formatDate(calendar, { day: d, precision: "day" })
	);
};

describe("reading rules", () => {
	it("reads how often", () => {
		expect(rule(greg, "every year")).toMatchObject({ unit: "year", every: 1, pick: { type: "same" } });
		expect(rule(greg, "yearly")).toMatchObject({ unit: "year", every: 1 });
		expect(rule(greg, "Every 3 Months")).toMatchObject({ unit: "month", every: 3 });
		expect(rule(greg, "every other week")).toMatchObject({ unit: "week", every: 2 });
		expect(rule(greg, "every 10 days")).toMatchObject({ unit: "day", every: 10 });
		expect(rule(greg, "fortnightly")).toMatchObject({ unit: "week", every: 2 });
	});

	it("reads which day", () => {
		expect(rule(greg, "2nd Thursday of November", false)).toMatchObject({ unit: "year", pick: { type: "weekday", nth: 2, weekday: 4, month: 10 } });
		expect(rule(greg, "the last Monday of May", false).pick).toMatchObject({ nth: -1, weekday: 1, month: 4 });
		expect(rule(greg, "second Tuesday of every month", false)).toMatchObject({ unit: "month", pick: { nth: 2, weekday: 2, month: null } });
		expect(rule(greg, "every Friday", false)).toMatchObject({ unit: "week", every: 1, pick: { nth: 0, weekday: 5 } });
		expect(rule(greg, "every other Friday", false)).toMatchObject({ unit: "week", every: 2 });
		expect(rule(greg, "July 4", false)).toMatchObject({ unit: "year", pick: { type: "date", month: 6, day: 4 } });
		expect(rule(greg, "4th of July", false).pick).toMatchObject({ type: "date", month: 6, day: 4 });
		expect(rule(greg, "the 15th of every month", false)).toMatchObject({ unit: "month", pick: { type: "monthday", day: 15 } });
		expect(rule(reach, "Lanternfall", false).pick).toMatchObject({ type: "date", month: 7, day: 1 });
	});

	it("reads moons", () => {
		expect(rule(greg, "second full moon of March", false).pick).toMatchObject({ type: "moon", nth: 2, phase: 0.5, moon: 0, month: 2 });
		expect(rule(greg, "fifth new moon of the year", false)).toMatchObject({ unit: "year", pick: { nth: 5, phase: 0, month: null } });
		expect(rule(reach, "first full Sella of Thawmoot", false).pick).toMatchObject({ moon: 1, month: 0 });
		expect(rule(reach, "last new Varn of every month", false)).toMatchObject({ unit: "month", pick: { nth: -1, phase: 0, moon: 0 } });
		expect(rule(reach, "last quarter Varn of every month", false).pick).toMatchObject({ nth: 1, phase: 0.75 });
	});

	it("reads from and until, in either order", () => {
		const r = rule(greg, "every 4 years from 1896 until 2020", false);
		expect(r.from && formatDate(greg, r.from)).toBe("1896");
		expect(r.until && formatDate(greg, r.until)).toBe("2020");
		expect(rule(greg, "every year until 1990 from 1980").from?.day).toBe(day(greg, "1980").day);
	});

	it("says what's wrong", () => {
		expect(problemOf(greg, "")).toMatch(/empty/);
		expect(problemOf(greg, "every year", false)).toMatch(/which day/i);
		expect(problemOf(greg, "Thursday of November", false)).toMatch(/Which Thursday/);
		expect(problemOf(greg, "6th Thursday of November", false)).toMatch(/No month/);
		expect(problemOf(greg, "2nd Thursday of Brumaire", false)).toMatch(/isn't a month/);
		expect(problemOf(greg, "full moon of March", false)).toBe("");
		expect(problemOf(greg, "the 15th", false)).toMatch(/which month/i);
		expect(problemOf(greg, "February 30", false)).toMatch(/no day 30/);
		expect(problemOf(greg, "every year until someday")).toMatch(/isn't a date/);
		expect(problemOf(greg, "every Friday of November", false)).toMatch(/needs no month/);
		expect(problemOf(greg, "2nd Thursday of November every 2 months", false)).toMatch(/repeats in years/);
		expect(problemOf(greg, "every week on the blue moon", false)).not.toBe("");
		expect(problemOf(readCalendar({ months: [{ name: "Only", days: 30 }] }).calendar, "every week")).toMatch(/no weeks/);
	});
});

describe("the days a rule falls on", () => {
	it("keeps anniversaries, a leap day on February's last in other years", () => {
		expect(fallsOn(greg, "every year", "2026", "2030", "February 29, 2024")).toEqual([
			"February 28, 2026",
			"February 28, 2027",
			"February 29, 2028",
			"February 28, 2029",
		]);
		expect(fallsOn(greg, "every year", "1900", "1903", "July 4, 1950")).toEqual([]);
		expect(fallsOn(greg, "every other year", "2020", "2026", "March 3, 2020")).toEqual(["March 3, 2020", "March 3, 2022", "March 3, 2024"]);
	});

	it("finds the nth or last weekday of a month", () => {
		expect(fallsOn(greg, "2nd Thursday of November", "2026", "2027")).toEqual(["November 12, 2026"]);
		expect(fallsOn(greg, "4th Thursday of November", "2026", "2027")).toEqual(["November 26, 2026"]);
		expect(fallsOn(greg, "last Monday of February", "2028", "2029")).toEqual(["February 28, 2028"]);
		expect(fallsOn(greg, "2nd Tuesday of every month", "January 2026", "April 2026")).toEqual([
			"January 13, 2026",
			"February 10, 2026",
			"March 10, 2026",
		]);
	});

	it("repeats every few months from the event's month", () => {
		expect(fallsOn(greg, "every 3 months", "2026", "2027", "January 31, 2026")).toEqual([
			"January 31, 2026",
			"April 30, 2026",
			"July 31, 2026",
			"October 31, 2026",
		]);
		expect(fallsOn(greg, "the 31st of every month", "January 2026", "May 2026")).toEqual(["January 31, 2026", "March 31, 2026"]);
	});

	it("repeats by weeks and days", () => {
		expect(fallsOn(greg, "every other Friday from November 6, 2026", "November 2026", "December 2026")).toEqual([
			"November 6, 2026",
			"November 20, 2026",
		]);
		expect(fallsOn(greg, "weekly", "November 1, 2026", "November 20, 2026", "November 3, 2026")).toEqual([
			"November 3, 2026",
			"November 10, 2026",
			"November 17, 2026",
		]);
		expect(fallsOn(greg, "every 10 days until November 25, 2026", "November 2026", "December 2026", "November 1, 2026")).toEqual([
			"November 1, 2026",
			"November 11, 2026",
			"November 21, 2026",
		]);
	});

	it("keeps weeks across festival days, which have no weekday", () => {
		const days = repeatDays(reach, rule(reach, "every Restday", false), null, yearStart(reach, 1042), yearStart(reach, 1043));
		expect(days.every((d) => weekdayOf(reach, d) === 5)).toBe(true);
		// 360 days in weeks of six, the festivals outside them.
		expect(days.length).toBe(60);
	});

	it("finds a moon's nth phase, on the day it's drawn at that phase", () => {
		for (const [calendar, text] of [
			[greg, "second full moon of the year"],
			[greg, "fifth new moon of the year"],
			[reach, "first full Sella of Thawmoot"],
			[reach, "last full Varn of the year"],
		] as const) {
			const r = rule(calendar, text, false);
			const pick = r.pick as { moon: number; phase: number };
			const days = repeatDays(calendar, r, null, yearStart(calendar, 1042), yearStart(calendar, 1045));
			expect(days.length).toBe(3);
			for (const d of days) expect(phaseIndex(moonPhase(calendar.moons[pick.moon], d))).toBe(pick.phase * 8);
		}
		// The 2nd full moon of a Gregorian year: the 1st falls in January, the 2nd 29 or 30 days on.
		const [second] = repeatDays(greg, rule(greg, "second full moon of the year", false), null, yearStart(greg, 2026), yearStart(greg, 2027));
		const [first] = repeatDays(greg, rule(greg, "first full moon of the year", false), null, yearStart(greg, 2026), yearStart(greg, 2027));
		expect(second - first).toBeGreaterThanOrEqual(29);
		expect(second - first).toBeLessThanOrEqual(30);
		expect(formatDate(greg, { day: first, precision: "day" })).toMatch(/^January/);
	});

	it("names a one-day festival as its day", () => {
		expect(fallsOn(reach, "Lanternfall", "1041 AF", "1043 AF")).toEqual(["Lanternfall 1041 AF", "Lanternfall 1042 AF"]);
	});
});

describe("repeating events and holidays in a span", () => {
	const base = (text: string, from: string, to?: string): ChronicleEvent => {
		const start = day(greg, from);
		const end = to ? day(greg, to) : null;
		return {
			path: "Birth.md",
			title: "Birth",
			tags: [],
			calendar: "Gregorian",
			start,
			end,
			from: start.day,
			to: (end ?? start).day + 1,
			repeat: rule(greg, text),
		};
	};

	it("shows each time, with years since, and shifts its end with it", () => {
		const event = base("every year", "March 3, 2000");
		const shown = occurrencesBetween(greg, [event], day(greg, "March 2026").day, day(greg, "April 2026").day, false);
		expect(shown).toHaveLength(1);
		expect(shown[0]).toMatchObject({ from: day(greg, "March 3, 2026").day, years: 26 });

		const fair = base("every 2 years", "June 10, 2020", "June 14, 2020");
		const [held] = occurrencesBetween(greg, [fair], day(greg, "June 2024").day, day(greg, "July 2024").day, false);
		expect(held.end && formatDate(greg, held.end)).toBe("June 14, 2024");
		expect(held.to - held.from).toBe(5);
		// A fair that started before the span still shows.
		expect(occurrencesBetween(greg, [fair], day(greg, "June 12, 2024").day, day(greg, "June 13, 2024").day, false)).toHaveLength(1);
	});

	it("adds the calendar's holidays, without a note", () => {
		const calendar = readCalendar({ ...GREGORIAN, holidays: [{ name: "Harvest", when: "4th Thursday of November", color: "#c80" }] }).calendar;
		const shown = occurrencesBetween(calendar, [], toDay(calendar, { year: 2026, month: 10, day: 1 }), toDay(calendar, { year: 2026, month: 11, day: 1 }));
		expect(shown).toHaveLength(1);
		expect(shown[0]).toMatchObject({ path: "", title: "Harvest", holiday: { color: "#c80" } });
		expect(formatDate(calendar, shown[0].start)).toBe("November 26, 2026");
		expect(occurrencesBetween(calendar, [], shown[0].from, shown[0].to, false)).toEqual([]);
	});

	it("keeps a holiday it can't read, and says why", () => {
		const read = readCalendar({ ...GREGORIAN, holidays: [{ name: "Odd", when: "every year" }, { name: "" }] });
		expect(read.calendar.holidays.map((h) => h.name)).toEqual(["Odd"]);
		expect(read.problems.join("\n")).toMatch(/Odd: Say which day/);
		expect(read.problems.join("\n")).toMatch(/Holiday 2 needs a name/);
	});
});
