/**
 * Repeating dates: birthdays, anniversaries and holidays. A rule in words, and the
 * days it picks: "every year", "every 3 months", "2nd Thursday of Thawmoot", "last
 * full moon of the year", "every other Restday", "15 Seedwake", with "from" and
 * "until". Plain code. See DESIGN.md, "Repeating dates".
 */

import type { Calendar } from "./model";
import { Moment, parseDate, spanOf, takeName } from "./dates";
import { fromDay, mod, monthLength, toDay, weekOf, weekdayOf, yearOf, yearStart } from "./reckon";

/** What a rule counts in, for "every 3 months" and the like. */
export type RepeatUnit = "year" | "month" | "week" | "day";

/** Which days of each year, month or week a rule picks. */
export type RepeatPick =
	/** The event's own day: its anniversary, or the same day of each month. */
	| { type: "same" }
	/** A day of a month: "15 Seedwake". */
	| { type: "date"; month: number; day: number }
	/** A day of every month: "the 15th of every month". */
	| { type: "monthday"; day: number }
	/** The nth of a weekday, -1 the last, in a month (by index) or each month or year; 0 is every one. */
	| { type: "weekday"; nth: number; weekday: number; month: number | null }
	/** The nth time a moon reaches a phase, -1 the last, in a month or each month or year. */
	| { type: "moon"; nth: number; phase: number; moon: number; month: number | null };

export interface Repeat {
	/** The rule as written. */
	text: string;
	unit: RepeatUnit;
	/** Every how many units: 2 for "every other year". */
	every: number;
	pick: RepeatPick;
	/** When it starts repeating: for a note, its date unless the rule says. */
	from: Moment | null;
	/** The last day it can fall on, if it stops. */
	until: Moment | null;
}

/** Phases a rule can name, as how far through a moon's cycle: 0 new, 0.5 full. */
const PHASES: Array<[string, number]> = [
	["new", 0],
	["first quarter", 0.25],
	["full", 0.5],
	["last quarter", 0.75],
	["third quarter", 0.75],
];

const NTH_WORDS: Record<string, number> = {
	first: 1,
	second: 2,
	third: 3,
	fourth: 4,
	fifth: 5,
	sixth: 6,
	seventh: 7,
	eighth: 8,
	ninth: 9,
	tenth: 10,
	eleventh: 11,
	twelfth: 12,
	thirteenth: 13,
	last: -1,
};

const UNIT_WORDS: Record<string, RepeatUnit> = {
	year: "year",
	years: "year",
	month: "month",
	months: "month",
	week: "week",
	weeks: "week",
	day: "day",
	days: "day",
};

/** One word for "how often": yearly, monthly and the like. */
const OFTEN_WORDS: Record<string, [RepeatUnit, number]> = {
	yearly: ["year", 1],
	annually: ["year", 1],
	monthly: ["month", 1],
	weekly: ["week", 1],
	fortnightly: ["week", 2],
	daily: ["day", 1],
};

/** An ordinal as a number: "2nd", "2", "second"; -1 for "last"; null for anything else. */
function nthOf(word: string | undefined): number | null {
	if (!word) return null;
	const digits = /^(\d+)(?:st|nd|rd|th)?$/.exec(word);
	if (digits) return Number(digits[1]) || null;
	return NTH_WORDS[word] ?? null;
}

type Read = { repeat: Repeat } | { problem: string };

/**
 * A rule from words, or what's wrong with it. A note's rule repeats from the note's
 * own date, so "every year" is enough; a calendar's holiday has no date of its own,
 * so its rule must name the day ("15 Seedwake"), unless it gives one with "from".
 */
export function parseRepeat(calendar: Calendar, input: string, options: { anchored: boolean }): Read {
	const problem = (text: string): Read => ({ problem: text });
	const written = input.trim();
	if (!written) return problem("The rule is empty.");
	let text = ` ${written.toLowerCase().replace(/[,;]/g, " ")} `.replace(/\s+/g, " ");

	// "from …" and "until …", each running to the next of them or to the end.
	let from: Moment | null = null;
	let until: Moment | null = null;
	const clause = /\s(from|since|starting|until|till)\s/g;
	const marks = [...text.matchAll(clause)];
	if (marks.length) {
		const head = text.slice(0, marks[0].index);
		for (let i = 0; i < marks.length; i++) {
			const start = (marks[i].index ?? 0) + marks[i][0].length;
			const end = i + 1 < marks.length ? (marks[i + 1].index ?? text.length) : text.length;
			const dateText = text.slice(start, end).trim().replace(/^(?:on|in)\s+/, "");
			const moment = parseDate(calendar, dateText);
			const word = marks[i][1];
			if (!moment) return problem(`"${dateText}", after "${word}", isn't a date in ${calendar.name}.`);
			if (word === "until" || word === "till") until = moment;
			else from = moment;
		}
		text = `${head} `;
	}

	// "Of every month" and "of the year" first, so "every month" there isn't read as how often.
	let scope: "month" | "year" | null = null;
	const generic = /\s(?:of|in)\s+(?:the|each|every)\s+(month|year)\s/.exec(text);
	if (generic) {
		scope = generic[1] as "month" | "year";
		text = text.slice(0, generic.index) + " " + text.slice(generic.index + generic[0].length);
	}

	// How often: "every other year", "every 3 months", "yearly".
	let unit: RepeatUnit | null = null;
	let every = 1;
	const often = /\s(?:every|each)\s+(?:(other)\s+|(\d+)\s+)?(years?|months?|weeks?|days?)\s/.exec(text);
	if (often) {
		unit = UNIT_WORDS[often[3]];
		every = often[1] ? 2 : often[2] ? Number(often[2]) : 1;
		if (every < 1) return problem("It can't repeat every 0 times.");
		text = text.slice(0, often.index) + " " + text.slice(often.index + often[0].length);
	} else {
		for (const [word, [u, n]] of Object.entries(OFTEN_WORDS)) {
			const at = text.indexOf(` ${word} `);
			if (at < 0) continue;
			unit = u;
			every = n;
			text = text.slice(0, at) + " " + text.slice(at + word.length + 2);
			break;
		}
	}

	// Which month: "of Thawmoot", "in Thawmoot".
	let month: number | null = null;
	const monthNames: Array<[string, number]> = calendar.months.flatMap((m, i): Array<[string, number]> => [
		[m.name, i],
		[m.short ?? "", i],
	]);
	const ofMonth = /\s(?:of|in)\s/.exec(text);
	if (ofMonth && !scope) {
		const found = takeName(` ${text.slice(ofMonth.index + ofMonth[0].length)} `, monthNames);
		if (!found) return problem(`"${text.slice(ofMonth.index + ofMonth[0].length).trim()}" isn't a month of ${calendar.name}.`);
		month = found.index;
		text = text.slice(0, ofMonth.index) + found.rest;
	}

	// Which day: what's left.
	let pick: RepeatPick | null = null;
	const weekdayNames: Array<[string, number]> = calendar.weekdays.flatMap((w, i): Array<[string, number]> => [
		[w.name, i],
		[w.short ?? "", i],
	]);
	const moonNames: Array<[string, number]> = calendar.moons.map((m, i): [string, number] => [m.name, i]);
	const words = (rest: string): string[] => rest.split(" ").filter((w) => w && w !== "the" && w !== "on");

	const weekday = weekdayNames.length ? takeName(text, weekdayNames) : null;
	const phase = takeName(text, PHASES.map(([name], i): [string, number] => [name, i]));
	if (weekday) {
		const rest = words(weekday.rest);
		if ((rest[0] === "every" || rest[0] === "each") && rest[1] === "other") rest.splice(1, 1);
		const [first, ...others] = rest;
		if (others.length) return problem(`"${others.join(" ")}" isn't part of a rule.`);
		if (first === "every" || first === "each") {
			pick = { type: "weekday", nth: 0, weekday: weekday.index, month: null };
		} else if (first === undefined && unit === "week") {
			pick = { type: "weekday", nth: 0, weekday: weekday.index, month: null };
		} else {
			const nth = nthOf(first);
			if (nth === null) return problem(`Which ${calendar.weekdays[weekday.index].name}? Say first, second, … or last.`);
			if (nth > 5) return problem(`No month has a ${first} ${calendar.weekdays[weekday.index].name}.`);
			pick = { type: "weekday", nth, weekday: weekday.index, month };
		}
	} else if (phase) {
		let rest = phase.rest;
		let moon = 0;
		const named = moonNames.length ? takeName(rest, moonNames) : null;
		if (named) {
			moon = named.index;
			rest = named.rest;
		} else {
			const plain = / moons? /.exec(rest);
			if (!plain) return problem(`Which moon? Say "${PHASES[phase.index][0]} moon", or the moon's name.`);
			rest = rest.slice(0, plain.index) + " " + rest.slice(plain.index + plain[0].length);
		}
		if (!calendar.moons.length) return problem(`${calendar.name} has no moons.`);
		const [first, ...others] = words(rest);
		if (others.length) return problem(`"${others.join(" ")}" isn't part of a rule.`);
		const nth = first === undefined ? 1 : nthOf(first);
		if (nth === null) return problem(`"${first}" isn't first, second, … or last.`);
		pick = { type: "moon", nth, phase: PHASES[phase.index][1], moon, month };
	} else {
		let rest = text;
		if (month === null) {
			const found = takeName(rest, monthNames);
			if (found) {
				month = found.index;
				rest = found.rest;
			}
		}
		const left = words(rest);
		if (left.length > 1 || (left.length === 1 && nthOf(left[0]) === null)) return problem(`"${left.join(" ")}" isn't part of a rule.`);
		const day = left.length ? nthOf(left[0]) : null;
		if (day !== null && day < 1) return problem(`"${left[0]}" isn't a day of a month.`);
		if (month !== null) {
			// A one-day festival needs no day: "Lanternfall".
			const at = day ?? (calendar.months[month].days === 1 ? 1 : null);
			if (at === null) return problem(`Which day of ${calendar.months[month].name}?`);
			if (at > calendar.months[month].days + calendar.leap.filter((r) => r.month === month).reduce((a, r) => a + r.days, 0)) {
				return problem(`${calendar.months[month].name} has no day ${at}.`);
			}
			pick = { type: "date", month, day: at };
		} else if (day !== null) {
			pick = { type: "monthday", day };
		} else {
			pick = { type: "same" };
		}
	}

	// What it counts in, from what was said.
	if (pick.type === "weekday" && pick.nth === 0) {
		if (unit && unit !== "week") return problem(`Every ${calendar.weekdays[pick.weekday].name} repeats in weeks.`);
		if (scope || month !== null) return problem(`Every ${calendar.weekdays[pick.weekday].name} needs no month.`);
		unit = "week";
		if (/\sother\s/.test(` ${written.toLowerCase()} `) && every === 1) every = 2;
	}
	if (scope === "month") {
		if (unit && unit !== "month") return problem("A day of every month repeats in months.");
		unit = "month";
	}
	if (pick.type === "monthday") {
		if (unit !== "month") return problem(`Say which month: "the ${left(pick.day)} of every month", or "${pick.day} ${calendar.months[0].name}".`);
	}
	if ((pick.type === "date" || month !== null || scope === "year") && unit && unit !== "year") {
		return problem("A day of a named month, or of the year, repeats in years.");
	}
	if (pick.type !== "same" && pick.type !== "monthday" && !unit) unit = "year";
	if (!unit) {
		return problem('Say how often: "every year", "every 3 months", "every other week", "daily" …');
	}
	if ((unit === "week" || unit === "day") && pick.type !== "same" && !(pick.type === "weekday" && pick.nth === 0)) {
		return problem(`Repeating every ${unit} can't pick a day of a month or year as well.`);
	}
	if (unit === "week" && !calendar.weekdays.length) return problem(`${calendar.name} has no weeks.`);
	if (pick.type === "same" && !options.anchored && !from) {
		return problem('Say which day: "15 Seedwake", "2nd Marketday of Thawmoot", or "every year from 1 Thawmoot 1040".');
	}
	return { repeat: { text: written, unit, every, pick, from, until } };
}

/** 15th, for the problem above. */
const left = (n: number): string => (n % 10 === 1 && n % 100 !== 11 ? `${n}st` : n % 10 === 2 && n % 100 !== 12 ? `${n}nd` : n % 10 === 3 && n % 100 !== 13 ? `${n}rd` : `${n}th`);

/** Months that aren't festivals, before a month of a year, from year 1. */
function ordinaryMonthsBefore(calendar: Calendar, year: number, month: number): number {
	const ordinary = calendar.months.filter((m) => !m.festival).length;
	return (year - 1) * ordinary + calendar.months.slice(0, month).filter((m) => !m.festival).length;
}

/** The days of a month of a year, end exclusive. */
function monthSpan(calendar: Calendar, year: number, month: number): [number, number] {
	const start = toDay(calendar, { year, month, day: 1 });
	return [start, start + monthLength(calendar, year, month)];
}

/** The nth of a weekday in a span of days, -1 the last. */
function nthWeekday(calendar: Calendar, [start, end]: [number, number], weekday: number, nth: number): number | null {
	if (nth > 0) {
		let seen = 0;
		for (let day = start; day < end; day++) if (weekdayOf(calendar, day) === weekday && ++seen === nth) return day;
		return null;
	}
	for (let day = end - 1; day >= start; day--) if (weekdayOf(calendar, day) === weekday) return day;
	return null;
}

/**
 * The nth day in a span that a moon reaches a phase, -1 the last. A phase falls on the
 * day nearest its moment, the day the moon is drawn at it.
 */
function nthPhase(calendar: Calendar, [start, end]: [number, number], moonIndex: number, phase: number, nth: number): number | null {
	const moon = calendar.moons[moonIndex];
	if (!moon) return null;
	const dayOf = (k: number): number => Math.round(moon.shift + moon.cycle * (k + phase));
	if (nth > 0) {
		let k = Math.floor((start - moon.shift) / moon.cycle - phase) - 1;
		while (dayOf(k) < start) k++;
		k += nth - 1;
		return dayOf(k) < end ? dayOf(k) : null;
	}
	let k = Math.ceil((end - moon.shift) / moon.cycle - phase) + 1;
	while (dayOf(k) >= end) k--;
	return dayOf(k) >= start ? dayOf(k) : null;
}

/** The most days one call returns, so a rule over a long span can't run away. */
const MOST = 2000;

/**
 * The days from `from` to `to` (exclusive) a rule falls on, first first. `anchor` is
 * the note's own date, which "every year" and the like repeat; null for a holiday.
 */
export function repeatDays(calendar: Calendar, repeat: Repeat, anchor: Moment | null, from: number, to: number): number[] {
	const base = repeat.from ?? anchor;
	const baseDay = base ? spanOf(calendar, base).start : null;
	const lower = baseDay === null ? from : Math.max(from, baseDay);
	const upper = repeat.until ? Math.min(to, spanOf(calendar, repeat.until).end) : to;
	const days: number[] = [];
	if (lower >= upper) return days;
	const own = anchor ?? repeat.from;
	const ownDate = own ? fromDay(calendar, own.day) : null;
	const add = (day: number | null): void => {
		if (day !== null && day >= lower && day < upper) days.push(day);
	};
	const { pick, every } = repeat;

	if (repeat.unit === "year") {
		const firstYear = baseDay === null ? 1 : fromDay(calendar, baseDay).year;
		for (let year = yearOf(calendar, lower); year <= yearOf(calendar, upper - 1) && days.length < MOST; year++) {
			if (mod(year - firstYear, every) !== 0) continue;
			const yearSpan: [number, number] = [yearStart(calendar, year), yearStart(calendar, year + 1)];
			const span = (m: number | null): [number, number] => (m === null ? yearSpan : monthSpan(calendar, year, m));
			if (pick.type === "same" && own && ownDate) {
				if (own.precision === "year") add(yearSpan[0]);
				else if (own.precision === "month") add(toDay(calendar, { year, month: ownDate.month, day: 1 }));
				// A day that this year hasn't, such as a leap day, falls on its month's last.
				else add(toDay(calendar, { year, month: ownDate.month, day: Math.min(ownDate.day, monthLength(calendar, year, ownDate.month)) }));
			} else if (pick.type === "date") {
				if (pick.day <= monthLength(calendar, year, pick.month)) add(toDay(calendar, { year, month: pick.month, day: pick.day }));
			} else if (pick.type === "weekday") {
				add(nthWeekday(calendar, span(pick.month), pick.weekday, pick.nth));
			} else if (pick.type === "moon") {
				add(nthPhase(calendar, span(pick.month), pick.moon, pick.phase, pick.nth));
			}
		}
	} else if (repeat.unit === "month") {
		const firstDate = baseDay === null ? { year: 1, month: 0 } : fromDay(calendar, baseDay);
		const firstMonth = ordinaryMonthsBefore(calendar, firstDate.year, firstDate.month);
		let { year, month } = fromDay(calendar, lower);
		for (let [start, end] = monthSpan(calendar, year, month); start < upper && days.length < MOST; ) {
			if (!calendar.months[month].festival && mod(ordinaryMonthsBefore(calendar, year, month) - firstMonth, every) === 0) {
				const length = end - start;
				if (pick.type === "same" && own && ownDate) add(start + (own.precision === "day" ? Math.min(ownDate.day, length) - 1 : 0));
				else if (pick.type === "monthday") add(pick.day <= length ? start + pick.day - 1 : null);
				else if (pick.type === "weekday") add(nthWeekday(calendar, [start, end], pick.weekday, pick.nth));
				else if (pick.type === "moon") add(nthPhase(calendar, [start, end], pick.moon, pick.phase, pick.nth));
			}
			if (++month === calendar.months.length) {
				month = 0;
				year++;
			}
			[start, end] = monthSpan(calendar, year, month);
		}
	} else if (repeat.unit === "week") {
		const weekday = pick.type === "weekday" ? pick.weekday : own ? weekdayOf(calendar, own.day) : null;
		if (weekday === null) return days;
		const firstWeek = baseDay === null ? 0 : (weekOf(calendar, baseDay) ?? 0);
		for (let day = lower; day < upper && days.length < MOST; day++) {
			if (weekdayOf(calendar, day) !== weekday) continue;
			if (mod((weekOf(calendar, day) ?? 0) - firstWeek, every) === 0) days.push(day);
		}
	} else if (baseDay !== null) {
		let day = baseDay + Math.ceil((lower - baseDay) / every) * every;
		for (; day < upper && days.length < MOST; day += every) days.push(day);
	}
	return days;
}
