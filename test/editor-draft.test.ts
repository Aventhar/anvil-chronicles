import { describe, expect, it } from "vitest";
import { readCalendar } from "../src/calendar/model";
import { GREGORIAN, REACH } from "../src/calendar/samples";
import { readEvent } from "../src/events/events";
import { DEFAULT_PROPERTIES } from "../src/settings";
import { EventDraft, applyDrafts, draftChanged, fieldsOf, freeTitle, newEventFolder, noteName, readDraft, shiftDate, standInPath, stretchEnd } from "../src/editor/draft";
import { CLASS_KEYS, LOOK_FIELDS, lookClasses, lookVariables, readLookValue, unquote } from "../src/views/look";

const greg = readCalendar(GREGORIAN).calendar;
const reach = readCalendar(REACH).calendar;
const resolve = (name: string) => {
	const calendar = { gregorian: greg, "reckoning of the reach": reach }[(name || "gregorian").toLowerCase()];
	return calendar ? { name: calendar.name, calendar } : null;
};

const draftOf = (fields: Partial<EventDraft>): EventDraft => {
	const base = { title: "Moon landing", date: "July 20, 1969", end: "", calendar: "", repeat: "", color: "" };
	return { ...base, path: "History/Moon landing.md", isNew: false, removed: false, tags: [], original: { ...base }, ...fields };
};

describe("the block editor's drafts", () => {
	it("read a note's fields under any of their property names", () => {
		const fields = fieldsOf("Treaty", { "anv-date": "1648", "anv-calendar": "[[Gregorian]]", "anv-color": "#c80" }, DEFAULT_PROPERTIES);
		expect(fields).toEqual({ title: "Treaty", date: "1648", end: "", calendar: "Gregorian", repeat: "", color: "#c80" });
	});

	it("tell when they change anything", () => {
		expect(draftChanged(draftOf({}))).toBe(false);
		expect(draftChanged(draftOf({ date: "July 21, 1969" }))).toBe(true);
		expect(draftChanged(draftOf({ removed: true }))).toBe(true);
		expect(draftChanged(draftOf({ isNew: true, original: null }))).toBe(true);
	});

	it("read as their notes will be, with their color", () => {
		const read = readDraft(draftOf({ color: "crimson", end: "July 24, 1969" }), DEFAULT_PROPERTIES, resolve);
		expect(read && "event" in read && read.event).toMatchObject({ title: "Moon landing", color: "crimson" });
		const bad = readDraft(draftOf({ date: "Smarch 40" }), DEFAULT_PROPERTIES, resolve);
		expect(bad && "problem" in bad).toBe(true);
		expect(readDraft(draftOf({ removed: true }), DEFAULT_PROPERTIES, resolve)).toBeNull();
	});

	it("take their notes' place among every event", () => {
		const other = readEvent({ path: "History/Other.md", title: "Other", frontmatter: { "anv-date": "1900" }, tags: [] }, DEFAULT_PROPERTIES, resolve);
		const old = readEvent({ path: "History/Moon landing.md", title: "Moon landing", frontmatter: { "anv-date": "July 20, 1969" }, tags: [] }, DEFAULT_PROPERTIES, resolve);
		const events = [other, old].map((r) => (r && "event" in r ? r.event : null)).filter((e) => e !== null);
		const moved = draftOf({ date: "July 21, 1969" });
		const shown = applyDrafts(events, [moved], (d) => {
			const r = readDraft(d, DEFAULT_PROPERTIES, resolve);
			return r && "event" in r ? r.event : null;
		});
		expect(shown.map((e) => e.title).sort()).toEqual(["Moon landing", "Other"]);
		expect(shown.find((e) => e.title === "Moon landing")?.start.day).toBe(events[1].start.day + 1);
		expect(applyDrafts(events, [draftOf({ removed: true })], () => null).map((e) => e.title)).toEqual(["Other"]);
	});

	it("move dates by days, a month or a year to the one that day falls in", () => {
		expect(shiftDate(greg, "July 20, 1969", 3)).toBe("July 23, 1969");
		expect(shiftDate(greg, "July 20, 1969", -20)).toBe("June 30, 1969");
		expect(shiftDate(greg, "July 1969", 40)).toBe("August 1969");
		expect(shiftDate(greg, "1969", 400)).toBe("1970");
		expect(shiftDate(greg, "nonsense", 1)).toBeNull();
		// In the date's own calendar, its eras and festival days and all.
		const moved = shiftDate(reach, "3 Thawmoot 1042", 10);
		expect(moved).not.toBeNull();
		expect(shiftDate(reach, moved ?? "", -10)).toBe(shiftDate(reach, "3 Thawmoot 1042", 0));
	});

	it("stretch an event's end, never to before it starts", () => {
		expect(stretchEnd(greg, "July 20, 1969", "July 24, 1969", 2)).toBe("July 26, 1969");
		expect(stretchEnd(greg, "July 20, 1969", "", 4)).toBe("July 24, 1969");
		expect(stretchEnd(greg, "July 20, 1969", "July 24, 1969", -10)).toBeNull();
	});

	it("name and place new events", () => {
		expect(noteName('War: the "Great" one?')).toBe("War the Great one");
		const taken = new Set(["new event", "new event 2"]);
		expect(freeTitle((t) => taken.has(t.toLowerCase()))).toBe("New event 3");
		expect(newEventFolder(["/History/", "Wars"], "Notes/Timeline.md")).toBe("History");
		expect(newEventFolder([], "Notes/Timeline.md")).toBe("Notes");
		expect(newEventFolder([], "Timeline.md")).toBe("");
		expect(standInPath("History", 2).startsWith("History/")).toBe(true);
	});
});

describe("the new style settings", () => {
	it("are read and drawn as variables or classes", () => {
		expect(readLookValue("events-per-day", "5")).toEqual({ value: "5" });
		expect("problem" in readLookValue("events-per-day", "2.5")).toBe(true);
		expect(readLookValue("timeline-layout", "Alternate")).toEqual({ value: "alternate" });
		const vars = lookVariables({ "dot-shape": "diamond", "dot-fill": "filled" }, { "heading-case": "small-caps", "card-background": "#eee", shadow: "soft", "events-per-day": "5", "timeline-layout": "alternate" });
		expect(vars).toMatchObject({ "--ac-dot-radius": "1px", "--ac-dot-turn": "45deg", "--ac-heading-variant": "small-caps", "--ac-heading-transform": "none", "--ac-card": "#eee", "--ac-card-pad": "8px 12px" });
		// Filled dots are a class, so each takes its own event's color.
		expect(vars["--ac-dot-fill"]).toBeUndefined();
		expect(lookClasses({}, { "dot-fill": "filled" })).toEqual(["ac-dot-fill-filled"]);
		expect(vars["--ac-shadow"]).toBeTruthy();
		// Counts and classes set no variable.
		expect(Object.keys(vars).some((k) => k.includes("events-per-day") || k.includes("timeline-layout"))).toBe(false);
		expect(lookClasses({ moons: "hide" }, { "timeline-layout": "alternate", "cell-gap": "4" })).toEqual(["ac-moons-hide", "ac-timeline-layout-alternate", "has-cell-gap"]);
	});

	it("take off only the quotes around a whole value", () => {
		expect(unquote('"The Reach"')).toBe("The Reach");
		expect(unquote("'#c33'")).toBe("#c33");
		expect(unquote('"Palatino Linotype", Palatino, serif')).toBe('"Palatino Linotype", Palatino, serif');
		expect(unquote('"Palatino Linotype", "Book Antiqua"')).toBe('"Palatino Linotype", "Book Antiqua"');
		expect(readLookValue("font", '"Palatino Linotype", Georgia, serif')).toEqual({ value: '"Palatino Linotype", Georgia, serif' });
	});

	it("name colors as colors, and each class choice has values CSS can take as a class", () => {
		for (const field of LOOK_FIELDS) if (field.kind === "color") expect(field.name.toLowerCase()).toMatch(/color$/);
		for (const key of CLASS_KEYS) for (const [value] of LOOK_FIELDS.find((f) => f.key === key)?.choices ?? []) expect(value).toMatch(/^[a-z-]+$/);
	});
});
