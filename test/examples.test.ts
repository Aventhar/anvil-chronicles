import { describe, expect, it } from "vitest";
import { exampleFiles } from "../scripts/example-files.mjs";
import { readCalendar } from "../src/calendar/model";
import { REACH, SAILORS } from "../src/calendar/samples";
import { holidaysBetween, readEvent } from "../src/events/events";
import { formatDate } from "../src/calendar/dates";
import { yearStart } from "../src/calendar/reckon";
import { DEFAULT_PROPERTIES } from "../src/settings";
import { readBlockSpec } from "../src/views/spec";
import { EXAMPLES_CALENDAR, EXAMPLES_ROOT, cleanFolder, planExamples } from "../src/examples";

const files = exampleFiles() as Array<[string, string]>;
const reach = readCalendar(REACH).calendar;

/** A sample note's properties: the simple "key: value" lines they're written in. */
function frontmatter(text: string): Record<string, unknown> {
	const block = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? "";
	const props: Record<string, unknown> = {};
	for (const line of block.split("\n")) {
		const match = /^([\w-]+):\s*(.+)$/.exec(line);
		if (match) props[match[1]] = match[2];
	}
	return props;
}

describe("the samples", () => {
	it("are the guide, its showcase notes, pictures and thirty-two events", () => {
		expect(files.filter(([path]) => path.includes("/History of the Reach/"))).toHaveLength(32);
		expect(files.filter(([path]) => path.endsWith(".svg"))).toHaveLength(2);
		expect(files.some(([path]) => path === `${EXAMPLES_ROOT}/The Reach.md`)).toBe(true);
		expect(reach.name).toBe(EXAMPLES_CALENDAR);
	});

	it("each give a date the Reckoning of the Reach can read", () => {
		const sailors = readCalendar(SAILORS).calendar;
		const resolve = (name: string) => (name === EXAMPLES_CALENDAR ? { name, calendar: reach } : name === SAILORS.name ? { name, calendar: sailors } : null);
		for (const [path, text] of files.filter(([p]) => p.includes("/History of the Reach/"))) {
			const result = readEvent({ path, title: path, frontmatter: frontmatter(text), tags: [] }, DEFAULT_PROPERTIES, resolve);
			expect(result && "event" in result, `${path}: ${JSON.stringify(result)}`).toBe(true);
		}
	});

	it("give the Reckoning holidays that read, and fall where the guide says", () => {
		expect(readCalendar(REACH).problems).toEqual([]);
		const on = (year: number) =>
			holidaysBetween(reach, yearStart(reach, year), yearStart(reach, year + 1)).map((e) => `${e.title}: ${formatDate(reach, e.start)}`);
		const in1042 = on(1042);
		expect(in1042).toContain("Founding Day: 1 Thawmoot 1042 AF");
		expect(in1042.find((h) => h.startsWith("Muster Day"))).toMatch(/^Muster Day: \d+ Thawmoot 1042 AF$/);
		expect(in1042.some((h) => h.startsWith("Varn's Vigil"))).toBe(true);
		expect(in1042.some((h) => h.startsWith("Grand Moot"))).toBe(false);
		expect(on(1043)).toContain("Grand Moot: Turning 1043 AF");
	});

	const blocks = files.flatMap(([path, text]) => [...text.matchAll(/```anvil-chronicles\n([\s\S]*?)```/g)].map((m) => ({ path, source: m[1] })));

	it("show blocks with nothing wrong in them", () => {
		expect(blocks.length).toBeGreaterThan(12);
		for (const { path, source } of blocks) expect(readBlockSpec(source).problems, path).toEqual([]);
	});

	it("name pictures that come with them", () => {
		const pictures = blocks.flatMap(({ source }) => [...source.matchAll(/^(?:picture|frame-picture): (.+)$/gm)].map((m) => m[1].trim()));
		expect(pictures.length).toBeGreaterThan(2);
		for (const picture of pictures) expect(files.some(([path]) => path === picture), picture).toBe(true);
	});

	it("show blocks of their own notes, by heading", () => {
		const windows = blocks.flatMap(({ source }) => [...source.matchAll(/^show: "\[\[(.+?)#(.+?)\]\]"$/gm)].map((m) => ({ note: m[1], heading: m[2] })));
		expect(windows.length).toBeGreaterThan(0);
		for (const { note, heading } of windows) {
			const text = files.find(([path]) => path.endsWith(`/${note}.md`))?.[1] ?? "";
			expect(text, note).toContain(`## ${heading}`);
		}
	});

	it("go in the folder chosen, their blocks pointed there", () => {
		const planned = planExamples(files, " Notes//Samples/ ");
		expect(planned.every((f) => f.path.startsWith("Notes/Samples/"))).toBe(true);
		const guide = planned.find((f) => f.path === "Notes/Samples/The Reach.md");
		expect(guide?.text).toContain("folder: Notes/Samples/History of the Reach");
		expect(guide?.text).not.toContain(EXAMPLES_ROOT);
		expect(planExamples(files, "../x")).toEqual([]);
		expect(cleanFolder("a\\b/")).toBe("a/b");
	});
});
