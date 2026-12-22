import { describe, expect, it } from "vitest";
import { readCalendar } from "../src/calendar/model";
import { GREGORIAN, REACH } from "../src/calendar/samples";
import { parseDate, spanOf } from "../src/calendar/dates";
import { ChronicleEvent, byTime, eventsBetween, matchesFilter, propertyText, readEvent } from "../src/events/events";
import { DEFAULT_PROPERTIES, defaultData, loadSettings, parsePropertyNames } from "../src/settings";
import { calendarFileName, findCalendar, namedCalendars, StoredCalendar } from "../src/calendar/store";
import { readBlockSpec } from "../src/views/spec";
import { columnsOf, festivalDays, lengthInWords, monthWeeks, pageOf, pagesOf, stepPage } from "../src/views/layout";
import { toDay, yearStart } from "../src/calendar/reckon";

const greg = readCalendar(GREGORIAN).calendar;
const reach = readCalendar(REACH).calendar;
const calendars: Record<string, typeof greg> = { gregorian: greg, "reckoning of the reach": reach };
const resolve = (name: string) => {
	const calendar = calendars[(name || "gregorian").toLowerCase()];
	return calendar ? { name: calendar.name, calendar } : null;
};
const note = (frontmatter: Record<string, unknown>, tags: string[] = [], path = "History/Note.md") => ({ path, title: "Note", frontmatter, tags });

describe("reading a note's event", () => {
	it("in the default calendar, or the one it names", () => {
		const result = readEvent(note({ "anv-date": "July 20, 1969" }), DEFAULT_PROPERTIES, resolve);
		expect(result && "event" in result && result.event.calendar).toBe("Gregorian");
		const reachEvent = readEvent(note({ "anv-date": "3 Thawmoot 1042", "anv-calendar": "[[Reckoning of the Reach]]" }), DEFAULT_PROPERTIES, resolve);
		expect(reachEvent && "event" in reachEvent && reachEvent.event.calendar).toBe("Reckoning of the Reach");
	});

	it("covering every day it lasted", () => {
		const result = readEvent(note({ "anv-date": "1939", "anv-end": "1945" }), DEFAULT_PROPERTIES, resolve);
		if (!result || !("event" in result)) throw new Error("no event");
		expect(result.event.from).toBe(yearStart(greg, 1939));
		expect(result.event.to).toBe(yearStart(greg, 1946));
	});

	it("ignoring notes without a date", () => {
		expect(readEvent(note({ title: "x" }), DEFAULT_PROPERTIES, resolve)).toBeNull();
		expect(readEvent(note({}), DEFAULT_PROPERTIES, resolve)).toBeNull();
	});

	it("saying why a date can't be used", () => {
		const problem = (fm: Record<string, unknown>): string => {
			const result = readEvent(note(fm), DEFAULT_PROPERTIES, resolve);
			return result && "problem" in result ? result.problem.problem : "";
		};
		expect(problem({ "anv-date": "31 Seedwake 1042", "anv-calendar": "Reckoning of the Reach" })).toContain("isn't a date");
		expect(problem({ "anv-date": "1042", "anv-calendar": "Nowhere" })).toBe('No calendar is named "Nowhere".');
		expect(problem({ "anv-date": "1945", "anv-end": "1939" })).toBe("It ends before it starts.");
		expect(problem({ "anv-date": "1939", "anv-end": "someday" })).toContain("The end");
	});

	it("from the first of several property names, any capitals, a year as a number", () => {
		const props = { ...DEFAULT_PROPERTIES, date: ["fc-date", "date"] };
		const result = readEvent(note({ "FC-Date": 1066 }), props, resolve);
		expect(result && "event" in result && result.event.start).toEqual(parseDate(greg, "1066"));
		expect(propertyText({ date: ["1066", "1067"] }, ["date"])).toBe("1066");
	});
});

describe("choosing events", () => {
	const event = (path: string, tags: string[], calendar = "Gregorian", from = 0, to = 1): ChronicleEvent => ({
		path,
		title: path,
		tags,
		calendar,
		start: { day: from, precision: "day" },
		end: null,
		from,
		to,
	});

	it("by calendar, folder and tag, a tag's children included", () => {
		const war = event("History/Wars/WW1.md", ["history/war"]);
		const filter = (folders: string[], tags: string[]) => ({ calendar: "gregorian", folders, tags });
		expect(matchesFilter(war, filter([], []))).toBe(true);
		expect(matchesFilter(war, filter(["History"], []))).toBe(true);
		expect(matchesFilter(war, filter(["Hist"], []))).toBe(false);
		expect(matchesFilter(war, filter([], ["#history"]))).toBe(true);
		expect(matchesFilter(war, filter([], ["war"]))).toBe(false);
		expect(matchesFilter(war, { calendar: "Reckoning of the Reach", folders: [], tags: [] })).toBe(false);
	});

	it("in order, and by the days they cover", () => {
		const a = event("a", [], "Gregorian", 5, 6);
		const b = event("b", [], "Gregorian", 1, 10);
		const c = event("c", [], "Gregorian", 1, 3);
		expect([a, b, c].sort(byTime).map((e) => e.path)).toEqual(["c", "b", "a"]);
		expect(eventsBetween([a, b, c], 3, 5).map((e) => e.path)).toEqual(["b"]);
	});
});

describe("settings", () => {
	it("read leniently, with defaults for what's missing", () => {
		expect(loadSettings(null)).toEqual(defaultData());
		const data = loadSettings({ folder: "/Assets/Anvil/", properties: { date: ["fc-date", "date"], end: [] }, useToolsFolder: false });
		expect(data.folder).toBe("Assets/Anvil");
		expect(data.properties).toEqual({ date: ["fc-date", "date"], end: ["anv-end"], calendar: ["anv-calendar"], repeat: ["anv-repeat"], color: ["anv-color"] });
		expect(data.useToolsFolder).toBe(false);
	});

	it("give the first version's property names the anv- prefix, unless they were changed", () => {
		const old = loadSettings({ dataVersion: 1, properties: { date: ["date"], end: ["end", "fc-end"], calendar: ["calendar"] } });
		expect(old.properties).toEqual({ date: ["anv-date"], end: ["end", "fc-end"], calendar: ["anv-calendar"], repeat: ["anv-repeat"], color: ["anv-color"] });
		expect(old.dataVersion).toBe(2);
		expect(loadSettings({ dataVersion: 2, properties: { date: ["date"] } }).properties.date).toEqual(["date"]);
	});

	it("take property names as typed, each once", () => {
		expect(parsePropertyNames(" date, fc-date ,, DATE")).toEqual(["date", "fc-date"]);
	});
});

describe("calendar files", () => {
	const stored = (name: string, path: string): StoredCalendar => ({ path, calendar: { ...greg, name }, problems: [] });

	it("are named safely", () => {
		expect(calendarFileName('The "Old"/New: Calendar')).toBe("The OldNew Calendar.json");
		expect(calendarFileName("  ")).toBe("Calendar.json");
	});

	it("keep a name for the first that has it, and say so of the rest", () => {
		const all = namedCalendars([stored("Shire", "C/b.json"), stored("shire", "C/a.json"), stored("Gregorian", "C/g.json")]);
		expect(all.map((c) => c.problems.length)).toEqual([0, 0, 1]);
		expect(findCalendar(all, "SHIRE")?.path).toBe("C/a.json");
		expect(findCalendar(all, "b")?.path).toBe("C/b.json");
		expect(findCalendar(all, "")).toBeNull();
	});
});

describe("blocks", () => {
	it("read their settings", () => {
		const spec = readBlockSpec("view: Timeline\ncalendar: Gregorian\nfolder: History, Wars\ntag: #war\nfrom: 1900\nto: \"2000\"\ntitle: The Century");
		expect(spec).toMatchObject({ view: "timeline", style: "list", calendar: "Gregorian", folders: ["History", "Wars"], tags: ["#war"], from: "1900", to: "2000", title: "The Century", problems: [] });
	});

	it("keep a time in a date, and report what they don't know", () => {
		expect(readBlockSpec("date: 20 July 1969 20:17").date).toBe("20 July 1969 20:17");
		expect(readBlockSpec("view: decade\ncolour: red\nnonsense").problems).toHaveLength(3);
		expect(readBlockSpec("view: day\nstyle: Scale")).toMatchObject({ view: "day", style: "scale", problems: [] });
		expect(readBlockSpec("timeline: spiral").problems).toHaveLength(1);
		expect(readBlockSpec("style: Spiral")).toMatchObject({ savedStyle: "Spiral", style: "list", problems: [] });
	});
});

describe("month layout", () => {
	it("puts festivals with the month before them", () => {
		const pages = pagesOf(reach, 1042);
		expect(pages).toHaveLength(12);
		expect(pages[2]).toEqual({ year: 1042, month: 2, before: [], after: [3] });
		expect(pageOf(reach, { year: 1042, month: 3, day: 1 }).month).toBe(2);
	});

	it("steps across years", () => {
		const first = pagesOf(reach, 1042)[0];
		expect(stepPage(reach, first, -1)).toMatchObject({ year: 1041, month: 14 });
		expect(stepPage(reach, stepPage(reach, first, -1), 1)).toEqual(first);
		expect(stepPage(greg, first, 25)).toMatchObject({ year: 1044, month: 1 });
	});

	it("lays a month out in weeks from its first weekday", () => {
		const weeks = monthWeeks(greg, 1969, 6);
		expect(columnsOf(greg)).toBe(7);
		// July 1, 1969 was a Tuesday.
		expect(weeks[0].slice(0, 3)).toEqual([null, null, toDay(greg, { year: 1969, month: 6, day: 1 })]);
		expect(weeks.flat().filter((d) => d !== null)).toHaveLength(31);
		expect(weeks.every((w) => w.length === 7)).toBe(true);
	});

	it("knows a leap festival's days", () => {
		expect(festivalDays(reach, 1044, 7)).toHaveLength(2);
		expect(festivalDays(reach, 1043, 7)).toHaveLength(1);
	});

	it("says lengths roughly", () => {
		expect(lengthInWords(greg, 9)).toBe("9 days");
		expect(lengthInWords(greg, 120)).toBe("4 months");
		const ww2 = { start: parseDate(greg, "September 1, 1939"), end: parseDate(greg, "September 2, 1945") };
		if (!ww2.start || !ww2.end) throw new Error("dates");
		expect(lengthInWords(greg, spanOf(greg, ww2.end).end - ww2.start.day)).toBe("6 years");
	});
});
