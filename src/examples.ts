/**
 * The samples: a small invented history in the Reckoning of the Reach, with a note
 * showing every kind of block. Kept in the repository under examples/ and built into
 * main.js (scripts/example-files.mjs), installed from Settings. Plain code: planning
 * where each file goes; the plugin does the writing.
 */

/** The folder the samples sit in, and the folder every path inside them names. */
export const EXAMPLES_ROOT = "Anvil-Chronicles Examples";

/** The calendar the samples are dated in, installed with them when the vault lacks it. */
export const EXAMPLES_CALENDAR = "Reckoning of the Reach";

/** A sample file to write: its path in the vault, and its text. */
export interface ExampleFile {
	path: string;
	text: string;
}

/**
 * The folder as a vault path: trimmed, forward slashes, no slash at either end.
 * Returns "" for a name that can't be a folder.
 */
export function cleanFolder(folder: string): string {
	const parts = folder
		.trim()
		.replace(/\\/g, "/")
		.split("/")
		.map((part) => part.trim())
		.filter((part) => part !== "");
	if (parts.some((part) => part === "." || part === "..")) return "";
	return parts.join("/");
}

/**
 * Where each sample goes: in the folder chosen, with every "Anvil-Chronicles
 * Examples/…" the notes name (their blocks' folder: lines) pointed there too, so the
 * blocks find the events wherever they're put.
 */
export function planExamples(files: Array<[string, string]>, folder: string): ExampleFile[] {
	const to = cleanFolder(folder);
	if (!to) return [];
	return files.map(([path, text]) => ({
		path: to + path.slice(EXAMPLES_ROOT.length),
		text: text.split(`${EXAMPLES_ROOT}/`).join(`${to}/`),
	}));
}
