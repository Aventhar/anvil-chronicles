/**
 * Laying out a calendar's months and weeks, for the week, month and year views. Plain code.
 *
 * A month view shows an ordinary month. Festival months, which belong to no week,
 * are shown with the ordinary month before them, or, at the start of a year, with
 * the first one.
 */

import type { Calendar } from "../calendar/model";
import { CalendarDate, commonYearDays, monthLength, toDay, weekOf, weekdayOf } from "../calendar/reckon";

/** An ordinary month, and the festival months shown with it. */
export interface MonthPage {
	year: number;
	month: number;
	before: number[];
	after: number[];
}

/** Every page of a year, in order. */
export function pagesOf(calendar: Calendar, year: number): MonthPage[] {
	const pages: MonthPage[] = [];
	let leading: number[] = [];
	calendar.months.forEach((month, index) => {
		if (month.festival) {
			if (pages.length) pages[pages.length - 1].after.push(index);
			else leading.push(index);
			return;
		}
		pages.push({ year, month: index, before: leading, after: [] });
		leading = [];
	});
	return pages;
}

/** The page a date is shown on. */
export function pageOf(calendar: Calendar, date: CalendarDate): MonthPage {
	const pages = pagesOf(calendar, date.year);
	return pages.find((p) => p.month === date.month || p.before.includes(date.month) || p.after.includes(date.month)) ?? pages[0];
}

/** The page before or after, across years. */
export function stepPage(calendar: Calendar, page: MonthPage, step: number): MonthPage {
	let year = page.year;
	let pages = pagesOf(calendar, year);
	let index = pages.findIndex((p) => p.month === page.month) + step;
	while (index < 0) {
		year--;
		pages = pagesOf(calendar, year);
		index += pages.length;
	}
	while (index >= pages.length) {
		index -= pages.length;
		year++;
		pages = pagesOf(calendar, year);
	}
	return pages[index];
}

/** Columns in a month's grid: a week's days, or 7 in a calendar without weeks. */
export const columnsOf = (calendar: Calendar): number => calendar.weekdays.length || 7;

/**
 * An ordinary month as weeks of day numbers, null where a week starts before the
 * month or runs past it.
 */
export function monthWeeks(calendar: Calendar, year: number, month: number): Array<Array<number | null>> {
	const columns = columnsOf(calendar);
	const first = toDay(calendar, { year, month, day: 1 });
	const length = monthLength(calendar, year, month);
	const lead = calendar.weekdays.length ? (weekdayOf(calendar, first) ?? 0) : 0;
	const cells: Array<number | null> = [...Array<null>(lead).fill(null)];
	for (let d = 0; d < length; d++) cells.push(first + d);
	while (cells.length % columns) cells.push(null);
	const weeks: Array<Array<number | null>> = [];
	for (let i = 0; i < cells.length; i += columns) weeks.push(cells.slice(i, i + columns));
	return weeks;
}

/** The days of a festival month in a year. */
export function festivalDays(calendar: Calendar, year: number, month: number): number[] {
	const first = toDay(calendar, { year, month, day: 1 });
	return Array.from({ length: monthLength(calendar, year, month) }, (_, i) => first + i);
}

/** A length of time in words, roughly: "12 days", "3 months", "40 years". */
export function lengthInWords(calendar: Calendar, days: number): string {
	const ordinary = calendar.months.filter((m) => !m.festival);
	const year = commonYearDays(calendar);
	const month = year / Math.max(1, ordinary.length);
	const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? "" : "s"}`;
	if (days < month * 2) return plural(days, "day");
	if (days < year * 2) return plural(Math.round(days / month), "month");
	return plural(Math.round(days / year), "year");
}

/** The most days a search for a week's edge looks past: a festival longer than this ends it. */
const WEEK_SEARCH = 400;

/**
 * The days of the week a day is in, end exclusive. Festival days belong to no week:
 * those between two weeks go with the week before them, and those in the middle of a
 * week stay in it. A calendar without weeks has weeks of seven days from year 1.
 */
export function weekSpan(calendar: Calendar, day: number): { start: number; end: number } {
	if (!calendar.weekdays.length) {
		const start = day - (((day % 7) + 7) % 7);
		return { start, end: start + 7 };
	}
	// A festival day goes with the week before it.
	let at = day;
	for (let i = 0; weekOf(calendar, at) === null && i < WEEK_SEARCH; i++) at--;
	const week = weekOf(calendar, at);
	if (week === null) return { start: day, end: day + 1 };
	let start = at;
	for (let i = 0; i < WEEK_SEARCH; i++) {
		let before = start - 1;
		while (weekOf(calendar, before) === null && start - before < WEEK_SEARCH) before--;
		if (weekOf(calendar, before) !== week) break;
		start = before;
	}
	let end = at + 1;
	for (let i = 0; i < WEEK_SEARCH; i++) {
		let next = end;
		while (weekOf(calendar, next) === null && next - end < WEEK_SEARCH) next++;
		if (weekOf(calendar, next) === week) end = next + 1;
		else {
			// Festival days after the week's last day go with it.
			end = next;
			break;
		}
	}
	return { start, end };
}
