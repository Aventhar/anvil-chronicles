/**
 * A block's settings window, from its toolbar: what it shows and how, like a scene's
 * settings in Anvil-Landmarks. Save writes them as lines in the block; its style
 * lines, comments and anything else in it stay as they are.
 */

import { App, ButtonComponent, Modal, Setting } from "obsidian";
import type { Calendar } from "./calendar/model";
import { parseDate } from "./calendar/dates";
import { guardUnsaved, UnsavedGuard } from "./kit/ui/unsaved";
import { sameValue } from "./kit/same";
import { BLOCK_VIEWS, BlockSettings, BlockView, TIMELINE_STYLES, TimelineStyle } from "./views/spec";

export interface BlockSettingsOptions {
	settings: BlockSettings;
	/** Every calendar, to pick from; the first is the default. */
	calendars: Calendar[];
	/** The calendar a block without one shows. */
	defaultCalendar: string;
	save: (settings: BlockSettings) => Promise<void>;
}

const VIEW_NAMES: Record<BlockView, string> = { day: "Day", week: "Week", month: "Month", year: "Year", timeline: "Timeline" };
const STYLE_NAMES: Record<TimelineStyle, string> = { list: "List, down the page", scale: "To scale, across the page" };

const listText = (items: string[]): string => items.join(", ");
const listOf = (text: string): string[] =>
	text
		.split(",")
		.map((t) => t.trim())
		.filter(Boolean);

export class BlockSettingsModal extends Modal {
	private draft: BlockSettings;
	private guard: UnsavedGuard;

	constructor(
		app: App,
		private options: BlockSettingsOptions
	) {
		super(app);
		this.draft = structuredClone(options.settings);
		this.guard = guardUnsaved(this, {
			changed: () => !sameValue(this.draft, this.options.settings),
			save: () => this.saveAndClose(),
			message: "This block's settings have changes that aren't saved.",
		});
	}

	private saveAndClose(): void {
		this.guard.leave();
		this.close();
		void this.options.save(this.draft);
	}

	onOpen(): void {
		this.modalEl.addClass("anvil-chronicles-modal", "ac-block-settings-modal");
		this.titleEl.setText("Block settings");
		this.draw();
	}

	onClose(): void {
		this.contentEl.empty();
	}

	/** The calendar the draft is in, to read its dates. */
	private calendar(): Calendar | null {
		const name = this.draft.calendar || this.options.defaultCalendar;
		return this.options.calendars.find((c) => c.name === name) ?? null;
	}

	/** Under a date field: whether its calendar reads it. */
	private dateNote(setting: Setting, value: string): void {
		const calendar = this.calendar();
		const note = setting.descEl.createDiv({ cls: "ac-field-note" });
		if (!value.trim() || !calendar) return;
		if (!parseDate(calendar, value)) {
			note.addClass("mod-warning");
			note.setText(`"${value}" isn't a date in ${calendar.name}.`);
		}
	}

	private draw(): void {
		const el = this.contentEl;
		el.empty();
		const d = this.draft;
		const timeline = d.view === "timeline";

		new Setting(el).setName("Title").setDesc("A heading above the block. Blank for none.").addText((text) => text.setValue(d.title).onChange((v) => (d.title = v)));
		new Setting(el)
			.setName("View")
			.setDesc("A day, week, month or year of a calendar, or a timeline of events.")
			.addDropdown((dropdown) => {
				for (const view of BLOCK_VIEWS) dropdown.addOption(view, VIEW_NAMES[view]);
				dropdown.setValue(d.view).onChange((v) => {
					d.view = v as BlockView;
					this.draw();
				});
			});
		if (timeline) {
			new Setting(el).setName("Timeline").addDropdown((dropdown) => {
				for (const style of TIMELINE_STYLES) dropdown.addOption(style, STYLE_NAMES[style]);
				dropdown.setValue(d.style).onChange((v) => (d.style = v as TimelineStyle));
			});
		}
		new Setting(el)
			.setName("Calendar")
			.setDesc("Its events are shown in this calendar's dates.")
			.addDropdown((dropdown) => {
				dropdown.addOption("", `Default (${this.options.defaultCalendar || "none yet"})`);
				for (const calendar of this.options.calendars) dropdown.addOption(calendar.name, calendar.name);
				// A name no calendar has is kept, so saving doesn't lose it.
				if (d.calendar && !this.options.calendars.some((c) => c.name === d.calendar)) dropdown.addOption(d.calendar, `${d.calendar} (no such calendar)`);
				dropdown.setValue(d.calendar).onChange((v) => {
					d.calendar = v;
					this.draw();
				});
			});
		if (!timeline) {
			const date = new Setting(el).setName("Opens on").setDesc("The day, week, month or year it shows first. Blank for today.");
			date.addText((text) => text.setPlaceholder("Today").setValue(d.date).onChange((v) => (d.date = v)));
			this.dateNote(date, d.date);
		} else {
			const from = new Setting(el).setName("From").setDesc("Its first date. Blank for the first event.");
			from.addText((text) => text.setValue(d.from).onChange((v) => (d.from = v)));
			this.dateNote(from, d.from);
			const to = new Setting(el).setName("To").setDesc("Its last date. Blank for the last event.");
			to.addText((text) => text.setValue(d.to).onChange((v) => (d.to = v)));
			this.dateNote(to, d.to);
		}
		new Setting(el)
			.setName("Folders")
			.setDesc("Only notes in these folders, with commas between. Blank for every folder.")
			.addText((text) => text.setValue(listText(d.folders)).onChange((v) => (d.folders = listOf(v))));
		new Setting(el)
			.setName("Tags")
			.setDesc("Only notes with these tags, with commas between. Blank for any.")
			.addText((text) => text.setPlaceholder("#war, #treaty").setValue(listText(d.tags)).onChange((v) => (d.tags = listOf(v))));
		if (!timeline) {
			new Setting(el)
				.setName("Holidays")
				.setDesc("The calendar's holidays, on their days.")
				.addToggle((toggle) => toggle.setValue(d.holidays).onChange((v) => (d.holidays = v)));
		}
		new Setting(el)
			.setName("Other calendars")
			.setDesc("Events dated in the other calendars of its world, converted.")
			.addToggle((toggle) => toggle.setValue(d.others).onChange((v) => (d.others = v)));

		const buttons = el.createDiv({ cls: "modal-button-container" });
		new ButtonComponent(buttons).setButtonText("Cancel").onClick(() => {
			this.guard.leave();
			this.close();
		});
		new ButtonComponent(buttons)
			.setButtonText("Save")
			.setCta()
			.onClick(() => this.saveAndClose());
	}
}
