/**
 * Anvil-Chronicles: calendars for invented worlds, and timelines of the events in a
 * vault's notes. See DESIGN.md.
 */

import { Editor, MarkdownPostProcessorContext, MarkdownView, Notice, Platform, Plugin, TFile, WorkspaceLeaf, normalizePath } from "obsidian";
import { ANVIL_SUBFOLDERS, cleanAnvilFolder } from "./src/kit/folders";
import { onApi, publishApi } from "./src/kit/registry";
import { chroniclesApi } from "./src/api";
import { PaletteStore } from "./src/kit/palette-store";
import { AnvilToolsApi, TOOLS_API_VERSION, TOOLS_PLUGIN_ID } from "./src/kit/contracts/tools";
import { AnvilFolderFollower, OwnFolder } from "./src/kit/anvil-folder";
import { ensureFolder } from "./src/kit/vault-files";
import { processNote } from "./src/kit/notes";
import { keepShowLinks } from "./src/kit/keep-show-links";
import { warnIfNewer } from "./src/kit/ui/settings";
import { CalendarStore, StoredCalendar, calendarsFolderOf } from "./src/calendar/store";
import { EventIndex } from "./src/events/index";
import { ChroniclesData, DATA_VERSION, loadSettings } from "./src/settings";
import { BLOCK_LANGUAGE, readBlockSpec } from "./src/views/spec";
import { BlockShown, ChronicleBlock, HOVER_SOURCE } from "./src/views/render";
import { BlockEditor, BlockEditorOptions } from "./src/editor/block-editor";
import { BlockEditorModal, BlockEditorView, EDITOR_VIEW_TYPE, EditorState, EditorTarget } from "./src/editor/editor-hosts";
import { openFloatingOverFullScreen } from "./src/kit/ui/window-float";
import { askUnsaved } from "./src/kit/ui/unsaved";
import { BLOCK_VIEW_TYPE, BlockView, BlockViewState } from "./src/views/block-view";
import { ShowBlock } from "./src/views/show-block";
import { readShowLine } from "./src/views/show";
import { fenceAt, findBlockFences } from "./src/views/fences";
import type { Look } from "./src/views/look";
import { LookModal, SavedStyleChoice } from "./src/look-modal";
import { SavedStyle, findSavedStyle, styleNameProblem } from "./src/saved-styles";
import { ConvertModal } from "./src/convert-modal";
import { ChroniclesSettingTab } from "./src/settings-tab";
import { addSidebarSection } from "./src/kit/sidebar";
import { setUpAnvilSidebar } from "./src/kit/ui/sidebar-view";
import { chroniclesSection } from "./src/sidebar-section";
import { EXAMPLES_CALENDAR, EXAMPLES_ROOT, planExamples } from "./src/examples";
import type { ExampleReport } from "./src/examples-modal";
import { REACH, SAILORS } from "./src/calendar/samples";

/** The sample notes, put in by the build from examples/: [path, text]. */
declare const EXAMPLE_FILES: Array<[string, string]>;

const PLUGIN_NAME = "Anvil-Chronicles";

/** The block editor's own window, as large as Anvil-Landmarks' scene editor's. */
const EDITOR_WINDOW_SIZE = { width: 1280, height: 860 };

/** The samples' folder in the Anvil folder's Samples, one per plugin, as before 0.7. From 0.7 to 1.0 they went in Samples/Anvil-Chronicles Examples. */
const SAMPLES_FOLDER = "Chronicles";

export default class AnvilChroniclesPlugin extends Plugin {
	data!: ChroniclesData;
	calendars!: CalendarStore;
	events!: EventIndex;
	/** The suite's palette of named colors, offered by color pickers (anvil-kit's PaletteStore). */
	palette!: PaletteStore;
	/** Following Anvil-Tools' Anvil folder, and moving this plugin's own folders with it. */
	folder!: AnvilFolderFollower;
	/** Null until onload has made it: settings can change on disk while they're still loading. */
	private settingsTab: ChroniclesSettingTab | null = null;
	/** Blocks to draw again when the vault's style changes. */
	private lookListeners = new Set<() => void>();
	/** The vault's style being tried in its style window, shown on every block until it closes. */
	private previewLook: Look | null = null;
	/** A saved style being tried in its style window, shown on the blocks that follow it until it closes. */
	private previewSaved: SavedStyle | null = null;
	/** Unsaved changes for the editor tab being opened to keep editing them. */
	private pendingRestore: EditorState | null = null;
	/** What the block showed, for the editor tab being opened on it. */
	private pendingShown: BlockShown | null = null;

	async onload(): Promise<void> {
		this.data = loadSettings(await this.loadData());
		warnIfNewer(PLUGIN_NAME, this.data.dataVersion, DATA_VERSION);

		this.palette = this.addChild(new PaletteStore(this.app, { folder: () => cleanAnvilFolder(this.data.folder) }));
		this.calendars = this.addChild(new CalendarStore(this.app, () => this.data.folder));
		this.events = this.addChild(
			new EventIndex(
				this.app,
				() => this.data.properties,
				(name) => {
					const stored = name ? this.calendars.get(name) : this.defaultCalendar();
					return stored ? { name: stored.calendar.name, calendar: stored.calendar } : null;
				}
			)
		);
		// Events are read in their calendars: when one changes, every note is read again.
		this.register(this.calendars.onChange(() => this.events.rebuild()));

		this.folder = new AnvilFolderFollower({
			plugin: this,
			pluginName: PLUGIN_NAME,
			folder: () => this.data.folder,
			setFolder: (folder) => (this.data.folder = folder),
			usesToolsFolder: () => this.data.useToolsFolder,
			setUsesToolsFolder: (on) => (this.data.useToolsFolder = on),
			save: () => this.save(),
			palette: this.palette,
			ownFolders: (root) => this.ownFolders(root),
			reread: () => this.calendars.reload(),
			refresh: () => this.settingsTab?.refresh(),
		});

		this.settingsTab = new ChroniclesSettingTab(this.app, this);
		this.addSettingTab(this.settingsTab);
		this.register(this.calendars.onChange(() => this.settingsTab?.refresh()));
		this.register(this.events.onChange(() => this.settingsTab?.eventsChanged()));

		this.registerHoverLinkSource(HOVER_SOURCE, { display: "Anvil-Chronicles", defaultMod: true });
		this.registerView(BLOCK_VIEW_TYPE, (leaf) => new BlockView(leaf, this, (note, index, source, shown) => void this.editBlock(note, index, source, shown, (edit) => this.writeFencedBlock(note, index, source, edit))));
		this.registerView(EDITOR_VIEW_TYPE, (leaf) => new BlockEditorView(leaf, this));
		// Windows follow the notes they show when those are renamed.
		keepShowLinks(this, [BLOCK_LANGUAGE]);
		this.registerMarkdownCodeBlockProcessor(BLOCK_LANGUAGE, (source, el, ctx) => {
			// A window onto another note's block.
			if (readShowLine(source)) {
				ctx.addChild(new ShowBlock(el, this, source, ctx.sourcePath, (note, index) => void this.openBlockInTab(note, index)));
				return;
			}
			ctx.addChild(
				new ChronicleBlock(el, this, readBlockSpec(source), ctx.sourcePath, {
					editBlock: (shown) => void this.editBlock(ctx.sourcePath, this.blockPlace(el, ctx, source), source, shown, (edit) => this.writeBlock(el, ctx, source, edit)),
					openInTab: () => void this.openBlockInTab(ctx.sourcePath, this.blockPlace(el, ctx, source)),
				})
			);
		});

		// Ids as released: hotkeys are bound to them.
		const insert = (id: string, name: string, body: string): void => {
			this.addCommand({ id, name, editorCallback: (editor) => insertBlock(editor, body) });
		};
		insert("insert-day", "Insert day calendar", "view: day");
		insert("insert-week", "Insert week calendar", "view: week");
		insert("insert-month", "Insert month calendar", "view: month");
		insert("insert-year", "Insert year calendar", "view: year");
		insert("insert-timeline", "Insert timeline", "view: timeline\nfolder: ");
		this.addCommand({
			id: "open-block-in-tab",
			name: "Open block in its own tab",
			checkCallback: (checking) => {
				const view = this.app.workspace.getActiveViewOfType(MarkdownView);
				const file = view?.file;
				if (!view || !file || view.getMode() !== "source") return false;
				const index = fenceAt(findBlockFences(view.editor.getValue()), view.editor.getCursor().line);
				if (index < 0) return false;
				if (!checking) void this.openBlockInTab(file.path, index);
				return true;
			},
		});
		this.addCommand({
			id: "convert-date",
			name: "Convert date",
			callback: () => {
				const file = this.app.workspace.getActiveFile();
				const event = file ? this.events.get(file.path) : null;
				const start = event ? this.calendarNamed(event.calendar) : this.defaultCalendar();
				new ConvertModal(
					this.app,
					this.calendars.all().map((s) => s.calendar),
					start?.calendar ?? null
				).open();
			},
		});

		setUpAnvilSidebar(this);
		addSidebarSection(this, chroniclesSection(this));

		onApi<AnvilToolsApi>(this, TOOLS_PLUGIN_ID, TOOLS_API_VERSION, (api) => {
			this.folder.toolsChanged(api);
			this.settingsTab?.refresh();
		});

		// Last, so another Anvil plugin told of it finds everything ready.
		publishApi(
			this,
			chroniclesApi({
				version: this.manifest.version,
				all: () => this.calendars.all(),
				defaultCalendar: () => this.defaultCalendar(),
				calendarNamed: (name) => this.calendarNamed(name),
				onChange: (callback) => {
					const stopCalendars = this.calendars.onChange(callback);
					this.defaultListeners.add(callback);
					return () => {
						stopCalendars();
						this.defaultListeners.delete(callback);
					};
				},
			})
		);
	}

	/** Told when the default calendar is chosen, for other plugins following the calendars. */
	private readonly defaultListeners = new Set<() => void>();

	/** The default calendar was chosen in settings: blocks and other plugins follow. */
	defaultCalendarChanged(): void {
		this.events.rebuild();
		for (const listener of this.defaultListeners) listener();
	}

	async save(): Promise<void> {
		await this.saveData(this.data);
	}

	/**
	 * Settings changed on disk, by Sync or another device: read again and migrated, so
	 * an older copy here never writes over them, and everything drawn from them redrawn.
	 */
	async onExternalSettingsChange(): Promise<void> {
		const before = this.data;
		this.data = loadSettings(await this.loadData());
		const folderMoved = cleanAnvilFolder(before.folder) !== cleanAnvilFolder(this.data.folder);
		if (folderMoved) {
			void this.palette.reload();
			await this.calendars.reload();
		}
		this.events.rebuild();
		this.redrawBlocks();
		this.settingsTab?.refresh();
	}

	/** This plugin's own folders under an Anvil folder, moved with it: its calendars and its samples. */
	private ownFolders(root: string): OwnFolder[] {
		const samples = `${cleanAnvilFolder(root)}/${ANVIL_SUBFOLDERS.samples}`;
		return [
			{ name: ANVIL_SUBFOLDERS.calendars, path: calendarsFolderOf(root) },
			{ name: `${ANVIL_SUBFOLDERS.samples}/${SAMPLES_FOLDER}`, path: `${samples}/${SAMPLES_FOLDER}` },
			{ name: `${ANVIL_SUBFOLDERS.samples}/${EXAMPLES_ROOT}`, path: `${samples}/${EXAMPLES_ROOT}` },
		];
	}

	/** The calendar for notes and blocks that name none: the one chosen, else the first. */
	defaultCalendar(): StoredCalendar | null {
		const chosen = this.data.defaultCalendar ? this.calendars.get(this.data.defaultCalendar) : null;
		return chosen ?? this.calendars.all()[0] ?? null;
	}

	/** Where the samples are offered to go: their own folder in the Anvil folder's Samples. */
	examplesFolder(): string {
		return normalizePath(`${cleanAnvilFolder(this.data.folder)}/${ANVIL_SUBFOLDERS.samples}/${SAMPLES_FOLDER}`);
	}

	/**
	 * Writes the samples into a folder, keeping any file already there, and adds the
	 * Reckoning of the Reach to the calendars when the vault has none of that name.
	 */
	async installExamples(folder: string): Promise<ExampleReport> {
		const files = planExamples(EXAMPLE_FILES, folder);
		if (!files.length) throw new Error("that isn't a folder name.");
		const { vault } = this.app;
		const report: ExampleReport = { written: 0, kept: [], calendarsAdded: [], worldSet: false };
		const reach = this.calendars.get(EXAMPLES_CALENDAR);
		if (!reach) {
			await this.calendars.create(structuredClone(REACH));
			report.calendarsAdded.push(REACH.name);
		} else if (!reach.calendar.world) {
			// A Reckoning from before worlds: in the Reach's world, so the Sailors' Count lines up with it.
			await this.calendars.save(reach.path, { ...reach.calendar, world: REACH.world, worldOffset: REACH.worldOffset });
			report.worldSet = true;
		}
		if (!this.calendars.get(SAILORS.name)) {
			await this.calendars.create(structuredClone(SAILORS));
			report.calendarsAdded.push(SAILORS.name);
		}
		for (const file of files) {
			const path = normalizePath(file.path);
			if (vault.getAbstractFileByPath(path)) {
				report.kept.push(path);
				continue;
			}
			await ensureFolder(this.app, path.slice(0, path.lastIndexOf("/")));
			await vault.create(path, file.text);
			report.written++;
		}
		return report;
	}

	/** A calendar by name; the default when the name is empty. */
	calendarNamed(name: string): StoredCalendar | null {
		return name ? this.calendars.get(name) : this.defaultCalendar();
	}

	/** The property a note gives its date in, first of those read. */
	dateProperty(): string {
		return this.data.properties.date[0] ?? "anv-date";
	}

	/** The vault's style, which every block's own is laid over: the one being tried, while its window is open. */
	look(): Look {
		return this.previewLook ?? this.data.look;
	}

	/** Where every block's toolbar sits; a change redraws blocks as a change of look does. */
	toolbarPlace(): "above" | "below" {
		return this.data.toolbar;
	}

	onLookChange(callback: () => void): () => void {
		this.lookListeners.add(callback);
		return () => this.lookListeners.delete(callback);
	}

	/** After the vault's style changes in settings: saved, and every block drawn again. */
	async lookChanged(): Promise<void> {
		await this.save();
		this.redrawBlocks();
	}

	/** Draws every block again, as the vault's style or the toolbar's place is now. */
	private redrawBlocks(): void {
		for (const listener of this.lookListeners) listener();
	}

	/** A saved style, by name: the one being tried in its window, while it's open. */
	savedStyle(name: string): Look | null {
		const preview = this.previewSaved;
		if (preview && preview.name.toLowerCase() === name.trim().toLowerCase()) return preview.look;
		return findSavedStyle(this.data.styles, name)?.look ?? null;
	}

	/** The saved styles, for the block editor to pick from and add to. */
	private savedStyleChoice(): SavedStyleChoice {
		return {
			names: () => this.data.styles.map((s) => s.name),
			get: (name) => this.savedStyle(name),
			nameProblem: (name) => styleNameProblem(name, this.data.styles),
			create: async (name, look) => {
				this.data.styles.push({ name, look });
				await this.lookChanged();
				this.settingsTab?.refresh();
			},
		};
	}

	// --------------------------------------------------------- the block editor

	/**
	 * Opens the block editor on a block, as the settings say: a dialog, a window or a
	 * tab. A dialog writes the block with `write`; a tab or window finds it by its place
	 * among the note's blocks, so it can outlive the note's view. One already on the
	 * block is shown rather than opened twice.
	 */
	private async editBlock(note: string, which: number | { line: number | null; source: string }, source: string, shown: BlockShown, write: (edit: (body: string) => string) => Promise<boolean>): Promise<void> {
		const mode = this.data.editorMode;
		if (mode === "modal") {
			new BlockEditorModal(this.app, { ...this.editorBase(note, source, shown), writeBlock: write }).open();
			return;
		}
		const index = await this.blockIndex(note, which);
		if (index < 0) {
			new Notice("Couldn't find this block in its note. Save the note and try again.");
			return;
		}
		await this.openEditorTab({ note, index }, shown, null);
	}

	/** Opens, or shows, an editor tab or window on a block; with `restore`, a new one with its changes. */
	private async openEditorTab(target: EditorTarget, shown: BlockShown | null, restore: EditorState | null): Promise<void> {
		const { workspace } = this.app;
		const open = workspace.getLeavesOfType(EDITOR_VIEW_TYPE).find((leaf) => {
			const editing = leaf.view instanceof BlockEditorView ? leaf.view.editing : null;
			return editing?.note === target.note && editing.index === target.index;
		});
		if (open && !restore) {
			await workspace.revealLeaf(open);
			return;
		}
		this.pendingRestore = restore;
		this.pendingShown = shown;
		const leaf = this.newEditorLeaf();
		try {
			await leaf.setViewState({ type: EDITOR_VIEW_TYPE, state: { ...target }, active: true });
		} finally {
			this.pendingRestore = null;
			this.pendingShown = null;
		}
		await workspace.revealLeaf(leaf);
	}

	/** A tab, or a window of its own: on mobile, where there are no windows, a tab. */
	private newEditorLeaf(): WorkspaceLeaf {
		if (this.data.editorMode === "window" && !Platform.isMobile) {
			return openFloatingOverFullScreen(() => this.app.workspace.openPopoutLeaf({ size: EDITOR_WINDOW_SIZE }), EDITOR_WINDOW_SIZE);
		}
		return this.app.workspace.getLeaf("tab");
	}

	/** What every block editor needs, but how it writes the block. */
	private editorBase(notePath: string, source: string, shown: BlockShown | null): Omit<BlockEditorOptions, "writeBlock"> {
		return {
			host: this,
			properties: () => this.data.properties,
			notePath,
			source,
			shown,
			vaultLook: () => this.data.look,
			saved: this.savedStyleChoice(),
			fonts: () => this.fontFamilies(),
			palette: this.palette,
		};
	}

	/** For an editor tab or window: the block is written back by its place in the note. */
	editorOptions(target: EditorTarget, source: string, shown: BlockShown | null): BlockEditorOptions {
		return { ...this.editorBase(target.note, source, shown), writeBlock: (edit) => this.writeFencedBlock(target.note, target.index, source, edit) };
	}

	takeShown(): BlockShown | null {
		const shown = this.pendingShown;
		this.pendingShown = null;
		return shown;
	}

	takeEditorRestore(): EditorState | null {
		const restore = this.pendingRestore;
		this.pendingRestore = null;
		return restore;
	}

	/**
	 * An editor tab or window closed with unsaved changes, which nothing can stop. So
	 * the question comes straight after: Save them, Discard them, or Keep editing, which
	 * opens the editor again just as it was.
	 */
	unsavedEditorClosed(state: EditorState): void {
		void (async () => {
			const name = state.target.note.split("/").pop()?.replace(/\.md$/, "") ?? state.target.note;
			const choice = await askUnsaved(this.app, `The block editor closed with unsaved changes to the block in ${name}.`);
			if (choice === "keep") {
				await this.openEditorTab(state.target, state.shown, state);
			} else if (choice === "save") {
				const editor = new BlockEditor(this.app, this.editorOptions(state.target, state.source, state.shown), { saved: () => undefined, cancel: () => undefined });
				editor.restore(state.draft);
				if (await editor.save()) {
					new Notice(`Saved the block in ${name}.`);
				} else {
					// Not saved: back to the editor, rather than losing the changes.
					new Notice("Not saved. The editor is open again with your changes.");
					await this.openEditorTab(state.target, state.shown, state);
				}
			}
		})();
	}

	/**
	 * Opens the style window for the style of every block: every block shows it as it's
	 * changed, and Save keeps it. `saved` is told after it's saved.
	 */
	editVaultStyle(saved: () => void): void {
		new LookModal(this.app, {
			title: "Edit block style",
			intro: "How every calendar and timeline block looks, unless it sets its own: select the pencil on a block, then Style, to change its own. Anything left unset follows the theme. Blocks show each change as you make it.",
			unsaved: "The style of every block has changes that aren't saved.",
			style: { saved: "", look: this.data.look },
			place: null,
			vault: null,
			fonts: () => this.fontFamilies(),
			palette: this.palette,
			preview: (style) => {
				this.previewLook = style?.look ?? null;
				this.redrawBlocks();
			},
			save: async (next) => {
				this.previewLook = null;
				this.data.look = next.look;
				await this.lookChanged();
				saved();
			},
		}).open();
	}

	/**
	 * Opens the style window for a saved style, or a new one of this name, made when
	 * it's saved: the blocks that follow it show it as it's changed.
	 */
	editSavedStyle(name: string, isNew: boolean, saved: () => void): void {
		const now = isNew ? null : findSavedStyle(this.data.styles, name);
		if (!isNew && !now) return;
		new LookModal(this.app, {
			title: isNew ? "New style" : `Edit ${name}`,
			intro: `A saved style: blocks with the line style: ${name} follow it, and their own style lines are laid over it. What it leaves unset follows the style of every block.`,
			unsaved: `${name} has changes that aren't saved.`,
			style: { saved: "", look: now?.look ?? {} },
			place: null,
			vault: this.data.look,
			fonts: () => this.fontFamilies(),
			palette: this.palette,
			preview: (style) => {
				this.previewSaved = style ? { name, look: style.look } : null;
				this.redrawBlocks();
			},
			save: async (next) => {
				this.previewSaved = null;
				const kept = findSavedStyle(this.data.styles, name);
				if (kept) kept.look = next.look;
				else this.data.styles.push({ name, look: next.look });
				await this.lookChanged();
				saved();
			},
		}).open();
	}

	/** Deletes a saved style: blocks that name it say so, and follow the style of every block. */
	async deleteSavedStyle(name: string): Promise<void> {
		this.data.styles = this.data.styles.filter((s) => s.name.toLowerCase() !== name.toLowerCase());
		await this.lookChanged();
	}

	/** Adds saved styles, already given free names. */
	async addSavedStyles(styles: SavedStyle[]): Promise<void> {
		if (!styles.length) return;
		this.data.styles.push(...styles);
		await this.lookChanged();
	}

	/** Where a block is in its note, to find it there: its first line, if Obsidian says, and its lines. */
	private blockPlace(el: HTMLElement, ctx: MarkdownPostProcessorContext, source: string): { line: number | null; source: string } {
		const info = ctx.getSectionInfo(el);
		return { line: info ? info.lineStart : null, source };
	}

	/** A block's place among its note's blocks: by its first line, if Obsidian said, else by its lines; -1 when it isn't there. */
	private async blockIndex(note: string, which: number | { line: number | null; source: string }): Promise<number> {
		if (typeof which === "number") return which;
		const file = this.app.vault.getFileByPath(note);
		const fences = file instanceof TFile ? findBlockFences(await this.app.vault.cachedRead(file)) : [];
		const index = which.line !== null ? fences.findIndex((f) => f.lineStart === which.line) : -1;
		return index >= 0 ? index : fences.findIndex((f) => f.source.trim() === which.source.trim());
	}

	/** Shows a note's block in a tab of its own: the one already showing it, if there is one. */
	private async openBlockInTab(note: string, which: number | { line: number | null; source: string }): Promise<void> {
		const index = await this.blockIndex(note, which);
		if (index < 0) {
			new Notice("Couldn't find this block in its note. Save the note and try again.");
			return;
		}
		const state: BlockViewState = { note, index };
		const open = this.app.workspace.getLeavesOfType(BLOCK_VIEW_TYPE).find((leaf) => {
			const shown = leaf.view.getState();
			return shown.note === note && shown.index === index;
		});
		const leaf = open ?? this.app.workspace.getLeaf("tab");
		if (!open) await leaf.setViewState({ type: BLOCK_VIEW_TYPE, state, active: true });
		await this.app.workspace.revealLeaf(leaf);
	}

	/** The Import fonts tool's families, offered first for fonts. Empty without Anvil-Tools. */
	fontFamilies(): string[] {
		return this.folder.tools?.fonts().map((f) => f.family) ?? [];
	}

	/**
	 * Writes a block's lines anew, if they're still as drawn: its style, from the style
	 * window, or its settings, from the settings window. Through the editor when the note
	 * is open in one, so typing not yet saved there is kept. Returns whether it was written.
	 */
	private async writeBlock(el: HTMLElement, ctx: MarkdownPostProcessorContext, source: string, edit: (body: string) => string): Promise<boolean> {
		const info = ctx.getSectionInfo(el);
		const file = this.app.vault.getFileByPath(ctx.sourcePath);
		if (!info || !file) {
			new Notice("This block can't be changed from here. Change its lines in its note.");
			return false;
		}
		const trim = (text: string): string => text.replace(/\s+$/, "");
		let written = false;
		await processNote(this.app, file, (data) => {
			const lines = data.split("\n");
			const body = lines.slice(info.lineStart + 1, info.lineEnd).join("\n");
			const fenced = lines[info.lineStart]?.includes(BLOCK_LANGUAGE) && /^\s*(```|~~~)/.test(lines[info.lineEnd] ?? "");
			if (!fenced || trim(body) !== trim(source)) return data;
			const next = edit(body);
			written = true;
			return [...lines.slice(0, info.lineStart + 1), ...(next ? next.split("\n") : []), ...lines.slice(info.lineEnd)].join("\n");
		});
		if (!written) new Notice("The block changed while its window was open, so nothing was saved. Try again.");
		return written;
	}

	/**
	 * Writes a block's lines anew, found by its place among its note's blocks, if
	 * they're still as drawn: from the block's own tab, which has no section to ask.
	 */
	private async writeFencedBlock(note: string, index: number, source: string, edit: (body: string) => string): Promise<boolean> {
		const file = this.app.vault.getFileByPath(note);
		if (!file) {
			new Notice(`The note "${note}" isn't in the vault anymore.`);
			return false;
		}
		const trim = (text: string): string => text.replace(/\s+$/, "");
		let written = false;
		await processNote(this.app, file, (data) => {
			const fence = findBlockFences(data)[index];
			if (!fence || trim(fence.source) !== trim(source)) return data;
			const lines = data.split("\n");
			const next = edit(fence.source);
			written = true;
			return [...lines.slice(0, fence.lineStart + 1), ...(next ? next.split("\n") : []), ...lines.slice(fence.lineEnd)].join("\n");
		});
		if (!written) new Notice("The block changed while its window was open, so nothing was saved. Try again.");
		return written;
	}

	/** After the property names change: every note is read again. */
	propertiesChanged(): void {
		this.events.rebuild();
	}
}

/** Puts a block in the note at the cursor, on lines of its own. */
function insertBlock(editor: Editor, body: string): void {
	const cursor = editor.getCursor();
	const before = cursor.ch > 0 ? "\n\n" : "";
	editor.replaceRange(`${before}\`\`\`${BLOCK_LANGUAGE}\n${body}\n\`\`\`\n`, cursor);
}
