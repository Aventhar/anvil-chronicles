/**
 * A block's settings, as the block editor draws them: what it shows and how. Changes
 * are made to the settings given, and told; the caller shows them and draws the pane
 * again when asked.
 */

import { Setting } from "obsidian";
import type { Calendar } from "./calendar/model";
import { parseDate } from "./calendar/dates";
import { BLOCK_VIEWS, BlockSettings, BlockView, TIMELINE_STYLES, TimelineStyle } from "./views/spec";

export interface BlockSettingsPaneOptions {
	/** The settings being changed: changed in place. */
	settings: BlockSettings;
	/** Every calendar, to pick from. */
	calendars: Calendar[];
	/** The calendar a block without one shows. */
	defaultCalendar: string;
	/** After each change; `redraw` when the pane should be drawn again to show it. */
	changed(redraw: boolean): void;
}

export const VIEW_NAMES: Record<BlockView, string> = { day: "Day", week: "Week", month: "Month", year: "Year", timeline: "Timeline" };
const STYLE_NAMES: Record<TimelineStyle, string> = { list: "List, down the page", scale: "To scale, across the page" };

const listText = (items: string[]): string => items.join(", ");
const listOf = (text: string): string[] =>
	text
		.split(",")
		.map((t) => t.trim())
		.filter(Boolean);

export function drawBlockSettings(el: HTMLElement, options: BlockSettingsPaneOptions): void {
	const d = options.settings;
	const timeline = d.view === "timeline";
	const changed = (redraw = false): void => options.changed(redraw);

	/** The calendar the block is in, to read its dates. */
	const calendar = (): Calendar | null => {
		const name = d.calendar || options.defaultCalendar;
		return options.calendars.find((c) => c.name === name) ?? null;
	};
	/** A date field, saying under it whether its calendar reads what's typed. */
	const dateField = (name: string, desc: string, value: string, placeholder: string, set: (v: string) => void): void => {
		const setting = new Setting(el).setName(name).setDesc(desc);
		const note = setting.descEl.createDiv({ cls: "ac-field-note" });
		const check = (text: string): void => {
			const cal = calendar();
			const bad = Boolean(text.trim() && cal && !parseDate(cal, text));
			note.toggleClass("mod-warning", bad);
			note.setText(bad && cal ? `"${text}" isn't a date in ${cal.name}.` : "");
			// A warning stays in sight, not in the help tip.
			setting.settingEl.toggleClass("anvil-desc-shown", bad);
		};
		setting.addText((text) =>
			text
				.setPlaceholder(placeholder)
				.setValue(value)
				.onChange((v) => {
					set(v);
					check(v);
					changed();
				})
		);
		check(value);
	};

	new Setting(el)
		.setName("Block title")
		.setDesc("A heading above the block. Blank for none.")
		.addText((text) =>
			text.setValue(d.title).onChange((v) => {
				d.title = v;
				changed();
			})
		);
	new Setting(el)
		.setName("Block view")
		.setDesc("A day, week, month or year of a calendar, or a timeline of events.")
		.addDropdown((dropdown) => {
			for (const view of BLOCK_VIEWS) dropdown.addOption(view, VIEW_NAMES[view]);
			dropdown.setValue(d.view).onChange((v) => {
				d.view = v as BlockView;
				changed(true);
			});
		});
	if (timeline) {
		new Setting(el).setName("Timeline style").addDropdown((dropdown) => {
			for (const style of TIMELINE_STYLES) dropdown.addOption(style, STYLE_NAMES[style]);
			dropdown.setValue(d.style).onChange((v) => {
				d.style = v as TimelineStyle;
				changed(true);
			});
		});
	}
	new Setting(el)
		.setName("Block calendar")
		.setDesc("Its events are shown in this calendar's dates.")
		.addDropdown((dropdown) => {
			dropdown.addOption("", `Default (${options.defaultCalendar || "none yet"})`);
			for (const cal of options.calendars) dropdown.addOption(cal.name, cal.name);
			// A name no calendar has is kept, so saving doesn't lose it.
			if (d.calendar && !options.calendars.some((c) => c.name === d.calendar)) dropdown.addOption(d.calendar, `${d.calendar} (no such calendar)`);
			dropdown.setValue(d.calendar).onChange((v) => {
				d.calendar = v;
				changed(true);
			});
		});
	if (!timeline) {
		dateField("Opening date", "The day, week, month or year it shows first. Blank for today.", d.date, "Today", (v) => (d.date = v));
	} else {
		dateField("Timeline start date", "Its first date. Blank for the first event.", d.from, "First event", (v) => (d.from = v));
		dateField("Timeline end date", "Its last date. Blank for the last event.", d.to, "Last event", (v) => (d.to = v));
	}
	new Setting(el)
		.setName("Event folders")
		.setDesc("Only notes in these folders, with commas between. Blank for every folder. New events go in the first.")
		.addText((text) =>
			text.setValue(listText(d.folders)).onChange((v) => {
				d.folders = listOf(v);
				changed();
			})
		);
	new Setting(el)
		.setName("Event tags")
		.setDesc("Only notes with these tags, with commas between. Blank for any. New events get the first.")
		.addText((text) =>
			text
				.setPlaceholder("#war, #treaty")
				.setValue(listText(d.tags))
				.onChange((v) => {
					d.tags = listOf(v);
					changed();
				})
		);
	if (!timeline) {
		new Setting(el)
			.setName("Holiday visibility")
			.setDesc("The calendar's holidays, on their days.")
			.addToggle((toggle) =>
				toggle.setValue(d.holidays).onChange((v) => {
					d.holidays = v;
					changed();
				})
			);
	}
	new Setting(el)
		.setName("Other calendars' events")
		.setDesc("Events dated in the other calendars of its world, converted.")
		.addToggle((toggle) =>
			toggle.setValue(d.others).onChange((v) => {
				d.others = v;
				changed();
			})
		);
}
