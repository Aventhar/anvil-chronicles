/**
 * Every event in the vault, kept current: read from each note's properties when the
 * vault is ready, again when a note changes, and all again when a calendar or the
 * property names change.
 */

import { App, CachedMetadata, Component, TFile, getAllTags } from "obsidian";
import type { PropertyNames } from "../settings";
import { ChronicleEvent, EventProblem, ResolvedCalendar, readEvent } from "./events";

export class EventIndex extends Component {
	private events = new Map<string, ChronicleEvent>();
	private problems = new Map<string, EventProblem>();
	private listeners = new Set<() => void>();
	private timer = 0;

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

	/** Called after events change, once a burst of changes settles; returns what stops it. */
	onChange(callback: () => void): () => void {
		this.listeners.add(callback);
		return () => this.listeners.delete(callback);
	}

	private changedSoon(): void {
		window.clearTimeout(this.timer);
		this.timer = window.setTimeout(() => {
			for (const listener of this.listeners) listener();
		}, 100);
	}

	/** Reads one note; returns whether that changed anything. */
	private read(file: TFile, cache: CachedMetadata | null): boolean {
		const had = this.forget(file.path);
		const tags = (cache ? (getAllTags(cache) ?? []) : []).map((t) => t.replace(/^#/, "").toLowerCase());
		const result = readEvent({ path: file.path, title: file.basename, frontmatter: cache?.frontmatter, tags }, this.properties(), this.resolve);
		if (!result) return had;
		if ("event" in result) this.events.set(file.path, result.event);
		else this.problems.set(file.path, result.problem);
		return true;
	}

	private forget(path: string): boolean {
		const had = this.events.delete(path);
		return this.problems.delete(path) || had;
	}
}
