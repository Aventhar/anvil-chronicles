/**
 * Anvil-Chronicles: calendars for invented worlds, and timelines of the events in a
 * vault's notes. See DESIGN.md.
 */

import { Editor, MarkdownPostProcessorContext, Notice, Plugin, TFile, Vault, normalizePath } from "obsidian";
import { cleanAnvilFolder } from "./src/kit/folders";
import { onApi } from "./src/kit/registry";
import { PaletteStore } from "./src/kit/palette-store";
import { AnvilToolsApi, TOOLS_API_VERSION, TOOLS_PLUGIN_ID } from "./src/kit/contracts/tools";
import { freePath, movedPath, nested } from "./src/anvil-folder";
import { CalendarStore, StoredCalendar, calendarsFolderOf } from "./src/calendar/store";
import { EventIndex } from "./src/events/index";
import { ChroniclesData, loadSettings } from "./src/settings";
import { BLOCK_LANGUAGE, readBlockSpec, writeSpecLines } from "./src/views/spec";
import { BlockSettingsModal } from "./src/block-settings-modal";
import { ChronicleBlock, HOVER_SOURCE } from "./src/views/render";
import { Look, writeLookLines } from "./src/views/look";
import { LookModal } from "./src/look-modal";
import { ConvertModal } from "./src/convert-modal";
import { ChroniclesSettingTab } from "./src/settings-tab";
import { addSidebarSection } from "./src/kit/sidebar";
import { setUpAnvilSidebar } from "./src/kit/ui/sidebar-view";
import { chroniclesSection } from "./src/sidebar-section";
import { EXAMPLES_CALENDAR, planExamples } from "./src/examples";
import type { ExampleReport } from "./src/examples-modal";
import { REACH, SAILORS } from "./src/calendar/samples";

/** The sample notes, put in by the build from examples/: [path, text]. */
declare const EXAMPLE_FILES: Array<[string, string]>;

/** How long the Anvil folder must stay unchanged, while it's typed, before files move. */
const MOVE_SETTLE_MS = 1500;

export default class AnvilChroniclesPlugin extends Plugin {
	data!: ChroniclesData;
	calendars!: CalendarStore;
	events!: EventIndex;
	/** The suite's palette of named colors, offered by color pickers (anvil-kit's PaletteStore). */
	palette!: PaletteStore;
	private settingsTab!: ChroniclesSettingTab;
	/** Anvil-Tools' API while it runs: the Anvil folder is its to set. */
	private tools: AnvilToolsApi | null = null;
	/** Blocks to draw again when the vault's look changes. */
	private lookListeners = new Set<() => void>();

	async onload(): Promise<void> {
		this.data = loadSettings(await this.loadData());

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

		this.settingsTab = new ChroniclesSettingTab(this.app, this);
		this.addSettingTab(this.settingsTab);
		this.register(this.calendars.onChange(() => this.settingsTab.refresh()));
		this.register(this.events.onChange(() => this.settingsTab.refresh()));

		this.registerHoverLinkSource(HOVER_SOURCE, { display: "Anvil-Chronicles", defaultMod: true });
		this.registerMarkdownCodeBlockProcessor(BLOCK_LANGUAGE, (source, el, ctx) => {
			ctx.addChild(
				new ChronicleBlock(el, this, readBlockSpec(source), ctx.sourcePath, {
					restyle: {
						open: (look, preview, place) =>
							new LookModal(this.app, {
								look,
								place,
								vault: this.data.look,
								fonts: () => this.fontFamilies(),
								palette: this.palette,
								preview,
								save: async (next) => {
									if (!(await this.writeBlock(el, ctx, source, (body) => writeLookLines(body, next)))) preview(null);
								},
							}).open(),
					},
					reconfigure: {
						open: (settings) =>
							new BlockSettingsModal(this.app, {
								settings,
								calendars: this.calendars.all().map((s) => s.calendar),
								defaultCalendar: this.defaultCalendar()?.calendar.name ?? "",
								save: async (next) => {
									await this.writeBlock(el, ctx, source, (body) => writeSpecLines(body, next));
								},
							}).open(),
					},
				})
			);
		});

		this.addCommand({
			id: "insert-month",
			name: "Insert a month calendar",
			editorCallback: (editor) => insertBlock(editor, "view: month"),
		});
		this.addCommand({
			id: "convert-date",
			name: "Convert a date",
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
		this.addCommand({
			id: "insert-week",
			name: "Insert a week calendar",
			editorCallback: (editor) => insertBlock(editor, "view: week"),
		});
		this.addCommand({
			id: "insert-year",
			name: "Insert a year calendar",
			editorCallback: (editor) => insertBlock(editor, "view: year"),
		});
		this.addCommand({
			id: "insert-timeline",
			name: "Insert a timeline",
			editorCallback: (editor) => insertBlock(editor, "view: timeline\nfolder: "),
		});

		setUpAnvilSidebar(this);
		addSidebarSection(this, chroniclesSection(this));

		this.setUpTools();
	}

	async save(): Promise<void> {
		await this.saveData(this.data);
	}

	/** The calendar for notes and blocks that name none: the one chosen, else the first. */
	defaultCalendar(): StoredCalendar | null {
		const chosen = this.data.defaultCalendar ? this.calendars.get(this.data.defaultCalendar) : null;
		return chosen ?? this.calendars.all()[0] ?? null;
	}

	/** Where the samples are offered to go: Samples/Chronicles in the Anvil folder. */
	examplesFolder(): string {
		return normalizePath(`${cleanAnvilFolder(this.data.folder)}/Samples/Chronicles`);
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
			await this.ensureFolder(path.slice(0, path.lastIndexOf("/")));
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

	/** The vault's look, which every block's own is laid over. */
	look(): Look {
		return this.data.look;
	}

	/** Where every block's toolbar sits; a change redraws blocks as a change of look does. */
	toolbarPlace(): "above" | "below" {
		return this.data.toolbar;
	}

	onLookChange(callback: () => void): () => void {
		this.lookListeners.add(callback);
		return () => this.lookListeners.delete(callback);
	}

	/** After the vault's look changes in settings: saved, and every block drawn again. */
	async lookChanged(): Promise<void> {
		await this.save();
		for (const listener of this.lookListeners) listener();
	}

	/** The Import fonts tool's families, offered first for fonts. Empty without Anvil-Tools. */
	fontFamilies(): string[] {
		return this.tools?.fonts().map((f) => f.family) ?? [];
	}

	/**
	 * Writes a look into a block's lines in its note, if the block is still where it
	 * was drawn from and as it was. Returns whether it was written.
	 */
	/**
	 * Writes a block's lines anew, if they're still as drawn: its style, from the style
	 * window, or its settings, from the settings window.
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
		await this.app.vault.process(file, (data) => {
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

	/** After the property names change: every note is read again. */
	propertiesChanged(): void {
		this.events.rebuild();
	}

	// ------------------------------------------------------------ the Anvil folder

	/**
	 * Anvil-Tools owns the Anvil folder. While this plugin follows it, a change there is
	 * taken up here, and this plugin's calendars move, unless the change came by Sync.
	 */
	private setUpTools(): void {
		onApi<AnvilToolsApi>(this, TOOLS_PLUGIN_ID, TOOLS_API_VERSION, (api) => {
			this.tools = api;
			this.settingsTab.refresh();
			if (!api) return;
			api.onAnvilFolderChanged?.((folder, _from, moved) => {
				if (this.followsTools()) void this.adoptAnvilFolder(cleanAnvilFolder(folder), moved);
			}, this);
			// Changed while this plugin was off: catch up, once the vault is loaded.
			this.app.workspace.onLayoutReady(() => {
				if (this.followsTools() && api.anvilFolder) void this.adoptAnvilFolder(cleanAnvilFolder(api.anvilFolder()), true);
			});
		});
	}

	/** Why Anvil-Tools' folder can't be followed now, or null when it can. */
	toolsFolderUnavailable(): string | null {
		if (!this.tools) return "Anvil-Tools isn't installed, or is turned off.";
		if (!this.tools.anvilFolder || !this.tools.setAnvilFolder) return "Needs Anvil-Tools 1.0 or later.";
		return null;
	}

	followsTools(): boolean {
		return this.data.useToolsFolder && this.toolsFolderUnavailable() === null;
	}

	/** Set while the folder is being typed here, so the settings tab isn't redrawn under the cursor. */
	private typingFolder = false;

	/** Sets the Anvil folder: following Anvil-Tools, there, for every plugin; else this plugin's own. */
	async setAnvilFolder(value: unknown): Promise<void> {
		this.typingFolder = true;
		try {
			if (this.followsTools() && this.tools?.setAnvilFolder) await this.tools.setAnvilFolder(cleanAnvilFolder(value));
			else await this.adoptAnvilFolder(cleanAnvilFolder(value), true);
		} finally {
			this.typingFolder = false;
		}
	}

	async setUseToolsFolder(on: boolean): Promise<void> {
		this.data.useToolsFolder = on;
		await this.save();
		if (on && this.followsTools() && this.tools?.anvilFolder) await this.adoptAnvilFolder(cleanAnvilFolder(this.tools.anvilFolder()), true);
	}

	private async adoptAnvilFolder(folder: string, move: boolean): Promise<void> {
		const from = cleanAnvilFolder(this.data.folder);
		if (folder === from) return;
		this.data.folder = folder;
		await this.save();
		if (move) this.anvilFolderMoved(from);
		else {
			void this.calendars.reload();
			void this.palette.reload();
		}
		if (!this.typingFolder) this.settingsTab.refresh();
	}

	private movingFrom: string | null = null;
	private moveTimer = 0;

	/** Waits for typing to stop, then moves the Calendars folder from the folder first left. */
	private anvilFolderMoved(from: string): void {
		this.movingFrom ??= from;
		window.clearTimeout(this.moveTimer);
		this.moveTimer = window.setTimeout(() => {
			const start = this.movingFrom;
			this.movingFrom = null;
			if (start) void this.moveCalendars(start, cleanAnvilFolder(this.data.folder));
		}, MOVE_SETTLE_MS);
	}

	/**
	 * Moves the Calendars folder from one Anvil folder to another, with Obsidian's own
	 * rename. Into an empty place it moves whole; where one is already, file by file, a
	 * name taken there getting " 2".
	 */
	private async moveCalendars(fromRoot: string, toRoot: string): Promise<void> {
		const { vault, fileManager } = this.app;
		// The palette is every Anvil plugin's: whichever notices first moves it.
		try {
			await this.palette.moveFolder(fromRoot, toRoot);
		} catch (error) {
			console.error("Anvil-Chronicles: moving the palette failed", error);
		}
		const from = calendarsFolderOf(fromRoot);
		const to = calendarsFolderOf(toRoot);
		const folder = vault.getFolderByPath(from);
		if (!folder || nested(from, to) || from === to) return void this.calendars.reload();
		try {
			if (!vault.getAbstractFileByPath(to)) {
				await this.ensureFolder(to.slice(0, to.lastIndexOf("/")));
				await fileManager.renameFile(folder, to);
			} else {
				const files: TFile[] = [];
				Vault.recurseChildren(folder, (child) => {
					if (child instanceof TFile) files.push(child);
				});
				for (const file of files) {
					const target = movedPath(file.path, from, to);
					if (!target) continue;
					await this.ensureFolder(target.slice(0, target.lastIndexOf("/")));
					await fileManager.renameFile(file, freePath(target, (p) => vault.getAbstractFileByPath(p) !== null));
				}
				if (!folder.children.length) await fileManager.trashFile(folder);
			}
			new Notice(`Anvil-Chronicles moved its calendars to ${to}.`);
		} catch (error) {
			console.error(`Anvil-Chronicles: moving ${from} to ${to} failed`, error);
			new Notice(`Anvil-Chronicles couldn't move ${from} to ${to}. What's left is still in ${from}.`);
		}
		await this.calendars.reload();
	}

	private async ensureFolder(path: string): Promise<void> {
		const { vault } = this.app;
		let at = "";
		for (const part of normalizePath(path).split("/")) {
			if (!part) continue;
			at = at ? `${at}/${part}` : part;
			if (!vault.getAbstractFileByPath(at)) await vault.createFolder(at);
		}
	}
}

/** Puts a block in the note at the cursor, on lines of its own. */
function insertBlock(editor: Editor, body: string): void {
	const cursor = editor.getCursor();
	const before = cursor.ch > 0 ? "\n\n" : "";
	editor.replaceRange(`${before}\`\`\`${BLOCK_LANGUAGE}\n${body}\n\`\`\`\n`, cursor);
}
