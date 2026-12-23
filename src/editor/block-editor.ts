/**
 * The block editor: a block's settings, its style and its events, changed in one
 * window, with the block drawn beside them as it will be. Opened from the pencil in a
 * block's toolbar, in a note or in the block's own tab.
 *
 * On the left, a list (the block, its style, and each event it shows) and the
 * settings of the one picked; on the right, the block. Events are picked out by
 * clicking them in either; dragged in the block, they move by the days they're
 * dragged (or, by the end of a bar, end later or sooner); double-clicking a day adds
 * one. Nothing is written until Save: then the block's lines, and the changed notes'
 * date properties. Cmd or Ctrl+Z undoes, outside a text field.
 *
 * `BlockEditor` is the editor itself, built into whatever holds it; editor-hosts.ts
 * holds it in a dialog, a tab or a window, as Anvil-Landmarks' scene editor, and asks
 * before unsaved changes are lost.
 */

import { App, ButtonComponent, Component, Notice, Platform, Setting, setIcon } from "obsidian";
import type { PaletteStore } from "../kit/palette-store";
import { addColorSwatch, addResetButton, descriptionsAsHelp } from "../kit/ui/fields";
import { sameValue } from "../kit/same";
import type { Calendar } from "../calendar/model";
import { formatDate, parseDate, todayIn } from "../calendar/dates";
import { parseRepeat } from "../calendar/repeat";
import { yearStart } from "../calendar/reckon";
import type { EventIndex } from "../events/index";
import { ChronicleEvent, ResolvedCalendar, byTime, matchesFilter, worldEvents } from "../events/events";
import type { PropertyNames } from "../settings";
import { BlockSettings, BlockSpec, readBlockSpec, writeSpecLines } from "../views/spec";
import { Look, writeLookLines } from "../views/look";
import { BlockShown, ChronicleBlock, EditHooks, StyleDraft, ViewHost } from "../views/render";
import { whenText } from "../views/parts";
import { drawBlockSettings } from "../block-settings-pane";
import { SavedStyleChoice, drawStylePane } from "../style-pane";
import { EventDraft, applyDrafts, draftChanged, fieldsOf, freeTitle, newEventFolder, readDraft, shiftDate, standInPath, stretchEnd } from "./draft";
import { saveEvents } from "./save-events";

export interface BlockEditorOptions {
	/** The plugin: calendars, every event, the vault's style. */
	host: ViewHost & { events: EventIndex };
	properties: () => PropertyNames;
	/** The note the block is in. */
	notePath: string;
	/** The block's lines, as drawn. */
	source: string;
	/** What the block showed when the editor opened; null to show it as its lines say. */
	shown: BlockShown | null;
	/** The style of every block, under the block's own. */
	vaultLook: () => Look;
	saved: SavedStyleChoice;
	fonts: () => string[];
	palette: PaletteStore | null;
	/** Writes the block's lines anew, if they're still as drawn; returns whether it did. */
	writeBlock: (edit: (body: string) => string) => Promise<boolean>;
}

/** What closes the editor, and what's told when it changes: its host's. */
export interface EditorEnds {
	/** Saved: the host closes. */
	saved(): void;
	/** Cancel: the host closes, letting changes go. */
	cancel(): void;
	/** Something changed: a tab marks its title. */
	changed?(): void;
}

/** What the pane shows: the block's settings, its style, or an event, by its note's path. */
type Selection = { kind: "block" } | { kind: "style" } | { kind: "event"; path: string };

/** Everything the editor changes, to undo. */
interface Snapshot {
	settings: BlockSettings;
	style: StyleDraft;
	events: EventDraft[];
	selection: Selection;
	made: number;
}

/** Where the palette is kept, for the color picker's hint. */
const PALETTE_HOME = "Settings → Anvil-Chronicles → Colors";

/** How long typing in one field counts as one change to undo. */
const TYPING_MS = 1000;

/** Past this many events, the list has a box to find one by name. */
const FIND_FROM = 8;

export class BlockEditor extends Component {
	private readonly original: { settings: BlockSettings; style: StyleDraft; problems: string[] };
	private settings: BlockSettings;
	private style: StyleDraft;
	/** Events changed or picked, by their notes' paths; new ones by a stand-in path. */
	private drafts = new Map<string, EventDraft>();
	private selection: Selection = { kind: "block" };
	/** New events made, for their stand-in paths. */
	private made = 0;
	/** Whether the style pane shows every view's fields. */
	private everything = false;
	/** What the list's find box holds. */
	private find = "";
	private undone: string[] = [];
	private redone: string[] = [];
	/** The state as last recorded, and what changed it last, and when: typing in one field is one change. */
	private current = "";
	private lastKey = "";
	private lastTime = 0;
	private block: ChronicleBlock | null = null;
	/** Null until it's built: an editor saving what a closed tab left needs none of them. */
	private treeEl: HTMLElement | null = null;
	private paneEl: HTMLElement | null = null;
	private previewEl: HTMLElement | null = null;
	private saving = false;

	constructor(
		private app: App,
		readonly options: BlockEditorOptions,
		private ends: EditorEnds
	) {
		super();
		const { look, savedStyle, problems, ...settings } = readBlockSpec(options.source);
		this.original = { settings, style: { saved: savedStyle, look }, problems };
		this.settings = structuredClone(settings);
		this.style = structuredClone(this.original.style);
		this.current = this.snapshot();
	}

	/** What its tab is called: the block's title, or its note's name. */
	get title(): string {
		const note = this.options.notePath.split("/").pop()?.replace(/\.md$/, "") ?? "";
		return this.settings.title.trim() || note || "Block";
	}

	/**
	 * Builds the editor into `el`: the list, the pane and the block, and its buttons.
	 * `keys` takes Cmd or Ctrl+Z while the focus is in it.
	 */
	build(el: HTMLElement, keys: HTMLElement): void {
		const body = el.createDiv({ cls: "ac-editor" });
		const side = body.createDiv({ cls: "ac-editor-side" });
		this.treeEl = side.createDiv({ cls: "ac-editor-tree" });
		this.paneEl = side.createDiv({ cls: "ac-editor-pane" });
		// Explanations sit in a "?" beside each name, so the pane reads as a list of names.
		this.register(descriptionsAsHelp(this.paneEl));
		const preview = body.createDiv({ cls: "ac-editor-preview" });
		this.previewEl = preview;

		const buttons = el.createDiv({ cls: "modal-button-container ac-editor-buttons" });
		const mod = Platform.isMacOS ? "Cmd" : "Ctrl";
		buttons.createDiv({
			cls: "ac-editor-hint",
			text: Platform.isMobile
				? "Double-tap a day to add an event. Drag one to move it."
				: `Double-click a day to add an event. Drag one to move it, or use the arrow keys; Shift and an arrow moves its end. ${mod}+Z undoes.`,
		});
		new ButtonComponent(buttons).setButtonText("Cancel").onClick(() => this.ends.cancel());
		new ButtonComponent(buttons)
			.setButtonText("Save")
			.setCta()
			.onClick(() => void this.save());

		this.block = this.addChild(
			new ChronicleBlock(preview.createDiv(), this.previewHost(), this.spec(), this.options.notePath, {
				edit: this.hooks(),
				onMove: () => {
					// The style pane offers what styles the view shown.
					if (this.selection.kind === "style") this.drawPane();
				},
			})
		);
		if (this.options.shown) this.block.showAsWas(this.options.shown);
		this.drawTree();
		this.drawPane();

		// Calendars and events read after it opened, as in a tab Obsidian brings back at
		// startup, or changed since: the list and the pane follow, but not while typed in.
		const { host } = this.options;
		const typing = (part: HTMLElement | null): boolean => Boolean(part?.contains(part.doc.activeElement));
		this.register(
			host.calendars.onChange(() => {
				if (!typing(this.treeEl)) this.drawTree();
				if (!typing(this.paneEl)) this.drawPane();
			})
		);
		this.register(
			host.events.onChange(() => {
				if (!typing(this.treeEl)) this.drawTree();
			})
		);

		// The arrow keys move the event that has the keyboard's focus in the block.
		this.registerDomEvent(preview, "keydown", (evt) => this.moveByKey(evt));

		// Undo and redo, outside a text field: in one, they're the field's own.
		this.registerDomEvent(keys, "keydown", (evt) => {
			if (evt.key.toLowerCase() !== "z" || !(Platform.isMacOS ? evt.metaKey : evt.ctrlKey) || evt.altKey) return;
			const target = evt.target as HTMLElement | null;
			if (target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.isContentEditable) return;
			evt.preventDefault();
			if (evt.shiftKey) this.redo();
			else this.undo();
		});
	}

	onunload(): void {
		this.block = null;
		this.treeEl = null;
		this.paneEl = null;
		this.previewEl = null;
	}

	/**
	 * Arrow keys on an event in the block: left and right move it a day, up and down a
	 * week, the way the days are laid out in a month. With Shift, they move its end.
	 */
	private moveByKey(evt: KeyboardEvent): void {
		const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
		const step = steps[evt.key];
		if (step === undefined || evt.altKey || evt.ctrlKey || evt.metaKey) return;
		const target = evt.target as HTMLElement | null;
		const path = target?.closest<HTMLElement>(".ac-edit-link[data-path]")?.dataset.path;
		if (!path) return;
		const event = this.listed().find((e) => e.path === path);
		if (!event || event.repeat || event.holiday || !event.path) return;
		evt.preventDefault();
		const week = this.blockCalendar()?.weekdays.length || 7;
		const days = Math.abs(step) === 7 ? Math.sign(step) * week : step;
		this.shift(path, days, evt.shiftKey);
		const moved = this.listed().find((e) => e.path === path);
		if (moved) this.block?.reveal(moved.from, moved.to);
		this.focusEvent(path);
	}

	/** Gives the keyboard's focus back to an event in the block, after it's drawn again. */
	private focusEvent(path: string): void {
		const links = this.previewEl?.querySelectorAll<HTMLElement>(".ac-edit-link[data-path]") ?? [];
		const link = Array.from(links).find((el) => el.dataset.path === path);
		link?.focus({ preventScroll: true });
	}

	// ------------------------------------------------------------------ state

	/** The block as the editor has it: its settings and style, and any problems with its other lines. */
	private spec(): BlockSpec {
		return { ...this.settings, savedStyle: this.style.saved, look: this.style.look, problems: this.original.problems };
	}

	/** Everything it holds, to undo, or to open again with after a tab closed with changes. */
	snapshot(): string {
		const state: Snapshot = { settings: this.settings, style: this.style, events: [...this.drafts.values()], selection: this.selection, made: this.made };
		return JSON.stringify(state);
	}

	/**
	 * Keeps the state as it was before a change, to undo: changes with the same key
	 * close together (typing in one field) are one.
	 */
	private record(key = ""): void {
		const now = this.snapshot();
		if (now === this.current) return;
		const time = Date.now();
		if (!key || key !== this.lastKey || time - this.lastTime > TYPING_MS) this.undone.push(this.current);
		this.lastKey = key;
		this.lastTime = time;
		this.current = now;
		this.redone = [];
		this.ends.changed?.();
	}

	private undo(): void {
		const before = this.undone.pop();
		if (before === undefined) return;
		this.redone.push(this.current);
		this.restore(before);
	}

	private redo(): void {
		const after = this.redone.pop();
		if (after === undefined) return;
		this.undone.push(this.current);
		this.restore(after);
	}

	/** Puts back a snapshot: an undo's, or a tab's that closed with changes. */
	restore(json: string): void {
		const state = JSON.parse(json) as Snapshot;
		this.settings = state.settings;
		this.style = state.style;
		this.drafts = new Map(state.events.map((d) => [d.path, d]));
		this.selection = state.selection;
		this.made = state.made;
		this.current = json;
		this.lastKey = "";
		this.refresh(true);
		this.ends.changed?.();
	}

	isDirty(): boolean {
		return !sameValue(this.settings, this.original.settings) || !sameValue(this.style, this.original.style) || [...this.drafts.values()].some(draftChanged);
	}

	/** Shows a change: in the block, in the list, and when asked, in the pane. */
	private refresh(pane: boolean): void {
		this.block?.update(this.spec());
		this.drawTree();
		if (pane) this.drawPane();
	}

	// ----------------------------------------------------------------- events

	/** The plugin, as the preview sees it: its events with the editor's changes. */
	private previewHost(): ViewHost {
		const { host } = this.options;
		return {
			app: host.app,
			calendars: host.calendars,
			events: { all: () => this.events(), onChange: (callback) => host.events.onChange(callback) },
			defaultCalendar: () => host.defaultCalendar(),
			dateProperty: () => host.dateProperty(),
			look: () => host.look(),
			savedStyle: (name) => host.savedStyle(name),
			onLookChange: (callback) => host.onLookChange(callback),
			toolbarPlace: () => host.toolbarPlace(),
		};
	}

	/** A calendar by name, the default for none, as events are read in. */
	private resolve(name: string): ResolvedCalendar | null {
		const { host } = this.options;
		const stored = name ? host.calendars.get(name) : host.defaultCalendar();
		return stored ? { name: stored.calendar.name, calendar: stored.calendar } : null;
	}

	private blockCalendar(): Calendar | null {
		return this.resolve(this.settings.calendar)?.calendar ?? null;
	}

	private readEvent(draft: EventDraft): ChronicleEvent | null {
		const read = readDraft(draft, this.options.properties(), (name) => this.resolve(name));
		return read && "event" in read ? read.event : null;
	}

	/** Why a draft can't be an event as it stands, or null when it can (or is being taken off). */
	private problemOf(draft: EventDraft): string | null {
		if (draft.removed) return null;
		const read = readDraft(draft, this.options.properties(), (name) => this.resolve(name));
		if (!read) return "It needs a start date.";
		return "problem" in read ? read.problem.problem : null;
	}

	/** Every event in the vault, with the editor's changes. */
	private events(): ChronicleEvent[] {
		return applyDrafts(this.options.host.events.all(), [...this.drafts.values()], (d) => this.readEvent(d));
	}

	/** The events the block shows, one for each note, earliest first. */
	private listed(): ChronicleEvent[] {
		const calendar = this.blockCalendar();
		if (!calendar) return [];
		const { folders, tags, others } = this.settings;
		const { host } = this.options;
		const picked = this.events().filter((e) => matchesFilter(e, { calendar: e.calendar, folders, tags }));
		return worldEvents(calendar, picked, (name) => host.calendars.get(name)?.calendar ?? null, others).sort(byTime);
	}

	/** An event's draft, made from its note when it has none yet. */
	private draftOf(path: string): EventDraft | null {
		const had = this.drafts.get(path);
		if (had) return had;
		const { app } = this;
		const file = app.vault.getFileByPath(path);
		if (!file) return null;
		const fields = fieldsOf(file.basename, app.metadataCache.getFileCache(file)?.frontmatter, this.options.properties());
		const tags = this.options.host.events.get(path)?.tags ?? [];
		const draft: EventDraft = { ...fields, path, isNew: false, removed: false, tags, original: { ...fields } };
		this.drafts.set(path, draft);
		return draft;
	}

	/** The block's events seen from it: what its preview does with them. */
	private hooks(): EditHooks {
		return {
			selected: () => (this.selection.kind === "event" ? this.selection.path : null),
			select: (path) => this.pick({ kind: "event", path }, false),
			canDrag: (event) => !event.repeat && !event.holiday && event.path !== "",
			move: (path, days) => this.shift(path, days, false),
			stretch: (path, days) => this.shift(path, days, true),
			create: (day) => this.create(day),
		};
	}

	/** Shows the block's settings, its style or an event in the pane; an event picked in the list is brought into sight. */
	private pick(selection: Selection, reveal: boolean): void {
		// Picked in the block, it keeps the keyboard's focus there, for the arrow keys.
		const active = this.previewEl?.doc.activeElement;
		const inBlock = !!active && !!this.previewEl?.contains(active);
		this.selection = selection;
		if (selection.kind === "event") this.draftOf(selection.path);
		this.drawTree();
		this.drawPane();
		const event = selection.kind === "event" && reveal ? this.listed().find((e) => e.path === selection.path) : null;
		if (event) this.block?.reveal(event.from, event.to);
		else this.block?.render();
		if (inBlock && selection.kind === "event") this.focusEvent(selection.path);
	}

	/** Moves an event by days, or its end. */
	private shift(path: string, days: number, end: boolean): void {
		const draft = this.draftOf(path);
		const calendar = draft ? this.resolve(draft.calendar)?.calendar : null;
		if (!draft || !calendar) return;
		if (end) {
			const moved = stretchEnd(calendar, draft.date, draft.end, days);
			if (moved === null) {
				new Notice("An event can't end before it starts.");
				this.block?.render();
				return;
			}
			draft.end = moved;
		} else {
			const moved = shiftDate(calendar, draft.date, days);
			if (moved === null) return;
			draft.date = moved;
			if (draft.end.trim()) draft.end = shiftDate(calendar, draft.end, days) ?? draft.end;
		}
		this.selection = { kind: "event", path };
		this.record();
		this.refresh(true);
	}

	/** Adds an event on a day, in the block's calendar, folder and first tag. */
	private create(day: number): void {
		const calendar = this.blockCalendar();
		if (!calendar) return;
		const { settings } = this;
		const folder = newEventFolder(settings.folders, this.options.notePath);
		this.made++;
		const path = standInPath(folder, this.made);
		const titles = new Set([...this.listed().map((e) => e.title), ...[...this.drafts.values()].map((d) => d.title)].map((t) => t.toLowerCase()));
		const title = freeTitle((t) => titles.has(t.toLowerCase()) || this.app.vault.getAbstractFileByPath(`${folder ? `${folder}/` : ""}${t}.md`) !== null);
		const tag = settings.tags.map((t) => t.trim().replace(/^#/, "")).find(Boolean);
		this.drafts.set(path, {
			title,
			date: formatDate(calendar, { day, precision: "day" }),
			end: "",
			calendar: settings.calendar,
			repeat: "",
			color: "",
			path,
			isNew: true,
			removed: false,
			tags: tag ? [tag] : [],
			original: null,
		});
		this.selection = { kind: "event", path };
		this.record();
		this.refresh(true);
		// Named first: its name field, ready to type over.
		const name = this.paneEl?.querySelector<HTMLInputElement>("input[data-ac-field='title']");
		name?.focus();
		name?.select();
	}

	/** A day to add an event on from the list's button: today, else the block's date, else its first event's. */
	private addDay(): number | null {
		const calendar = this.blockCalendar();
		if (!calendar) return null;
		const { date, from } = this.settings;
		const given = parseDate(calendar, this.settings.view === "timeline" ? from : date);
		return todayIn(calendar)?.day ?? given?.day ?? this.listed()[0]?.from ?? yearStart(calendar, 1);
	}

	// ------------------------------------------------------------------- list

	private drawTree(): void {
		const el = this.treeEl;
		if (!el) return;
		const scroll = el.scrollTop;
		el.empty();
		const selection = this.selection;
		const row = (icon: string, text: string, selected: boolean, run: () => void, detail?: string): HTMLElement => {
			const item = el.createDiv({ cls: "ac-editor-item", attr: { role: "button", tabindex: "0" } });
			if (selected) item.addClass("is-selected");
			setIcon(item.createSpan({ cls: "ac-editor-item-icon" }), icon);
			item.createSpan({ cls: "ac-editor-item-name", text });
			if (detail) item.createSpan({ cls: "ac-editor-item-detail", text: detail });
			item.addEventListener("click", run);
			item.addEventListener("keydown", (evt) => {
				if (evt.key !== "Enter" && evt.key !== " ") return;
				evt.preventDefault();
				run();
			});
			return item;
		};
		row("settings-2", "Block", selection.kind === "block", () => this.pick({ kind: "block" }, false));
		row("paintbrush", "Style", selection.kind === "style", () => this.pick({ kind: "style" }, false));

		const listed = this.listed();
		const calendar = this.blockCalendar();
		// Drafts the block doesn't show (a date that can't be read, a date taken out) stay in the list, to fix.
		const shown = new Set(listed.map((e) => e.path));
		const astray = [...this.drafts.values()].filter((d) => !shown.has(d.path) && (draftChanged(d) || (selection.kind === "event" && selection.path === d.path)));
		const head = el.createDiv({ cls: "ac-editor-tree-head" });
		head.createSpan({ text: `Events (${listed.length})` });
		const add = head.createEl("button", { cls: "clickable-icon", attr: { "aria-label": "Add event" } });
		setIcon(add, "plus");
		add.addEventListener("click", () => {
			const day = this.addDay();
			if (day !== null) this.create(day);
		});
		if (listed.length + astray.length > FIND_FROM) {
			const find = el.createEl("input", { cls: "ac-editor-find", attr: { type: "search", placeholder: "Find event", "aria-label": "Find event" } });
			find.value = this.find;
			find.addEventListener("input", () => {
				this.find = find.value;
				this.drawTree();
				this.treeEl?.querySelector<HTMLInputElement>(".ac-editor-find")?.focus();
			});
		}
		const wanted = this.find.trim().toLowerCase();
		const fits = (title: string): boolean => !wanted || title.toLowerCase().includes(wanted);
		for (const event of listed) {
			if (!fits(event.title)) continue;
			const draft = this.drafts.get(event.path);
			const item = row(
				event.repeat ? "repeat" : event.end ? "move-horizontal" : "circle-dot",
				event.title,
				selection.kind === "event" && selection.path === event.path,
				() => this.pick({ kind: "event", path: event.path }, true),
				calendar ? whenText(calendar, event) : ""
			);
			if (draft?.isNew) item.addClass("is-new");
			if (draft && draftChanged(draft)) item.addClass("is-changed");
		}
		for (const draft of astray) {
			if (!fits(draft.title)) continue;
			const problem = this.problemOf(draft);
			const item = row(
				draft.removed ? "calendar-x" : "alert-triangle",
				draft.title || "Untitled",
				selection.kind === "event" && selection.path === draft.path,
				() => this.pick({ kind: "event", path: draft.path }, false),
				draft.removed ? "Date taken out" : (problem ?? "Not in this block")
			);
			item.addClass(draft.removed ? "is-removed" : "is-astray");
		}
		el.scrollTop = scroll;
	}

	// ------------------------------------------------------------------- pane

	private drawPane(): void {
		const el = this.paneEl;
		if (!el) return;
		const scroll = el.scrollTop;
		el.empty();
		const selection = this.selection;
		if (selection.kind === "block") this.drawBlockPane(el);
		else if (selection.kind === "style") this.drawStylePane(el);
		else this.drawEventPane(el, selection.path);
		el.scrollTop = scroll;
	}

	private drawBlockPane(el: HTMLElement): void {
		new Setting(el).setName("Block").setHeading();
		const { host } = this.options;
		drawBlockSettings(el, {
			settings: this.settings,
			calendars: host.calendars.all().map((s) => s.calendar),
			defaultCalendar: host.defaultCalendar()?.calendar.name ?? "",
			changed: (redraw) => {
				this.record(redraw ? "" : "block");
				this.refresh(redraw);
			},
		});
	}

	private drawStylePane(el: HTMLElement): void {
		new Setting(el).setName("Style").setHeading();
		drawStylePane(el, {
			app: this.app,
			style: this.style,
			place: this.block?.shownPlace() ?? null,
			everything: this.everything,
			setEverything: (on) => {
				this.everything = on;
				this.drawPane();
			},
			vault: this.options.vaultLook(),
			saved: this.options.saved,
			fonts: this.options.fonts,
			palette: this.options.palette,
			changed: (redraw) => {
				this.record(redraw ? "" : "style");
				this.refresh(redraw);
			},
		});
		new Setting(el)
			.setName("Clear style")
			.setDesc("Takes out this block's own style settings. The saved style it follows stays.")
			.addButton((b) =>
				b
					.setButtonText("Clear")
					.setDisabled(Object.keys(this.style.look).length === 0)
					.onClick(() => {
						this.style.look = {};
						this.record();
						this.refresh(true);
					})
			);
	}

	private drawEventPane(el: HTMLElement, path: string): void {
		const draft = this.draftOf(path);
		if (!draft) {
			new Setting(el).setName("Event").setHeading();
			el.createDiv({ cls: "ac-editor-note", text: "This event's note isn't in the vault anymore." });
			return;
		}
		new Setting(el).setName(draft.isNew ? "New event" : "Event").setHeading();
		const problems = el.createEl("ul", { cls: "ac-problems" });
		const showProblem = (): void => {
			problems.empty();
			const problem = this.problemOf(draft);
			if (problem) problems.createEl("li", { text: problem });
		};
		showProblem();
		const calendar = (): Calendar | null => this.resolve(draft.calendar)?.calendar ?? null;
		/** After a change typed: the block and list show it, the pane stays as it is. */
		const typed = (field: string): void => {
			this.record(`${path}:${field}`);
			this.refresh(false);
			showProblem();
		};
		const text = (field: "title" | "date" | "end" | "repeat", name: string, desc: string, placeholder: string, check?: (value: string) => string | null): void => {
			const setting = new Setting(el).setName(name).setDesc(desc);
			const note = check ? setting.descEl.createDiv({ cls: "ac-field-note" }) : null;
			const checked = (value: string): void => {
				if (!note || !check) return;
				const problem = value.trim() ? check(value) : null;
				note.toggleClass("mod-warning", problem !== null);
				note.setText(problem ?? "");
				// A warning stays in sight, not in the help tip.
				setting.settingEl.toggleClass("anvil-desc-shown", problem !== null);
			};
			setting.addText((t) => {
				t.setPlaceholder(placeholder)
					.setValue(draft[field])
					.setDisabled(draft.removed)
					.onChange((value) => {
						draft[field] = value;
						checked(value);
						typed(field);
					});
				t.inputEl.dataset.acField = field;
			});
			checked(draft[field]);
		};
		const dateCheck = (value: string): string | null => {
			const cal = calendar();
			return cal && !parseDate(cal, value) ? `"${value}" isn't a date in ${cal.name}.` : null;
		};
		const cal = calendar();
		const example = cal ? formatDate(cal, todayIn(cal) ?? { day: yearStart(cal, 1), precision: "day" }) : "";

		if (draft.removed) {
			new Setting(el)
				.setName("Date taken out")
				.setDesc("When you save, its date is taken out of its note, so it's on no calendar or timeline. The note stays.")
				.setClass("anvil-desc-shown")
				.addButton((b) =>
					b.setButtonText("Put it back").onClick(() => {
						draft.removed = false;
						this.record();
						this.refresh(true);
					})
				);
		}
		text(
			"title",
			"Event name",
			draft.isNew ? "The name of its note, made in the block's first folder, or this note's folder, when you save." : `The name of its note, ${draft.path}. A new name renames the note when you save, and links to it follow as Obsidian's settings say.`,
			"New event"
		);
		text("date", "Start date", `When it happened, or began, in its calendar's dates.${example ? ` As: ${example}.` : ""} A month or a year alone is fine.`, example, dateCheck);
		text("end", "End date", "When it ended, for an event that lasted. Blank for one that didn't.", "None", dateCheck);
		new Setting(el)
			.setName("Event calendar")
			.setDesc("The calendar its dates are in. Another calendar of the block's world shows it converted.")
			.addDropdown((dropdown) => {
				const { host } = this.options;
				dropdown.addOption("", `Default (${host.defaultCalendar()?.calendar.name ?? "none yet"})`);
				for (const stored of host.calendars.all()) dropdown.addOption(stored.calendar.name, stored.calendar.name);
				if (draft.calendar && !host.calendars.get(draft.calendar)) dropdown.addOption(draft.calendar, `${draft.calendar} (no such calendar)`);
				dropdown
					.setValue(host.calendars.get(draft.calendar)?.calendar.name ?? draft.calendar)
					.setDisabled(draft.removed)
					.onChange((value) => {
						draft.calendar = value;
						this.record();
						this.refresh(true);
					});
			});
		text("repeat", "Repeat rule", "How it repeats, for a birthday, an anniversary or a holiday: every year, every 3 months, 2nd Thursday of November, first full moon of the year. Blank for once. An event that repeats is moved here, not by dragging.", "Once", (value) => {
			const cal2 = calendar();
			if (!cal2) return null;
			const read = parseRepeat(cal2, value, { anchored: true });
			return "problem" in read ? read.problem : null;
		});
		const color = new Setting(el).setName("Event color").setDesc("Its name, dot and bar, on every calendar and timeline, over the block's event color.");
		addColorSwatch(color, {
			app: this.app,
			title: "Event color",
			value: draft.color,
			unset: "transparent",
			palette: this.options.palette,
			paletteHome: PALETTE_HOME,
			pick: (picked) => {
				draft.color = picked;
				this.record();
				this.refresh(true);
			},
		});
		addResetButton(color, "Back to the block's event color", draft.color !== "", () => {
			draft.color = "";
			this.record();
			this.refresh(true);
		});

		if (draft.isNew) {
			new Setting(el).setName("Discard event").setDesc("It isn't made when you save.").addButton((b) =>
				b
					.setButtonText("Discard")
					.setDestructive()
					.onClick(() => {
						this.drafts.delete(path);
						this.selection = { kind: "block" };
						this.record();
						this.refresh(true);
					})
			);
		} else if (!draft.removed) {
			new Setting(el)
				.setName("Take date out")
				.setDesc("Takes it off every calendar and timeline when you save, by taking its date, end and repeat rule out of its note. The note stays.")
				.addButton((b) =>
					b
						.setButtonText("Take date out")
						.setDestructive()
						.onClick(() => {
							draft.removed = true;
							this.record();
							this.refresh(true);
						})
				);
		}
	}

	// ------------------------------------------------------------------- save

	/** Saves, and its host closes; returns whether it saved. A problem to fix, or a block changed in its note, keeps it open. */
	async save(): Promise<boolean> {
		if (this.saving) return false;
		this.saving = true;
		try {
			const drafts = [...this.drafts.values()].filter(draftChanged);
			const wrong = drafts.find((d) => this.problemOf(d) !== null);
			if (wrong) {
				new Notice(`${wrong.title || "An event"}: ${this.problemOf(wrong)} Fix it, or take its date out, before saving.`);
				this.pick({ kind: "event", path: wrong.path }, false);
				return false;
			}
			const settingsChanged = !sameValue(this.settings, this.original.settings);
			const styleChanged = !sameValue(this.style, this.original.style);
			if (settingsChanged || styleChanged) {
				const written = await this.options.writeBlock((body) => {
					let next = body;
					if (settingsChanged) next = writeSpecLines(next, this.settings);
					if (styleChanged) next = writeLookLines(next, this.style.look, this.style.saved);
					return next;
				});
				if (!written) return false;
			}
			const report = await saveEvents(this.app, drafts, this.options.properties());
			if (report.problems.length) new Notice(`Saved, but:\n${report.problems.join("\n")}`, 10000);
			this.ends.saved();
			return true;
		} finally {
			this.saving = false;
		}
	}
}
