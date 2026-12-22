/**
 * The scaled timeline's arithmetic: which marks its axis gets at a zoom, from
 * thousands of years down to days, and which row each event goes in so none
 * overlaps. Plain code, no Obsidian.
 */

import type { Calendar } from "../calendar/model";
import { formatDate } from "../calendar/dates";
import { commonYearDays, fromDay, monthLength, toDay, yearOf, yearStart } from "../calendar/reckon";

/** A mark on the axis: where, what it says, and whether it begins something larger. */
export interface Tick {
	day: number;
	label: string;
	major: boolean;
}

export type TickUnit = "day" | "month" | "year";

const DAY_STEPS = [1, 2, 5, 10];
const MONTH_STEPS = [1, 2, 3, 6];
const YEAR_STEPS = [1, 2, 5];

/** The step the axis counts in, for a span of days and at most `most` marks. */
export function tickStep(calendar: Calendar, span: number, most: number): { unit: TickUnit; step: number } {
	const year = Math.max(1, commonYearDays(calendar));
	const ordinary = calendar.months.filter((m) => !m.festival).length || 1;
	const month = year / ordinary;
	const limit = Math.max(1, most);
	for (const step of DAY_STEPS) if (span / step <= limit) return { unit: "day", step };
	for (const step of MONTH_STEPS) if (span / (step * month) <= limit) return { unit: "month", step };
	for (let scale = 1; ; scale *= 10) {
		for (const base of YEAR_STEPS) {
			const step = base * scale;
			if (span / (step * year) <= limit || step >= 1e9) return { unit: "year", step };
		}
	}
}

/** The marks for the days from `start` to `end`, at most about `most` of them. */
export function ticksFor(calendar: Calendar, start: number, end: number, most: number): Tick[] {
	const { unit, step } = tickStep(calendar, end - start, most);
	if (unit === "year") return yearTicks(calendar, start, end, step);
	if (unit === "month") return monthTicks(calendar, start, end, step);
	return dayTicks(calendar, start, end, step);
}

/**
 * Years whose number, as shown in its era, is a multiple of the step: 1900, 2000;
 * 500 BCE, 400 BCE. Each era counts from its own start, so each is stepped apart.
 */
function yearTicks(calendar: Calendar, start: number, end: number, step: number): Tick[] {
	const first = yearOf(calendar, Math.floor(start));
	const last = yearOf(calendar, Math.ceil(end));
	const forward = calendar.eras.filter((e) => !e.before).sort((a, b) => a.start - b.start);
	// Stretches of internal years each counted one way, and the internal year shown as 0.
	const stretches: Array<{ from: number; to: number; zero: number; down: boolean }> = [];
	if (!forward.length) stretches.push({ from: first, to: last, zero: 0, down: false });
	else {
		const before = calendar.eras.some((e) => e.before);
		// Before the first era: counted down from it, when an era is named for that.
		stretches.push({ from: first, to: Math.min(last, forward[0].start - 1), zero: before ? forward[0].start : forward[0].start - 1, down: before });
		forward.forEach((era, i) => {
			const next = forward[i + 1]?.start ?? Infinity;
			stretches.push({ from: Math.max(first, era.start), to: Math.min(last, next - 1), zero: era.start - 1, down: false });
		});
	}
	const ticks: Tick[] = [];
	for (const s of stretches) {
		if (s.from > s.to) continue;
		// Shown year: s.down ? zero - y : y - zero. A multiple of step: y ≡ zero (mod step).
		let y = s.zero + Math.ceil((s.from - s.zero) / step) * step;
		for (; y <= s.to; y += step) {
			const day = yearStart(calendar, y);
			if (day < start || day > end) continue;
			ticks.push({ day, label: formatDate(calendar, { day, precision: "year" }), major: (y - s.zero) % (step * 10) === 0 });
		}
	}
	return ticks.sort((a, b) => a.day - b.day);
}

/** Every step-th ordinary month, counted from each year's first; a year's first named with it. */
function monthTicks(calendar: Calendar, start: number, end: number, step: number): Tick[] {
	const ticks: Tick[] = [];
	for (let year = yearOf(calendar, Math.floor(start)); year <= yearOf(calendar, Math.ceil(end)); year++) {
		let ordinal = 0;
		calendar.months.forEach((month, index) => {
			if (month.festival) return;
			const here = ordinal++;
			if (here % step) return;
			const day = toDay(calendar, { year, month: index, day: 1 });
			if (day < start || day > end) return;
			const major = here === 0;
			ticks.push({
				day,
				label: major ? formatDate(calendar, { day, precision: "month" }) : (month.short ?? month.name),
				major,
			});
		});
	}
	return ticks;
}

/** Every step-th day of each month, from its first; a month's first named with it. */
function dayTicks(calendar: Calendar, start: number, end: number, step: number): Tick[] {
	const ticks: Tick[] = [];
	for (let day = Math.ceil(start); day <= end; day++) {
		const date = fromDay(calendar, day);
		const month = calendar.months[date.month];
		if (month.festival) {
			if (date.day === 1) ticks.push({ day, label: month.name, major: true });
			continue;
		}
		if ((date.day - 1) % step) continue;
		// Near a month's end, a mark too close to the next month's first is left out.
		if (date.day > 1 && monthLength(calendar, date.year, date.month) - date.day + 1 < step / 2) continue;
		const major = date.day === 1;
		ticks.push({ day, label: major ? `${date.day} ${month.short ?? month.name}` : String(date.day), major });
	}
	return ticks;
}

/** An event laid out: its row, and where it reaches, in pixels. */
export interface Placed<T> {
	item: T;
	row: number;
	left: number;
	right: number;
}

/**
 * Puts each item in the first row where it doesn't touch the one before it. Items
 * come with where they begin and how far they reach, label included, in pixels; they
 * are taken in order of beginning.
 */
export function packRows<T>(items: Array<{ item: T; left: number; right: number }>, gap = 8): { placed: Array<Placed<T>>; rows: number } {
	const ends: number[] = [];
	const placed: Array<Placed<T>> = [];
	for (const entry of [...items].sort((a, b) => a.left - b.left)) {
		let row = ends.findIndex((reach) => reach + gap <= entry.left);
		if (row < 0) {
			row = ends.length;
			ends.push(entry.right);
		} else ends[row] = entry.right;
		placed.push({ ...entry, row });
	}
	return { placed, rows: ends.length };
}

/** Where the date strip sits across a scaled timeline: before its events, among them, or after. */
export type AxisPlace = "start" | "middle" | "end";

/** A scaled timeline laid out across its length: its rows (or columns), strip and lines. */
export interface CrossLayout {
	/** Each row's (or column's) offset from the timeline's top (or left), and whether it's before the strip. */
	lanes: Array<{ offset: number; before: boolean }>;
	/** Where the strip of dates begins. */
	strip: number;
	/** Where each line along the strip begins: one, or one each side of it in the middle. */
	lines: number[];
	/** How far across it all reaches. */
	total: number;
}

/**
 * Lays a scaled timeline out across: the strip of dates with its line, and the rows of
 * events (columns, when time runs down), each `sizes[i]` across. At the start, every
 * row comes after the strip; at the end, before it; in the middle, they take turns,
 * the first after, each side stacking away from the strip. `gap` is the room between
 * the strip's line and the nearest row, and after the last row; `stripGap`, between
 * the line and the strip.
 */
export function crossLayout(sizes: number[], place: AxisPlace, strip: number, line: number, gap: number, stripGap = 0): CrossLayout {
	const before = sizes.map((_, i) => place === "end" || (place === "middle" && i % 2 === 1));
	const sum = (pick: boolean): number => sizes.reduce((total, size, i) => (before[i] === pick ? total + size : total), 0);
	const beforeTotal = sum(true);
	const afterTotal = sum(false);
	let at = 0;
	// Room at the outer edge, and between the rows and the strip's line, on each side with rows.
	if (beforeTotal > 0) at += gap;
	const beforeEnd = at + beforeTotal;
	at = beforeEnd + (beforeTotal > 0 ? gap : 0);
	const lines: number[] = [];
	if (place !== "start") {
		lines.push(at);
		at += line + stripGap;
	}
	const stripAt = at;
	at += strip;
	if (place !== "end") {
		at += stripGap;
		lines.push(at);
		at += line;
	}
	if (afterTotal > 0) at += gap;
	let after = at;
	const total = at + afterTotal + (afterTotal > 0 ? gap : 0);
	// Each side stacks away from the strip.
	let toward = beforeEnd;
	const lanes = sizes.map((size, i) => {
		if (before[i]) {
			toward -= size;
			return { offset: toward, before: true };
		}
		const offset = after;
		after += size;
		return { offset, before: false };
	});
	return { lanes, strip: stripAt, lines, total };
}
