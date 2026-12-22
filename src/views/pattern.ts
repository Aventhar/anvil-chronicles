/**
 * A grid behind a block, as Anvil-Landmarks offers on a scene: squares, hexes or
 * triangles, drawn as lines or as dots where the lines meet. Each is one tile, an SVG
 * the block repeats as a mask, so the grid takes any color, the theme's included.
 * Plain code, no Obsidian.
 */

export type PatternShape = "squares" | "hexes" | "triangles";
export type PatternStyle = "lines" | "dots";
export type PatternHex = "flat" | "pointy";

export interface PatternSpec {
	shape: PatternShape;
	style: PatternStyle;
	hex: PatternHex;
	/** Pixels across a cell: a square's side, a hex from corner to corner, a triangle's side. */
	size: number;
	/** Pixels: a line's thickness, or a dot's width. */
	width: number;
}

export interface PatternTile {
	/** The tile, as a CSS url(). */
	image: string;
	width: number;
	height: number;
}

type Point = [number, number];

const round = (n: number): number => Math.round(n * 1000) / 1000;

/** The tile's lines and the points where they meet, in its own pixels. */
function tileShape(spec: PatternSpec): { width: number; height: number; lines: Point[][]; points: Point[] } {
	const s = spec.size;
	if (spec.shape === "squares") {
		// Each edge on the tile's border: half shows here, half on the next tile.
		return {
			width: s,
			height: s,
			lines: [
				[[0, 0], [s, 0]],
				[[0, s], [s, s]],
				[[0, 0], [0, s]],
				[[s, 0], [s, s]],
			],
			points: [[0, 0], [s, 0], [0, s], [s, s]],
		};
	}
	if (spec.shape === "triangles") {
		const h = (s * Math.sqrt(3)) / 2;
		return {
			width: s,
			height: 2 * h,
			lines: [
				[[0, 0], [s, 0]],
				[[0, h], [s, h]],
				[[0, 2 * h], [s, 2 * h]],
				[[0, 0], [s, 2 * h]],
				[[s, 0], [0, 2 * h]],
			],
			points: [[0, 0], [s, 0], [s / 2, h], [0, 2 * h], [s, 2 * h]],
		};
	}
	// Hexes, flat side up: one hex and the line to the next, which the tiles complete.
	const r = s / 2;
	const h = Math.sqrt(3) * r;
	const corners: Point[] = [[0, h / 2], [r / 2, 0], [(3 * r) / 2, 0], [2 * r, h / 2], [(3 * r) / 2, h], [r / 2, h]];
	let lines: Point[][] = [[...corners, corners[0]], [[2 * r, h / 2], [3 * r, h / 2]]];
	let points: Point[] = [...corners, [3 * r, h / 2]];
	let width = 3 * r;
	let height = h;
	if (spec.hex === "pointy") {
		// Point up: the same tile, turned on its diagonal.
		const swap = (p: Point): Point => [p[1], p[0]];
		lines = lines.map((line) => line.map(swap));
		points = points.map(swap);
		[width, height] = [height, width];
	}
	return { width, height, lines, points };
}

/** The repeating tile of a grid. */
export function patternTile(spec: PatternSpec): PatternTile {
	const { width, height, lines, points } = tileShape(spec);
	const w = Math.max(0.5, spec.width);
	const body =
		spec.style === "dots"
			? points.map(([x, y]) => `<circle cx='${round(x)}' cy='${round(y)}' r='${round(Math.max(w, 1))}'/>`).join("")
			: `<path d='${lines.map((line) => line.map(([x, y], i) => `${i ? "L" : "M"}${round(x)} ${round(y)}`).join("")).join("")}' fill='none' stroke='black' stroke-width='${round(w)}' stroke-linejoin='round'/>`;
	const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${round(width)}' height='${round(height)}' viewBox='0 0 ${round(width)} ${round(height)}'>${body}</svg>`;
	return { image: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`, width: round(width), height: round(height) };
}
