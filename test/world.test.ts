import { describe, expect, it } from "vitest";
import { readCalendar, type Calendar } from "../src/calendar/model";
import { GREGORIAN, REACH, SAILORS } from "../src/calendar/samples";
import { formatDate, parseDate, type Moment } from "../src/calendar/dates";
import { moonPhase, phaseIndex, yearStart } from "../src/calendar/reckon";
import { convertDay, offsetFor, sameWorld, shiftBetween } from "../src/calendar/world";
import { occurrencesBetween, ownWhen, worldEvents, type ChronicleEvent } from "../src/events/events";
import { parseRepeat } from "../src/calendar/repeat";
import { readBlockSpec } from "../src/views/spec";

const reach = readCalendar(REACH).calendar;
const sailors = readCalendar(SAILORS).calendar;
const greg = readCalendar(GREGORIAN).calendar;
const day = (calendar: Calendar, text: string): Moment => {
	const m = parseDate(calendar, text);
	if (!m) throw new Error(text);
	return m;
};
const words = (calendar: Calendar, d: number): string => formatDate(calendar, { day: d, precision: "day" });

describe("calendars of one world", () => {
	it("read and write their world", () => {
		expect(readCalendar(SAILORS).problems).toEqual([]);
		expect(sailors).toMatchObject({ world: "The Reach", worldOffset: 218185 });
		expect(greg.world).toBe("");
		expect(sameWorld(reach, sailors)).toBe(true);
		expect(sameWorld(greg, reach)).toBe(false);
		expect(sameWorld(greg, greg)).toBe(false);
		expect(shiftBetween(greg, greg)).toBe(0);
		expect(shiftBetween(greg, reach)).toBeNull();
	});

	it("convert days both ways", () => {
		const a = day(reach, "1 Thawmoot 600 AF").day;
		expect(words(sailors, convertDay(a, reach, sailors) ?? NaN)).toBe("1 Ebb 1 TC");
		expect(words(reach, convertDay(day(sailors, "5 Spindrift 442 TC").day, sailors, reach) ?? NaN)).toBe("20 Hollowmere 1041 AF");
		expect(convertDay(a, reach, greg)).toBeNull();
	});

	it("line up from one shared day", () => {
		const third = readCalendar({ ...SAILORS, name: "Third", worldOffset: 0 }).calendar;
		third.worldOffset = offsetFor(day(third, "1 Ebb 10 TC").day, reach, day(reach, "15 Highsun 340 AF").day);
		expect(words(reach, convertDay(day(third, "1 Ebb 10 TC").day, third, reach) ?? NaN)).toBe("15 Highsun 340 AF");
		// And with the Sailors' Count too, through the world's count.
		const there = convertDay(day(third, "1 Ebb 10 TC").day, third, sailors) ?? NaN;
		expect(convertDay(there, sailors, reach)).toBe(day(reach, "15 Highsun 340 AF").day);
	});

	it("see the same moons on the same day", () => {
		for (const text of ["1 Thawmoot 1042 AF", "20 Hollowmere 1041 AF", "3 Seedwake 700 AF"]) {
			const d = day(reach, text).day;
			const s = convertDay(d, reach, sailors) ?? NaN;
			reach.moons.forEach((moon, i) => expect(phaseIndex(moonPhase(sailors.moons[i], s))).toBe(phaseIndex(moonPhase(moon, d))));
		}
	});
});

describe("events of other calendars", () => {
	const event = (calendar: Calendar, title: string, start: Moment, end: Moment | null = null, repeat?: string): ChronicleEvent => {
		const from = start.day;
		const last = end ?? start;
		const to = last.precision === "day" ? last.day + 1 : (parseDate(calendar, formatDate(calendar, last)) as Moment).day + (last.precision === "month" ? 28 : 364);
		const e: ChronicleEvent = { path: `${title}.md`, title, tags: [], calendar: calendar.name, start, end, from, to };
		if (repeat) {
			const read = parseRepeat(calendar, repeat, { anchored: true });
			if ("repeat" in read) e.repeat = read.repeat;
		}
		return e;
	};
	const find = (name: string): Calendar | null => [reach, sailors, greg].find((c) => c.name === name) ?? null;

	it("show in each calendar of the world, converted, with their own date", () => {
		const tide = event(sailors, "The Black Tide", day(sailors, "5 Spindrift 442 TC"));
		const moon = event(greg, "Moon landing", day(greg, "July 20, 1969"));
		const shown = worldEvents(reach, [tide, moon], find);
		expect(shown).toHaveLength(1);
		expect(formatDate(reach, shown[0].start)).toBe("20 Hollowmere 1041 AF");
		expect(ownWhen(shown[0])).toBe("Sailors' Count: 5 Spindrift 442 TC");
		expect(worldEvents(reach, [tide], find, false)).toEqual([]);
	});

	it("turn a month of another calendar into the days it covers", () => {
		const gull = event(sailors, "Herring run", day(sailors, "Gull 443 TC"));
		gull.to = gull.from + 28;
		const [shown] = worldEvents(reach, [gull], find);
		expect(shown.start.precision).toBe("day");
		expect(shown.to - shown.from).toBe(28);
		expect(shown.end && formatDate(reach, shown.end)).toBe("1 Thawmoot 1042 AF");
	});

	it("repeat by their own calendar's years", () => {
		// A sailors' feast every year on 1 Ebb: 364-day years, so it walks through the Reckoning's.
		const feast = event(sailors, "Ebb feast", day(sailors, "1 Ebb 400 TC"), null, "every year");
		const [inReach] = worldEvents(reach, [feast], find);
		const year = (y: number) => occurrencesBetween(reach, [inReach], yearStart(reach, y), yearStart(reach, y + 1), false);
		const in1040 = year(1040);
		expect(in1040).toHaveLength(1);
		const backThere = convertDay(in1040[0].from, reach, sailors) ?? NaN;
		expect(words(sailors, backThere)).toMatch(/^1 Ebb \d+ TC$/);
		expect(ownWhen(in1040[0])).toBe(`Sailors' Count: ${words(sailors, backThere)}`);
		expect(in1040[0].years).toBeGreaterThan(0);
	});

	it("can be left out of a block", () => {
		expect(readBlockSpec("other-calendars: hide").others).toBe(false);
		expect(readBlockSpec("view: month").others).toBe(true);
		expect(readBlockSpec("other-calendars: maybe").problems[0]).toMatch(/other calendars/);
	});
});
