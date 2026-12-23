/**
 * A block's calendar views: a day, a week, a month and a year, each with its events.
 * The month and week draw the days of events of whole days, and list events known only
 * to the month or year above them.
 */

import type { Calendar } from "../calendar/model";
import { formatDate, formatRange, todayIn } from "../calendar/dates";
import { PHASE_NAMES, fromDay, monthLength, moonPhase, phaseIndex, toDay, weekdayOf, yearStart } from "../calendar/reckon";
import { ChronicleEvent, eventsBetween, ownWhen } from "../events/events";
import { MonthPage, columnsOf, festivalDays, monthWeeks, pageOf, pagesOf, stepPage } from "./layout";
import { DrawContext, drawHeader, eventLink, isDayEvent, moonIcon, moonsWithDetail, paintEvent, repeatWords, titleWithOwnDate, whenText } from "./parts";

/** What a dragged event carries in the block editor: its note's path and the day it was dragged from. */
/** How far a pointer goes before a press on an event becomes a drag. */
const DRAG_SLOP = 4;

/** The days a page shows, its festivals included. End exclusive. */
export function pageSpan(calendar: Calendar, page: MonthPage): { start: number; end: number } {
	const months = [...page.before, page.month, ...page.after];
	const start = toDay(calendar, { year: page.year, month: Math.min(...months), day: 1 });
	const last = Math.max(...months);
	const next = last + 1 < calendar.months.length ? toDay(calendar, { year: page.year, month: last + 1, day: 1 }) : yearStart(calendar, page.year + 1);
	return { start, end: next };
}

// ------------------------------------------------------------------------ day

/** One day: its weekday and moons, and every event it's in. */
export function renderDay(ctx: DrawContext, root: HTMLElement, events: ChronicleEvent[], day: number): void {
	const { calendar } = ctx;
	const date = fromDay(calendar, day);
	const weekday = weekdayOf(calendar, day);
	const words = formatDate(calendar, { day, precision: "day" });
	drawHeader(
		ctx,
		root,
		weekday === null ? words : `${calendar.weekdays[weekday].name}, ${words}`,
		{ label: "Show the whole month", run: () => ctx.go("month", toDay(calendar, { year: date.year, month: date.month, day: 1 })) },
		(by) => ctx.step(day + by),
		"day"
	);
	const today = todayIn(calendar)?.day ?? null;
	if (day === today) root.addClass("is-today");
	if (ctx.marked(day)) root.addClass("is-marked");
	if (calendar.moons.length) {
		const moons = root.createDiv({ cls: "ac-day-moons" });
		for (const moon of calendar.moons) {
			const phase = moonPhase(moon, day);
			const item = moons.createDiv({ cls: "ac-day-moon" });
			moonIcon(item, moon, phase);
			item.createSpan({ text: `${moon.name}: ${PHASE_NAMES[phaseIndex(phase)].toLowerCase()}` });
		}
	}
	// In the block editor, a double-click adds an event on the day.
	const edit = ctx.edit;
	if (edit) root.addEventListener("dblclick", (evt) => {
		if ((evt.target as HTMLElement).closest(".ac-link, button")) return;
		edit.create(day);
	});
	const here = events.filter((e) => e.from <= day && e.to > day);
	if (!here.length) {
		root.createDiv({ cls: "ac-day-none", text: edit ? "Nothing on this day. Double-click to add an event." : "Nothing on this day." });
		return;
	}
	const list = root.createEl("ul", { cls: "ac-day-list" });
	for (const event of here) {
		const item = list.createEl("li", { cls: isDayEvent(event) ? "" : "is-broad" });
		paintEvent(item, event);
		eventLink(ctx, item, event);
		item.createSpan({ cls: "ac-when", text: event.repeat ? repeatWords(event) : whenText(calendar, event) });
		if (event.source) item.createSpan({ cls: "ac-own-date", text: ownWhen(event) });
	}
}

// ----------------------------------------------------------------------- week

/** A week: its days side by side, each with every event it's in; festival days in it too. */
export function renderWeek(ctx: DrawContext, root: HTMLElement, events: ChronicleEvent[], span: { start: number; end: number }): void {
	const { calendar } = ctx;
	const { start, end } = span;
	drawHeader(
		ctx,
		root,
		formatRange(calendar, { day: start, precision: "day" }, { day: end - 1, precision: "day" }),
		{ label: "Show the whole month", run: () => ctx.go("month", start) },
		(by) => ctx.step(by < 0 ? start - 1 : end),
		"week"
	);
	const daily = events.filter(isDayEvent);
	const today = todayIn(calendar)?.day ?? null;
	broadStrip(ctx, root, events.filter((e) => !isDayEvent(e)));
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
		dayCell(ctx, cell, day, daily, today, name, Infinity);
		// Its weekday's name, shown where the days stack, as on a phone, and the heads above them are hidden.
		const weekday = weekdayOf(calendar, day);
		const top = cell.querySelector<HTMLElement>(".ac-day-top");
		if (weekday !== null && top) top.prepend(top.createSpan({ cls: "ac-week-dayname", text: calendar.weekdays[weekday].name }));
	}
}

// ---------------------------------------------------------------------- month

export function renderMonth(ctx: DrawContext, root: HTMLElement, events: ChronicleEvent[], focus: number): void {
	const { calendar } = ctx;
	const page = pageOf(calendar, fromDay(calendar, focus));
	const first = toDay(calendar, { year: page.year, month: page.month, day: 1 });
	drawHeader(
		ctx,
		root,
		formatDate(calendar, { day: first, precision: "month" }),
		{ label: "Show the whole year", run: () => ctx.go("year", first) },
		(by) => {
			const next = stepPage(calendar, page, by);
			ctx.step(toDay(calendar, { year: next.year, month: next.month, day: 1 }));
		},
		"month"
	);
	const { start, end } = pageSpan(calendar, page);
	const shown = eventsBetween(events, start, end);
	const daily = shown.filter(isDayEvent);
	const today = todayIn(calendar)?.day ?? null;
	broadStrip(ctx, root, shown.filter((e) => !isDayEvent(e)));

	for (const index of page.before) renderFestival(ctx, root, page.year, index, daily, today);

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
			dayCell(ctx, cell, day, daily, today);
		}
	}

	for (const index of page.after) renderFestival(ctx, root, page.year, index, daily, today);
}

/** Events known to the month or year, not the day: listed above the days, with their dates. */
function broadStrip(ctx: DrawContext, root: HTMLElement, broad: ChronicleEvent[]): void {
	if (!broad.length) return;
	const strip = root.createDiv({ cls: "ac-broad" });
	for (const event of broad) {
		const chip = strip.createDiv({ cls: "ac-broad-event" });
		paintEvent(chip, event);
		eventLink(ctx, chip, event);
		chip.createSpan({ cls: "ac-broad-when", text: whenText(ctx.calendar, event) });
	}
}

/** A festival month's days, as a strip of their own, outside the week. */
function renderFestival(ctx: DrawContext, root: HTMLElement, year: number, month: number, events: ChronicleEvent[], today: number | null): void {
	const { calendar } = ctx;
	const days = festivalDays(calendar, year, month);
	const strip = root.createDiv({ cls: "ac-festival" });
	days.forEach((day, i) => {
		const cell = strip.createDiv({ cls: "ac-day ac-festival-day" });
		const name = calendar.months[month].name + (days.length > 1 ? ` ${i + 1}` : "");
		dayCell(ctx, cell, day, events, today, name);
	});
}

function dayCell(ctx: DrawContext, cell: HTMLElement, day: number, events: ChronicleEvent[], today: number | null, name?: string, most = ctx.eventsPerDay): void {
	const { calendar } = ctx;
	if (ctx.edit) editableDay(ctx, cell, day);
	if (day === today) cell.addClass("is-today");
	if (ctx.marked(day)) cell.addClass("is-marked");
	const top = cell.createDiv({ cls: "ac-day-top" });
	const number = top.createEl("button", { cls: "ac-day-number", text: name ?? String(fromDay(calendar, day).day), attr: { "aria-label": "Show this day" } });
	number.addEventListener("click", () => ctx.go("day", day));
	if (calendar.moons.length) {
		const moons = top.createSpan({ cls: "ac-moons" });
		moonsWithDetail(ctx, moons, calendar.moons, (moon) => moonPhase(moon, day));
	}
	const here = events.filter((e) => e.from <= day && e.to > day);
	if (!here.length) return;
	cell.addClass("has-events");
	cell.setAttr("title", here.map(titleWithOwnDate).join("\n"));
	const list = cell.createEl("ul", { cls: "ac-day-events" });
	for (const event of here.slice(0, most)) {
		const item = list.createEl("li", { cls: event.end ? "is-span" : "" });
		paintEvent(item, event);
		eventLink(ctx, item, event);
		if (ctx.edit?.canDrag(event)) dragToDay(ctx, item, event, day);
	}
	if (here.length > most) {
		const more = here.slice(most);
		const button = list.createEl("li").createEl("button", {
			cls: "ac-more",
			text: `+ ${more.length} more`,
			attr: { "aria-label": `Show this day: ${more.length} more events`, title: more.map((e) => e.title).join("\n") },
		});
		button.addEventListener("click", () => ctx.go("day", day));
	}
}

/** In the block editor, a day takes events dragged onto it, and adds one when it's double-clicked. */
function editableDay(ctx: DrawContext, cell: HTMLElement, day: number): void {
	const edit = ctx.edit;
	if (!edit) return;
	cell.dataset.day = String(day);
	cell.addEventListener("dblclick", (evt) => {
		if ((evt.target as HTMLElement).closest(".ac-link, button")) return;
		edit.create(day);
	});
}

/**
 * In the block editor, an event dragged to another day moves by as many days. Pointer
 * events, so a mouse, a pen and a finger all drag it; a copy follows the pointer above
 * the days, which clip what's in them, and the day under it is picked out.
 */
function dragToDay(ctx: DrawContext, item: HTMLElement, event: ChronicleEvent, day: number): void {
	const edit = ctx.edit;
	if (!edit) return;
	item.addClass("is-draggable");
	item.addEventListener("pointerdown", (down) => {
		if (down.button !== 0 || !down.isPrimary) return;
		const doc = item.doc;
		const root = item.closest<HTMLElement>(".anvil-chronicles");
		if (!root) return;
		let ghost: HTMLElement | null = null;
		let over: HTMLElement | null = null;
		const grab = item.getBoundingClientRect();
		const at = { x: down.clientX - grab.left, y: down.clientY - grab.top };
		const dayAt = (e: PointerEvent): HTMLElement | null => {
			const under = doc.elementFromPoint(e.clientX, e.clientY);
			const cell = under?.closest<HTMLElement>(".ac-day[data-day]") ?? null;
			return cell && root.contains(cell) ? cell : null;
		};
		const move = (e: PointerEvent): void => {
			if (e.pointerId !== down.pointerId) return;
			if (!ghost) {
				if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < DRAG_SLOP) return;
				ghost = root.createDiv({ cls: "ac-drag-ghost" });
				ghost.createEl("ul", { cls: "ac-day-events" }).appendChild(item.cloneNode(true));
				ghost.setCssProps({ "--ac-drag-width": `${grab.width}px` });
				item.addClass("is-dragged");
			}
			e.preventDefault();
			const box = root.getBoundingClientRect();
			ghost.setCssProps({ "--ac-drag-x": `${e.clientX - box.left - at.x}px`, "--ac-drag-y": `${e.clientY - box.top - at.y}px` });
			const cell = dayAt(e);
			if (cell !== over) {
				over?.removeClass("is-drop");
				cell?.addClass("is-drop");
				over = cell;
			}
		};
		const stop = (e: PointerEvent): void => {
			if (e.pointerId !== down.pointerId) return;
			doc.removeEventListener("pointermove", move);
			doc.removeEventListener("pointerup", stop);
			doc.removeEventListener("pointercancel", stop);
			if (!ghost) return;
			ghost.remove();
			item.removeClass("is-dragged");
			over?.removeClass("is-drop");
			// The click that ends a drag doesn't also pick out or open what it lands on.
			const swallow = (click: MouseEvent): void => {
				click.stopPropagation();
				click.preventDefault();
			};
			doc.addEventListener("click", swallow, { capture: true, once: true });
			window.setTimeout(() => doc.removeEventListener("click", swallow, { capture: true }), 0);
			const to = over && e.type === "pointerup" ? Number(over.dataset.day) : day;
			if (to !== day) edit.move(event.path, to - day);
		};
		doc.addEventListener("pointermove", move);
		doc.addEventListener("pointerup", stop);
		doc.addEventListener("pointercancel", stop);
	});
}

// ----------------------------------------------------------------------- year

export function renderYear(ctx: DrawContext, root: HTMLElement, events: ChronicleEvent[], focus: number): void {
	const { calendar } = ctx;
	const year = fromDay(calendar, focus).year;
	drawHeader(ctx, root, formatDate(calendar, { day: yearStart(calendar, year), precision: "year" }), null, (by) => ctx.step(yearStart(calendar, year + by)), "year");
	const today = todayIn(calendar)?.day ?? null;
	const grid = root.createDiv({ cls: "ac-year-grid" });
	for (const page of pagesOf(calendar, year)) {
		const first = toDay(calendar, { year, month: page.month, day: 1 });
		const mini = grid.createDiv({ cls: "ac-mini" });
		const title = mini.createEl("button", { cls: "ac-mini-title", text: calendar.months[page.month].name });
		title.addEventListener("click", () => ctx.go("month", first));
		const cells = mini.createDiv({ cls: "ac-mini-grid" });
		cells.style.setProperty("--ac-columns", String(columnsOf(calendar)));
		for (const weekday of calendar.weekdays) cells.createDiv({ cls: "ac-mini-weekday", text: (weekday.short ?? weekday.name).slice(0, 2) });
		for (const week of monthWeeks(calendar, year, page.month)) {
			for (const day of week) {
				const cell = cells.createDiv({ cls: "ac-mini-day" });
				if (day === null) continue;
				cell.setText(String(fromDay(calendar, day).day));
				markMiniDay(ctx, cell, day, events, today);
			}
		}
		const festivals = [...page.before, ...page.after];
		if (festivals.length) {
			const line = mini.createDiv({ cls: "ac-mini-festivals" });
			for (const index of festivals) {
				for (const day of festivalDays(calendar, year, index)) {
					const chip = line.createSpan({ cls: "ac-mini-day ac-mini-festival", text: calendar.months[index].name });
					markMiniDay(ctx, chip, day, events, today);
				}
			}
		}
	}
}

/** A year's day: today, the note's own days and days with events picked out; a button that opens it. */
function markMiniDay(ctx: DrawContext, cell: HTMLElement, day: number, events: ChronicleEvent[], today: number | null): void {
	if (day === today) cell.addClass("is-today");
	if (ctx.marked(day)) cell.addClass("is-marked");
	const open = (): void => ctx.go("day", day);
	// A button to the keyboard too: Tab reaches it, Enter or Space opens the day.
	cell.setAttrs({ role: "button", tabindex: "0", "aria-label": `Show ${formatDate(ctx.calendar, { day, precision: "day" })}` });
	cell.addEventListener("click", open);
	cell.addEventListener("keydown", (evt) => {
		if (evt.key !== "Enter" && evt.key !== " ") return;
		evt.preventDefault();
		open();
	});
	const here = events.filter((e) => isDayEvent(e) && e.from <= day && e.to > day);
	if (!here.length) return;
	cell.addClass("has-events");
	cell.setAttr("title", here.map(titleWithOwnDate).join("\n"));
}
