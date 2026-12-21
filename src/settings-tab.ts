/**
 * Anvil-Chronicles' settings: the vault's calendars, which properties give notes their
 * dates, and where files go. Described as definitions, as in the other Anvil plugins,
 * so Obsidian draws them and its settings search finds them; each group is a card.
 */

import { App, ButtonComponent, Modal, Notice, Plugin, PluginSettingTab, Setting, SettingDefinitionItem, SettingGroupItem } from "obsidian";
import { DEFAULT_ANVIL_FOLDER, cleanAnvilFolder } from "./kit/folders";
import type { PaletteStore } from "./kit/palette-store";
import type { CalendarStore, StoredCalendar } from "./calendar/store";
import type { EventIndex } from "./events/index";
import { readCalendar } from "./calendar/model";
import { yearLength } from "./calendar/reckon";
import { GREGORIAN, REACH } from "./calendar/samples";
import { ExampleInstaller, ExamplesModal } from "./examples-modal";
import { CalendarModal } from "./calendar-modal";
import { ChroniclesData, PropertyNames, parsePropertyNames, setPropertyPrefix } from "./settings";
import { lookRows } from "./look-fields";
import { LOOK_GROUPS } from "./views/look";

export type SettingsHost = Plugin & {
	data: ChroniclesData;
	calendars: CalendarStore;
	events: EventIndex;
	palette: PaletteStore;
	save(): Promise<void>;
	defaultCalendar(): StoredCalendar | null;
	propertiesChanged(): void;
	lookChanged(): Promise<void>;
	fontFamilies(): string[];
	toolsFolderUnavailable(): string | null;
	followsTools(): boolean;
	setAnvilFolder(value: unknown): Promise<void>;
	setUseToolsFolder(on: boolean): Promise<void>;
} & ExampleInstaller;

/** Calendars to start a new one from. */
const STARTS: Array<{ id: string; name: string; raw: () => Record<string, unknown> }> = [
	{ id: "gregorian", name: "Gregorian (real dates, BCE and CE)", raw: () => structuredClone(GREGORIAN) },
	{ id: "reach", name: "Reckoning of the Reach (an invented example)", raw: () => structuredClone(REACH) },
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

const PROPERTY_KEYS: Record<string, keyof PropertyNames> = { "properties.date": "date", "properties.end": "end", "properties.calendar": "calendar", "properties.repeat": "repeat" };

export class ChroniclesSettingTab extends PluginSettingTab {
	private start = STARTS[0].id;

	constructor(
		app: App,
		private plugin: SettingsHost
	) {
		super(app, plugin);
	}

	/** Draws the tab again if it's open: after calendars or events change. */
	refresh(): void {
		if (this.containerEl.isShown()) this.update();
	}

	getControlValue(key: string): unknown {
		if (key === "folder") return cleanAnvilFolder(this.plugin.data.folder);
		const property = PROPERTY_KEYS[key];
		if (property) return this.plugin.data.properties[property].join(", ");
		return undefined;
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		if (key === "folder") return this.plugin.setAnvilFolder(value);
		const property = PROPERTY_KEYS[key];
		if (property) {
			const names = parsePropertyNames(typeof value === "string" ? value : "");
			if (!names.length) return;
			this.plugin.data.properties[property] = names;
			await this.plugin.save();
			this.plugin.propertiesChanged();
		}
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{ type: "group", heading: "Calendars", cls: "ac-settings-card", items: this.calendarItems() },
			{ type: "group", heading: "Events", cls: "ac-settings-card", items: this.eventItems() },
			{
				type: "group",
				heading: "Blocks",
				cls: "ac-settings-card",
				items: [
					{
						name: "Toolbar",
						desc: "Where each calendar and timeline block's toolbar sits: its view, zoom, today, what shows, its style and its settings. Drag its buttons into the order you like.",
						render: (setting) => {
							setting.addDropdown((dropdown) =>
								dropdown
									.addOption("above", "Above the block")
									.addOption("below", "Below the block")
									.setValue(this.plugin.data.toolbar)
									.onChange(async (value) => {
										this.plugin.data.toolbar = value === "below" ? "below" : "above";
										await this.plugin.lookChanged();
									})
							);
						},
					},
				],
			},
			...this.styleGroups(),
			{
				type: "group",
				heading: "Samples",
				cls: "ac-settings-card",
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
			{
				type: "group",
				heading: "Files",
				cls: "ac-settings-card",
				items: [
					{
						name: "Use Anvil folder location from Anvil-Tools settings",
						desc: this.useToolsFolderDesc(),
						render: (setting) => {
							const unavailable = this.plugin.toolsFolderUnavailable();
							setting.addToggle((toggle) =>
								toggle
									.setValue(this.plugin.data.useToolsFolder)
									.setDisabled(unavailable !== null)
									.onChange(async (on) => {
										await this.plugin.setUseToolsFolder(on);
										this.update();
									})
							);
							if (unavailable) setting.settingEl.addClass("ac-setting-unavailable");
						},
					},
					{
						name: "Anvil folder",
						desc:
							(this.plugin.followsTools()
								? "Anvil-Tools' folder, shared by every Anvil plugin that uses it: changing it here changes it there. "
								: "") + "Anvil-Chronicles keeps calendars in its Calendars folder. Changing it moves them.",
						control: { type: "folder", key: "folder", placeholder: DEFAULT_ANVIL_FOLDER, includeRoot: false },
					},
				],
			},
		];
	}

	private calendarItems(): SettingGroupItem[] {
		const { calendars } = this.plugin;
		const items: SettingGroupItem[] = calendars.all().map((stored) => ({
			name: stored.calendar.name,
			desc: describe(stored),
			render: (setting) => {
				if (stored.problems.length) setting.settingEl.addClass("ac-setting-problem");
				setting.addButton((b) => b.setButtonText("Edit").onClick(() => this.edit(stored)));
				setting.addExtraButton((b) =>
					b
						.setIcon("trash")
						.setTooltip("Delete")
						.onClick(() =>
							new ConfirmModal(
								this.app,
								`Delete ${stored.calendar.name}?`,
								"Its file goes the way of any deleted file. Notes dated in it keep their dates, but no calendar reads them until one has its name.",
								"Delete",
								() => void calendars.remove(stored.path)
							).open()
						)
				);
			},
		}));
		if (!items.length) {
			items.push({
				name: "No calendars yet",
				desc: "Add one to start from: the real-world Gregorian calendar, an invented example to change, or a blank one.",
				searchable: false,
				render: () => {},
			});
		}
		items.push({
			name: "Add a calendar",
			desc: `It's saved as a file in ${calendars.path}, and opens for you to change.`,
			render: (setting) => {
				setting.addDropdown((dropdown) => {
					for (const start of STARTS) dropdown.addOption(start.id, start.name);
					dropdown.setValue(this.start).onChange((v) => (this.start = v));
				});
				setting.addButton((b) =>
					b
						.setButtonText("Add")
						.setCta()
						.onClick(async () => {
							const start = STARTS.find((s) => s.id === this.start) ?? STARTS[0];
							const path = await calendars.create(start.raw());
							const stored = calendars.all().find((c) => c.path === path);
							if (stored && start.id !== "gregorian") this.edit(stored);
							else new Notice(`Added ${stored?.calendar.name ?? "the calendar"}.`);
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
							this.plugin.events.rebuild();
						});
					});
				},
			});
		}
		return items;
	}

	private edit(stored: StoredCalendar): void {
		const others = this.plugin.calendars
			.all()
			.filter((other) => other.path !== stored.path)
			.map((other) => other.calendar);
		new CalendarModal(this.app, stored.calendar, (calendar) => this.plugin.calendars.save(stored.path, calendar), this.plugin.palette, others).open();
	}

	/**
	 * The vault's style, one card per group of fields: how every block looks unless its
	 * own lines say otherwise.
	 */
	private styleGroups(): SettingDefinitionItem[] {
		const rows = lookRows({
			app: this.app,
			look: this.plugin.data.look,
			under: null,
			places: true,
			fonts: () => this.plugin.fontFamilies(),
			palette: this.plugin.palette,
			changed: (redraw) => {
				void this.plugin.lookChanged();
				if (redraw) this.update();
			},
		});
		return LOOK_GROUPS.map((group, i): SettingDefinitionItem => ({
			type: "group",
			heading: `Style: ${group.toLowerCase()}`,
			cls: "ac-settings-card",
			items: [
				...(i === 0
					? [
							{
								name: "How blocks look",
								desc: "Every calendar and timeline block, unless it sets its own: select the paintbrush on a block to change its style. Anything left unset follows the theme.",
								render: () => {},
							},
						]
					: []),
				...rows.filter((r) => r.field.group === group).map((r) => ({ name: r.name, desc: r.desc, render: (setting: Setting) => r.render(setting) })),
			],
		}));
	}

	private eventItems(): SettingGroupItem[] {
		const { events } = this.plugin;
		const items: SettingGroupItem[] = [
			{
				name: "Property prefix",
				desc: "What the properties Chronicles owns start with, as in every Anvil plugin: anv- unless you change it. Blank for none. A property named with the old prefix takes the new one, and keeps the old name after it, so notes that use it still work.",
				// Taken when the field is left, not while it's typed.
				render: (setting) => {
					setting.addText((text) => {
						const was = this.plugin.data.propertyPrefix;
						text.setPlaceholder("anv-").setValue(was);
						text.inputEl.addEventListener("blur", () => {
							if (text.getValue().trim() === was) return;
							const problem = setPropertyPrefix(this.plugin.data, text.getValue());
							if (problem) {
								new Notice(problem);
								this.update();
								return;
							}
							void this.plugin.save().then(() => {
								this.plugin.propertiesChanged();
								this.update();
							});
						});
						text.inputEl.addEventListener("keydown", (event) => {
							if (event.key === "Enter") text.inputEl.blur();
						});
					});
				},
			},
			{
				name: "Date",
				desc: "The property that says when a note's event happened, or began. Several, with commas between: the first a note has is used. Add fc-date to read notes made for Calendarium.",
				control: { type: "text", key: "properties.date", placeholder: "anv-date" },
			},
			{
				name: "End",
				desc: "The property that says when it ended, for an event that lasted.",
				control: { type: "text", key: "properties.end", placeholder: "anv-end" },
			},
			{
				name: "Calendar",
				desc: "The property that names the note's calendar. Without it, the default calendar.",
				control: { type: "text", key: "properties.calendar", placeholder: "anv-calendar" },
			},
			{
				name: "Repeats",
				desc: "The property that says how a note's event repeats, for a birthday, an anniversary or a holiday: every year, every 3 months, 2nd Thursday of November, first full moon of the year.",
				control: { type: "text", key: "properties.repeat", placeholder: "anv-repeat" },
			},
		];
		const count = events.all().length;
		items.push({
			name: count === 1 ? "1 event" : `${count} events`,
			desc: "Notes with a date their calendar can read.",
			searchable: false,
			render: () => {},
		});
		const problems = events.allProblems().sort((a, b) => a.path.localeCompare(b.path));
		for (const problem of problems.slice(0, PROBLEMS_LISTED)) {
			items.push({
				name: problem.title,
				desc: problem.problem,
				searchable: false,
				render: (setting) => {
					setting.settingEl.addClass("ac-setting-problem");
					setting.addButton((b) => b.setButtonText("Open").onClick(() => void this.app.workspace.openLinkText(problem.path, "", true)));
				},
			});
		}
		if (problems.length > PROBLEMS_LISTED) {
			items.push({ name: `And ${problems.length - PROBLEMS_LISTED} more notes whose dates can't be read.`, searchable: false, render: () => {} });
		}
		return items;
	}

	private useToolsFolderDesc(): string {
		const unavailable = this.plugin.toolsFolderUnavailable();
		const base =
			"On, Anvil-Chronicles uses the Anvil folder set in Anvil-Tools, and changing it here changes it " +
			"for every Anvil plugin. Off, Anvil-Chronicles keeps a folder of its own.";
		return unavailable ? `${base} ${unavailable} Until then, the folder below is used as it is.` : base;
	}
}

/** A calendar in a line: its months and week, and what's wrong with its file. */
function describe(stored: StoredCalendar): string {
	const { calendar, problems } = stored;
	const months = calendar.months.filter((m) => !m.festival).length;
	const festivals = calendar.months.length - months;
	const parts = [`${yearLength(readCalendar({ ...calendar }).calendar, 1)} days in ${months} months`];
	if (festivals) parts.push(`${festivals} festival${festivals === 1 ? "" : "s"}`);
	if (calendar.weekdays.length) parts.push(`${calendar.weekdays.length}-day week`);
	if (calendar.moons.length) parts.push(calendar.moons.length === 1 ? "1 moon" : `${calendar.moons.length} moons`);
	const line = `${parts.join(", ")}. ${stored.path}`;
	return problems.length ? `${line}. ${problems.join(" ")}` : line;
}

export class ConfirmModal extends Modal {
	constructor(
		app: App,
		private heading: string,
		private message: string,
		private action: string,
		private confirmed: () => void
	) {
		super(app);
	}

	onOpen(): void {
		this.titleEl.setText(this.heading);
		this.contentEl.createEl("p", { text: this.message });
		const buttons = this.contentEl.createDiv({ cls: "modal-button-container" });
		new ButtonComponent(buttons).setButtonText("Cancel").onClick(() => this.close());
		new ButtonComponent(buttons)
			.setButtonText(this.action)
			.setDestructive()
			.onClick(() => {
				this.confirmed();
				this.close();
			});
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
