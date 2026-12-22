/**
 * A calendar: its months, weeks, leap rules, eras and moons, and reading one from a
 * file. Plain code, no Obsidian. See DESIGN.md, "Calendars".
 */

import { parseRepeat } from "./repeat";

/** The file format's version, saved as `chronicles` in every calendar file. */
export const CALENDAR_FORMAT = 1;

export interface Month {
	name: string;
	/** A shorter name, for tight spaces and for reading dates. */
	short?: string;
	days: number;
	/** Days between months that belong to no week, such as a midwinter festival. */
	festival?: boolean;
}

export interface Weekday {
	name: string;
	short?: string;
}

/**
 * Extra days in a month, in some years: when `(year - offset)` is a multiple of
 * `every`, unless it is one of `skip`, unless it is one of `keep`.
 */
export interface LeapRule {
	month: number;
	days: number;
	every: number;
	offset: number;
	skip?: number;
	keep?: number;
}

export interface Era {
	name: string;
	short: string;
	/** The internal year this era's year 1 is. Not for a `before` era. */
	start: number;
	/** Counts down from 1, for the years before the first forward era. */
	before?: boolean;
	/** Left out when dates are written, as "CE" usually is; still read when given. */
	quiet?: boolean;
}

export interface Moon {
	name: string;
	/** Days from one full moon to the next. Needn't be whole. */
	cycle: number;
	/** The day number of a new moon. */
	shift: number;
	color?: string;
	/** Its icon's size beside a day, in pixels; 12 when not given. */
	size?: number;
}

/** How big a moon's icon can be, in pixels, and how big it is when not given. */
export const MOON_SIZES = { min: 6, max: 64, normal: 12 };

/** A day the calendar keeps every year, or as often as its rule says: "2nd Marketday of Thawmoot". */
export interface Holiday {
	name: string;
	/** Its rule, in words: see repeat.ts. */
	when: string;
	/** How many days it lasts; 1 when not given. */
	days?: number;
	color?: string;
}

export interface Calendar {
	name: string;
	months: Month[];
	weekdays: Weekday[];
	/** The weekday, by index, of the first day of year 1. */
	firstWeekday: number;
	leap: LeapRule[];
	/** Forward eras by start, then a `before` era if there is one, last. */
	eras: Era[];
	moons: Moon[];
	holidays: Holiday[];
	/**
	 * The world it belongs to: calendars of one world convert dates between them, and
	 * show each other's events. Empty: none.
	 */
	world: string;
	/** This calendar's day 0 in its world's count: a day here is `day + worldOffset` there. */
	worldOffset: number;
	hoursPerDay: number;
	minutesPerHour: number;
	/** How dates are written: see formatDate. */
	format: string;
	/**
	 * Today in this calendar: a date in its own words, which moves as a story does, or
	 * "system" for the computer's own date (for the Gregorian calendar). Empty: none.
	 */
	today: string;
}

export const DEFAULT_FORMAT = "{d} {month} {y} {era}";

export interface ReadCalendar {
	calendar: Calendar;
	/** What was dropped or corrected, in words, for the calendar's settings to show. */
	problems: string[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

const whole = (value: unknown): number | null =>
	typeof value === "number" && Number.isFinite(value) && Number.isInteger(value) ? value : null;

/**
 * A calendar from what a file holds. Lenient: anything that can't be used is left out
 * and described in `problems`, and the rest still makes a calendar. A file with no
 * usable months gets one month of 30 days, so dates can still be read and written.
 */
export function readCalendar(raw: unknown, fallbackName = "Calendar"): ReadCalendar {
	const problems: string[] = [];
	const data = isRecord(raw) ? raw : {};
	if (!isRecord(raw)) problems.push("The file isn't a calendar: it was read as an empty one.");
	const name = text(data.name) || fallbackName;

	const months: Month[] = [];
	(Array.isArray(data.months) ? data.months : []).forEach((m, i) => {
		const days = isRecord(m) ? whole(m.days) : null;
		const monthName = isRecord(m) ? text(m.name) : "";
		if (!isRecord(m) || !monthName || days === null || days < 1) {
			problems.push(`Month ${i + 1} needs a name and a whole number of days: it was left out.`);
			return;
		}
		const month: Month = { name: monthName, days };
		if (text(m.short)) month.short = text(m.short);
		if (m.festival === true) month.festival = true;
		months.push(month);
	});
	if (months.length === 0) {
		problems.push("The calendar has no months: it has one of 30 days until you add some.");
		months.push({ name: "Month", days: 30 });
	}
	if (months.every((m) => m.festival)) {
		problems.push("Every month is a festival, outside the week: the first counts as an ordinary month.");
		delete months[0].festival;
	}

	const weekdays: Weekday[] = [];
	(Array.isArray(data.weekdays) ? data.weekdays : []).forEach((w, i) => {
		const dayName = isRecord(w) ? text(w.name) : typeof w === "string" ? w.trim() : "";
		if (!dayName) {
			problems.push(`Weekday ${i + 1} has no name: it was left out.`);
			return;
		}
		const weekday: Weekday = { name: dayName };
		if (isRecord(w) && text(w.short)) weekday.short = text(w.short);
		weekdays.push(weekday);
	});

	let firstWeekday = whole(data.firstWeekday) ?? 0;
	if (weekdays.length && (firstWeekday < 0 || firstWeekday >= weekdays.length)) {
		problems.push("The first weekday is not one of the weekdays: the first is used.");
		firstWeekday = 0;
	}
	if (!weekdays.length) firstWeekday = 0;

	const leap: LeapRule[] = [];
	(Array.isArray(data.leap) ? data.leap : []).forEach((r, i) => {
		const label = `Leap rule ${i + 1}`;
		if (!isRecord(r)) return void problems.push(`${label} isn't a rule: it was left out.`);
		const month = whole(r.month);
		const every = whole(r.every);
		if (month === null || month < 0 || month >= months.length) {
			return void problems.push(`${label} names no month of the calendar: it was left out.`);
		}
		if (every === null || every < 1) return void problems.push(`${label} needs "every" as a whole number of years: it was left out.`);
		const rule: LeapRule = { month, days: whole(r.days) ?? 1, every, offset: whole(r.offset) ?? 0 };
		if (rule.days < 1) {
			problems.push(`${label} adds no days: it adds 1.`);
			rule.days = 1;
		}
		const skip = whole(r.skip);
		if (skip !== null) {
			if (skip > every && skip % every === 0) rule.skip = skip;
			else problems.push(`${label}: "skip" must be a multiple of "every", larger than it. It was left out.`);
		}
		const keep = whole(r.keep);
		if (keep !== null && rule.skip) {
			if (keep > rule.skip && keep % rule.skip === 0) rule.keep = keep;
			else problems.push(`${label}: "keep" must be a multiple of "skip", larger than it. It was left out.`);
		}
		leap.push(rule);
	});

	const forward: Era[] = [];
	let before = null as Era | null;
	(Array.isArray(data.eras) ? data.eras : []).forEach((e, i) => {
		const eraName = isRecord(e) ? text(e.name) : "";
		if (!isRecord(e) || !eraName) return void problems.push(`Era ${i + 1} has no name: it was left out.`);
		const short = text(e.short) || eraName;
		const quiet = e.quiet === true ? { quiet: true } : {};
		if (e.before === true) {
			if (before) return void problems.push(`Era ${i + 1}: only one era can count down. It was left out.`);
			before = { name: eraName, short, start: 0, before: true, ...quiet };
			return;
		}
		forward.push({ name: eraName, short, start: whole(e.start) ?? 1, ...quiet });
	});
	forward.sort((a, b) => a.start - b.start);
	for (let i = 1; i < forward.length; i++) {
		if (forward[i].start === forward[i - 1].start) problems.push(`Eras ${forward[i - 1].name} and ${forward[i].name} start the same year.`);
	}
	if (before && !forward.length) {
		problems.push("An era counts down, but there's no era after it to count down to: it counts up from year 1.");
		forward.push({ name: before.name, short: before.short, start: 1, ...(before.quiet ? { quiet: true } : {}) });
		before = null;
	}
	const eras: Era[] = before ? [...forward, before] : forward;

	const moons: Moon[] = [];
	(Array.isArray(data.moons) ? data.moons : []).forEach((m, i) => {
		const moonName = isRecord(m) ? text(m.name) : "";
		const cycle = isRecord(m) && typeof m.cycle === "number" && Number.isFinite(m.cycle) ? m.cycle : 0;
		if (!isRecord(m) || !moonName || cycle <= 0) {
			return void problems.push(`Moon ${i + 1} needs a name and a cycle of more than 0 days: it was left out.`);
		}
		const moon: Moon = { name: moonName, cycle, shift: typeof m.shift === "number" && Number.isFinite(m.shift) ? m.shift : 0 };
		if (text(m.color)) moon.color = text(m.color);
		if (typeof m.size === "number" && Number.isFinite(m.size) && m.size >= MOON_SIZES.min && m.size <= MOON_SIZES.max) moon.size = Math.round(m.size);
		moons.push(moon);
	});

	const holidays: Holiday[] = [];
	(Array.isArray(data.holidays) ? data.holidays : []).forEach((h, i) => {
		const holidayName = isRecord(h) ? text(h.name) : "";
		const when = isRecord(h) ? text(h.when) : "";
		if (!isRecord(h) || !holidayName || !when) {
			return void problems.push(`Holiday ${i + 1} needs a name and a rule for when it falls: it was left out.`);
		}
		const holiday: Holiday = { name: holidayName, when };
		const days = whole(h.days);
		if (days !== null && days > 1) holiday.days = days;
		if (text(h.color)) holiday.color = text(h.color);
		holidays.push(holiday);
	});

	const hoursPerDay = whole(data.hoursPerDay) ?? 24;
	const minutesPerHour = whole(data.minutesPerHour) ?? 60;
	const calendar: Calendar = {
		name,
		months,
		weekdays,
		firstWeekday,
		leap,
		eras,
		moons,
		holidays,
		world: text(data.world),
		worldOffset: whole(data.worldOffset) ?? 0,
		hoursPerDay: hoursPerDay > 0 ? hoursPerDay : 24,
		minutesPerHour: minutesPerHour > 0 ? minutesPerHour : 60,
		format: text(data.format) || DEFAULT_FORMAT,
		today: text(data.today),
	};
	if (hoursPerDay <= 0 || minutesPerHour <= 0) problems.push("Hours and minutes must be more than 0: 24 and 60 are used.");
	// A rule that can't be read is kept, to mend, and said so; it falls on no day until then.
	for (const holiday of holidays) {
		const read = parseRepeat(calendar, holiday.when, { anchored: false });
		if ("problem" in read) problems.push(`${holiday.name}: ${read.problem}`);
	}
	return { calendar, problems };
}

/** A calendar as its file holds it. */
export function writeCalendar(calendar: Calendar): Record<string, unknown> {
	return {
		chronicles: CALENDAR_FORMAT,
		name: calendar.name,
		months: calendar.months,
		weekdays: calendar.weekdays,
		firstWeekday: calendar.firstWeekday,
		leap: calendar.leap,
		eras: calendar.eras.map(({ start, ...e }) => (e.before ? e : { ...e, start })),
		moons: calendar.moons,
		...(calendar.holidays.length ? { holidays: calendar.holidays } : {}),
		...(calendar.world ? { world: calendar.world, worldOffset: calendar.worldOffset } : {}),
		hoursPerDay: calendar.hoursPerDay,
		minutesPerHour: calendar.minutesPerHour,
		format: calendar.format,
		...(calendar.today ? { today: calendar.today } : {}),
	};
}

/**
 * The first weekday after a weekday is taken out of the week, so year 1 still starts
 * on the weekday it did: one before it moves the index down. Taking out that weekday
 * itself, the one after it takes its place.
 */
export function firstWeekdayAfterRemoving(first: number, removed: number, left: number): number {
	if (left <= 0) return 0;
	if (removed < first) return first - 1;
	return first % left;
}

/** The first weekday after two weekdays change places: it follows its weekday. */
export function firstWeekdayAfterSwapping(first: number, a: number, b: number): number {
	return first === a ? b : first === b ? a : first;
}

/** A calendar name not yet taken: the name, else "Name 2", "Name 3"… Capitals don't count. */
export function freeCalendarName(name: string, taken: string[]): string {
	const used = new Set(taken.map((n) => n.toLowerCase()));
	if (!used.has(name.toLowerCase())) return name;
	for (let n = 2; ; n++) {
		const next = `${name} ${n}`;
		if (!used.has(next.toLowerCase())) return next;
	}
}
