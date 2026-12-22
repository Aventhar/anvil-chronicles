/**
 * Saved block styles: named styles kept in settings, which a block picks with
 * `style: Parchment`. A block's own style keys are laid over its saved style, and the
 * saved style over the style of every block. Named in notes by their names, so a
 * name is never changed behind a note's back. Plain code, no Obsidian.
 */

import { importedName } from "./kit/exchange";
import { sameValue } from "./kit/same";
import { Look, cleanLook } from "./views/look";
import { isTimelineStyleWord } from "./views/spec";

export interface SavedStyle {
	name: string;
	look: Look;
}

/** The saved style of this name, capitals aside. */
export const findSavedStyle = (styles: readonly SavedStyle[], name: string): SavedStyle | null =>
	styles.find((s) => s.name.toLowerCase() === name.trim().toLowerCase()) ?? null;

/**
 * Why a name can't be a new saved style's, or null when it can: it's written on a
 * block's `style:` line, so it's one line, and not "list" or "scale", which that line
 * read as how a timeline is drawn before 0.6.
 */
export function styleNameProblem(name: string, styles: readonly SavedStyle[]): string | null {
	const clean = name.trim();
	if (!clean) return "Give it a name.";
	if (/[\n\r]/.test(clean) || clean.startsWith("#")) return "A name is one line, not starting with #.";
	if (isTimelineStyleWord(clean)) return `"${clean}" says how a timeline is drawn: choose another name.`;
	if (findSavedStyle(styles, clean)) return "A saved style has this name already.";
	return null;
}

/** Saved styles as settings or a file hold them: each with a name of its own and its keys checked. */
export function cleanSavedStyles(raw: unknown): SavedStyle[] {
	const styles: SavedStyle[] = [];
	for (const item of Array.isArray(raw) ? raw : []) {
		if (typeof item !== "object" || item === null) continue;
		const { name, look } = item as { name?: unknown; look?: unknown };
		if (typeof name !== "string" || styleNameProblem(name, styles)) continue;
		styles.push({ name: name.trim(), look: cleanLook(look) });
	}
	return styles;
}

/** A name for a copy: "Parchment copy", "Parchment copy 2"… one not taken. */
export function copyName(name: string, styles: readonly SavedStyle[]): string {
	let next = `${name} copy`;
	for (let n = 2; findSavedStyle(styles, next); n++) next = `${name} copy ${n}`;
	return next;
}

/**
 * The saved styles an import adds. One the vault has already, the same, is skipped;
 * one whose name is taken by another comes in as "Name (imported)", so yours keeps
 * its name and the blocks that name it.
 */
export function savedStylesToImport(have: readonly SavedStyle[], incoming: unknown): { add: SavedStyle[]; same: number; renamed: string[] } {
	const add: SavedStyle[] = [];
	const renamed: string[] = [];
	let same = 0;
	const all = [...have];
	for (const style of cleanSavedStyles(incoming)) {
		const mine = findSavedStyle(have, style.name);
		if (mine && sameValue(mine.look, style.look)) {
			same++;
			continue;
		}
		const name = importedName(style.name, (n) => findSavedStyle(all, n) !== null);
		if (name !== style.name) renamed.push(name);
		const added = { name, look: style.look };
		all.push(added);
		add.push(added);
	}
	return { add, same, renamed };
}
