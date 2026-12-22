import { describe, expect, it } from "vitest";
import { readCalendar } from "../src/calendar/model";
import { GREGORIAN, REACH } from "../src/calendar/samples";
import { parseDate } from "../src/calendar/dates";
import { yearStart } from "../src/calendar/reckon";
import { packRows, tickStep, ticksFor, crossLayout } from "../src/views/scale";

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

describe("a scaled timeline laid out across", () => {
	// Rows 26 high, a strip 32, a line 2, room of 12.
	it("puts every row after the strip at the start", () => {
		const out = crossLayout([26, 26], "start", 32, 2, 12);
		expect(out.strip).toBe(0);
		expect(out.lines).toEqual([32]);
		expect(out.lanes).toEqual([
			{ offset: 46, before: false },
			{ offset: 72, before: false },
		]);
		expect(out.total).toBe(110);
	});

	it("puts every row before the strip at the end, nearest first", () => {
		const out = crossLayout([26, 26], "end", 32, 2, 12);
		expect(out.lanes).toEqual([
			{ offset: 38, before: true },
			{ offset: 12, before: true },
		]);
		expect(out.lines).toEqual([76]);
		expect(out.strip).toBe(78);
		expect(out.total).toBe(110);
	});

	it("takes turns either side in the middle, a line on each side of the strip", () => {
		const out = crossLayout([20, 30, 20], "middle", 32, 2, 10);
		// Before: the second row, 30. After: the first and third.
		expect(out.lanes[1]).toEqual({ offset: 10, before: true });
		expect(out.lines).toEqual([50, 84]);
		expect(out.strip).toBe(52);
		expect(out.lanes[0]).toEqual({ offset: 96, before: false });
		expect(out.lanes[2]).toEqual({ offset: 116, before: false });
		expect(out.total).toBe(146);
	});

	it("leaves room between the line and the strip", () => {
		const start = crossLayout([26], "start", 32, 2, 12, 6);
		expect(start.lines).toEqual([38]);
		expect(start.lanes[0].offset).toBe(52);
		const middle = crossLayout([26, 26], "middle", 32, 2, 12, 6);
		expect(middle.lines).toEqual([50, 96]);
		expect(middle.strip).toBe(58);
	});
});
