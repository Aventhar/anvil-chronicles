import { describe, expect, it } from "vitest";
import { patternTile } from "../src/views/pattern";
import { lookVariables, patternOf, readLookValue } from "../src/views/look";

const svgOf = (image: string): string => decodeURIComponent(image.replace(/^url\("data:image\/svg\+xml,/, "").replace(/"\)$/, ""));

describe("a background grid's tile", () => {
	it("is a cell across for squares, with lines as thick as asked", () => {
		const tile = patternTile({ shape: "squares", style: "lines", hex: "flat", size: 40, width: 2 });
		expect([tile.width, tile.height]).toEqual([40, 40]);
		expect(svgOf(tile.image)).toContain("stroke-width='2'");
	});

	it("repeats hexes every one and a half widths, flat or turned point up", () => {
		const flat = patternTile({ shape: "hexes", style: "lines", hex: "flat", size: 40, width: 1 });
		expect(flat.width).toBe(60);
		expect(flat.height).toBeCloseTo(34.641, 2);
		const pointy = patternTile({ shape: "hexes", style: "lines", hex: "pointy", size: 40, width: 1 });
		expect([pointy.width, pointy.height]).toEqual([flat.height, flat.width]);
	});

	it("draws dots where the lines meet", () => {
		const svg = svgOf(patternTile({ shape: "triangles", style: "dots", hex: "flat", size: 30, width: 3 }).image);
		expect(svg).not.toContain("<path");
		expect(svg.match(/<circle/g)?.length).toBe(5);
	});
});

describe("a look's background", () => {
	it("reads choices by value or by name, and percents in range", () => {
		expect(readLookValue("pattern", "Hexes")).toEqual({ value: "hexes" });
		expect(readLookValue("picture-fit", "tile")).toEqual({ value: "tile" });
		expect(readLookValue("pattern-hex", "Point up")).toEqual({ value: "pointy" });
		expect("problem" in readLookValue("pattern", "circles")).toBe(true);
		expect(readLookValue("picture-fade", "40%")).toEqual({ value: "40" });
		expect("problem" in readLookValue("picture-fade", "100")).toBe(true);
	});

	it("asks for a grid only when a shape is set, the block's over the vault's", () => {
		expect(patternOf({}, {})).toBeNull();
		expect(patternOf({ pattern: "none" }, {})).toBeNull();
		expect(patternOf({ pattern: "squares", "pattern-size": "20" }, { "pattern-style": "dots" })).toEqual({ shape: "squares", style: "dots", hex: "flat", size: 20, width: 1 });
	});

	it("gives the picture's fit and fade, and the grid's tile, as variables", () => {
		const vars = lookVariables({}, { "picture-fit": "tile", "picture-fade": "60", pattern: "hexes", "pattern-opacity": "50", "pattern-color": "red" });
		expect(vars).toMatchObject({ "--ac-picture-repeat": "repeat", "--ac-picture-size": "auto", "--ac-picture-opacity": "0.4", "--ac-pattern-opacity": "0.5", "--ac-pattern-color": "red" });
		expect(vars["--ac-pattern"]).toMatch(/^url\("data:image\/svg\+xml,/);
		expect(vars["--ac-pattern-size"]).toBe("60px 34.641px");
		expect(vars["--ac-pattern-hex"]).toBeUndefined();
	});
});
