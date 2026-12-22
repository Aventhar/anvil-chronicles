/**
 * Making and changing a calendar: its name and how dates are written, its months,
 * week, leap rules, eras, moons and hours, with what it adds up to shown as you go.
 * Works on a copy; nothing is saved until Save.
 */

import { guardUnsaved, UnsavedGuard } from "./kit/ui/unsaved";
import { sameValue } from "./kit/same";
import { App, ButtonComponent, Modal, Setting } from "obsidian";
import { Calendar, readCalendar, writeCalendar } from "./calendar/model";
import { formatDate, parseDate, todayIn } from "./calendar/dates";
import { convertDay, offsetFor, sameWorld } from "./calendar/world";
import { yearLength } from "./calendar/reckon";
import { parseRepeat, repeatDays } from "./calendar/repeat";
import { ColorPickerModal } from "./kit/ui/color-picker";
import type { PaletteStore } from "./kit/palette-store";

const whole = (text: string, fallback: number): number => {
	const n = Number(text.trim());
	return Number.isInteger(n) ? n : fallback;
};

export class CalendarModal extends Modal {
	private draft: Calendar;
	private guard: UnsavedGuard;
	private summaryEl!: HTMLElement;
	/** The calendar of its world this one is lined up with, by name. */
	private mate = "";

	constructor(
		app: App,
		calendar: Calendar,
		private onSave: (calendar: Calendar) => Promise<void>,
		private palette: PaletteStore | null = null,
		/** The vault's other calendars, to line this one up with one of its world. */
		private others: Calendar[] = []
	) {
		super(app);
		this.draft = structuredClone(calendar);
		const start = structuredClone(calendar);
		this.guard = guardUnsaved(this, {
			changed: () => !sameValue(this.draft, start),
			save: () => this.saveAndClose(),
			message: "This calendar has changes that aren't saved.",
		});
	}

	private async saveAndClose(): Promise<void> {
		const { calendar } = readCalendar(writeCalendar(this.draft), this.draft.name || "Calendar");
		await this.onSave(calendar);
		this.guard.leave();
		this.close();
	}

	onOpen(): void {
		this.modalEl.addClass("anvil-chronicles", "ac-calendar-modal");
		this.titleEl.setText(`Calendar: ${this.draft.name}`);
		this.draw();
	}

	onClose(): void {
		this.contentEl.empty();
	}

	/** Draws everything again: after a row is added, removed or moved. */
	private draw(): void {
		const el = this.contentEl;
		const scroll = el.scrollTop;
		el.empty();
		this.summaryEl = el.createDiv({ cls: "ac-calendar-summary" });
		this.drawGeneral(el);
		this.drawWorld(el);
		this.drawMonths(el);
		this.drawWeek(el);
		this.drawLeap(el);
		this.drawEras(el);
		this.drawMoons(el);
		this.drawHolidays(el);
		this.drawTime(el);
		this.drawButtons(el);
		this.summarize();
		el.scrollTop = scroll;
	}

	/** What the calendar adds up to now, and what's wrong with it, above the settings. */
	private summarize(): void {
		const { calendar, problems } = readCalendar(writeCalendar(this.draft), this.draft.name);
		const el = this.summaryEl;
		el.empty();
		const common = yearLength(calendar, 1);
		let longest = common;
		for (let y = 1; y <= 400; y++) longest = Math.max(longest, yearLength(calendar, y));
		const lines = [
			`A year has ${common} days${longest > common ? `, ${longest} in a leap year` : ""}, in ${calendar.months.filter((m) => !m.festival).length} months` +
				(calendar.months.some((m) => m.festival) ? ` and ${calendar.months.filter((m) => m.festival).length} festivals.` : "."),
		];
		if (calendar.weekdays.length) lines.push(`A week has ${calendar.weekdays.length} days.`);
		const today = todayIn(calendar);
		if (today) {
			const weekday = calendar.weekdays.length ? formatDate(calendar, today, "{weekday}") : "";
			lines.push(`Today: ${weekday ? `${weekday}, ` : ""}${formatDate(calendar, today)}.`);
		} else if (calendar.today) {
			problems.push(`Today, "${calendar.today}", isn't a date in this calendar.`);
		}
		for (const line of lines) el.createDiv({ text: line });
		if (problems.length) {
			const list = el.createEl("ul", { cls: "ac-problems" });
			for (const problem of problems) list.createEl("li", { text: problem });
		}
	}

	private section(el: HTMLElement, heading: string, desc?: string): HTMLElement {
		const group = el.createDiv({ cls: "ac-modal-section" });
		const head = new Setting(group).setName(heading).setHeading();
		if (desc) head.setDesc(desc);
		return group;
	}

	private changed(): void {
		this.summarize();
	}

	// -------------------------------------------------------------------- general

	private drawGeneral(el: HTMLElement): void {
		const group = this.section(el, "Calendar");
		new Setting(group)
			.setName("Name")
			.setDesc("Notes and blocks name their calendar by this.")
			.addText((text) =>
				text.setValue(this.draft.name).onChange((value) => {
					this.draft.name = value.trim();
					this.titleEl.setText(`Calendar: ${this.draft.name}`);
					this.changed();
				})
			);
		const example = (): string => {
			const today = todayIn(this.draft) ?? { day: 0, precision: "day" as const };
			return formatDate(this.draft, today);
		};
		const formatSetting = new Setting(group)
			.setName("How dates are written")
			.setDesc(
				createFragment((frag) => {
					frag.appendText("{d} day, {do} 1st, {month}, {mon} short month, {m} month number, {y} year, {era}, {weekday}. ");
					frag.createSpan({ cls: "ac-format-example", text: example() });
				})
			);
		formatSetting.addText((text) =>
			text.setValue(this.draft.format).onChange((value) => {
				this.draft.format = value.trim() || "{d} {month} {y} {era}";
				formatSetting.descEl.querySelector(".ac-format-example")?.setText(example());
				this.changed();
			})
		);
		new Setting(group)
			.setName("Today")
			.setDesc("A date in this calendar, which month and year views open on, or system for the computer's own date. Empty: none.")
			.addText((text) =>
				text
					.setPlaceholder("1 Thawmoot 1042")
					.setValue(this.draft.today)
					.onChange((value) => {
						this.draft.today = value.trim();
						this.changed();
					})
			);
	}

	// --------------------------------------------------------------------- months

	private drawMonths(el: HTMLElement): void {
		const group = this.section(el, "Months", "In order through the year. A festival is days between months that belong to no week.");
		this.draft.months.forEach((month, i) => {
			const row = new Setting(group).setClass("ac-row");
			row.nameEl.setText(`${i + 1}`);
			this.textField(row, "Name", month.name, (v) => (month.name = v));
			this.textField(row, "Short", month.short ?? "", (v) => (v ? (month.short = v) : delete month.short), "ac-short");
			this.numberField(row, "Days", month.days, (v) => (month.days = Math.max(1, v)));
			row.addToggle((toggle) =>
				toggle
					.setTooltip("Festival: outside the week")
					.setValue(Boolean(month.festival))
					.onChange((on) => {
						if (on) month.festival = true;
						else delete month.festival;
						this.changed();
					})
			);
			this.rowButtons(row, this.draft.months, i, () => {
				// Leap rules name months by place: keep them on the same month.
				this.draft.leap = this.draft.leap.filter((r) => r.month !== i).map((r) => (r.month > i ? { ...r, month: r.month - 1 } : r));
			});
		});
		this.addButton(group, "Add a month", () => this.draft.months.push({ name: `Month ${this.draft.months.length + 1}`, days: 30 }));
	}

	// ----------------------------------------------------------------------- week

	private drawWeek(el: HTMLElement): void {
		const group = this.section(el, "Week", "The days of the week, in order. A calendar without weekdays has no week.");
		this.draft.weekdays.forEach((weekday, i) => {
			const row = new Setting(group).setClass("ac-row");
			row.nameEl.setText(`${i + 1}`);
			this.textField(row, "Name", weekday.name, (v) => (weekday.name = v));
			this.textField(row, "Short", weekday.short ?? "", (v) => (v ? (weekday.short = v) : delete weekday.short), "ac-short");
			this.rowButtons(row, this.draft.weekdays, i, () => {
				if (this.draft.firstWeekday >= this.draft.weekdays.length - 1) this.draft.firstWeekday = 0;
			});
		});
		this.addButton(group, "Add a weekday", () => this.draft.weekdays.push({ name: `Day ${this.draft.weekdays.length + 1}` }));
		if (this.draft.weekdays.length) {
			new Setting(group)
				.setName("The first day of year 1 is a")
				.addDropdown((dropdown) => {
					this.draft.weekdays.forEach((w, i) => dropdown.addOption(String(i), w.name));
					dropdown.setValue(String(this.draft.firstWeekday)).onChange((v) => {
						this.draft.firstWeekday = Number(v);
						this.changed();
					});
				});
		}
	}

	// ----------------------------------------------------------------------- leap

	private drawLeap(el: HTMLElement): void {
		const group = this.section(
			el,
			"Leap years",
			"Extra days in a month every few years: when the year, less the offset, divides by Every, unless it divides by Skip, unless it divides by Keep. The Gregorian rule: every 4, skip 100, keep 400."
		);
		this.draft.leap.forEach((rule, i) => {
			const row = new Setting(group).setClass("ac-row");
			row.addDropdown((dropdown) => {
				this.draft.months.forEach((m, mi) => dropdown.addOption(String(mi), m.name));
				dropdown.setValue(String(rule.month)).onChange((v) => {
					rule.month = Number(v);
					this.changed();
				});
			});
			this.numberField(row, "Days", rule.days, (v) => (rule.days = Math.max(1, v)));
			this.numberField(row, "Every", rule.every, (v) => (rule.every = Math.max(1, v)));
			this.numberField(row, "Offset", rule.offset, (v) => (rule.offset = v));
			this.numberField(row, "Skip", rule.skip ?? 0, (v) => (v > 0 ? (rule.skip = v) : delete rule.skip));
			this.numberField(row, "Keep", rule.keep ?? 0, (v) => (v > 0 ? (rule.keep = v) : delete rule.keep));
			this.rowButtons(row, this.draft.leap, i, null, false);
		});
		this.addButton(group, "Add a leap rule", () => this.draft.leap.push({ month: 0, days: 1, every: 4, offset: 0 }));
	}

	// ----------------------------------------------------------------------- eras

	private drawEras(el: HTMLElement): void {
		const group = this.section(
			el,
			"Eras",
			"Each era counts its years from 1, starting at a year of the calendar's own count. One era may count down, for the years before the first. A quiet era's name is left out when dates are written, as CE often is."
		);
		this.draft.eras.forEach((era, i) => {
			const row = new Setting(group).setClass("ac-row");
			this.textField(row, "Name", era.name, (v) => (era.name = v));
			this.textField(row, "Short", era.short, (v) => (era.short = v || era.name), "ac-short");
			if (!era.before) this.numberField(row, "Starts", era.start, (v) => (era.start = v));
			row.addToggle((toggle) =>
				toggle
					.setTooltip("Counts down, before the first era")
					.setValue(Boolean(era.before))
					.onChange((on) => {
						if (on) {
							for (const other of this.draft.eras) delete other.before;
							era.before = true;
						} else delete era.before;
						this.draw();
					})
			);
			row.addToggle((toggle) =>
				toggle
					.setTooltip("Quiet: left out when dates are written")
					.setValue(Boolean(era.quiet))
					.onChange((on) => {
						if (on) era.quiet = true;
						else delete era.quiet;
						this.changed();
					})
			);
			this.rowButtons(row, this.draft.eras, i, null, false);
		});
		this.addButton(group, "Add an era", () => this.draft.eras.push({ name: "New era", short: "NE", start: 1 }));
	}

	// ---------------------------------------------------------------------- moons

	private drawMoons(el: HTMLElement): void {
		const group = this.section(el, "Moons", "A cycle is the days from one new moon to the next; it needn't be whole. Shift moves the first new moon.");
		this.draft.moons.forEach((moon, i) => {
			const row = new Setting(group).setClass("ac-row");
			this.textField(row, "Name", moon.name, (v) => (moon.name = v));
			this.decimalField(row, "Cycle", moon.cycle, (v) => (moon.cycle = v > 0 ? v : moon.cycle));
			this.decimalField(row, "Shift", moon.shift, (v) => (moon.shift = v));
			const swatch = row.controlEl.createEl("button", { cls: "ac-swatch", attr: { "aria-label": "Color" } });
			swatch.style.setProperty("--ac-swatch", moon.color ?? "var(--text-muted)");
			swatch.addEventListener("click", () =>
				new ColorPickerModal(
					this.app,
					`${moon.name}: color`,
					moon.color ?? null,
					(color) => {
						moon.color = color;
						swatch.style.setProperty("--ac-swatch", color);
					},
					{ palette: this.palette, themeColors: false }
				).open()
			);
			this.rowButtons(row, this.draft.moons, i, null, false);
		});
		this.addButton(group, "Add a moon", () => this.draft.moons.push({ name: "Moon", cycle: 29.5, shift: 0 }));
	}

	// ------------------------------------------------------------------- holidays

	private drawHolidays(el: HTMLElement): void {
		const group = this.section(
			el,
			"Holidays",
			"Days the calendar keeps, by a rule: 15 Seedwake, 2nd Marketday of Thawmoot, last full moon of the year, every 4 years from 1040. Birthdays and other days of your own go in notes, with the anv-repeat property."
		);
		this.draft.holidays.forEach((holiday, i) => {
			const row = new Setting(group).setClass("ac-row").setClass("ac-holiday-row");
			const next = group.createDiv({ cls: "ac-holiday-next" });
			const showNext = (): void => next.setText(this.nextHoliday(holiday.when));
			this.textField(row, "Name", holiday.name, (v) => (holiday.name = v), "ac-short");
			this.textField(row, "When", holiday.when, (v) => {
				holiday.when = v;
				showNext();
			}, "ac-rule");
			this.numberField(row, "Days", holiday.days ?? 1, (v) => {
				if (v > 1) holiday.days = v;
				else delete holiday.days;
			});
			const swatch = row.controlEl.createEl("button", { cls: "ac-swatch", attr: { "aria-label": "Color" } });
			swatch.style.setProperty("--ac-swatch", holiday.color ?? "var(--text-accent)");
			swatch.addEventListener("click", () =>
				new ColorPickerModal(
					this.app,
					`${holiday.name}: color`,
					holiday.color ?? null,
					(color) => {
						holiday.color = color;
						swatch.style.setProperty("--ac-swatch", color);
					},
					{ palette: this.palette, themeColors: false }
				).open()
			);
			this.rowButtons(row, this.draft.holidays, i, null);
			// The next line follows its row.
			row.settingEl.after(next);
			showNext();
		});
		this.addButton(group, "Add a holiday", () => this.draft.holidays.push({ name: "Holiday", when: "" }));
	}

	/** When a holiday next falls, from today or year 1, in words; or what's wrong with its rule. */
	private nextHoliday(when: string): string {
		if (!when.trim()) return "Say when it falls.";
		const { calendar } = readCalendar(writeCalendar(this.draft), this.draft.name);
		const read = parseRepeat(calendar, when, { anchored: false });
		if ("problem" in read) return read.problem;
		const from = todayIn(calendar)?.day ?? 0;
		const span = Math.max(...[1, 2, 3, 4].map((y) => yearLength(calendar, y))) * (read.repeat.unit === "year" ? read.repeat.every + 1 : 2);
		const [day] = repeatDays(calendar, read.repeat, null, from, from + span);
		if (day === undefined) return "It falls on no day soon.";
		return `Next: ${formatDate(calendar, { day, precision: "day" })}.`;
	}

	// ---------------------------------------------------------------------- world

	private drawWorld(el: HTMLElement): void {
		const group = this.section(
			el,
			"World",
			"Calendars of one world count the same days differently. Each shows the others' events, converted, and the sidebar and the Convert a date command give a date in all of them."
		);
		const names = [...new Set(this.others.map((c) => c.world).filter(Boolean))];
		const lineUp = group.createDiv();
		new Setting(group)
			.setName("World")
			.setDesc(names.length ? `Its name. Worlds so far: ${names.join(", ")}.` : "Its name: any you like. Empty: none.")
			.addText((text) =>
				text
					.setPlaceholder("The Reach")
					.setValue(this.draft.world)
					.onChange((value) => {
						this.draft.world = value.trim();
						this.drawLineUp(lineUp);
						this.changed();
					})
			);
		group.appendChild(lineUp);
		this.drawLineUp(lineUp);
	}

	/** Which day here is which day in another calendar of the world. */
	private drawLineUp(el: HTMLElement): void {
		el.empty();
		if (!this.draft.world) return;
		const mates = this.others.filter((c) => sameWorld(c, this.draft));
		if (!mates.length) {
			el.createDiv({ cls: "setting-item-description ac-world-note", text: `The first calendar of ${this.draft.world}: others line up with it.` });
			return;
		}
		const mate = mates.find((c) => c.name === this.mate) ?? mates[0];
		this.mate = mate.name;
		const here = todayIn(this.draft)?.day ?? 0;
		let hereText = formatDate(this.draft, { day: here, precision: "day" });
		let thereText = formatDate(mate, { day: convertDay(here, this.draft, mate) ?? here, precision: "day" });
		const status = createDiv();
		const line = (): void => {
			const a = parseDate(this.draft, hereText);
			const b = parseDate(mate, thereText);
			if (!a) return void status.setText(`"${hereText}" isn't a date in this calendar.`);
			if (!b) return void status.setText(`"${thereText}" isn't a date in ${mate.name}.`);
			this.draft.worldOffset = offsetFor(a.day, mate, b.day);
			status.setText(`${formatDate(this.draft, { day: a.day, precision: "day" })} here is ${formatDate(mate, { day: b.day, precision: "day" })} in ${mate.name}.`);
		};
		new Setting(el)
			.setName("Lines up with")
			.setDesc("Another calendar of this world: say one day that's the same in both.")
			.addDropdown((d) => {
				for (const c of mates) d.addOption(c.name, c.name);
				d.setValue(mate.name).onChange((value) => {
					this.mate = value;
					this.drawLineUp(el);
				});
			});
		const row = new Setting(el).setClass("ac-row").setName("Same day");
		this.textField(row, "This calendar's date", hereText, (v) => {
			hereText = v;
			line();
		}, "ac-rule");
		this.textField(row, `Its date in ${mate.name}`, thereText, (v) => {
			thereText = v;
			line();
		}, "ac-rule");
		el.createDiv({ cls: "ac-holiday-next ac-world-status" }).appendChild(status);
		line();
	}

	// ----------------------------------------------------------------------- time

	private drawTime(el: HTMLElement): void {
		const group = this.section(el, "Time of day");
		const row = new Setting(group).setName("Hours in a day, minutes in an hour");
		this.numberField(row, "Hours", this.draft.hoursPerDay, (v) => (this.draft.hoursPerDay = Math.max(1, v)));
		this.numberField(row, "Minutes", this.draft.minutesPerHour, (v) => (this.draft.minutesPerHour = Math.max(1, v)));
	}

	private drawButtons(el: HTMLElement): void {
		const buttons = el.createDiv({ cls: "modal-button-container" });
		new ButtonComponent(buttons).setButtonText("Cancel").onClick(() => {
			this.guard.leave();
			this.close();
		});
		new ButtonComponent(buttons)
			.setButtonText("Save")
			.setCta()
			.onClick(() => void this.saveAndClose());
	}

	// --------------------------------------------------------------------- fields

	private textField(row: Setting, label: string, value: string, set: (value: string) => unknown, cls = ""): void {
		row.addText((text) => {
			text.setPlaceholder(label)
				.setValue(value)
				.onChange((v) => {
					set(v.trim());
					this.changed();
				});
			text.inputEl.setAttr("aria-label", label);
			if (cls) text.inputEl.addClass(cls);
		});
	}

	private numberField(row: Setting, label: string, value: number, set: (value: number) => unknown): void {
		row.addText((text) => {
			text.setPlaceholder(label)
				.setValue(String(value))
				.onChange((v) => {
					set(whole(v, value));
					this.changed();
				});
			text.inputEl.type = "number";
			text.inputEl.addClass("ac-number");
			text.inputEl.setAttr("aria-label", label);
			text.inputEl.setAttr("title", label);
		});
	}

	private decimalField(row: Setting, label: string, value: number, set: (value: number) => unknown): void {
		row.addText((text) => {
			text.setPlaceholder(label)
				.setValue(String(value))
				.onChange((v) => {
					const n = Number(v.trim());
					if (Number.isFinite(n)) set(n);
					this.changed();
				});
			text.inputEl.addClass("ac-number");
			text.inputEl.setAttr("aria-label", label);
			text.inputEl.setAttr("title", label);
		});
	}

	/** Up, down and delete, for a row of a list. */
	private rowButtons<T>(row: Setting, list: T[], index: number, removed: (() => void) | null, movable = true): void {
		if (movable) {
			row.addExtraButton((b) =>
				b
					.setIcon("arrow-up")
					.setTooltip("Move up")
					.setDisabled(index === 0)
					.onClick(() => {
						[list[index - 1], list[index]] = [list[index], list[index - 1]];
						this.moved(list, index - 1, index);
						this.draw();
					})
			);
			row.addExtraButton((b) =>
				b
					.setIcon("arrow-down")
					.setTooltip("Move down")
					.setDisabled(index === list.length - 1)
					.onClick(() => {
						[list[index], list[index + 1]] = [list[index + 1], list[index]];
						this.moved(list, index, index + 1);
						this.draw();
					})
			);
		}
		row.addExtraButton((b) =>
			b
				.setIcon("trash")
				.setTooltip("Delete")
				.onClick(() => {
					removed?.();
					list.splice(index, 1);
					this.draw();
				})
		);
	}

	/** Two months swapped places: leap rules follow their month. */
	private moved(list: unknown[], a: number, b: number): void {
		if (list !== (this.draft.months as unknown[])) return;
		for (const rule of this.draft.leap) {
			if (rule.month === a) rule.month = b;
			else if (rule.month === b) rule.month = a;
		}
	}

	private addButton(group: HTMLElement, label: string, add: () => void): void {
		new Setting(group).addButton((b) =>
			b.setButtonText(label).onClick(() => {
				add();
				this.draw();
			})
		);
	}
}

