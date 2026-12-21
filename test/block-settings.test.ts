import { describe, expect, it } from "vitest";
import { readBlockSpec, writeSpecLines } from "../src/views/spec";

describe("writing a block's settings", () => {
	it("writes them at the top, keeping its look and comments, and reads back the same", () => {
		const source = "view: month\n# my note\ncalendar: Gregorian\nevent-color: #c80\nholidays: hide";
		const { look: _l, problems: _p, ...settings } = readBlockSpec(source);
		const next = writeSpecLines(source, { ...settings, view: "timeline", style: "scale", from: "1900", to: "2000", holidays: true, folders: ["History", "War"] });
		expect(next).toBe("view: timeline\nstyle: scale\ncalendar: Gregorian\nfolder: History, War\nfrom: 1900\nto: 2000\n# my note\nevent-color: #c80");
		const again = readBlockSpec(next);
		expect(again).toMatchObject({ view: "timeline", style: "scale", folders: ["History", "War"], holidays: true, look: { "event-color": "#c80" }, problems: [] });
	});

	it("leaves out what's at its default", () => {
		const { look: _l, problems: _p, ...settings } = readBlockSpec("");
		expect(writeSpecLines("", settings)).toBe("view: month");
		expect(writeSpecLines("", { ...settings, others: false, title: "Wars" })).toBe("title: Wars\nview: month\nother-calendars: hide");
	});
});
