/**
 * Anvil-Chronicles' settings: the vault's calendars, which properties give notes their
 * dates and which notes' dates can't be read, how blocks look and where their toolbar
 * sits, the suite's colors, the samples, and where files go. Described as
 * definitions, as in the other Anvil plugins, so Obsidian draws them and its settings
 * search finds them; each group is a card.
 */

import { App, Notice, Plugin, normalizePath, PluginSettingTab, Setting, SettingDefinitionItem, SettingGroupItem } from "obsidian";
import { DEFAULT_ANVIL_FOLDER, anvilSubfolderOf, cleanAnvilFolder } from "./kit/folders";
import type { AnvilFolderFollower } from "./kit/anvil-folder";
import { exportAs, importAs } from "./kit/ui/exchange";
import { askConfirm } from "./kit/ui/confirm";
import { askText } from "./kit/ui/pickers";
import { addCommitText, addRowActions } from "./kit/ui/fields";
import { SETTING_PROBLEM, SETTING_UNAVAILABLE, asCards, paletteListDefinition } from "./kit/ui/settings";
import { propertyNameProblem } from "./kit/properties";
import { plural } from "./kit/text";
import { sameValue } from "./kit/same";
import { CALENDARS_EXCHANGE, SAVED_STYLES_EXCHANGE, STYLE_EXCHANGE, calendarsToImport, packCalendars, packSavedStyles, readStyle } from "./exchange-data";
import { SavedStyle, copyName, savedStylesToImport, styleNameProblem } from "./saved-styles";
import type { PaletteStore } from "./kit/palette-store";
import type { CalendarStore, StoredCalendar } from "./calendar/store";
import type { EventIndex } from "./events/index";
import { Calendar, freeCalendarName, readCalendar, writeCalendar } from "./calendar/model";
import { yearLength } from "./calendar/reckon";
import { GREGORIAN, REACH } from "./calendar/samples";
import { ExampleInstaller, ExamplesModal } from "./examples-modal";
import { CalendarModal } from "./calendar-modal";
import { ChroniclesData, EditorMode, PropertyNames, parsePropertyNames, setPropertyPrefix } from "./settings";

export type SettingsHost = Plugin & {
	data: ChroniclesData;
	calendars: CalendarStore;
	events: EventIndex;
	palette: PaletteStore;
	folder: AnvilFolderFollower;
	save(): Promise<void>;
	defaultCalendar(): StoredCalendar | null;
	/** The default calendar was chosen: blocks and other plugins follow. */
	defaultCalendarChanged(): void;
	propertiesChanged(): void;
	lookChanged(): Promise<void>;
	editVaultStyle(saved: () => void): void;
	editSavedStyle(name: string, isNew: boolean, saved: () => void): void;
	deleteSavedStyle(name: string): Promise<void>;
	addSavedStyles(styles: SavedStyle[]): Promise<void>;
} & ExampleInstaller;

/** Calendars to start a new one from. */
const STARTS: Array<{ id: string; name: string; raw: () => Record<string, unknown> }> = [
	{ id: "gregorian", name: "Gregorian (real dates, BCE and CE)", raw: () => structuredClone(GREGORIAN) },
	{ id: "reach", name: "Reckoning of the Reach (an invented sample)", raw: () => structuredClone(REACH) },
	{
		id: "blank",
		name: "Blank: twelve months of 30 days",
		raw: () => ({
			name: "New calendar",
			months: Array.from({ length: 12 }, (_, i) => ({ name: `Month ${i + 1}`, days: 30 })),
			weekdays: Array.from({ length: 7 }, (_, i) => ({ name: `Day ${i + 1}` })),
			eras: [{ name: "First Age", short: "FA", start: 1 }],
		}),
	},
];

/** How many notes with unusable dates are listed. */
const PROBLEMS_LISTED = 20;

/** The property-name rows, each a list of names with commas between. */
const PROPERTY_ROWS: Array<{ key: keyof PropertyNames; name: string; desc: string }> = [
	{
		key: "date",
		name: "Date",
		desc: "The property that says when a note's event happened, or began. Several, with commas between: the first a note has is used. Add fc-date to read notes made for Calendarium.",
	},
	{ key: "end", name: "End", desc: "The property that says when it ended, for an event that lasted." },
	{ key: "calendar", name: "Calendar", desc: "The property that names the note's calendar. Without it, the default calendar." },
	{
		key: "repeat",
		name: "Repeats",
		desc: "The property that says how a note's event repeats, for a birthday, an anniversary or a holiday: every year, every 3 months, 2nd Thursday of November, first full moon of the year.",
	},
	{ key: "color", name: "Event color", desc: "The property that gives a note's event a color of its own, on every calendar and timeline: a color such as #c80 or crimson. The block editor sets it with a color picker." },
];

export class ChroniclesSettingTab extends PluginSettingTab {
	private start = STARTS[0].id;
	/** What "Notes with dates" showed when drawn: the tab is drawn again only when that changes. */
	private datedShown = "";

	constructor(
		app: App,
		private plugin: SettingsHost
	) {
		super(app, plugin);
	}

	/**
	 * Draws the tab again if it's open: after calendars or events change. The field or
	 * button that had the cursor has it again, so a change that comes while the person
	 * moves between fields doesn't lose their place.
	 */
	refresh(): void {
		if (!this.containerEl.isShown()) return;
		const focusable = (): HTMLElement[] => Array.from(this.containerEl.querySelectorAll<HTMLElement>("input, select, textarea, button"));
		const at = focusable().indexOf(this.containerEl.doc.activeElement as HTMLElement);
		this.update();
		if (at >= 0) focusable()[at]?.focus();
	}

	/** After events change: drawn again only if it's open and what it says of them has changed. */
	eventsChanged(): void {
		if (!this.containerEl.isShown() || this.datedSummary() === this.datedShown) return;
		this.refresh();
	}

	/** What "Notes with dates" shows, in a line: the count, and the notes listed with their problems. */
	private datedSummary(): string {
		const { events } = this.plugin;
		const problems = events.allProblems().sort((a, b) => a.path.localeCompare(b.path));
		const listed = problems.slice(0, PROBLEMS_LISTED).map((p) => `${p.path}\u0000${p.problem}`);
		return [events.all().length, problems.length, ...listed].join("\u0001");
	}

	getControlValue(key: string): unknown {
		if (key === "folder") return cleanAnvilFolder(this.plugin.data.folder);
		return undefined;
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		if (key === "folder") await this.plugin.folder.set(value);
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return asCards([
			{ type: "group", heading: "Calendars", items: this.calendarItems() },
			{ type: "group", heading: "Note properties", items: this.propertyItems() },
			{ type: "group", heading: "Notes with dates", items: this.datedNoteItems() },
			{ type: "group", heading: "Blocks", items: this.blockItems() },
			paletteListDefinition({
				app: this.app,
				palette: this.plugin.palette,
				pluginName: "Anvil-Chronicles",
				exportsFolder: () => this.exportsFolder(),
				changed: () => this.update(),
				desc: "The named colors every Anvil plugin offers, for blocks, moons and holidays. Changing one here changes it everywhere it's used.",
			}),
			{
				type: "group",
				heading: "Samples",
				items: [
					{
						name: "Install samples",
						desc: "A small invented history in the Reckoning of the Reach, and a note showing it as timelines, a year, months and a day.",
						render: (setting) => {
							setting.addButton((button) =>
								button.setButtonText("Install…").onClick(() => {
									new ExamplesModal(this.app, this.plugin, (path) => void this.app.workspace.openLinkText(path, "", true)).open();
								})
							);
						},
					},
				],
			},
			{ type: "group", heading: "Files", items: this.fileItems() },
		]);
	}

	// ------------------------------------------------------------------ calendars

	private calendarItems(): SettingGroupItem[] {
		const { calendars } = this.plugin;
		const items: SettingGroupItem[] = calendars.all().map((stored) => ({
			name: stored.calendar.name,
			desc: describe(stored),
			render: (setting) => {
				if (stored.problems.length) setting.settingEl.addClass(SETTING_PROBLEM);
				addRowActions(setting, {
					edit: () => this.edit(stored),
					duplicate: () => this.add(structuredClone(stored.calendar)),
					export: () => void exportAs(this.app, this.exportsFolder(), stored.calendar.name, CALENDARS_EXCHANGE, packCalendars([stored.calendar])),
					delete: {
						app: this.app,
						name: stored.calendar.name,
						detail: "Its file goes the way of any deleted file. Notes dated in it keep their dates, but no calendar reads them until one has its name.",
						run: () => calendars.remove(stored.path),
					},
				});
			},
		}));
		if (!items.length) {
			items.push({
				name: "No calendars yet",
				desc: "Add one to start from: the real-world Gregorian calendar, an invented one to change, or a blank one.",
				searchable: false,
				render: () => {},
			});
		}
		items.push({
			name: "Add a calendar",
			desc: `Start from one of these, and change it as you like. It's saved as a file in ${calendars.path}.`,
			render: (setting) => {
				setting.addDropdown((dropdown) => {
					for (const start of STARTS) dropdown.addOption(start.id, start.name);
					dropdown.setValue(this.start).onChange((v) => (this.start = v));
				});
				setting.addButton((b) =>
					b
						.setButtonText("Add…")
						.setCta()
						.onClick(() => {
							const start = STARTS.find((s) => s.id === this.start) ?? STARTS[0];
							this.add(readCalendar(start.raw()).calendar);
						})
				);
			},
		});
		if (calendars.all().length > 1) {
			items.push({
				name: "Default calendar",
				desc: "For notes and blocks that don't name one.",
				render: (setting) => {
					setting.addDropdown((dropdown) => {
						for (const stored of calendars.all()) dropdown.addOption(stored.calendar.name, stored.calendar.name);
						dropdown.setValue(this.plugin.defaultCalendar()?.calendar.name ?? "").onChange(async (v) => {
							this.plugin.data.defaultCalendar = v;
							await this.plugin.save();
							this.plugin.defaultCalendarChanged();
						});
					});
				},
			});
		}
		items.push({
			name: "Export and import calendars",
			desc: `Take calendars to another vault: Export saves every one to a file in ${this.exportsFolder()}, and Import adds a file's calendars. One whose name you use already comes in as "Name (imported)".`,
			render: (setting) => {
				setting.addButton((b) =>
					b
						.setButtonText("Export")
						.setDisabled(calendars.all().length === 0)
						.onClick(
							() =>
								void exportAs(
									this.app,
									this.exportsFolder(),
									"Calendars",
									CALENDARS_EXCHANGE,
									packCalendars(calendars.all().map((c) => c.calendar))
								)
						)
				);
				setting.addButton((b) => b.setButtonText("Import…").onClick(() => this.importCalendars()));
			},
		});
		return items;
	}

	/** Where exports go: the Exports folder inside the Anvil folder. */
	private exportsFolder(): string {
		return normalizePath(anvilSubfolderOf(this.plugin.data.folder, "exports"));
	}

	private importCalendars(): void {
		importAs(this.app, this.exportsFolder(), CALENDARS_EXCHANGE, async (body) => {
			const { add, same, renamed } = calendarsToImport(
				this.plugin.calendars.all().map((c) => c.calendar),
				body.calendars
			);
			for (const raw of add) await this.plugin.calendars.create(raw);
			if (add.length) this.plugin.events.rebuild();
			const parts = [
				add.length ? `Imported ${plural(add.length, "calendar")}.` : "No new calendars.",
				same ? `${plural(same, "was", "were")} here already.` : "",
				renamed.length ? `Names already used came in as ${renamed.join(", ")}.` : "",
			];
			new Notice(parts.filter(Boolean).join(" "));
			this.update();
		});
	}

	private others(except: string | null): Calendar[] {
		return this.plugin.calendars
			.all()
			.filter((other) => other.path !== except)
			.map((other) => other.calendar);
	}

	private edit(stored: StoredCalendar): void {
		new CalendarModal(this.app, {
			calendar: stored.calendar,
			isNew: false,
			save: (calendar) => this.plugin.calendars.save(stored.path, calendar),
			palette: this.plugin.palette,
			others: this.others(stored.path),
		}).open();
	}

	/** Opens a new calendar to change, made only when it's saved. Its name is one not taken. */
	private add(calendar: Calendar): void {
		const others = this.others(null);
		const draft = { ...calendar, name: freeCalendarName(calendar.name, others.map((c) => c.name)) };
		new CalendarModal(this.app, {
			calendar: draft,
			isNew: true,
			save: async (made) => {
				await this.plugin.calendars.create(writeCalendar(made));
				new Notice(`Added ${made.name}.`);
			},
			palette: this.plugin.palette,
			others,
		}).open();
	}

	// ------------------------------------------------------------ note properties

	private propertyItems(): SettingGroupItem[] {
		const { data } = this.plugin;
		const items: SettingGroupItem[] = [
			{
				name: "Property prefix",
				desc: "What the properties Anvil-Chronicles owns start with, as in every Anvil plugin: anv- unless you change it. Blank for none. A property named with the old prefix takes the new one, and keeps the old name after it, so notes that use it still work.",
				render: (setting) =>
					addCommitText(setting, {
						value: data.propertyPrefix,
						placeholder: "anv-",
						commit: async (value) => {
							const problem = setPropertyPrefix(data, value);
							if (problem) return problem;
							await this.plugin.save();
							this.plugin.propertiesChanged();
							// The names below take the new prefix.
							this.refresh();
							return null;
						},
					}),
			},
		];
		for (const row of PROPERTY_ROWS) {
			items.push({
				name: row.name,
				desc: row.desc,
				render: (setting) =>
					addCommitText(setting, {
						value: data.properties[row.key].join(", "),
						placeholder: `${data.propertyPrefix}${row.key}`,
						commit: async (value) => {
							const names = parsePropertyNames(value);
							if (!names.length) return "Give at least one property name.";
							const problem = names.map(propertyNameProblem).find(Boolean);
							if (problem) return problem;
							data.properties[row.key] = names;
							await this.plugin.save();
							this.plugin.propertiesChanged();
							return null;
						},
					}),
			});
		}
		return items;
	}

	// ----------------------------------------------------------- notes with dates

	private datedNoteItems(): SettingGroupItem[] {
		const { events } = this.plugin;
		this.datedShown = this.datedSummary();
		const count = events.all().length;
		const problems = events.allProblems().sort((a, b) => a.path.localeCompare(b.path));
		const items: SettingGroupItem[] = [
			{
				name: plural(count, "event"),
				desc: problems.length
					? `Notes with a date their calendar can read. ${problems.length === 1 ? "The note below has a date" : "The notes below have dates"} it can't: open one to put it right.`
					: "Notes with a date their calendar can read. A note whose date can't be read is listed here.",
				searchable: false,
				render: () => {},
			},
		];
		for (const problem of problems.slice(0, PROBLEMS_LISTED)) {
			items.push({
				name: problem.title,
				desc: problem.problem,
				searchable: false,
				render: (setting) => {
					setting.settingEl.addClass(SETTING_PROBLEM);
					setting.addButton((b) => b.setButtonText("Open").onClick(() => void this.app.workspace.openLinkText(problem.path, "", true)));
				},
			});
		}
		if (problems.length > PROBLEMS_LISTED) {
			items.push({ name: `And ${plural(problems.length - PROBLEMS_LISTED, "more note")} whose dates can't be read.`, searchable: false, render: () => {} });
		}
		return items;
	}

	// --------------------------------------------------------------------- blocks

	private blockItems(): SettingGroupItem[] {
		const { data } = this.plugin;
		const hasStyle = Object.keys(data.look).length > 0;
		const items: SettingGroupItem[] = [
			{
				name: "Toolbar",
				desc: "Where each calendar and timeline block's toolbar sits: its view, zoom, today, what shows, the block editor and its own tab. Drag its buttons into the order you like.",
				render: (setting) => {
					setting.addDropdown((dropdown) =>
						dropdown
							.addOption("above", "Above the block")
							.addOption("below", "Below the block")
							.setValue(data.toolbar)
							.onChange(async (value) => {
								data.toolbar = value === "below" ? "below" : "above";
								await this.plugin.lookChanged();
							})
					);
				},
			},
			{
				name: "Open the block editor as",
				desc: "A dialog sits over the workspace and closes when you're done. A window can sit beside the note the block is in. A tab sits among your notes. On mobile, a window opens as a tab.",
				render: (setting) => {
					setting.addDropdown((dropdown) =>
						dropdown
							.addOptions({ modal: "A dialog over Obsidian", window: "A separate window", tab: "A tab" })
							.setValue(data.editorMode)
							.onChange(async (value) => {
								data.editorMode = value as EditorMode;
								await this.plugin.save();
							})
					);
				},
			},
			{
				name: "Block style",
				desc: `How every calendar and timeline block looks, unless it follows a saved style or sets its own in the block editor (the pencil on its toolbar): fonts, colors, a background picture or grid, a border or frame. ${hasStyle ? "Some of it is set." : "None of it is set: blocks follow the theme."} Export saves it to a file in ${this.exportsFolder()}, for another vault; Import replaces it with a file's.`,
				render: (setting) => {
					setting.addButton((b) => b.setButtonText("Edit…").onClick(() => this.plugin.editVaultStyle(() => this.update())));
					setting.addButton((b) =>
						b
							.setButtonText("Export")
							.setDisabled(!hasStyle)
							.onClick(() => void exportAs(this.app, this.exportsFolder(), "Block style", STYLE_EXCHANGE, { look: data.look }))
					);
					setting.addButton((b) => b.setButtonText("Import…").onClick(() => this.importStyle()));
				},
			},
		];
		for (const style of data.styles) items.push(this.savedStyleItem(style));
		items.push(
			{
				name: "New saved style",
				desc: data.styles.length
					? "A named style for blocks to share: a block follows one with the line style: and its name, or by picking it in the block editor's Style. Its own style lines are laid over it."
					: "None yet. A named style for blocks to share: a block follows one with the line style: and its name, or by picking it in the block editor's Style. Make one here, or save a block's style as one from the block editor.",
				render: (setting) => {
					setting.addButton((b) => b.setButtonText("New…").onClick(() => void this.newSavedStyle()));
				},
			},
			{
				name: "Export and import saved styles",
				desc: `Take saved styles to another vault: Export saves every one to a file in ${this.exportsFolder()}, and Import adds a file's. One you have already is skipped; one whose name you use already comes in as "Name (imported)".`,
				render: (setting) => {
					setting.addButton((b) =>
						b
							.setButtonText("Export")
							.setDisabled(data.styles.length === 0)
							.onClick(() => void exportAs(this.app, this.exportsFolder(), "Saved styles", SAVED_STYLES_EXCHANGE, packSavedStyles(data.styles)))
					);
					setting.addButton((b) => b.setButtonText("Import…").onClick(() => this.importSavedStyles()));
				},
			}
		);
		return items;
	}

	/** A saved style's row: what it sets, and Edit, Duplicate, Export and Delete. */
	private savedStyleItem(style: SavedStyle): SettingGroupItem {
		const count = Object.keys(style.look).length;
		return {
			name: style.name,
			desc: `${count ? `Sets ${plural(count, "setting")}` : "Sets nothing yet"}. Blocks follow it with the line style: ${style.name}`,
			render: (setting) =>
				addRowActions(setting, {
					edit: () => this.plugin.editSavedStyle(style.name, false, () => this.update()),
					duplicate: () => void this.duplicateSavedStyle(style),
					export: () => void exportAs(this.app, this.exportsFolder(), style.name, SAVED_STYLES_EXCHANGE, packSavedStyles([style])),
					delete: {
						app: this.app,
						name: style.name,
						detail: `Blocks with the line style: ${style.name} keep it, say there's no such style, and follow the style of every block, with their own style lines over it.`,
						run: async () => {
							await this.plugin.deleteSavedStyle(style.name);
							this.update();
						},
					},
				}),
		};
	}

	/** Asks a name for a new saved style, then opens it to style: it's made when it's saved. */
	private async newSavedStyle(): Promise<void> {
		const name = await askText(this.app, {
			title: "New style",
			label: "Name",
			desc: "Blocks follow it with a line: style: and its name.",
			placeholder: "Parchment",
			confirm: "Next",
			check: (value) => styleNameProblem(value, this.plugin.data.styles),
		});
		if (name !== null) this.plugin.editSavedStyle(name, true, () => this.update());
	}

	private async duplicateSavedStyle(style: SavedStyle): Promise<void> {
		const styles = this.plugin.data.styles;
		const name = await askText(this.app, {
			title: `Duplicate ${style.name}`,
			label: "Name",
			value: copyName(style.name, styles),
			confirm: "Duplicate",
			check: (value) => styleNameProblem(value, styles),
		});
		if (name === null) return;
		await this.plugin.addSavedStyles([{ name, look: structuredClone(style.look) }]);
		this.update();
	}

	private importSavedStyles(): void {
		importAs(this.app, this.exportsFolder(), SAVED_STYLES_EXCHANGE, async (body) => {
			const { add, same, renamed } = savedStylesToImport(this.plugin.data.styles, body.styles);
			await this.plugin.addSavedStyles(add);
			const parts = [
				add.length ? `Imported ${plural(add.length, "saved style")}.` : "No new saved styles.",
				same ? `${plural(same, "was", "were")} here already.` : "",
				renamed.length ? `Names already used came in as ${renamed.join(", ")}.` : "",
			];
			new Notice(parts.filter(Boolean).join(" "));
			this.update();
		});
	}

	private importStyle(): void {
		importAs(this.app, this.exportsFolder(), STYLE_EXCHANGE, async (body) => {
			const look = readStyle(body.look);
			if (!Object.keys(look).length) return void new Notice("Nothing to import: this file sets no style.");
			const now = this.plugin.data.look;
			if (sameValue(now, look)) return void new Notice("Nothing to import: every block has this style already.");
			if (
				Object.keys(now).length &&
				!(await askConfirm(this.app, {
					title: "Replace the block style?",
					message: "The style every block follows is replaced by the file's. A block's own style stays as it is. Export the one you have first to keep a copy.",
					confirm: "Replace",
					destructive: true,
				}))
			)
				return;
			this.plugin.data.look = look;
			await this.plugin.lookChanged();
			this.update();
			new Notice("Imported the block style.");
		});
	}

	// ---------------------------------------------------------------------- files

	private fileItems(): SettingGroupItem[] {
		const { folder } = this.plugin;
		return [
			{
				name: "Use Anvil folder location from Anvil-Tools settings",
				desc: folder.toggleDesc(),
				render: (setting: Setting) => {
					const unavailable = folder.unavailable();
					setting.addToggle((toggle) =>
						toggle
							.setValue(this.plugin.data.useToolsFolder)
							.setDisabled(unavailable !== null)
							.onChange(async (on) => {
								await folder.setFollowing(on);
								this.update();
							})
					);
					if (unavailable) setting.settingEl.addClass(SETTING_UNAVAILABLE);
				},
			},
			{
				name: "Anvil folder",
				desc: folder.folderDesc("Anvil-Chronicles keeps calendars in its Calendars folder, and its samples in Samples. Changing it moves them."),
				control: { type: "folder", key: "folder", placeholder: DEFAULT_ANVIL_FOLDER, includeRoot: false },
			},
		];
	}
}

/** A calendar in a line: its months and week, and what's wrong with its file. */
function describe(stored: StoredCalendar): string {
	const { calendar, problems } = stored;
	const months = calendar.months.filter((m) => !m.festival).length;
	const festivals = calendar.months.length - months;
	const parts = [`${yearLength(readCalendar({ ...calendar }).calendar, 1)} days in ${plural(months, "month")}`];
	if (festivals) parts.push(plural(festivals, "festival"));
	if (calendar.weekdays.length) parts.push(`${calendar.weekdays.length}-day week`);
	if (calendar.moons.length) parts.push(plural(calendar.moons.length, "moon"));
	const line = `${parts.join(", ")}. ${stored.path}`;
	return problems.length ? `${line}. ${problems.join(" ")}` : line;
}
