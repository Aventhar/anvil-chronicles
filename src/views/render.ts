/**
 * Drawing an `anvil-chronicles` block: a day, a month, a year or a timeline of a
 * calendar, with the events of the notes it picks. Redrawn when a calendar or an
 * event changes; moving between days, months and years, and zooming a timeline, is
 * the block's own, and isn't saved. The Anvil sidebar draws its small calendar with
 * the same class.
 */

import { isPicture } from "../kit/pictures";
import { makeReorderable } from "../kit/ui/reorder";
import { App, Keymap, MarkdownRenderChild, Menu, setIcon } from "obsidian";
import type { Calendar, Moon } from "../calendar/model";
import type { CalendarStore, StoredCalendar } from "../calendar/store";
import { formatDate, formatRange, ordinal, parseDate, spanOf, todayIn } from "../calendar/dates";
import { PHASE_NAMES, fromDay, monthLength, moonPhase, phaseIndex, toDay, weekdayOf, yearStart } from "../calendar/reckon";
import type { EventIndex } from "../events/index";
import { ChronicleEvent, EventFilter, byTime, eventsBetween, matchesFilter, occurrencesBetween, ownWhen, worldEvents } from "../events/events";
import { BlockSettings, BlockSpec, BlockView, TimelineStyle } from "./spec";
import { packRows, ticksFor } from "./scale";
import { MonthPage, columnsOf, festivalDays, lengthInWords, monthWeeks, pageOf, pagesOf, stepPage, weekSpan } from "./layout";
import { COMPACT_KEYS, Look, LookPlace, lookNumber, lookVariables, patternOf, placeOf } from "./look";

export interface ViewHost {
	app: App;
	calendars: CalendarStore;
	events: EventIndex;
	/** The calendar a block without one shows. */
	defaultCalendar(): StoredCalendar | null;
	/** The property a note gives its date in, first of those read: "anv-date". */
	dateProperty(): string;
	/** The vault's look, which a block's own is laid over. */
	look(): Look;
	/** Called when the vault's look changes; returns what stops it. */
	onLookChange(callback: () => void): () => void;
	/** Where a block's toolbar sits: above it or below it. */
	toolbarPlace(): ToolbarPlace;
}

export type ToolbarPlace = "above" | "below";

/** A block's settings, to change: the button that opens its settings window. */
export interface Reconfigure {
	open(settings: BlockSettings): void;
}

/** A block's own look, to change: the button that opens its style window. */
export interface Restyle {
	/**
	 * Opens the window; `preview` shows a look on the block while it's open, null to stop.
	 * `place` is what the block shows now, so the window can offer what styles it.
	 */
	open(look: Look, preview: (look: Look | null) => void, place: LookPlace): void;
}

/** How a block is drawn, besides its spec: the Anvil sidebar's small calendar. */
export interface BlockOptions {
	/** Smaller, for a narrow panel. */
	compact?: boolean;
	/** Buttons above to switch between the day, month and year. */
	switcher?: boolean;
	/** Days to pick out, end exclusive: the note's own event, in the sidebar. */
	mark?: { from: number; to: number } | null;
	/** Told when the view or the day shown changes. */
	onMove?: (view: BlockView, day: number) => void;
	/** A button to change how the block looks; none in the sidebar. */
	restyle?: Restyle;
	/** A button to change the block's settings; none in the sidebar. */
	reconfigure?: Reconfigure;
}

/** The scaled timeline's height per row of events, in pixels, unless its look says. */
const ROW_HEIGHT = 26;
/** About how far apart its axis marks are, in pixels. */
const TICK_SPACING = 90;

/** How many events a day of the month view lists before "+ 2 more". */
const EVENTS_PER_DAY = 3;

export class ChronicleBlock extends MarkdownRenderChild {
	private view: BlockView;
	/** The day the day, month or year view is on; null until first drawn. */
	private focus: number | null = null;
	/** The days the scaled timeline shows, start to end; null until first drawn, or fitted. */
	private window: { start: number; end: number } | null = null;
	/** Watches the scaled timeline's width, to draw it again when that changes. */
	private resize: ResizeObserver | null = null;
	/** A look shown while the style window is open, over the block's own. */
	private preview: Look | null = null;
	/** How a timeline is drawn here: the block's, until the toolbar changes it. */
	private style: TimelineStyle;
	/** Whether holidays and other calendars' events show: the block's, until the toolbar changes them. */
	private holidays: boolean;
	private others: boolean;
	/** The toolbar, while it's being filled; null in the sidebar. */
	private toolbarEl: HTMLElement | null = null;

	constructor(
		containerEl: HTMLElement,
		private host: ViewHost,
		private spec: BlockSpec,
		private sourcePath: string,
		private options: BlockOptions = {}
	) {
		super(containerEl);
		this.view = spec.view;
		this.style = spec.style;
		this.holidays = spec.holidays;
		this.others = spec.others;
	}

	onload(): void {
		this.render();
		this.register(this.host.calendars.onChange(() => this.render()));
		this.register(this.host.events.onChange(() => this.render()));
		this.register(this.host.onLookChange(() => this.render()));
		this.register(() => this.resize?.disconnect());
	}

	/** Shows a view on a day: the sidebar's, when its note changes. */
	show(view: BlockView, day: number): void {
		this.view = view;
		this.focus = day;
		this.render();
	}

	private stored(): StoredCalendar | null {
		return this.spec.calendar ? this.host.calendars.get(this.spec.calendar) : this.host.defaultCalendar();
	}

	render(): void {
		const el = this.containerEl;
		el.empty();
		this.resize?.disconnect();
		this.resize = null;
		const root = el.createDiv({ cls: ["anvil-chronicles", `ac-${this.view}`] });
		if (this.options.compact) root.addClass("ac-compact");
		const look = this.look();
		root.setCssProps(lookVariables(this.host.look(), look, this.options.compact ? COMPACT_KEYS : undefined));
		const vault = this.host.look();
		const border = look["border-color"] ?? vault["border-color"];
		if (border) root.addClass("has-border");
		if (border ?? look.padding ?? vault.padding) root.addClass("has-frame");
		// A picture and a grid, not in the sidebar's small calendar.
		const picture = this.options.compact ? null : this.pictureUrl(look.picture ?? vault.picture);
		const pattern = !this.options.compact && patternOf(vault, look) !== null;
		const backed = Boolean(picture || pattern || (!this.options.compact && (look.background ?? vault.background)));
		// A strip with the title and the toolbar, above or below; in the sidebar, the title alone.
		const strip = this.options.compact ? null : root.createDiv({ cls: "ac-strip" });
		if (this.spec.title) (strip ?? root).createDiv({ cls: "ac-block-title", text: this.spec.title });
		this.toolbarEl = strip ? strip.createDiv({ cls: "ac-toolbar" }) : null;
		if (this.spec.problems.length) {
			const list = root.createEl("ul", { cls: "ac-problems" });
			for (const problem of this.spec.problems) list.createEl("li", { text: problem });
		}
		const stored = this.stored();
		if (!stored) {
			const message = !this.host.calendars.ready
				? "Reading calendars…"
				: this.spec.calendar
					? `No calendar is named "${this.spec.calendar}". Calendars are in Anvil-Chronicles' settings.`
					: "There's no calendar yet. Add one in Settings → Anvil-Chronicles.";
			root.createDiv({ cls: "ac-empty", text: message });
			this.finishToolbar(root, strip, null);
			return;
		}
		const calendar = stored.calendar;
		const filter = (e: ChronicleEvent): EventFilter => ({ calendar: e.calendar, folders: this.spec.folders, tags: this.spec.tags });
		// Its own events, and those of the other calendars of its world, converted.
		const events = worldEvents(
			calendar,
			this.host.events.all().filter((e) => matchesFilter(e, filter(e))),
			(name) => this.host.calendars.get(name)?.calendar ?? null,
			this.others
		).sort(byTime);
		if (this.focus === null) this.focus = this.startDay(calendar, events);
		if (this.options.switcher) this.switcher(root);
		this.fillToolbar(calendar);
		// The view itself, with the background color, picture and grid behind it alone:
		// not behind the title, the toolbar or the block's frame.
		const stage = root.createDiv({ cls: "ac-stage" });
		if (backed) stage.addClass("has-back");
		if (picture) {
			stage.setCssProps({ "--ac-picture": `url("${picture.replace(/["\\]/g, "\\$&")}")` });
			stage.addClass("has-picture");
		}
		if (pattern) stage.addClass("has-pattern");
		// Day, month and year show each time a repeating event falls, and the holidays.
		const each = (from: number, to: number): ChronicleEvent[] => occurrencesBetween(calendar, events, from, to, this.holidays);
		const focus = this.focus;
		if (this.view === "day") this.renderDay(stage, calendar, each(focus, focus + 1), focus);
		else if (this.view === "week") {
			const span = weekSpan(calendar, focus);
			this.renderWeek(stage, calendar, each(span.start, span.end), span);
		} else if (this.view === "month") {
			const span = pageSpan(calendar, pageOf(calendar, fromDay(calendar, focus)));
			this.renderMonth(stage, calendar, each(span.start, span.end), focus);
		} else if (this.view === "year") {
			const year = fromDay(calendar, focus).year;
			this.renderYear(stage, calendar, each(yearStart(calendar, year), yearStart(calendar, year + 1)), focus);
		}
		else if (this.style === "scale") this.renderScale(stage, calendar, events);
		else this.renderTimeline(stage, calendar, events);
		this.finishToolbar(root, strip, calendar);
	}

	// -------------------------------------------------------------------- toolbar

	/** A toolbar button, with its id for the order the person drags the buttons into. */
	private tool(id: string, icon: string, label: string, run: (evt: MouseEvent) => void, text?: string): HTMLElement | null {
		const bar = this.toolbarEl;
		if (!bar) return null;
		const b = bar.createEl("button", { cls: "clickable-icon ac-tool", attr: { "aria-label": label } });
		b.dataset.anvilItem = id;
		if (text) {
			b.addClass("has-text");
			b.createSpan({ text });
		}
		setIcon(b.createSpan({ cls: "ac-tool-icon" }), icon);
		b.addEventListener("click", run);
		return b;
	}

	/** The buttons every view has: the view, what shows, today; the style and settings last. */
	private fillToolbar(calendar: Calendar): void {
		if (!this.toolbarEl) return;
		const viewName = this.view === "timeline" ? (this.style === "scale" ? "Timeline to scale" : "Timeline") : this.view[0].toUpperCase() + this.view.slice(1);
		this.tool(
			"view",
			"chevron-down",
			"Show this block as another view, until the note is opened again",
			(evt) => {
				const menu = new Menu();
				const pick = (title: string, view: BlockView, style?: TimelineStyle): void => {
					menu.addItem((item) =>
						item
							.setTitle(title)
							.setChecked(this.view === view && (!style || this.style === style))
							.onClick(() => {
								if (style) this.style = style;
								this.go(view, this.focus ?? 0);
							})
					);
				};
				pick("Day", "day");
				pick("Week", "week");
				pick("Month", "month");
				pick("Year", "year");
				menu.addSeparator();
				pick("Timeline", "timeline", "list");
				pick("Timeline to scale", "timeline", "scale");
				menu.showAtMouseEvent(evt);
			},
			viewName
		);
		const today = todayIn(calendar);
		if (today && !(this.view === "timeline" && this.style === "list")) {
			this.tool("today", "calendar-check", "Go to today", () => {
				if (this.view === "timeline") {
					const w = this.window;
					if (!w) return;
					const half = (w.end - w.start) / 2;
					this.window = { start: today.day + 0.5 - half, end: today.day + 0.5 + half };
					this.render();
				} else this.step(today.day);
			});
		}
		this.tool("show", "eye", "What shows", (evt) => {
			const menu = new Menu();
			if (this.view !== "timeline") {
				menu.addItem((item) =>
					item
						.setTitle("Holidays")
						.setChecked(this.holidays)
						.onClick(() => {
							this.holidays = !this.holidays;
							this.render();
						})
				);
			}
			menu.addItem((item) =>
				item
					.setTitle("Other calendars' events")
					.setChecked(this.others)
					.onClick(() => {
						this.others = !this.others;
						this.render();
					})
			);
			menu.showAtMouseEvent(evt);
		});
	}

	/** Adds the style and settings buttons, puts the buttons in the person's order, and the strip in its place. */
	private finishToolbar(root: HTMLElement, strip: HTMLElement | null, calendar: Calendar | null): void {
		const bar = this.toolbarEl;
		this.toolbarEl = null;
		if (!strip || !bar) return;
		const restyle = this.options.restyle;
		if (restyle) {
			const add = (id: string, icon: string, label: string, run: () => void): void => {
				const b = bar.createEl("button", { cls: "clickable-icon ac-tool", attr: { "aria-label": label } });
				b.dataset.anvilItem = id;
				setIcon(b.createSpan({ cls: "ac-tool-icon" }), icon);
				b.addEventListener("click", run);
			};
			add("style", "paintbrush", "Change how this block looks", () =>
				restyle.open(
					this.spec.look,
					(preview) => {
						this.preview = preview;
						this.render();
					},
					placeOf(this.view, this.style)
				)
			);
			const reconfigure = this.options.reconfigure;
			if (reconfigure) add("settings", "settings-2", "Block settings: what it shows, and where", () => reconfigure.open(this.settingsNow()));
		}
		if (!calendar && !bar.childElementCount) bar.remove();
		// In the order the person dragged them into, the same on every block.
		else makeReorderable(this.host.app, bar, "anvil-chronicles.block-toolbar");
		if (this.host.toolbarPlace() === "below") {
			root.append(strip);
			root.addClass("ac-strip-below");
		}
	}

	/** The block's settings as written, with what the toolbar changed: what its settings window starts from. */
	private settingsNow(): BlockSettings {
		const { look: _look, problems: _problems, ...written } = this.spec;
		return { ...written, view: this.view, style: this.style, holidays: this.holidays, others: this.others };
	}

	/** Day, Month and Year, to switch between, the one shown pressed. */
	private switcher(root: HTMLElement): void {
		const bar = root.createDiv({ cls: "ac-switcher" });
		for (const view of ["day", "week", "month", "year"] as const) {
			const b = bar.createEl("button", { text: view[0].toUpperCase() + view.slice(1), attr: { "aria-pressed": String(this.view === view) } });
			if (this.view === view) b.addClass("is-active");
			b.addEventListener("click", () => this.go(view, this.focus ?? 0));
		}
	}

	/** The block's own look, or the one being tried in its style window. */
	private look(): Look {
		return this.preview ?? this.spec.look;
	}

	/** Whether a day is one of those picked out. */
	private marked(day: number): boolean {
		const mark = this.options.mark;
		return !!mark && day >= mark.from && day < mark.to;
	}

	/** Where a month or year view opens: the block's date, today, or the first event. */
	private startDay(calendar: Calendar, events: ChronicleEvent[]): number {
		const given = this.spec.date ? parseDate(calendar, this.spec.date) : null;
		if (given) return given.day;
		if (this.spec.date) this.spec.problems.push(`"${this.spec.date}" isn't a date in ${calendar.name}.`);
		return todayIn(calendar)?.day ?? events[0]?.from ?? yearStart(calendar, 1);
	}

	private go(view: BlockView, day: number): void {
		this.view = view;
		this.focus = day;
		this.render();
		this.options.onMove?.(view, day);
	}

	/** Steps to another day, month or year of the same view. */
	private step(day: number): void {
		this.focus = day;
		this.render();
		this.options.onMove?.(this.view, day);
	}

	// --------------------------------------------------------------------- header

	private header(
		root: HTMLElement,
		calendar: Calendar,
		title: string,
		onTitle: { label: string; run: () => void } | null,
		step: (by: number) => void,
		unit: string
	): void {
		const head = root.createDiv({ cls: "ac-head" });
		const button = (icon: string, label: string, run: () => void, cls = ""): void => {
			const b = head.createEl("button", { cls: `clickable-icon ac-nav ${cls}`, attr: { "aria-label": label } });
			setIcon(b, icon);
			b.addEventListener("click", run);
		};
		button("chevron-left", `Previous ${unit}`, () => step(-1));
		const titleEl = head.createEl(onTitle ? "button" : "div", { cls: "ac-title", text: title });
		if (onTitle) {
			titleEl.setAttr("aria-label", onTitle.label);
			titleEl.addEventListener("click", onTitle.run);
		}
		button("chevron-right", `Next ${unit}`, () => step(1));
		const today = todayIn(calendar);
		// A block with a toolbar has Today there.
		if (today && !this.toolbarEl) {
			const b = head.createEl("button", { cls: "ac-today", text: "Today" });
			b.addEventListener("click", () => this.step(today.day));
		}
	}

	// ---------------------------------------------------------------------- month

	private renderMonth(root: HTMLElement, calendar: Calendar, events: ChronicleEvent[], focus: number): void {
		const page = pageOf(calendar, fromDay(calendar, focus));
		const first = toDay(calendar, { year: page.year, month: page.month, day: 1 });
		this.header(
			root,
			calendar,
			formatDate(calendar, { day: first, precision: "month" }),
			{ label: "Show the whole year", run: () => this.go("year", first) },
			(by) => {
				const next = stepPage(calendar, page, by);
				this.step(toDay(calendar, { year: next.year, month: next.month, day: 1 }));
			},
			"month"
		);
		const { start, end } = pageSpan(calendar, page);
		const shown = eventsBetween(events, start, end);
		const broad = shown.filter((e) => !isDayEvent(e));
		const daily = shown.filter(isDayEvent);
		const today = todayIn(calendar)?.day ?? null;

		if (broad.length) {
			const strip = root.createDiv({ cls: "ac-broad" });
			for (const event of broad) {
				const chip = strip.createDiv({ cls: "ac-broad-event" });
				this.link(chip, event);
				chip.createSpan({ cls: "ac-broad-when", text: whenText(calendar, event) });
			}
		}

		for (const index of page.before) this.renderFestival(root, calendar, page.year, index, daily, today);

		const grid = root.createDiv({ cls: "ac-grid" });
		grid.style.setProperty("--ac-columns", String(columnsOf(calendar)));
		for (const weekday of calendar.weekdays) grid.createDiv({ cls: "ac-weekday", text: weekday.short ?? weekday.name });
		for (const week of monthWeeks(calendar, page.year, page.month)) {
			for (const day of week) {
				const cell = grid.createDiv({ cls: "ac-day" });
				if (day === null) {
					cell.addClass("is-outside");
					continue;
				}
				this.dayCell(cell, calendar, day, daily, today);
			}
		}

		for (const index of page.after) this.renderFestival(root, calendar, page.year, index, daily, today);
	}

	/** A festival month's days, as a strip of their own, outside the week. */
	private renderFestival(root: HTMLElement, calendar: Calendar, year: number, month: number, events: ChronicleEvent[], today: number | null): void {
		const days = festivalDays(calendar, year, month);
		const strip = root.createDiv({ cls: "ac-festival" });
		days.forEach((day, i) => {
			const cell = strip.createDiv({ cls: "ac-day ac-festival-day" });
			const name = calendar.months[month].name + (days.length > 1 ? ` ${i + 1}` : "");
			this.dayCell(cell, calendar, day, events, today, name);
		});
	}

	private dayCell(cell: HTMLElement, calendar: Calendar, day: number, events: ChronicleEvent[], today: number | null, name?: string, most = EVENTS_PER_DAY): void {
		if (day === today) cell.addClass("is-today");
		if (this.marked(day)) cell.addClass("is-marked");
		const top = cell.createDiv({ cls: "ac-day-top" });
		const number = top.createEl("button", { cls: "ac-day-number", text: name ?? String(fromDay(calendar, day).day), attr: { "aria-label": "Show this day" } });
		number.addEventListener("click", () => this.go("day", day));
		if (calendar.moons.length) {
			const moons = top.createSpan({ cls: "ac-moons" });
			for (const moon of calendar.moons) moonIcon(moons, moon, moonPhase(moon, day));
		}
		const here = events.filter((e) => e.from <= day && e.to > day);
		if (!here.length) return;
		cell.addClass("has-events");
		cell.setAttr("title", here.map(titleWithOwnDate).join("\n"));
		const list = cell.createEl("ul", { cls: "ac-day-events" });
		for (const event of here.slice(0, most)) {
			const item = list.createEl("li", { cls: event.end ? "is-span" : "" });
			this.link(item, event);
		}
		if (here.length > most) {
			const more = here.slice(most);
			list.createEl("li", { cls: "ac-more", text: `+ ${more.length} more`, attr: { title: more.map((e) => e.title).join("\n") } });
		}
	}

	// ----------------------------------------------------------------------- week

	/** A week: its days side by side, each with every event it's in; festival days in it too. */
	private renderWeek(root: HTMLElement, calendar: Calendar, events: ChronicleEvent[], span: { start: number; end: number }): void {
		const { start, end } = span;
		this.header(
			root,
			calendar,
			formatRange(calendar, { day: start, precision: "day" }, { day: end - 1, precision: "day" }),
			{ label: "Show the whole month", run: () => this.go("month", start) },
			(by) => this.step(by < 0 ? start - 1 : end),
			"week"
		);
		const broad = events.filter((e) => !isDayEvent(e));
		const daily = events.filter(isDayEvent);
		const today = todayIn(calendar)?.day ?? null;
		if (broad.length) {
			const strip = root.createDiv({ cls: "ac-broad" });
			for (const event of broad) {
				const chip = strip.createDiv({ cls: "ac-broad-event" });
				this.link(chip, event);
				chip.createSpan({ cls: "ac-broad-when", text: whenText(calendar, event) });
			}
		}
		const grid = root.createDiv({ cls: "ac-grid ac-week-grid" });
		grid.style.setProperty("--ac-columns", String(end - start));
		for (let day = start; day < end; day++) {
			const weekday = weekdayOf(calendar, day);
			const month = calendar.months[fromDay(calendar, day).month];
			const head = grid.createDiv({ cls: "ac-weekday" });
			if (weekday === null) {
				head.addClass("ac-festival-head");
				head.setText(month.festival ? month.name : "");
			} else head.setText(calendar.weekdays[weekday].short ?? calendar.weekdays[weekday].name);
		}
		for (let day = start; day < end; day++) {
			const cell = grid.createDiv({ cls: "ac-day ac-week-day" });
			const date = fromDay(calendar, day);
			const month = calendar.months[date.month];
			if (month.festival) cell.addClass("ac-festival-day");
			// The month's name where it starts, and on the week's first day.
			const name = month.festival && monthLength(calendar, date.year, date.month) === 1 ? month.name : date.day === 1 || day === start ? `${date.day} ${month.short ?? month.name}` : undefined;
			this.dayCell(cell, calendar, day, daily, today, name, Infinity);
		}
	}

	// ----------------------------------------------------------------------- year

	private renderYear(root: HTMLElement, calendar: Calendar, events: ChronicleEvent[], focus: number): void {
		const year = fromDay(calendar, focus).year;
		this.header(
			root,
			calendar,
			formatDate(calendar, { day: yearStart(calendar, year), precision: "year" }),
			null,
			(by) => this.step(yearStart(calendar, year + by)),
			"year"
		);
		const today = todayIn(calendar)?.day ?? null;
		const grid = root.createDiv({ cls: "ac-year-grid" });
		for (const page of pagesOf(calendar, year)) {
			const first = toDay(calendar, { year, month: page.month, day: 1 });
			const mini = grid.createDiv({ cls: "ac-mini" });
			const title = mini.createEl("button", { cls: "ac-mini-title", text: calendar.months[page.month].name });
			title.addEventListener("click", () => this.go("month", first));
			const cells = mini.createDiv({ cls: "ac-mini-grid" });
			cells.style.setProperty("--ac-columns", String(columnsOf(calendar)));
			for (const weekday of calendar.weekdays) cells.createDiv({ cls: "ac-mini-weekday", text: (weekday.short ?? weekday.name).slice(0, 2) });
			for (const week of monthWeeks(calendar, year, page.month)) {
				for (const day of week) {
					const cell = cells.createDiv({ cls: "ac-mini-day" });
					if (day === null) continue;
					cell.setText(String(fromDay(calendar, day).day));
					this.markMiniDay(cell, day, events, today, () => this.go("day", day));
				}
			}
			const festivals = [...page.before, ...page.after];
			if (festivals.length) {
				const line = mini.createDiv({ cls: "ac-mini-festivals" });
				for (const index of festivals) {
					for (const day of festivalDays(calendar, year, index)) {
						const chip = line.createSpan({ cls: "ac-mini-day ac-mini-festival", text: calendar.months[index].name });
						this.markMiniDay(chip, day, events, today, () => this.go("day", day));
					}
				}
			}
		}
	}

	private markMiniDay(cell: HTMLElement, day: number, events: ChronicleEvent[], today: number | null, open: () => void): void {
		if (day === today) cell.addClass("is-today");
		if (this.marked(day)) cell.addClass("is-marked");
		cell.addEventListener("click", open);
		const here = events.filter((e) => isDayEvent(e) && e.from <= day && e.to > day);
		if (!here.length) return;
		cell.addClass("has-events");
		cell.setAttr("title", here.map(titleWithOwnDate).join("\n"));
	}

	// ------------------------------------------------------------------- timeline

	/** The block's from: and to:, as days; a date that can't be read is said so, and left open. */
	private bounds(root: HTMLElement, calendar: Calendar): { from: number | null; to: number | null } {
		const bound = (text: string, edge: "start" | "end"): number | null => {
			if (!text) return null;
			const moment = parseDate(calendar, text);
			if (!moment) {
				root.createDiv({ cls: "ac-problems", text: `"${text}" isn't a date in ${calendar.name}.` });
				return null;
			}
			return spanOf(calendar, moment)[edge];
		};
		return { from: bound(this.spec.from, "start"), to: bound(this.spec.to, "end") };
	}

	private renderTimeline(root: HTMLElement, calendar: Calendar, events: ChronicleEvent[]): void {
		const { from, to } = this.bounds(root, calendar);
		const shown = events.filter((e) => (from === null || e.to > from) && (to === null || e.from < to));
		if (!shown.length) {
			root.createDiv({
				cls: "ac-empty",
				text: emptyText(calendar, this.host.dateProperty()),
			});
			return;
		}
		const line = root.createEl("ol", { cls: "ac-line" });
		for (const event of shown) {
			const item = line.createEl("li", { cls: "ac-event" });
			if (event.end) item.addClass("is-span");
			item.createDiv({ cls: "ac-when", text: whenText(calendar, event) });
			const what = item.createDiv({ cls: "ac-what" });
			this.link(what, event);
			if (event.end) what.createSpan({ cls: "ac-length", text: lengthInWords(calendar, event.to - event.from) });
			if (event.repeat) what.createSpan({ cls: "ac-repeats", text: event.repeat.text });
			if (event.source) what.createSpan({ cls: "ac-own-date", text: ownWhen(event) });
		}
	}

	// ------------------------------------------------------------- scaled timeline

	/**
	 * The timeline to scale, across the page: an axis of years, months or days to suit
	 * the zoom, and each event in the first row with room, a dot or, for one that
	 * lasted, a bar. Dragged to move along; zoomed with its buttons, or Ctrl or Cmd and
	 * the scroll wheel, or a pinch.
	 */
	private renderScale(root: HTMLElement, calendar: Calendar, events: ChronicleEvent[]): void {
		const { from, to } = this.bounds(root, calendar);
		const shown = events.filter((e) => (from === null || e.to > from) && (to === null || e.from < to));
		if (!shown.length) {
			root.createDiv({ cls: "ac-empty", text: emptyText(calendar, this.host.dateProperty()) });
			return;
		}
		const first = from ?? Math.min(...shown.map((e) => e.from));
		const last = to ?? Math.max(...shown.map((e) => e.to));
		const pad = Math.max(1, (last - first) * 0.04);
		const fit = { start: first - pad, end: last + pad };
		this.window ??= { ...fit };

		const frame = root.createDiv({ cls: "ac-scale" });
		const draw = (): void => this.drawScale(frame, calendar, shown);
		const zoom = (factor: number, at = 0.5): void => {
			const w = this.window;
			if (!w) return;
			const span = clampSpan(w.end - w.start, factor, fit.end - fit.start);
			const center = w.start + (w.end - w.start) * at;
			this.window = { start: center - span * at, end: center + span * (1 - at) };
			draw();
		};
		// In the block's toolbar, after the view and before what shows.
		const before = this.toolbarEl?.querySelector<HTMLElement>('[data-anvil-item="show"]') ?? null;
		for (const [icon, label, run] of [
			["zoom-out", "Zoom out", () => zoom(2)],
			["zoom-in", "Zoom in", () => zoom(0.5)],
			[
				"maximize-2",
				"Show every event",
				() => {
					this.window = { ...fit };
					draw();
				},
			],
		] as const) {
			const b = this.tool(icon, icon, label, run);
			if (b && before) before.before(b);
		}
		// Under the view, outside its background.
		(root.parentElement ?? root).createDiv({ cls: "ac-scale-hint", text: "Drag to move; Ctrl or Cmd and scroll to zoom." });

		// Ctrl or Cmd with the wheel, or a pinch, zooms where the pointer is; sideways, moves.
		frame.addEventListener(
			"wheel",
			(evt) => {
				const w = this.window;
				const width = frame.clientWidth;
				if (!w || !width) return;
				if (evt.ctrlKey || evt.metaKey) {
					evt.preventDefault();
					zoom(Math.exp(evt.deltaY * 0.01), (evt.clientX - frame.getBoundingClientRect().left) / width);
				} else if (Math.abs(evt.deltaX) > Math.abs(evt.deltaY) || evt.shiftKey) {
					evt.preventDefault();
					const by = ((evt.shiftKey ? evt.deltaY : evt.deltaX) / width) * (w.end - w.start);
					this.window = { start: w.start + by, end: w.end + by };
					draw();
				}
			},
			{ passive: false }
		);
		// Dragged anywhere but on a link.
		frame.addEventListener("pointerdown", (evt) => {
			if (evt.button !== 0 || (evt.target as HTMLElement).closest("a")) return;
			const startX = evt.clientX;
			const startWindow = this.window;
			const width = frame.clientWidth;
			if (!startWindow || !width) return;
			frame.setPointerCapture(evt.pointerId);
			frame.addClass("is-dragging");
			let queued = 0;
			const move = (e: PointerEvent): void => {
				const by = ((startX - e.clientX) / width) * (startWindow.end - startWindow.start);
				this.window = { start: startWindow.start + by, end: startWindow.end + by };
				if (queued) return;
				queued = window.requestAnimationFrame(() => {
					queued = 0;
					draw();
				});
			};
			const stop = (): void => {
				frame.removeEventListener("pointermove", move);
				frame.removeClass("is-dragging");
			};
			frame.addEventListener("pointermove", move);
			frame.addEventListener("pointerup", stop, { once: true });
			frame.addEventListener("pointercancel", stop, { once: true });
		});

		let width = 0;
		this.resize = new ResizeObserver(() => {
			if (frame.clientWidth === width) return;
			width = frame.clientWidth;
			draw();
		});
		this.resize.observe(frame);
		draw();
	}

	private drawScale(frame: HTMLElement, calendar: Calendar, events: ChronicleEvent[]): void {
		frame.empty();
		const w = this.window;
		// Not laid out yet: drawn when it is, by the resize observer. In a PDF, a page's width.
		const width = frame.clientWidth || 700;
		if (!w) return;
		const perDay = width / (w.end - w.start);
		const x = (day: number): number => (day - w.start) * perDay;

		const axis = frame.createDiv({ cls: "ac-scale-axis" });
		for (const tick of ticksFor(calendar, w.start, w.end, Math.floor(width / TICK_SPACING))) {
			const mark = axis.createDiv({ cls: "ac-tick", text: tick.label });
			if (tick.major) mark.addClass("is-major");
			mark.style.setProperty("left", `${x(tick.day)}px`);
		}
		// Bigger text needs more room: a minor mark's label that would run into its
		// neighbor's is left out, the mark itself kept. Year and other major labels stay.
		const marks = Array.from(axis.querySelectorAll<HTMLElement>(".ac-tick"));
		const keep = marks.map((m) => m.hasClass("is-major"));
		const extent = (m: HTMLElement): [number, number] => [m.offsetLeft, m.offsetLeft + m.offsetWidth + 6];
		const clear = (i: number): boolean => {
			const [a, b] = extent(marks[i]);
			return marks.every((m, j) => j === i || !keep[j] || extent(m)[1] <= a || extent(m)[0] >= b);
		};
		// Not laid out (a PDF drawn before it's measured): every label stays.
		if (!axis.offsetWidth) keep.fill(true);
		for (let i = 0; i < marks.length; i++) if (!keep[i] && clear(i)) keep[i] = true;
		marks.forEach((m, i) => {
			if (keep[i]) return;
			m.setAttr("title", m.textContent ?? "");
			m.empty();
		});

		// Names are measured in the block's own font and size, so bigger text gets room.
		const probe = frame.createDiv({ cls: "ac-scale-label ac-scale-probe" });
		const probeLink = probe.createEl("a", { cls: "internal-link ac-link", text: "Hg" });
		const textHeight = probeLink.getBoundingClientRect().height || 18;
		const font = activeWindow.getComputedStyle(probeLink).font;
		probe.remove();
		const measure = activeDocument.createElement("canvas").getContext("2d");
		if (measure && font) measure.font = font;
		const nameWidth = (title: string): number => Math.ceil(measure && font ? measure.measureText(title).width : title.length * 7);
		const dotSize = lookNumber(this.host.look(), this.look(), "dot-size") ?? 10;

		// Each event's reach in pixels, its name included, to find it a row.
		const visible = events
			.filter((e) => e.to >= w.start && e.from <= w.end)
			.map((event) => {
				const start = x(event.from);
				const barRight = event.end ? Math.max(x(event.to), start + 4) : start + dotSize / 2;
				const labelWidth = nameWidth(event.title) + 8;
				let labelLeft = Math.max(start, 0) + (event.end ? 4 : dotSize / 2 + 6);
				// Too near the right edge for its name: the name goes before it, when there's room.
				const flipped = labelLeft + labelWidth > width && start - labelWidth - 8 >= 0;
				if (flipped) labelLeft = start - labelWidth - (event.end ? 4 : dotSize / 2 + 2);
				const left = Math.min(start, labelLeft);
				return { item: { event, start, labelLeft, flipped }, left, right: Math.max(barRight, flipped ? start : labelLeft + labelWidth) };
			});
		const { placed, rows } = packRows(visible);
		const lanes = frame.createDiv({ cls: "ac-scale-rows" });
		// Unset, a row is tall enough for its name and its dot, whatever their size.
		const rowHeight = lookNumber(this.host.look(), this.look(), "row-height") ?? Math.max(ROW_HEIGHT, Math.ceil(textHeight) + 8, dotSize + 8);
		lanes.style.setProperty("--ac-row", `${rowHeight}px`);
		lanes.style.setProperty("height", `${Math.max(1, rows) * rowHeight}px`);
		for (const tick of axis.querySelectorAll<HTMLElement>(".ac-tick.is-major")) {
			lanes.createDiv({ cls: "ac-scale-rule" }).style.setProperty("left", tick.style.getPropertyValue("left"));
		}
		const today = todayIn(calendar);
		if (today && today.day >= w.start && today.day <= w.end) {
			lanes.createDiv({ cls: "ac-scale-now", attr: { "aria-label": "Today" } }).style.setProperty("left", `${x(today.day + 0.5)}px`);
		}
		for (const { item, row } of placed) {
			const { event, start: left, labelLeft, flipped } = item;
			const el = lanes.createDiv({ cls: ["ac-scale-event", event.end ? "is-span" : "is-point"] });
			el.style.setProperty("top", `${row * rowHeight}px`);
			el.setAttr("title", `${event.title}\n${whenText(calendar, event)}`);
			if (event.end) {
				const bar = el.createDiv({ cls: "ac-scale-bar" });
				bar.style.setProperty("left", `${left}px`);
				bar.style.setProperty("width", `${Math.max(x(event.to) - left, 4)}px`);
			} else {
				el.createDiv({ cls: "ac-scale-dot" }).style.setProperty("left", `${left}px`);
			}
			// The name keeps in sight while its bar runs on past the left edge.
			const label = el.createDiv({ cls: "ac-scale-label" });
			if (flipped) label.addClass("is-before");
			label.style.setProperty("left", `${labelLeft}px`);
			this.link(label, event);
		}
	}

	// ------------------------------------------------------------------------ day

	/** One day: its weekday and moons, and every event it's in. */
	private renderDay(root: HTMLElement, calendar: Calendar, events: ChronicleEvent[], day: number): void {
		const date = fromDay(calendar, day);
		const weekday = weekdayOf(calendar, day);
		const words = formatDate(calendar, { day, precision: "day" });
		this.header(
			root,
			calendar,
			weekday === null ? words : `${calendar.weekdays[weekday].name}, ${words}`,
			{ label: "Show the whole month", run: () => this.go("month", toDay(calendar, { year: date.year, month: date.month, day: 1 })) },
			(by) => this.step(day + by),
			"day"
		);
		const today = todayIn(calendar)?.day ?? null;
		if (day === today) root.addClass("is-today");
		if (this.marked(day)) root.addClass("is-marked");
		if (calendar.moons.length) {
			const moons = root.createDiv({ cls: "ac-day-moons" });
			for (const moon of calendar.moons) {
				const phase = moonPhase(moon, day);
				const item = moons.createDiv({ cls: "ac-day-moon" });
				moonIcon(item, moon, phase);
				item.createSpan({ text: `${moon.name}: ${PHASE_NAMES[phaseIndex(phase)].toLowerCase()}` });
			}
		}
		const here = events.filter((e) => e.from <= day && e.to > day);
		if (!here.length) {
			root.createDiv({ cls: "ac-day-none", text: "Nothing on this day." });
			return;
		}
		const list = root.createEl("ul", { cls: "ac-day-list" });
		for (const event of here) {
			const item = list.createEl("li", { cls: isDayEvent(event) ? "" : "is-broad" });
			this.link(item, event);
			item.createSpan({ cls: "ac-when", text: event.repeat ? repeatWords(event) : whenText(calendar, event) });
			if (event.source) item.createSpan({ cls: "ac-own-date", text: ownWhen(event) });
		}
	}

	/** A picture's address, from a path or a link to it, or null when there's none such. */
	private pictureUrl(written: string | undefined): string | null {
		if (!written) return null;
		const link = written.replace(/^!?\[\[|\]\]$/g, "").split("|")[0].trim();
		const { app } = this.host;
		const file = app.metadataCache.getFirstLinkpathDest(link, this.sourcePath) ?? app.vault.getFileByPath(link);
		return file && isPicture(file.path) ? app.vault.getResourcePath(file) : null;
	}

	// ---------------------------------------------------------------------- links

	/** A link to an event's note, opened as any internal link is, with its hover preview. */
	private link(parent: HTMLElement, event: ChronicleEvent): void {
		if (event.holiday) {
			holidayLabel(parent, event);
			return;
		}
		const a = parent.createEl("a", { cls: "internal-link ac-link", text: event.title, href: event.path, attr: { "data-href": event.path } });
		a.addEventListener("click", (evt) => {
			evt.preventDefault();
			void this.host.app.workspace.openLinkText(event.path, this.sourcePath, Keymap.isModEvent(evt));
		});
		a.addEventListener("mouseover", (evt) => {
			this.host.app.workspace.trigger("hover-link", {
				event: evt,
				source: HOVER_SOURCE,
				hoverParent: this,
				targetEl: a,
				linktext: event.path,
				sourcePath: this.sourcePath,
			});
		});
	}
}

/** The name page previews know Anvil-Chronicles' links by, in Settings → Page preview. */
export const HOVER_SOURCE = "anvil-chronicles";

/** An event of whole days, drawn on the days themselves; a month or a year is listed above. */
const isDayEvent = (event: ChronicleEvent): boolean => event.start.precision === "day" && (!event.end || event.end.precision === "day");

/** The days a page shows, its festivals included. End exclusive. */
function pageSpan(calendar: Calendar, page: MonthPage): { start: number; end: number } {
	const months = [...page.before, page.month, ...page.after];
	const start = toDay(calendar, { year: page.year, month: Math.min(...months), day: 1 });
	const last = Math.max(...months);
	const next = last + 1 < calendar.months.length ? toDay(calendar, { year: page.year, month: last + 1, day: 1 }) : yearStart(calendar, page.year + 1);
	return { start, end: next };
}

/** A span zoomed by a factor, kept between three days and a hundred times every event's. */
function clampSpan(span: number, factor: number, all: number): number {
	return Math.min(Math.max(span * factor, 3), Math.max(all * 100, 3));
}

/** What a timeline or calendar with no events says: how to give a note a date. */
function emptyText(calendar: Calendar, property: string): string {
	const example = formatDate(calendar, todayIn(calendar) ?? { day: yearStart(calendar, 1), precision: "day" });
	return `No events yet. Give a note a date in ${calendar.name}, as a property: ${property}: ${example}`;
}

/** When an event was, in words: "July 20, 1969", "1939 – 1945". */
function whenText(calendar: Calendar, event: ChronicleEvent): string {
	return event.end ? formatRange(calendar, event.start, event.end) : formatDate(calendar, event.start);
}

/** An event's name, and for one of another calendar, its date there. */
const titleWithOwnDate = (event: ChronicleEvent): string => (event.source ? `${event.title} (${ownWhen(event)})` : event.title);

/** How a repeating event repeats, and for "every year", how many years it's been: "every year · 32nd". */
function repeatWords(event: ChronicleEvent): string {
	const words = event.repeat?.text ?? "";
	return event.years ? `${words} · ${ordinal(event.years)}` : words;
}

/** A calendar's holiday, by name: it has no note to link to. */
export function holidayLabel(parent: HTMLElement, event: ChronicleEvent): void {
	const label = parent.createSpan({ cls: "ac-holiday", text: event.title, attr: { title: `${event.title}: ${event.repeat?.text ?? ""}` } });
	if (event.holiday?.color) label.style.setProperty("--ac-holiday", event.holiday.color);
}

/** A moon's phase, drawn: lit on the right as it waxes, on the left as it wanes. */
function moonIcon(parent: HTMLElement, moon: Moon, phase: number): void {
	const svg = parent.createSvg("svg", { cls: "ac-moon", attr: { viewBox: "0 0 12 12", width: "12", height: "12" } });
	svg.createSvg("title").textContent = `${moon.name}: ${PHASE_NAMES[phaseIndex(phase)].toLowerCase()}`;
	svg.createSvg("circle", { cls: "ac-moon-dark", attr: { cx: "6", cy: "6", r: "5" } });
	const lit = svg.createSvg("path", { cls: "ac-moon-lit", attr: { d: litPath(phase, 6, 6, 5) } });
	if (moon.color) lit.style.setProperty("fill", moon.color);
}

/** The lit part of a moon of radius r at (cx, cy), at a phase from 0 (new) to 1. */
export function litPath(phase: number, cx: number, cy: number, r: number): string {
	const top = `${cx} ${cy - r}`;
	const bottom = `${cx} ${cy + r}`;
	const rx = Math.abs(Math.cos(2 * Math.PI * phase)) * r;
	if (phase < 0.5) {
		// Waxing: the right half lit, the terminator bulging right while a crescent.
		const sweep = phase < 0.25 ? 0 : 1;
		return `M ${top} A ${r} ${r} 0 0 1 ${bottom} A ${rx} ${r} 0 0 ${sweep} ${top} Z`;
	}
	// Waning: the left half lit, the terminator bulging left while a crescent.
	const sweep = phase > 0.75 ? 1 : 0;
	return `M ${top} A ${r} ${r} 0 0 0 ${bottom} A ${rx} ${r} 0 0 ${sweep} ${top} Z`;
}
