import { describe, expect, it } from "vitest";
import { exampleFiles } from "../scripts/example-files.mjs";
import { readCalendar } from "../src/calendar/model";
import { REACH } from "../src/calendar/samples";
import { readEvent } from "../src/events/events";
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
	it("are the guide and seventeen events", () => {
		expect(files.filter(([path]) => path.includes("/History of the Reach/"))).toHaveLength(17);
		expect(files.some(([path]) => path === `${EXAMPLES_ROOT}/The Reach.md`)).toBe(true);
		expect(reach.name).toBe(EXAMPLES_CALENDAR);
	});

	it("each give a date the Reckoning of the Reach can read", () => {
		const resolve = (name: string) => (name === EXAMPLES_CALENDAR ? { name, calendar: reach } : null);
		for (const [path, text] of files.filter(([p]) => p.includes("/History of the Reach/"))) {
			const result = readEvent({ path, title: path, frontmatter: frontmatter(text), tags: [] }, DEFAULT_PROPERTIES, resolve);
			expect(result && "event" in result, `${path}: ${JSON.stringify(result)}`).toBe(true);
		}
	});

	it("show blocks with nothing wrong in them", () => {
		const guide = files.find(([path]) => path.endsWith("The Reach.md"))?.[1] ?? "";
		const blocks = [...guide.matchAll(/```anvil-chronicles\n([\s\S]*?)```/g)].map((m) => readBlockSpec(m[1]));
		expect(blocks.length).toBeGreaterThan(5);
		for (const spec of blocks) expect(spec.problems).toEqual([]);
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
