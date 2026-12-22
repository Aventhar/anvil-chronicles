import { describe, expect, it } from "vitest";
import { calendarsToImport, packCalendars, readStyle } from "../src/exchange-data";
import { readCalendar } from "../src/calendar/model";
import { GREGORIAN, REACH } from "../src/calendar/samples";

const gregorian = readCalendar(structuredClone(GREGORIAN)).calendar;
const reach = readCalendar(structuredClone(REACH)).calendar;

describe("calendarsToImport", () => {
	it("skips a calendar the vault has, and adds a new one", () => {
		const { calendars } = packCalendars([gregorian, reach]);
		const result = calendarsToImport([gregorian], calendars);
		expect(result.same).toBe(1);
		expect(result.add.map((c) => c.name)).toEqual([reach.name]);
		expect(result.renamed).toEqual([]);
	});

	it("renames one whose name is taken by a different calendar", () => {
		const [packed] = packCalendars([reach]).calendars as Array<Record<string, unknown>>;
		const other = { ...packed, months: [{ name: "Only", days: 10 }] };
		const result = calendarsToImport([reach], [other, other]);
		expect(result.add.map((c) => c.name)).toEqual([`${reach.name} (imported)`, `${reach.name} (imported 2)`]);
		expect(result.renamed).toHaveLength(2);
	});

	it("reads nothing from what isn't a list", () => {
		expect(calendarsToImport([], "x")).toEqual({ add: [], same: 0, renamed: [] });
	});
});

describe("readStyle", () => {
	it("keeps the lines this version knows", () => {
		expect(readStyle({ "dot-color": "red", nonsense: "x" })).toEqual({ "dot-color": "red" });
		expect(readStyle(null)).toEqual({});
	});
});
