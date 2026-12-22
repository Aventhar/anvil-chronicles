/**
 * Converting a date: typed in one calendar, shown in every other calendar of its
 * world. For a day, month or year; a month or year there becomes the days it covers.
 */

import { App, Modal, Setting } from "obsidian";
import type { Calendar } from "./calendar/model";
import { formatDate, parseDate, spanOf, todayIn } from "./calendar/dates";
import { convertDay, sameWorld } from "./calendar/world";
import { whenIn } from "./events/events";

export class ConvertModal extends Modal {
	private from: Calendar | null;
	private text = "";
	private resultsEl!: HTMLElement;

	constructor(
		app: App,
		/** Every calendar of the vault. */
		private calendars: Calendar[],
		/** The calendar to start from, if one is more likely. */
		start: Calendar | null
	) {
		super(app);
		const linked = calendars.filter((c) => c.world);
		this.from = start?.world ? start : (linked[0] ?? null);
		if (this.from) this.text = formatDate(this.from, todayIn(this.from) ?? { day: 0, precision: "day" });
	}

	onOpen(): void {
		this.modalEl.addClass("anvil-chronicles-modal", "ac-convert-modal");
		this.titleEl.setText("Convert date");
		const el = this.contentEl;
		const linked = this.calendars.filter((c) => c.world && this.calendars.some((o) => o !== c && sameWorld(o, c)));
		if (!linked.length) {
			el.createDiv({
				cls: "setting-item-description",
				text: "No two calendars share a world yet. In Settings → Anvil-Chronicles, open a calendar and give it a world, then line another of that world up with it.",
			});
			return;
		}
		if (!this.from || !linked.includes(this.from)) this.from = linked[0];
		new Setting(el).setName("Calendar").addDropdown((d) => {
			for (const c of linked) d.addOption(c.name, `${c.name} (${c.world})`);
			d.setValue(this.from?.name ?? "").onChange((name) => {
				this.from = linked.find((c) => c.name === name) ?? null;
				this.show();
			});
		});
		new Setting(el).setName("Date").addText((t) => {
			t.setValue(this.text).onChange((value) => {
				this.text = value;
				this.show();
			});
			t.inputEl.addClass("ac-convert-input");
			this.modalEl.win.setTimeout(() => t.inputEl.focus(), 0);
		});
		this.resultsEl = el.createDiv({ cls: "ac-convert-results" });
		this.show();
	}

	onClose(): void {
		this.contentEl.empty();
	}

	private show(): void {
		const el = this.resultsEl;
		el.empty();
		const from = this.from;
		if (!from) return;
		const moment = parseDate(from, this.text);
		if (!moment) {
			el.createDiv({ cls: "ac-problems", text: this.text.trim() ? `"${this.text}" isn't a date in ${from.name}.` : "Type a date." });
			return;
		}
		const span = spanOf(from, moment);
		const list = el.createEl("ul", { cls: "ac-convert-list" });
		for (const other of this.calendars.filter((c) => c !== from && sameWorld(c, from))) {
			const start = convertDay(span.start, from, other);
			if (start === null) continue;
			const end = span.end - span.start > 1 ? { day: start + span.end - span.start - 1, precision: "day" as const } : null;
			const li = list.createEl("li");
			li.createSpan({ cls: "ac-convert-name", text: other.name });
			li.createSpan({ cls: "ac-convert-date", text: whenIn(other, { day: start, precision: "day", ...(moment.minutes !== undefined && other.hoursPerDay === from.hoursPerDay && other.minutesPerHour === from.minutesPerHour ? { minutes: moment.minutes } : {}) }, end) });
		}
	}
}
