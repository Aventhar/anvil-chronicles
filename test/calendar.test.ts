import { describe, expect, it } from "vitest";
import { readCalendar, writeCalendar } from "../src/calendar/model";
import {
	dateExists,
	eraYearOf,
	fromDay,
	isLeap,
	moonPhase,
	phaseIndex,
	toDay,
	weekdayOf,
	yearLength,
	yearOf,
	yearStart,
} from "../src/calendar/reckon";
import { formatDate, formatRange, ordinal, parseDate, spanOf, todayIn } from "../src/calendar/dates";
import { GREGORIAN, REACH } from "../src/calendar/samples";

const greg = readCalendar(GREGORIAN).calendar;
const reach = readCalendar(REACH).calendar;

describe("the Gregorian sample", () => {
	it("reads without problems", () => {
		expect(readCalendar(GREGORIAN).problems).toEqual([]);
		expect(readCalendar(REACH).problems).toEqual([]);
	});

	it("counts days as the real calendar does", () => {
		// Python: date(2026, 12, 21).toordinal() - 1
		expect(toDay(greg, { year: 2026, month: 11, day: 21 })).toBe(739970);
		expect(toDay(greg, { year: 2000, month: 2, day: 1 })).toBe(730179);
		expect(toDay(greg, { year: 1900, month: 2, day: 1 })).toBe(693654);
		expect(fromDay(greg, 739970)).toEqual({ year: 2026, month: 11, day: 21 });
	});

	it("has leap years every fourth year, but not centuries, but every fourth century", () => {
		const feb = greg.leap[0];
		expect([1996, 2000, 2024].map((y) => isLeap(feb, y))).toEqual([true, true, true]);
		expect([1900, 2023, 2100].map((y) => isLeap(feb, y))).toEqual([false, false, false]);
		expect(yearLength(greg, 2000)).toBe(366);
		expect(yearLength(greg, 1900)).toBe(365);
	});

	it("knows the weekday", () => {
		expect(greg.weekdays[weekdayOf(greg, 739970) ?? -1].name).toBe("Monday");
		expect(greg.weekdays[weekdayOf(greg, 0) ?? -1].name).toBe("Monday");
	});

	it("round-trips every day across years, before year 1 too", () => {
		for (let day = -800; day < 800; day += 7) expect(toDay(greg, fromDay(greg, day))).toBe(day);
		for (let day = 739000; day < 741000; day += 13) expect(toDay(greg, fromDay(greg, day))).toBe(day);
	});

	it("is as quick for distant years", () => {
		const day = yearStart(greg, 1_000_001);
		expect(yearOf(greg, day)).toBe(1_000_001);
		expect(yearOf(greg, day - 1)).toBe(1_000_000);
		expect(yearOf(greg, yearStart(greg, -5000))).toBe(-5000);
	});

	it("counts eras: 1 BCE is the year before 1 CE", () => {
		expect(eraYearOf(greg, 1)).toEqual({ era: greg.eras[0], year: 1 });
		expect(eraYearOf(greg, 0)).toMatchObject({ year: 1, era: { short: "BCE" } });
		expect(eraYearOf(greg, -43)).toMatchObject({ year: 44, era: { short: "BCE" } });
	});

	it("reads and writes real dates, BCE and CE", () => {
		const ides = parseDate(greg, "March 15, 44 BCE");
		expect(ides).toEqual({ day: toDay(greg, { year: -43, month: 2, day: 15 }), precision: "day" });
		expect(ides && formatDate(greg, ides)).toBe("March 15, 44 BCE");
		expect(parseDate(greg, "July 20, 1969 CE")).toEqual(parseDate(greg, "July 20, 1969"));
		expect(formatDate(greg, parseDate(greg, "20 July 1969") ?? { day: 0, precision: "day" })).toBe("July 20, 1969");
		expect(formatDate(greg, parseDate(greg, "776 BCE") ?? { day: 0, precision: "day" })).toBe("776 BCE");
		expect(formatDate(greg, parseDate(greg, "1066") ?? { day: 0, precision: "day" })).toBe("1066");
	});

	it("has the moon full on 21 January 2000", () => {
		expect(phaseIndex(moonPhase(greg.moons[0], toDay(greg, { year: 2000, month: 0, day: 21 })))).toBe(4);
		expect(phaseIndex(moonPhase(greg.moons[0], toDay(greg, { year: 2000, month: 0, day: 6 })))).toBe(0);
	});
});

describe("an invented calendar", () => {
	const month = (name: string): number => reach.months.findIndex((m) => m.name === name);

	it("has 364 days, and 365 in a leap year", () => {
		expect(yearLength(reach, 1041)).toBe(364);
		expect(yearLength(reach, 1044)).toBe(365);
	});

	it("leaves festival days out of the week", () => {
		const lastOfGreenrise = toDay(reach, { year: 1, month: month("Greenrise"), day: 30 });
		const brightday = lastOfGreenrise + 1;
		expect(weekdayOf(reach, brightday)).toBeNull();
		// 90 days of 6-day weeks: the last of Greenrise is a Restday, the first of Highsun a Firstday.
		expect(weekdayOf(reach, lastOfGreenrise)).toBe(5);
		expect(weekdayOf(reach, brightday + 1)).toBe(0);
	});

	it("keeps the week going across years and before year 1", () => {
		for (let day = -2000; day < 2000; day += 37) {
			const next = weekdayOf(reach, day + 1);
			const here = weekdayOf(reach, day);
			if (here !== null && next !== null) expect(next).toBe((here + 1) % 6);
		}
	});
});

describe("reading dates", () => {
	const reachDay = (year: number, monthName: string, day: number): number =>
		toDay(reach, { year, month: reach.months.findIndex((m) => m.name === monthName), day });

	it("in the calendar's own words, in any order", () => {
		const want = { day: reachDay(1042, "Seedwake", 15), precision: "day" };
		for (const text of ["15 Seedwake 1042 AF", "Seedwake 15, 1042", "the 15th of Seedwake, 1042 AF", "1042 Seedwake 15", "15 seed 1042", "Wanday, 15 Seedwake 1042"]) {
			expect(parseDate(reach, text), text).toEqual(want);
		}
	});

	it("knowing how precise they are", () => {
		expect(parseDate(reach, "Seedwake 1042")).toEqual({ day: reachDay(1042, "Seedwake", 1), precision: "month" });
		expect(parseDate(reach, "1042 AF")).toEqual({ day: yearStart(reach, 1042), precision: "year" });
		expect(parseDate(reach, "1042")).toEqual({ day: yearStart(reach, 1042), precision: "year" });
	});

	it("taking a one-day festival as a day", () => {
		expect(parseDate(reach, "Brightday 1042")).toEqual({ day: reachDay(1042, "Brightday", 1), precision: "day" });
	});

	it("counting a counted-down era back from the first", () => {
		expect(parseDate(reach, "40 BF")).toEqual({ day: yearStart(reach, -39), precision: "year" });
	});

	it("as numbers, year first", () => {
		expect(parseDate(reach, "1042-2-15")).toEqual(parseDate(reach, "15 Seedwake 1042"));
		expect(parseDate(greg, "-43-3-15")).toEqual(parseDate(greg, "March 15, 44 BCE"));
	});

	it("in Obsidian's own date and time", () => {
		expect(parseDate(greg, "2026-12-21")).toEqual({ day: 739970, precision: "day" });
		expect(parseDate(greg, "2026-12-21T09:05")).toEqual({ day: 739970, precision: "day", minutes: 545 });
		expect(parseDate(greg, "2026-12-21T09:05:30")).toEqual({ day: 739970, precision: "day", minutes: 545 });
	});

	it("with a time", () => {
		expect(parseDate(reach, "15 Seedwake 1042 14:30")).toEqual({ day: reachDay(1042, "Seedwake", 15), precision: "day", minutes: 870 });
		expect(parseDate(reach, "15 Seedwake 1042 25:00")).toBeNull();
	});

	it("refusing what isn't a date", () => {
		for (const text of ["", "Seedwake", "31 Seedwake 1042", "15 Nowhere 1042", "1 2 3 Seedwake", "1042-17-1", "2 Brightday 1042"]) {
			expect(parseDate(reach, text), text).toBeNull();
		}
	});

	it("covering a month or a year as a span", () => {
		const month = parseDate(reach, "Seedwake 1042");
		const year = parseDate(reach, "1042");
		expect(month && spanOf(reach, month)).toEqual({ start: reachDay(1042, "Seedwake", 1), end: reachDay(1042, "Greenrise", 1) });
		expect(year && spanOf(reach, year)).toEqual({ start: yearStart(reach, 1042), end: yearStart(reach, 1043) });
	});
});

describe("writing dates", () => {
	it("in the calendar's format", () => {
		expect(formatDate(greg, { day: 739970, precision: "day" })).toBe("December 21, 2026");
		expect(formatDate(reach, { day: toDay(reach, { year: 1042, month: 1, day: 15 }), precision: "day" })).toBe("15 Seedwake 1042 AF");
		expect(formatDate(greg, { day: 739970, precision: "day" }, "{weekday}, the {do} of {month}")).toBe("Monday, the 21st of December");
	});

	it("as precise as they are", () => {
		expect(formatDate(reach, { day: yearStart(reach, -39), precision: "year" })).toBe("40 BF");
		expect(formatDate(reach, { day: toDay(reach, { year: 1042, month: 1, day: 1 }), precision: "month" })).toBe("Seedwake 1042 AF");
		expect(formatDate(reach, { day: toDay(reach, { year: 1042, month: 3, day: 1 }), precision: "day" })).toBe("Brightday 1042 AF");
	});

	it("with a time", () => {
		expect(formatDate(greg, { day: 739970, precision: "day", minutes: 545 })).toBe("December 21, 2026 9:05");
	});

	it("read back as they were", () => {
		for (let day = -400; day < 400; day += 11) {
			const moment = { day, precision: "day" as const };
			expect(parseDate(reach, formatDate(reach, moment))).toEqual(moment);
			expect(parseDate(greg, formatDate(greg, moment))).toEqual(moment);
		}
	});

	it("as ranges, what they share said once", () => {
		const r = (cal: typeof greg, a: string, b: string): string => {
			const start = parseDate(cal, a);
			const end = parseDate(cal, b);
			return start && end ? formatRange(cal, start, end) : "";
		};
		expect(r(reach, "5 Thawmoot 1042", "14 Thawmoot 1042")).toBe("5 – 14 Thawmoot 1042 AF");
		expect(r(reach, "5 Thawmoot 1042", "14 Seedwake 1042")).toBe("5 Thawmoot – 14 Seedwake 1042 AF");
		expect(r(greg, "July 16, 1969", "July 24, 1969")).toBe("July 16 – July 24, 1969");
		expect(r(greg, "1939-09-01", "1945-09-02")).toBe("September 1, 1939 – September 2, 1945");
		expect(r(greg, "27 BCE", "476")).toBe("27 BCE – 476 CE");
		expect(r(greg, "1347", "1351")).toBe("1347 – 1351");
		expect(r(greg, "July 1969", "July 1969")).toBe("July 1969");
	});

	it("with ordinals", () => {
		expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111].map(ordinal).join(" ")).toBe("1st 2nd 3rd 4th 11th 12th 13th 21st 22nd 101st 111th");
	});
});

describe("today", () => {
	it("is the computer's date in the Gregorian calendar", () => {
		expect(todayIn(greg, new Date(2026, 11, 21, 23, 30))).toEqual({ day: 739970, precision: "day" });
	});

	it("is the calendar's own in an invented one", () => {
		expect(todayIn(reach)).toEqual(parseDate(reach, "1 Thawmoot 1042 AF"));
		expect(todayIn({ ...reach, today: "" })).toBeNull();
	});
});

describe("calendar files", () => {
	it("are read leniently, saying what was left out", () => {
		const { calendar, problems } = readCalendar({
			name: "Odd",
			months: [{ name: "One", days: 10 }, { name: "", days: 5 }, { name: "Two", days: 0 }],
			weekdays: ["A", "B", ""],
			firstWeekday: 7,
			leap: [{ month: 9, every: 4 }, { month: 0, every: 4, skip: 6 }],
			eras: [{ name: "Up", start: 1 }, { name: "Down", before: true }, { name: "Down again", before: true }],
			moons: [{ name: "Moon", cycle: 0 }],
		});
		expect(calendar.months.map((m) => m.name)).toEqual(["One"]);
		expect(calendar.weekdays.map((w) => w.name)).toEqual(["A", "B"]);
		expect(calendar.firstWeekday).toBe(0);
		expect(calendar.leap).toEqual([{ month: 0, days: 1, every: 4, offset: 0 }]);
		expect(calendar.eras.map((e) => e.name)).toEqual(["Up", "Down"]);
		expect(calendar.moons).toEqual([]);
		expect(problems.length).toBe(8);
	});

	it("keep each moon's icon size, when it's one an icon can be", () => {
		const { calendar } = readCalendar({
			name: "Moons",
			months: [{ name: "One", days: 30 }],
			weekdays: ["A"],
			moons: [
				{ name: "Big", cycle: 28, size: 20 },
				{ name: "Huge", cycle: 28, size: 500 },
				{ name: "Plain", cycle: 28 },
			],
		});
		expect(calendar.moons.map((m) => m.size)).toEqual([20, undefined, undefined]);
		expect(writeCalendar(calendar).moons).toEqual(calendar.moons);
	});

	it("still make a calendar from nothing", () => {
		const { calendar, problems } = readCalendar(null, "Empty");
		expect(calendar.name).toBe("Empty");
		expect(calendar.months).toEqual([{ name: "Month", days: 30 }]);
		expect(problems.length).toBeGreaterThan(0);
		expect(dateExists(calendar, { year: 5, month: 0, day: 30 })).toBe(true);
	});

	it("are written as they're read", () => {
		expect(readCalendar(writeCalendar(reach)).calendar).toEqual(reach);
		expect(readCalendar(JSON.parse(JSON.stringify(writeCalendar(greg)))).calendar).toEqual(greg);
	});
});
