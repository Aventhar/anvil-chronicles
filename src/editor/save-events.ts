/**
 * Saving the block editor's events: each changed note's date properties written, a
 * renamed one renamed, a new one made in its folder. A property is written under the
 * name the note already uses for it, else the first of its names in settings; one
 * left empty is taken out.
 */

import { App, TFile, normalizePath } from "obsidian";
import { ensureFolder } from "../kit/vault-files";
import type { PropertyNames } from "../settings";
import { EventDraft, EventFields, draftChanged, noteName } from "./draft";

export interface SaveReport {
	written: number;
	created: string[];
	/** What couldn't be done, in words. */
	problems: string[];
}

/** The fields written to properties, and the property names each has. */
const WRITTEN: Array<[keyof EventFields, keyof PropertyNames]> = [
	["date", "date"],
	["end", "end"],
	["calendar", "calendar"],
	["repeat", "repeat"],
	["color", "color"],
];

/** Sets a property under the name the note uses for it, or the first name; empty takes it out. */
function setProperty(frontmatter: Record<string, unknown>, names: string[], value: string): void {
	const keys = Object.keys(frontmatter);
	const used = keys.filter((k) => names.some((n) => n.toLowerCase() === k.toLowerCase()));
	const text = value.trim();
	if (!text) {
		for (const key of used) delete frontmatter[key];
		return;
	}
	// The first of the names the note has, in the settings' order.
	const key = names.map((n) => used.find((k) => k.toLowerCase() === n.toLowerCase())).find(Boolean) ?? names[0];
	if (key) frontmatter[key] = text;
}

export async function saveEvents(app: App, drafts: readonly EventDraft[], properties: PropertyNames): Promise<SaveReport> {
	const report: SaveReport = { written: 0, created: [], problems: [] };
	for (const draft of drafts) {
		if (!draftChanged(draft)) continue;
		try {
			if (draft.isNew) await createEvent(app, draft, properties, report);
			else await updateEvent(app, draft, properties, report);
		} catch (error) {
			report.problems.push(`${draft.title}: ${error instanceof Error ? error.message : String(error)}`);
		}
	}
	return report;
}

async function updateEvent(app: App, draft: EventDraft, properties: PropertyNames, report: SaveReport): Promise<void> {
	const file = app.vault.getFileByPath(draft.path);
	if (!(file instanceof TFile)) {
		report.problems.push(`${draft.title}: its note isn't in the vault anymore.`);
		return;
	}
	await app.fileManager.processFrontMatter(file, (frontmatter: Record<string, unknown>) => {
		if (draft.removed) {
			for (const key of ["date", "end", "repeat"] as const) setProperty(frontmatter, properties[key], "");
			return;
		}
		for (const [field, property] of WRITTEN) {
			if (draft.original && draft.original[field].trim() === draft[field].trim()) continue;
			setProperty(frontmatter, properties[property], draft[field]);
		}
	});
	report.written++;
	// A new name renames the note, and Obsidian updates links to it as its settings say.
	const name = noteName(draft.title);
	if (!draft.removed && name && name !== file.basename) {
		const parent = file.parent && !file.parent.isRoot() ? `${file.parent.path}/` : "";
		const path = normalizePath(`${parent}${name}.${file.extension}`);
		if (app.vault.getAbstractFileByPath(path)) report.problems.push(`${file.basename} wasn't renamed: a note named ${name} is already there.`);
		else await app.fileManager.renameFile(file, path);
	}
}

async function createEvent(app: App, draft: EventDraft, properties: PropertyNames, report: SaveReport): Promise<void> {
	if (draft.removed) return;
	const slash = draft.path.lastIndexOf("/");
	const folder = slash > 0 ? draft.path.slice(0, slash) : "";
	const base = noteName(draft.title) || "New event";
	if (folder) await ensureFolder(app, folder);
	let path = normalizePath(`${folder ? `${folder}/` : ""}${base}.md`);
	for (let n = 2; app.vault.getAbstractFileByPath(path); n++) path = normalizePath(`${folder ? `${folder}/` : ""}${base} ${n}.md`);
	const file = await app.vault.create(path, "");
	await app.fileManager.processFrontMatter(file, (frontmatter: Record<string, unknown>) => {
		for (const [field, property] of WRITTEN) setProperty(frontmatter, properties[property], draft[field]);
		if (draft.tags.length) frontmatter.tags = [...draft.tags];
	});
	report.created.push(path);
}
