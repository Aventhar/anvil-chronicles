/**
 * Counting days in a calendar. Every date is a day number: day 0 is the first day of
 * year 1, earlier days are negative. Years, months and eras are only for reading and
 * writing dates; everything else is arithmetic on day numbers. Plain code.
 */

import type { Calendar, Era, LeapRule, Moon } from "./model";

/** A remainder that is never negative: mod(-1, 4) is 3. */
export const mod = (a: number, b: number): number => ((a % b) + b) % b;

/** How many years y in [1, year) have (y - offset) a multiple of k; negative before year 1. */
function multiplesBefore(year: number, k: number, offset: number): number {
	return Math.floor((year - 1 - offset) / k) - Math.floor(-offset / k);
}

/** Whether a leap rule adds its days in a year. */
export function isLeap(rule: LeapRule, year: number): boolean {
	const y = year - rule.offset;
	if (mod(y, rule.every) !== 0) return false;
	if (rule.skip && mod(y, rule.skip) === 0) return Boolean(rule.keep && mod(y, rule.keep) === 0);
	return true;
}

/** How many years before `year` (from year 1) a rule adds its days in; negative before year 1. */
function leapYearsBefore(rule: LeapRule, year: number): number {
	let count = multiplesBefore(year, rule.every, rule.offset);
	if (rule.skip) count -= multiplesBefore(year, rule.skip, rule.offset);
	if (rule.skip && rule.keep) count += multiplesBefore(year, rule.keep, rule.offset);
	return count;
}

const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);

/** Days in a year, leap days left out. */
export const commonYearDays = (calendar: Calendar): number => sum(calendar.months.map((m) => m.days));

/** The day number of a year's first day. */
export function yearStart(calendar: Calendar, year: number): number {
	const leapDays = sum(calendar.leap.map((rule) => rule.days * leapYearsBefore(rule, year)));
	return (year - 1) * commonYearDays(calendar) + leapDays;
}

export const yearLength = (calendar: Calendar, year: number): number => yearStart(calendar, year + 1) - yearStart(calendar, year);

/** Days in a month (by index) of a year, its leap days included. */
export function monthLength(calendar: Calendar, year: number, month: number): number {
	const leapDays = sum(calendar.leap.filter((r) => r.month === month && isLeap(r, year)).map((r) => r.days));
	return calendar.months[month].days + leapDays;
}

/** A day of a calendar: its year (internal), month index and day of the month from 1. */
export interface CalendarDate {
	year: number;
	month: number;
	day: number;
}

/** The day number of a date. Doesn't check the date exists: see dateExists. */
export function toDay(calendar: Calendar, date: CalendarDate): number {
	let day = yearStart(calendar, date.year);
	for (let m = 0; m < date.month; m++) day += monthLength(calendar, date.year, m);
	return day + date.day - 1;
}

export function dateExists(calendar: Calendar, date: CalendarDate): boolean {
	return (
		Number.isInteger(date.year) &&
		Number.isInteger(date.month) &&
		date.month >= 0 &&
		date.month < calendar.months.length &&
		Number.isInteger(date.day) &&
		date.day >= 1 &&
		date.day <= monthLength(calendar, date.year, date.month)
	);
}

/** The average length of a year, leap days spread out. */
function averageYear(calendar: Calendar): number {
	const leap = sum(calendar.leap.map((r) => r.days * (1 / r.every - (r.skip ? 1 / r.skip : 0) + (r.skip && r.keep ? 1 / r.keep : 0))));
	return commonYearDays(calendar) + leap;
}

/** The year a day number falls in. */
export function yearOf(calendar: Calendar, day: number): number {
	let year = Math.floor(day / averageYear(calendar)) + 1;
	while (yearStart(calendar, year) > day) year--;
	while (yearStart(calendar, year + 1) <= day) year++;
	return year;
}

/** The date of a day number. */
export function fromDay(calendar: Calendar, day: number): CalendarDate {
	const year = yearOf(calendar, day);
	let rest = day - yearStart(calendar, year);
	for (let month = 0; month < calendar.months.length; month++) {
		const length = monthLength(calendar, year, month);
		if (rest < length) return { year, month, day: rest + 1 };
		rest -= length;
	}
	// Unreachable: the year's months hold every one of its days.
	return { year, month: calendar.months.length - 1, day: monthLength(calendar, year, calendar.months.length - 1) };
}

/** Festival days, which belong to no week, in the years before `year` (from year 1). */
function festivalDaysBefore(calendar: Calendar, year: number): number {
	const common = sum(calendar.months.filter((m) => m.festival).map((m) => m.days));
	const leapDays = sum(
		calendar.leap.filter((r) => calendar.months[r.month]?.festival).map((r) => r.days * leapYearsBefore(r, year))
	);
	return (year - 1) * common + leapDays;
}

/**
 * The weekday (index) of a day number, or null for a festival day, which belongs to no
 * week, or a calendar without weeks.
 */
export function weekdayOf(calendar: Calendar, day: number): number | null {
	const count = weekCount(calendar, day);
	return count === null ? null : mod(count, calendar.weekdays.length);
}

/**
 * Which week a day is in, counted from the week of year 1's first day: weeks run on
 * across festival days, which belong to none. Null for a festival day, or a calendar
 * without weeks.
 */
export function weekOf(calendar: Calendar, day: number): number | null {
	const count = weekCount(calendar, day);
	return count === null ? null : Math.floor(count / calendar.weekdays.length);
}

/** Week days counted from the start of year 1's first week; null outside any week. */
function weekCount(calendar: Calendar, day: number): number | null {
	if (!calendar.weekdays.length) return null;
	const date = fromDay(calendar, day);
	if (calendar.months[date.month].festival) return null;
	let festivals = festivalDaysBefore(calendar, date.year);
	for (let m = 0; m < date.month; m++) {
		if (calendar.months[m].festival) festivals += monthLength(calendar, date.year, m);
	}
	return calendar.firstWeekday + day - festivals;
}

/** An era and the year in it. */
export interface EraYear {
	era: Era | null;
	year: number;
}

/** The era an internal year is in, and its number there. */
export function eraYearOf(calendar: Calendar, year: number): EraYear {
	const forward = calendar.eras.filter((e) => !e.before);
	const before = calendar.eras.find((e) => e.before) ?? null;
	if (!forward.length) return { era: null, year };
	let era = forward[0];
	for (const e of forward) if (e.start <= year) era = e;
	if (year < forward[0].start && before) return { era: before, year: forward[0].start - year };
	return { era, year: year - era.start + 1 };
}

/** The internal year of a year in an era; without one, in the first forward era. */
export function internalYear(calendar: Calendar, year: number, era: Era | null): number {
	const forward = calendar.eras.filter((e) => !e.before);
	if (!forward.length) return year;
	if (era?.before) return forward[0].start - year;
	return (era ?? forward[0]).start + year - 1;
}

/** How far through its cycle a moon is on a day: 0 new, 0.5 full. */
export function moonPhase(moon: Moon, day: number): number {
	return mod(day - moon.shift, moon.cycle) / moon.cycle;
}

export const PHASE_NAMES = [
	"New moon",
	"Waxing crescent",
	"First quarter",
	"Waxing gibbous",
	"Full moon",
	"Waning gibbous",
	"Last quarter",
	"Waning crescent",
] as const;

/** The nearest of the eight named phases, by index into PHASE_NAMES. */
export const phaseIndex = (phase: number): number => Math.floor(phase * 8 + 0.5) % 8;
