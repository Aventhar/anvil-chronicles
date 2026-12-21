/**
 * The vault's calendars: every JSON file in the Anvil folder's Calendars folder, read
 * when the vault is ready and again whenever one changes, is added, renamed or goes.
 */

import { App, Component, TFile, normalizePath } from "obsidian";
import { cleanAnvilFolder } from "../kit/folders";
import { freePath } from "../anvil-folder";
import { Calendar, readCalendar, writeCalendar } from "./model";

/** The Anvil folder's subfolder for calendars. Joins anvil-kit's ANVIL_SUBFOLDERS when another plugin reads them. */
export const CALENDARS_FOLDER = "Calendars";

export const calendarsFolderOf = (anvilFolder: string): string => normalizePath(`${cleanAnvilFolder(anvilFolder)}/${CALENDARS_FOLDER}`);

export interface StoredCalendar {
	path: string;
	calendar: Calendar;
	/** What reading the file left out or corrected, and names it shares with another. */
	problems: string[];
}

/** A file name for a calendar's name: characters no file name can hold are dropped. */
export function calendarFileName(name: string): string {
	const clean = name.replace(/[\\/:*?"<>|#^[\]]/g, "").replace(/\s+/g, " ").trim();
	return `${clean || "Calendar"}.json`;
}

/**
 * Calendars by name, as found: the first file to use a name keeps it, a later one is
 * reported, and can still be found by its file's name.
 */
export function namedCalendars(found: StoredCalendar[]): StoredCalendar[] {
	const seen = new Map<string, string>();
	const sorted = [...found].sort((a, b) => a.calendar.name.localeCompare(b.calendar.name) || a.path.localeCompare(b.path));
	return sorted.map((stored) => {
		const key = stored.calendar.name.toLowerCase();
		const first = seen.get(key);
		if (first === undefined) {
			seen.set(key, stored.path);
			return stored;
		}
		return { ...stored, problems: [...stored.problems, `${first} already has the name "${stored.calendar.name}": this one isn't used by that name.`] };
	});
}

/** The calendar with a name, or failing that whose file has it, capitals ignored. */
export function findCalendar(calendars: StoredCalendar[], name: string): StoredCalendar | null {
	const key = name.trim().toLowerCase();
	if (!key) return null;
	const byName = calendars.find((c) => c.calendar.name.toLowerCase() === key && !c.problems.some((p) => p.includes("already has the name")));
	if (byName) return byName;
	return calendars.find((c) => (c.path.split("/").pop() ?? "").replace(/\.json$/i, "").toLowerCase() === key) ?? null;
}

export class CalendarStore extends Component {
	private calendars: StoredCalendar[] = [];
	private listeners = new Set<() => void>();
	private timer = 0;
	private loaded = false;

	constructor(
		private app: App,
		private folder: () => string
	) {
		super();
	}

	onload(): void {
		const { vault, workspace } = this.app;
		const touched = (path: string): void => {
			if (this.inFolder(path)) this.reloadSoon();
		};
		workspace.onLayoutReady(() => {
			void this.reload();
			this.registerEvent(vault.on("create", (file) => touched(file.path)));
			this.registerEvent(vault.on("modify", (file) => touched(file.path)));
			this.registerEvent(vault.on("delete", (file) => touched(file.path)));
			this.registerEvent(
				vault.on("rename", (file, old) => {
					if (this.inFolder(file.path) || this.inFolder(old)) this.reloadSoon();
				})
			);
		});
	}

	onunload(): void {
		window.clearTimeout(this.timer);
		this.listeners.clear();
	}

	/** The folder calendars are in now. */
	get path(): string {
		return calendarsFolderOf(this.folder());
	}

	private inFolder(path: string): boolean {
		return path.startsWith(`${this.path}/`) && path.toLowerCase().endsWith(".json");
	}

	/** Every calendar, by name. */
	all(): StoredCalendar[] {
		return this.calendars;
	}

	/** Whether the files have been read since the vault was ready. */
	get ready(): boolean {
		return this.loaded;
	}

	get(name: string): StoredCalendar | null {
		return findCalendar(this.calendars, name);
	}

	/** Called after every change; returns what stops it. */
	onChange(callback: () => void): () => void {
		this.listeners.add(callback);
		return () => this.listeners.delete(callback);
	}

	private reloadSoon(): void {
		window.clearTimeout(this.timer);
		this.timer = window.setTimeout(() => void this.reload(), 150);
	}

	async reload(): Promise<void> {
		const { vault } = this.app;
		const files = vault.getFiles().filter((f) => this.inFolder(f.path));
		const found: StoredCalendar[] = [];
		for (const file of files) {
			const fallback = file.basename;
			try {
				const { calendar, problems } = readCalendar(JSON.parse(await vault.cachedRead(file)), fallback);
				found.push({ path: file.path, calendar, problems });
			} catch {
				const { calendar } = readCalendar({ name: fallback });
				found.push({ path: file.path, calendar, problems: ["The file isn't valid JSON: fix it, or delete it."] });
			}
		}
		this.calendars = namedCalendars(found);
		this.loaded = true;
		for (const listener of this.listeners) listener();
	}

	/** Writes a new calendar file; returns its path. A name already taken gets " 2". */
	async create(raw: Record<string, unknown>): Promise<string> {
		const { vault } = this.app;
		const { calendar } = readCalendar(raw);
		await this.ensureFolder(this.path);
		const path = freePath(normalizePath(`${this.path}/${calendarFileName(calendar.name)}`), (p) => vault.getAbstractFileByPath(p) !== null);
		await vault.create(path, JSON.stringify(writeCalendar(calendar), null, "\t") + "\n");
		await this.reload();
		return path;
	}

	/** Saves a calendar over its file. */
	async save(path: string, calendar: Calendar): Promise<void> {
		const file = this.app.vault.getFileByPath(path);
		const text = JSON.stringify(writeCalendar(calendar), null, "\t") + "\n";
		if (file) await this.app.vault.process(file, () => text);
		else await this.app.vault.create(path, text);
		await this.reload();
	}

	/** Puts a calendar's file in the trash, as deleting any file does. */
	async remove(path: string): Promise<void> {
		const file = this.app.vault.getFileByPath(path);
		if (file instanceof TFile) await this.app.fileManager.trashFile(file);
		await this.reload();
	}

	private async ensureFolder(path: string): Promise<void> {
		const { vault } = this.app;
		let at = "";
		for (const part of path.split("/")) {
			at = at ? `${at}/${part}` : part;
			if (!vault.getAbstractFileByPath(at)) await vault.createFolder(at);
		}
	}
}
