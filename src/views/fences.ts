/**
 * Finding a note's `anvil-chronicles` blocks in its text: where each starts and ends,
 * and its lines. A block's own tab names its block by its place among them. Plain code.
 */

import { BLOCK_LANGUAGE } from "./spec";

export interface BlockFence {
	/** The line of its opening fence, and of its closing one, from 0. */
	lineStart: number;
	lineEnd: number;
	/** The lines between. */
	source: string;
}

/** Every `anvil-chronicles` block in a note, in order. One left open runs to the end, as Obsidian draws it. */
export function findBlockFences(text: string): BlockFence[] {
	const lines = text.split("\n");
	const fences: BlockFence[] = [];
	for (let i = 0; i < lines.length; i++) {
		const open = /^\s*(`{3,}|~{3,})\s*([\w-]+)?/.exec(lines[i]);
		if (!open) continue;
		const mark = open[1];
		let end = i + 1;
		while (end < lines.length && !new RegExp(`^\\s*${mark[0] === "`" ? "`" : "~"}{${mark.length},}\\s*$`).test(lines[end])) end++;
		if (open[2]?.toLowerCase() === BLOCK_LANGUAGE) fences.push({ lineStart: i, lineEnd: end, source: lines.slice(i + 1, end).join("\n") });
		i = end;
	}
	return fences;
}

/** The place among a note's blocks of the one at a line (its fences or between), or -1 for none. */
export function fenceAt(fences: readonly BlockFence[], line: number): number {
	return fences.findIndex((f) => line >= f.lineStart && line <= f.lineEnd);
}
