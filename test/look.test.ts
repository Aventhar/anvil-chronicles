import { describe, expect, it } from "vitest";
import { cleanLook, lookNumber, lookVariables, readLookValue, writeLookLines, COMPACT_KEYS, LOOK_FIELDS, LOOK_KEYS, fieldOf, lookFieldApplies, placeOf, placesText } from "../src/views/look";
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
		expect(writeLookLines(source, { "cell-height": "90", "event-color": "#00f" })).toBe("view: month\ndate: July 1969\nevent-color: #00f\ncell-height: 90");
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

describe("what each style field changes", () => {
	it("lists every key once, each with a view", () => {
		expect(LOOK_FIELDS.map((f) => f.key)).toEqual([...LOOK_KEYS]);
		for (const field of LOOK_FIELDS) expect(field.places.length).toBeGreaterThan(0);
	});

	it("keeps a calendar's grid apart from a timeline's line", () => {
		expect(fieldOf("grid-color").places).not.toContain("list");
		expect(fieldOf("line-color").places).toEqual(["list", "scale"]);
		expect(lookVariables({}, { "grid-color": "red", "line-color": "blue" })).toMatchObject({ "--ac-grid": "red", "--ac-line": "blue" });
	});

	it("names the views a field changes", () => {
		expect(placesText(fieldOf("font"))).toBe("");
		expect(placesText(fieldOf("grid-color"))).toBe("Day, week, month and year views.");
		expect(placesText(fieldOf("line-color"))).toBe("Both timeline styles.");
		expect(placesText(fieldOf("cell-height"))).toBe("Week and month views.");
		expect(placesText(fieldOf("row-height"))).toBe("Timeline to scale view.");
		expect(placesText(fieldOf("holiday-color"))).toBe("Day, week and month views.");
	});

	it("tells a timeline's two styles apart", () => {
		expect(placeOf("timeline", "scale")).toBe("scale");
		expect(placeOf("timeline", "list")).toBe("list");
		expect(placeOf("month", "list")).toBe("month");
	});
});

describe("a block's frame", () => {
	it("reads a border's thickness and line, and a frame picture's corners", () => {
		expect(readLookValue("border-width", "3px")).toEqual({ value: "3" });
		expect(readLookValue("border-style", "Dashed")).toEqual({ value: "dashed" });
		expect(readLookValue("frame-slice", "33%")).toEqual({ value: "33%" });
		expect(readLookValue("frame-slice", "30px")).toEqual({ value: "30" });
		expect("problem" in readLookValue("frame-slice", "80%")).toBe(true);
		expect(readLookValue("frame-repeat", "round")).toEqual({ value: "round" });
	});

	it("shows a frame picture's corners and edges only with a picture, the vault's counting", () => {
		expect(lookFieldApplies("frame-slice", {})).toBe(false);
		expect(lookFieldApplies("frame-repeat", {}, { "frame-picture": "Frames/gold.png" })).toBe(true);
	});

	it("sets the border's variables, and leaves the frame picture to the block", () => {
		const vars = lookVariables({ "border-color": "red" }, { "border-width": "4", "border-style": "double", "frame-picture": "x.png", "frame-slice": "30" });
		expect(vars).toMatchObject({ "--ac-border": "red", "--ac-border-width": "4px", "--ac-border-style": "double" });
		expect(Object.keys(vars).some((k) => k.includes("frame"))).toBe(false);
	});
});
