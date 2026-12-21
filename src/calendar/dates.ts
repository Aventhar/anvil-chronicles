/**
 * Reading and writing dates in a calendar's own words: "15 Thawmoot 1042 AF",
 * "Thawmoot 1042", "1042-3-15". Plain code. See DESIGN.md, "Dates in notes".
 */

import type { Calendar, Era } from "./model";
import { dateExists, eraYearOf, fromDay, internalYear, monthLength, toDay, weekdayOf, yearStart } from "./reckon";

/** How much of a date is known. */
export type Precision = "year" | "month" | "day";

/** A date as a note gives it: its first day, how precise it is, and a time if given. */
export interface Moment {
	day: number;
	precision: Precision;
	/** Minutes after midnight, in the calendar's own hours. Only with a day. */
	minutes?: number;
}

/** The days a moment covers: a day, a whole month or a whole year. End is exclusive. */
export function spanOf(calendar: Calendar, moment: Moment): { start: number; end: number } {
	if (moment.precision === "day") return { start: moment.day, end: moment.day + 1 };
	const date = fromDay(calendar, moment.day);
	if (moment.precision === "month") return { start: moment.day, end: moment.day + monthLength(calendar, date.year, date.month) };
	return { start: moment.day, end: yearStart(calendar, date.year + 1) };
}

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Finds the longest of `names` in `text` as whole words; returns its index and the text without it. */
export function takeName(text: string, names: Array<[string, number]>): { index: number; rest: string } | null {
	const sorted = names.filter(([n]) => n).sort((a, b) => b[0].length - a[0].length);
	for (const [name, index] of sorted) {
		const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])${escape(name.toLowerCase())}(?=$|[^\\p{L}\\p{N}])`, "u");
		const match = pattern.exec(text);
		if (match) return { index, rest: text.slice(0, match.index) + match[1] + " " + text.slice(match.index + match[0].length) };
	}
	return null;
}

/**
 * A date from text, or null when it isn't one in this calendar. Lenient about order,
 * commas, ordinals ("15th") and "the … of", and about capitals. A year with no era is
 * in the calendar's first forward era.
 */
export function parseDate(calendar: Calendar, input: string): Moment | null {
	let text = input.trim().toLowerCase();
	if (!text) return null;

	// A time at the end: 14:30.
	// Obsidian's own date and time: 2024-05-01T14:30.
	text = text.replace(/^(-?\d+-\d+-\d+)t(?=\d)/, "$1 ");

	let minutes: number | undefined;
	const time = /\s(\d{1,3}):(\d{1,3})(?::\d{1,3}(?:\.\d+)?)?(?:z|[+-]\d{2}:?\d{2})?$/.exec(` ${text}`);
	if (time) {
		const hour = Number(time[1]);
		const minute = Number(time[2]);
		if (hour >= calendar.hoursPerDay || minute >= calendar.minutesPerHour) return null;
		minutes = hour * calendar.minutesPerHour + minute;
		text = text.slice(0, text.length - time[0].length + 1).trim();
	}

	const numeric = /^(-?\d+)(?:-(\d+)(?:-(\d+))?)?$/.exec(text);
	if (numeric) {
		const year = internalYear(calendar, Number(numeric[1]), null);
		if (numeric[2] === undefined) return minutes === undefined ? { day: yearStart(calendar, year), precision: "year" } : null;
		const month = Number(numeric[2]) - 1;
		if (month < 0 || month >= calendar.months.length) return null;
		if (numeric[3] === undefined) {
			return minutes === undefined ? { day: toDay(calendar, { year, month, day: 1 }), precision: "month" } : null;
		}
		const date = { year, month, day: Number(numeric[3]) };
		if (!dateExists(calendar, date)) return null;
		return withTime({ day: toDay(calendar, date), precision: "day" }, minutes);
	}

	text = ` ${text.replace(/,/g, " ")} `.replace(/(\d+)(st|nd|rd|th)\b/g, "$1");

	let era: Era | null = null;
	const eraNames: Array<[string, number]> = calendar.eras.flatMap((e, i): Array<[string, number]> => [
		[e.name, i],
		[e.short, i],
	]);
	const foundEra = takeName(text, eraNames);
	if (foundEra) {
		era = calendar.eras[foundEra.index];
		text = foundEra.rest;
	}

	let month: number | null = null;
	const monthNames: Array<[string, number]> = calendar.months.flatMap((m, i): Array<[string, number]> => [
		[m.name, i],
		[m.short ?? "", i],
	]);
	const foundMonth = takeName(text, monthNames);
	if (foundMonth) {
		month = foundMonth.index;
		text = foundMonth.rest;
	}

	// A weekday may be written too; it isn't checked.
	const foundWeekday = takeName(
		text,
		calendar.weekdays.flatMap((w, i): Array<[string, number]> => [
			[w.name, i],
			[w.short ?? "", i],
		])
	);
	if (foundWeekday) text = foundWeekday.rest;

	const words = text.split(/\s+/).filter((w) => w && w !== "the" && w !== "of");
	if (!words.every((w) => /^\d+$/.test(w))) return null;
	const numbers = words.map(Number);

	if (month === null) {
		if (numbers.length !== 1 || minutes !== undefined) return null;
		return { day: yearStart(calendar, internalYear(calendar, numbers[0], era)), precision: "year" };
	}
	if (numbers.length === 0 || numbers.length > 2) return null;
	// Day and year: the day comes first, unless the first number is too large to be one.
	const longest = calendar.months[month].days + calendar.leap.filter((r) => r.month === month).reduce((a, r) => a + r.days, 0);
	const yearNumber = numbers.length === 1 || numbers[0] > longest ? numbers[0] : numbers[1];
	const year = internalYear(calendar, yearNumber, era);
	if (numbers.length === 1) {
		// A one-day festival needs no day: "Lanternfall 1042" is a day.
		if (monthLength(calendar, year, month) === 1) return withTime({ day: toDay(calendar, { year, month, day: 1 }), precision: "day" }, minutes);
		return minutes === undefined ? { day: toDay(calendar, { year, month, day: 1 }), precision: "month" } : null;
	}
	const dayNumber = yearNumber === numbers[0] ? numbers[1] : numbers[0];
	const date = { year, month, day: dayNumber };
	if (!dateExists(calendar, date)) return null;
	return withTime({ day: toDay(calendar, date), precision: "day" }, minutes);
}

const withTime = (moment: Moment, minutes: number | undefined): Moment => (minutes === undefined ? moment : { ...moment, minutes });

/** 1st, 2nd, 3rd, 4th, 11th, 21st. */
export function ordinal(n: number): string {
	const tens = n % 100;
	if (tens >= 11 && tens <= 13) return `${n}th`;
	return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

/**
 * A moment in words. For a day, the calendar's format, whose tokens are:
 * {d} day, {dd} two-digit day, {do} 1st, {month} name, {mon} short name, {m} month
 * number, {y} year in its era, {era} the era's short name, {Era} its full name,
 * {weekday}, {wd} short weekday. A quiet era's names are left out, unless
 * `quietEra` asks for them. A month is "{month} {y} {era}", a year "{y} {era}".
 * A time, when there is one, follows.
 */
export function formatDate(calendar: Calendar, moment: Moment, format = calendar.format, options: { quietEra?: boolean } = {}): string {
	const date = fromDay(calendar, moment.day);
	const { era, year } = eraYearOf(calendar, date.year);
	const month = calendar.months[date.month];
	const oneDay = monthLength(calendar, date.year, date.month) === 1;
	const pattern =
		moment.precision === "year" ? "{y} {era}" : moment.precision === "month" || oneDay ? "{month} {y} {era}" : format;
	const weekday = moment.precision === "day" ? weekdayOf(calendar, moment.day) : null;
	const values: Record<string, string> = {
		d: String(date.day),
		dd: String(date.day).padStart(2, "0"),
		do: ordinal(date.day),
		month: month.name,
		mon: month.short ?? month.name,
		m: String(date.month + 1),
		y: String(year),
		era: era && (!era.quiet || options.quietEra) ? era.short : "",
		Era: era && (!era.quiet || options.quietEra) ? era.name : "",
		weekday: weekday === null ? "" : calendar.weekdays[weekday].name,
		wd: weekday === null ? "" : (calendar.weekdays[weekday].short ?? calendar.weekdays[weekday].name),
	};
	let text = pattern.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);
	// Tokens that came out empty leave stray spaces and commas behind.
	text = text
		.replace(/\s+/g, " ")
		.replace(/\s+,/g, ",")
		.replace(/^[\s,]+|[\s,]+$/g, "");
	if (moment.minutes !== undefined && moment.precision === "day") text += ` ${formatTime(calendar, moment.minutes)}`;
	return text;
}

/** Minutes after midnight as hours and minutes: 14:05. */
export function formatTime(calendar: Calendar, minutes: number): string {
	const hour = Math.floor(minutes / calendar.minutesPerHour);
	const minute = minutes % calendar.minutesPerHour;
	return `${hour}:${String(minute).padStart(String(calendar.minutesPerHour - 1).length, "0")}`;
}

/** Days from 1 January of the year 1 to 1 January 1970, counting as the Gregorian calendar does. */
const UNIX_EPOCH_DAY = 719162;

/**
 * Today in a calendar: its own today, or the computer's date for "system". Null when
 * it has none, or what it has can't be read.
 */
export function todayIn(calendar: Calendar, now: Date = new Date()): Moment | null {
	if (calendar.today.toLowerCase() === "system") {
		const local = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
		return { day: UNIX_EPOCH_DAY + Math.round(local / 86_400_000), precision: "day" };
	}
	const moment = calendar.today ? parseDate(calendar, calendar.today) : null;
	return moment ? { day: moment.day, precision: "day" } : null;
}

/**
 * From one moment to another, in words, what they share said once: "5 – 14 Thawmoot
 * 1042 AF", "July 16 – July 24, 1969". Across eras each says its own, a quiet one
 * too: "27 BCE – 476 CE".
 */
export function formatRange(calendar: Calendar, start: Moment, end: Moment): string {
	const startEra = eraYearOf(calendar, fromDay(calendar, start.day).year).era;
	const endEra = eraYearOf(calendar, fromDay(calendar, end.day).year).era;
	const quietEra = startEra !== endEra;
	const a = formatDate(calendar, start, calendar.format, { quietEra });
	const b = formatDate(calendar, end, calendar.format, { quietEra });
	if (a === b) return a;
	if (start.minutes !== undefined || end.minutes !== undefined || start.precision !== end.precision) return `${a} – ${b}`;
	const wordsA = a.split(" ");
	const wordsB = b.split(" ");
	let shared = 0;
	while (shared < wordsA.length - 1 && shared < wordsB.length - 1 && wordsA[wordsA.length - 1 - shared] === wordsB[wordsB.length - 1 - shared]) shared++;
	if (!shared) return `${a} – ${b}`;
	const head = wordsA
		.slice(0, wordsA.length - shared)
		.join(" ")
		.replace(/,$/, "");
	return `${head} – ${b}`;
}
