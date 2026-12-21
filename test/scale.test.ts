import { describe, expect, it } from "vitest";
import { readCalendar } from "../src/calendar/model";
import { GREGORIAN, REACH } from "../src/calendar/samples";
import { parseDate } from "../src/calendar/dates";
import { yearStart } from "../src/calendar/reckon";
import { packRows, tickStep, ticksFor } from "../src/views/scale";

const greg = readCalendar(GREGORIAN).calendar;
const reach = readCalendar(REACH).calendar;
const day = (text: string, calendar = greg): number => {
	const moment = parseDate(calendar, text);
	if (!moment) throw new Error(`no date: ${text}`);
	return moment.day;
};

describe("the scaled timeline's axis", () => {
	it("counts in days, months or years to suit the zoom", () => {
		expect(tickStep(greg, 10, 10)).toEqual({ unit: "day", step: 1 });
		expect(tickStep(greg, 60, 10)).toEqual({ unit: "day", step: 10 });
		expect(tickStep(greg, 365, 10)).toEqual({ unit: "month", step: 2 });
		expect(tickStep(greg, 365 * 100, 10)).toEqual({ unit: "year", step: 10 });
		expect(tickStep(greg, 365 * 3000, 8)).toEqual({ unit: "year", step: 500 });
	});

	it("marks round years, counted the right way on each side of an era's start", () => {
		const ticks = ticksFor(greg, day("800 BCE"), day("1 January 1100"), 10);
		const labels = ticks.map((t) => t.label);
		expect(labels).toContain("600 BCE");
		expect(labels).toContain("400 BCE");
		expect(labels).toContain("200");
		expect(labels).toContain("1000");
		expect(labels).not.toContain("1 BCE");
		expect(ticks.every((t) => !t.major)).toBe(true);
		expect(ticksFor(greg, day("1 January 1990"), day("1 January 2030"), 5).filter((t) => t.major).map((t) => t.label)).toEqual(["2000"]);
	});

	it("marks months, naming each year's first with its year", () => {
		const ticks = ticksFor(greg, day("1 November 1968"), day("1 March 1969"), 10);
		expect(ticks.map((t) => t.label)).toEqual(["Nov", "Dec", "January 1969", "Feb", "Mar"]);
		expect(ticks.filter((t) => t.major).map((t) => t.label)).toEqual(["January 1969"]);
	});

	it("marks days, and festivals by name", () => {
		const ticks = ticksFor(reach, yearStart(reach, 1042) + 85, yearStart(reach, 1042) + 95, 12);
		const labels = ticks.map((t) => t.label);
		expect(labels).toContain("Brightday");
		expect(labels.some((l) => /^1 /.test(l))).toBe(true);
	});
});

describe("rows of events", () => {
	it("go in the first row with room", () => {
		const { placed, rows } = packRows([
			{ item: "a", left: 0, right: 100 },
			{ item: "b", left: 50, right: 120 },
			{ item: "c", left: 110, right: 200 },
			{ item: "d", left: 130, right: 140 },
		]);
		expect(rows).toBe(2);
		expect(Object.fromEntries(placed.map((p) => [p.item, p.row]))).toEqual({ a: 0, b: 1, c: 0, d: 1 });
	});
});
