import { describe, expect, it } from "vitest";
import { cleanSavedStyles, copyName, findSavedStyle, savedStylesToImport, styleNameProblem } from "../src/saved-styles";
import { writeLookLines } from "../src/views/look";
import { loadSettings } from "../src/settings";

const parchment = { name: "Parchment", look: { "text-color": "#432" } };

describe("saved block styles", () => {
	it("refuse names a block can't name", () => {
		expect(styleNameProblem("", [])).not.toBeNull();
		expect(styleNameProblem("Scale", [])).not.toBeNull();
		expect(styleNameProblem("list", [])).not.toBeNull();
		expect(styleNameProblem("parchment", [parchment])).toBe("A saved style has this name already.");
		expect(styleNameProblem("Night sky", [parchment])).toBeNull();
	});

	it("are read from settings with their keys checked, and found by name in any case", () => {
		const styles = cleanSavedStyles([parchment, { name: "PARCHMENT", look: {} }, { name: "scale", look: {} }, { name: "Bad", look: { "text-size": "500", "event-color": "red" } }, "junk"]);
		expect(styles).toEqual([parchment, { name: "Bad", look: { "event-color": "red" } }]);
		expect(findSavedStyle(styles, " parchment ")).toBe(styles[0]);
		expect(loadSettings({ styles: [parchment] }).styles).toEqual([parchment]);
		expect(loadSettings({}).styles).toEqual([]);
	});

	it("import as new names, skipping what's here already", () => {
		const incoming = [parchment, { name: "Parchment", look: { "text-color": "#000" } }, { name: "Night", look: {} }];
		const { add, same, renamed } = savedStylesToImport([parchment], [incoming[0], incoming[2], { ...incoming[1] }]);
		expect(same).toBe(1);
		expect(add.map((s) => s.name)).toEqual(["Night"]);
		expect(renamed).toEqual([]);
		const second = savedStylesToImport([parchment], [{ name: "Parchment", look: { "text-color": "#000" } }]);
		expect(second.add.map((s) => s.name)).toEqual(["Parchment (imported)"]);
		expect(second.renamed).toEqual(["Parchment (imported)"]);
	});

	it("name copies freely", () => {
		expect(copyName("Parchment", [parchment])).toBe("Parchment copy");
		expect(copyName("Parchment", [parchment, { name: "Parchment copy", look: {} }])).toBe("Parchment copy 2");
	});

	it("are written as a style: line before the block's own keys, a timeline's style: scale kept", () => {
		const source = "view: timeline\nstyle: scale\nstyle: Old\nevent-color: red";
		expect(writeLookLines(source, { "dot-color": "blue" }, "Parchment")).toBe("view: timeline\nstyle: scale\nstyle: Parchment\ndot-color: blue");
		expect(writeLookLines("view: month\nstyle: Old", {}, "")).toBe("view: month");
	});
});
