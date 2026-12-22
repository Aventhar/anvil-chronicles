/**
 * Every event in the vault, kept current: read from each note's properties when the
 * vault is ready, again when a note changes, and all again when a calendar or the
 * property names change. A note whose event and problem read the same as before
 * changes nothing, so typing in a dated note redraws no block.
 */

import { App, CachedMetadata, Component, TFile, getAllTags } from "obsidian";
import { sameValue } from "../kit/same";
import type { PropertyNames } from "../settings";
import { ChronicleEvent, EventProblem, ResolvedCalendar, readEvent } from "./events";

/**
 * What changed in a burst of changes: every note read again (`all`), or the events of
 * the notes that changed, as they were and as they are now, so a block can tell
 * whether it shows any of them. A note whose problem alone changed adds none.
 */
export interface EventChange {
	all: boolean;
	events: ChronicleEvent[];
}

export class EventIndex extends Component {
	private events = new Map<string, ChronicleEvent>();
	private problems = new Map<string, EventProblem>();
	private listeners = new Set<(change: EventChange) => void>();
	private timer = 0;
	/** What's changed since the listeners were last told. */
	private pending: EventChange = { all: false, events: [] };

	constructor(
		private app: App,
		private properties: () => PropertyNames,
		private resolve: (name: string) => ResolvedCalendar | null
	) {
		super();
	}

	onload(): void {
		const { metadataCache, vault, workspace } = this.app;
		workspace.onLayoutReady(() => {
			this.rebuild();
			this.registerEvent(
				metadataCache.on("changed", (file, _data, cache) => {
					if (this.read(file, cache)) this.changedSoon();
				})
			);
			this.registerEvent(
				vault.on("delete", (file) => {
					if (this.forget(file.path)) this.changedSoon();
				})
			);
			this.registerEvent(
				vault.on("rename", (file, old) => {
					const had = this.forget(old);
					const has = file instanceof TFile && file.extension === "md" && this.read(file, metadataCache.getFileCache(file));
					if (had || has) this.changedSoon();
				})
			);
		});
	}

	onunload(): void {
		window.clearTimeout(this.timer);
		this.listeners.clear();
	}

	/** Reads every note again: after a calendar or a setting changed. */
	rebuild(): void {
		this.events.clear();
		this.problems.clear();
		this.pending = { all: true, events: [] };
		for (const file of this.app.vault.getMarkdownFiles()) this.read(file, this.app.metadataCache.getFileCache(file));
		this.changedSoon();
	}

	all(): ChronicleEvent[] {
		return [...this.events.values()];
	}

	/** A note's event, if it gives a date that can be used. */
	get(path: string): ChronicleEvent | null {
		return this.events.get(path) ?? null;
	}

	/** Why a note's date can't be used, if it gives one that can't. */
	problemOf(path: string): EventProblem | null {
		return this.problems.get(path) ?? null;
	}

	/** Notes whose dates can't be used, and why. */
	allProblems(): EventProblem[] {
		return [...this.problems.values()];
	}

	/**
	 * Called after events change, once a burst of changes settles, with what changed;
	 * returns what stops it.
	 */
	onChange(callback: (change: EventChange) => void): () => void {
		this.listeners.add(callback);
		return () => this.listeners.delete(callback);
	}

	private changedSoon(): void {
		window.clearTimeout(this.timer);
		this.timer = window.setTimeout(() => {
			const change = this.pending;
			this.pending = { all: false, events: [] };
			for (const listener of this.listeners) listener(change);
		}, 100);
	}

	/** Reads one note; returns whether that changed anything: its event or its problem. */
	private read(file: TFile, cache: CachedMetadata | null): boolean {
		const before = this.events.get(file.path) ?? null;
		const problemBefore = this.problems.get(file.path) ?? null;
		this.events.delete(file.path);
		this.problems.delete(file.path);
		const tags = (cache ? (getAllTags(cache) ?? []) : []).map((t) => t.replace(/^#/, "").toLowerCase());
		const result = readEvent({ path: file.path, title: file.basename, frontmatter: cache?.frontmatter, tags }, this.properties(), this.resolve);
		const after = result && "event" in result ? result.event : null;
		const problemAfter = result && "problem" in result ? result.problem : null;
		if (after) this.events.set(file.path, after);
		if (problemAfter) this.problems.set(file.path, problemAfter);
		if (sameValue(before, after) && sameValue(problemBefore, problemAfter)) return false;
		this.noteChange(before, after);
		return true;
	}

	/** Keeps a note's event as it was and as it is, for the listeners; not needed when every note is read again. */
	private noteChange(before: ChronicleEvent | null, after: ChronicleEvent | null): void {
		if (this.pending.all) return;
		if (before) this.pending.events.push(before);
		if (after) this.pending.events.push(after);
	}

	/** Forgets a note's event and problem; returns whether it had either. */
	private forget(path: string): boolean {
		this.noteChange(this.events.get(path) ?? null, null);
		const had = this.events.delete(path);
		return this.problems.delete(path) || had;
	}
}
