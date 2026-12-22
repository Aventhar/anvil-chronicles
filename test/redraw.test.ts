import { describe, expect, it } from "vitest";
import { readCalendar } from "../src/calendar/model";
import { GREGORIAN } from "../src/calendar/samples";
import type { ChronicleEvent } from "../src/events/events";
import { changeReaches } from "../src/views/redraw";
import { fenceAt, findBlockFences } from "../src/views/fences";

const calendar = readCalendar(structuredClone(GREGORIAN)).calendar;
const event = (over: Partial<ChronicleEvent>): ChronicleEvent => ({
	path: "History/War.md",
	title: "War",
	tags: ["war"],
	calendar: calendar.name,
	start: { day: 100, precision: "day" },
	end: null,
	from: 100,
	to: 101,
	...over,
});

describe("which blocks a change of events reaches", () => {
	const month = { calendar, folders: [], tags: [], others: true, span: { start: 90, end: 120 } };

	it("reaches a block showing its days, in its folders and tags", () => {
		expect(changeReaches(month, [event({})], () => null)).toBe(true);
		expect(changeReaches({ ...month, folders: ["Elsewhere"] }, [event({})], () => null)).toBe(false);
		expect(changeReaches({ ...month, tags: ["#treaty"] }, [event({})], () => null)).toBe(false);
	});

	it("doesn't reach a month that doesn't show its days, unless it repeats", () => {
		expect(changeReaches(month, [event({ from: 500, to: 501 })], () => null)).toBe(false);
		expect(changeReaches(month, [event({ from: 500, to: 501, repeat: { text: "every year" } as ChronicleEvent["repeat"] })], () => null)).toBe(true);
		// Moved out of the month: its old days count.
		expect(changeReaches(month, [event({}), event({ from: 500, to: 501 })], () => null)).toBe(true);
	});

	it("reaches a timeline, whatever its days", () => {
		expect(changeReaches({ ...month, span: null }, [event({ from: 5000, to: 5001 })], () => null)).toBe(true);
	});

	it("reaches another calendar's block only in its world, and with others shown", () => {
		const other = event({ calendar: "Elsewhere" });
		expect(changeReaches(month, [other], () => null)).toBe(true);
		const elsewhere = { ...calendar, name: "Elsewhere", world: "" };
		expect(changeReaches(month, [other], () => elsewhere)).toBe(false);
		expect(changeReaches({ ...month, others: false }, [other], () => null)).toBe(false);
	});
});

describe("finding a note's blocks", () => {
	const text = ["# Note", "```anvil-chronicles", "view: month", "```", "", "~~~~python", "```anvil-chronicles", "~~~~", "```anvil-chronicles", "view: year", "```"].join("\n");

	it("finds each in order, not one inside another fence", () => {
		const fences = findBlockFences(text);
		expect(fences).toEqual([
			{ lineStart: 1, lineEnd: 3, source: "view: month" },
			{ lineStart: 8, lineEnd: 10, source: "view: year" },
		]);
		expect(fenceAt(fences, 2)).toBe(0);
		expect(fenceAt(fences, 10)).toBe(1);
		expect(fenceAt(fences, 5)).toBe(-1);
	});
});
