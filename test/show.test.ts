import { describe, expect, it } from "vitest";
import { findBlockFences } from "../src/views/fences";
import { readBlockSpec } from "../src/views/spec";
import { pickBlock, readShowLine, windowLines, windowSpec } from "../src/views/show";

describe("a window's show line", () => {
	it("reads a link with or without its quotes and brackets", () => {
		expect(readShowLine('show: "[[The Reach#The whole history]]"')).toEqual({ note: "The Reach", part: "The whole history" });
		expect(readShowLine("show: [[The Reach]]")).toEqual({ note: "The Reach", part: "" });
		expect(readShowLine("show: The Reach#^years")).toEqual({ note: "The Reach", part: "^years" });
		expect(readShowLine("Show: ![[Lore/The Reach#Ages|the ages]]")).toEqual({ note: "Lore/The Reach", part: "Ages" });
	});

	it("names the same note when only a part is given", () => {
		expect(readShowLine('show: "[[#Ages]]"')).toEqual({ note: "", part: "Ages" });
	});

	it("is null for an ordinary block", () => {
		expect(readShowLine("view: month\ndate: 1200")).toBeNull();
	});

	it("leaves the show line out of the window's own lines", () => {
		expect(windowLines("show: [[A]]\nview: year")).toBe("view: year");
	});

	it("isn't a problem in a block's settings", () => {
		expect(readBlockSpec("show: [[A]]\nview: year").problems).toEqual([]);
	});
});

const NOTE = [
	"# The Reach", // 0
	"```anvil-chronicles", // 1
	"view: month", // 2
	"```", // 3
	"## Ages", // 4
	"Some text.", // 5
	"```anvil-chronicles", // 6
	"view: timeline", // 7
	"title: The whole history", // 8
	"```", // 9
	"### Detail", // 10
	"```anvil-chronicles", // 11
	"view: year", // 12
	"```", // 13
	"^years", // 14
	"## Later", // 15
	"```anvil-chronicles", // 16
	"view: week", // 17
	"```", // 18
].join("\n");

describe("which block a window shows", () => {
	const fences = findBlockFences(NOTE);

	it("is the first with no part", () => {
		expect(pickBlock(NOTE, fences, "")).toBe(0);
	});

	it("is the one titled so", () => {
		expect(pickBlock(NOTE, fences, "the whole history")).toBe(1);
	});

	it("is the first under a heading so named, within it", () => {
		expect(pickBlock(NOTE, fences, "Ages")).toBe(1);
		expect(pickBlock(NOTE, fences, "Detail")).toBe(2);
		expect(pickBlock(NOTE, fences, "Later")).toBe(3);
	});

	it("is the one a block id marks", () => {
		expect(pickBlock(NOTE, fences, "^years")).toBe(2);
		expect(pickBlock(NOTE, fences, "^nothing")).toBe(-1);
	});

	it("with no part, passes over a window", () => {
		const text = "```anvil-chronicles\nshow: [[A]]\n```\n```anvil-chronicles\nview: year\n```";
		expect(pickBlock(text, findBlockFences(text), "")).toBe(1);
	});

	it("is none when nothing matches or the note has no blocks", () => {
		expect(pickBlock(NOTE, fences, "Nowhere")).toBe(-1);
		expect(pickBlock("Just text.", [], "")).toBe(-1);
	});
});

describe("what a window draws", () => {
	const shown = readBlockSpec("view: timeline\ntitle: The whole history\nfolders: Lore\nline-color: #c33");

	it("keeps the shown block's settings it doesn't set", () => {
		const spec = windowSpec(shown, "show: [[The Reach]]");
		expect(spec.view).toBe("timeline");
		expect(spec.title).toBe("The whole history");
		expect(spec.folders).toEqual(["Lore"]);
		expect(spec.look["line-color"]).toBe("#c33");
	});

	it("lays its own lines over them", () => {
		const spec = windowSpec(shown, "show: [[The Reach]]\nview: year\ntitle: Just this year\nline-color: #3c3");
		expect(spec.view).toBe("year");
		expect(spec.title).toBe("Just this year");
		expect(spec.folders).toEqual(["Lore"]);
		expect(spec.look["line-color"]).toBe("#3c3");
	});
});
