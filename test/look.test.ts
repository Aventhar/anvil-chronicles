import { describe, expect, it } from "vitest";
import { cleanLook, lookNumber, lookVariables, readLookValue, writeLookLines, COMPACT_KEYS } from "../src/views/look";
import { readBlockSpec } from "../src/views/spec";
import { readCalendar } from "../src/calendar/model";
import { GREGORIAN, REACH } from "../src/calendar/samples";
import { weekSpan } from "../src/views/layout";
import { formatDate, parseDate } from "../src/calendar/dates";
import { weekOf } from "../src/calendar/reckon";

describe("a block's look", () => {
	it("reads values, checking sizes and keeping CSS whole", () => {
		expect(readLookValue("text-size", "14px")).toEqual({ value: "14" });
		expect(readLookValue("text-size", "4")).toHaveProperty("problem");
		expect(readLookValue("event-color", "#c80")).toEqual({ value: "#c80" });
		expect(readLookValue("event-color", "red; display: none")).toHaveProperty("problem");
		expect(readLookValue("font", '"Fira Sans"')).toEqual({ value: "Fira Sans" });
		expect(cleanLook({ "event-color": "red", "text-size": "huge", nonsense: "1", padding: 3 })).toEqual({ "event-color": "red" });
	});

	it("reads its lines from a block, with what's wrong", () => {
		const spec = readBlockSpec("view: week\nevent-color: #c80\ncell-height: 120\ndot-size: 900");
		expect(spec.view).toBe("week");
		expect(spec.look).toEqual({ "event-color": "#c80", "cell-height": "120" });
		expect(spec.problems).toEqual(["Dot size should be a number of pixels from 4 to 40."]);
	});

	it("lays a block's look over the vault's, as CSS variables", () => {
		const vars = lookVariables({ "event-color": "red", "text-size": "16", font: "Fira Sans" }, { "event-color": "blue", radius: "6" });
		expect(vars).toMatchObject({
			"--ac-event": "blue",
			"--anvil-text-small": "16px",
			"--anvil-text-smaller": "14px",
			"--ac-font": '"Fira Sans"',
			"--anvil-radius-s": "6px",
		});
		expect(lookVariables({}, { font: "var(--font-text)" })["--ac-font"]).toBe("var(--font-text)");
		expect(lookVariables({ "text-size": "20", "event-color": "red" }, {}, COMPACT_KEYS)).toEqual({ "--ac-event": "red" });
		expect(lookNumber({ "row-height": "30" }, {}, "row-height")).toBe(30);
		expect(lookNumber({}, {}, "row-height")).toBeNull();
	});

	it("writes its lines into a block, keeping the rest", () => {
		const source = "view: month\nevent-color: red\ndate: July 1969\n";
		expect(writeLookLines(source, { "cell-height": "90", "event-color": "#00f" })).toBe("view: month\ndate: July 1969\ncell-height: 90\nevent-color: #00f");
		expect(writeLookLines(source, {})).toBe("view: month\ndate: July 1969");
	});
});

describe("a week", () => {
	const greg = readCalendar(GREGORIAN).calendar;
	const reach = readCalendar(REACH).calendar;
	const words = (calendar = greg, span: { start: number; end: number }): string =>
		`${formatDate(calendar, { day: span.start, precision: "day" })} – ${formatDate(calendar, { day: span.end - 1, precision: "day" })}`;
	const day = (calendar = greg, text: string): number => parseDate(calendar, text)?.day ?? NaN;

	it("runs Sunday to Saturday in the Gregorian calendar", () => {
		expect(words(greg, weekSpan(greg, day(greg, "November 26, 2026")))).toBe("November 22, 2026 – November 28, 2026");
		expect(words(greg, weekSpan(greg, day(greg, "January 1, 2027")))).toBe("December 27, 2026 – January 2, 2027");
	});

	it("keeps a festival in the middle of a week, and one between weeks with the week before", () => {
		// Brightday falls between Greenrise and Highsun.
		const brightday = day(reach, "Brightday 1042 AF");
		const span = weekSpan(reach, brightday);
		expect(span.start <= brightday && brightday < span.end).toBe(true);
		// Every day of it is in one week, or a festival.
		const weeks = new Set<number>();
		for (let d = span.start; d < span.end; d++) {
			const w = weekOf(reach, d);
			if (w !== null) weeks.add(w);
		}
		expect(weeks.size).toBe(1);
		// Weeks follow one another: the day after one is the start of the next.
		const next = weekSpan(reach, span.end);
		expect(next.start).toBe(span.end);
		expect(weekSpan(reach, span.start - 1).end).toBe(span.start);
	});

	it("covers every day of a year once, festivals and all", () => {
		const start = day(reach, "1 Thawmoot 1042 AF");
		let at = weekSpan(reach, start).start;
		while (at < start + 366) {
			const span = weekSpan(reach, at);
			expect(span.start).toBe(at);
			for (let d = span.start; d < span.end; d++) expect(weekSpan(reach, d)).toEqual(span);
			at = span.end;
		}
	});

	it("has seven days in a calendar without weeks", () => {
		const plain = readCalendar({ months: [{ name: "Only", days: 30 }] }).calendar;
		const span = weekSpan(plain, 10);
		expect(span.end - span.start).toBe(7);
		expect(span.start <= 10 && 10 < span.end).toBe(true);
	});
});
