/**
 * A window onto another note's block: `show: "[[The Reach#The whole history]]"`. Which
 * block the link names, and the block drawn with the window's own lines over it. Plain
 * code; the window itself is show-block.ts.
 */

import { BlockFence } from "./fences";
import { BlockSpec, KEYS, readBlockSpec } from "./spec";
import { isLookKey } from "./look";
import { ShowLink, isShowLine, readShowLink } from "../kit/show-links";

/** What a window's `show:` line names: a note, and which of its blocks (the kit's ShowLink). */
export type ShowTarget = ShowLink;

/**
 * A window's `show:` line, read: "[[The Reach#The whole history]]", with or without its
 * quotes and brackets. Null when there's no such line; a target with no note for the
 * window's own note. After the #: a block's title, a heading over it, or ^ and a block id.
 */
export const readShowLine = readShowLink;

/** A window's lines without its `show:` line: those it lays over the block it shows. */
export const windowLines = (source: string): string => source
	.split("\n")
	.filter((raw) => !isShowLine(raw))
	.join("\n");

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Which of a note's blocks a window's part names, or -1 for none: with no part, the
 * first that isn't a window; `^id`, the block with that id on the line after it; else the one titled so,
 * then the first under a heading so named.
 */
export function pickBlock(text: string, fences: readonly BlockFence[], part: string): number {
	if (!fences.length) return -1;
	if (!part.trim()) return fences.findIndex((f) => !readShowLink(f.source));
	const lines = text.split("\n");
	if (part.startsWith("^")) {
		const id = part.slice(1).trim();
		return fences.findIndex((f) => {
			const after = lines.slice(f.lineEnd, f.lineEnd + 2).map((l) => l.trim());
			return after.some((l) => l.endsWith(`^${id}`));
		});
	}
	const titled = fences.findIndex((f) => same(readBlockSpec(f.source).title, part));
	if (titled >= 0) return titled;
	// The first block under the heading, before the next heading as high or higher.
	const at = lines.findIndex((l) => {
		const heading = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(l);
		return heading !== null && same(heading[2], part);
	});
	if (at < 0) return -1;
	const level = /^(#{1,6})/.exec(lines[at])?.[1].length ?? 1;
	let end = lines.length;
	for (let i = at + 1; i < lines.length; i++) {
		const heading = /^(#{1,6})\s/.exec(lines[i]);
		if (heading && heading[1].length <= level) {
			end = i;
			break;
		}
	}
	return fences.findIndex((f) => f.lineStart > at && f.lineStart < end);
}

/** The setting names written in a block's lines, lowercased. */
function namesIn(source: string): Set<string> {
	const names = new Set<string>();
	for (const raw of source.split("\n")) {
		const colon = raw.indexOf(":");
		if (colon > 0) names.add(raw.slice(0, colon).trim().toLowerCase());
	}
	return names;
}

/**
 * The block a window shows: the shown block's settings and style, with what the
 * window's own lines set laid over them, such as another view, date or title, or
 * a style of its own. Its problems are the window's own and the shown block's.
 */
export function windowSpec(shown: BlockSpec, windowSource: string): BlockSpec {
	const own = readBlockSpec(windowLines(windowSource));
	const spec: BlockSpec = { ...shown, folders: [...shown.folders], tags: [...shown.tags], look: { ...shown.look, ...own.look }, problems: [...shown.problems, ...own.problems] };
	const assign = <K extends keyof BlockSpec>(key: K): void => {
		spec[key] = own[key];
	};
	for (const name of namesIn(windowLines(windowSource))) {
		if (name === "style") {
			// A saved style's name, or how a timeline is drawn, as before 0.6.
			if (own.savedStyle) spec.savedStyle = own.savedStyle;
			else spec.style = own.style;
			continue;
		}
		if (isLookKey(name)) continue;
		const key = KEYS[name];
		if (key) assign(key);
	}
	return spec;
}
