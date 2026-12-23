/**
 * Calendars to start from: the real-world Gregorian one, for real dates and history, and an invented one that shows
 * what a calendar can hold (festival days outside the week, a leap festival, two moons,
 * a counted-down era). Written as a file holds them, and read like any file.
 */

import { CALENDAR_FORMAT } from "./model";

export const GREGORIAN = {
	chronicles: CALENDAR_FORMAT,
	name: "Gregorian",
	months: [
		{ name: "January", short: "Jan", days: 31 },
		{ name: "February", short: "Feb", days: 28 },
		{ name: "March", short: "Mar", days: 31 },
		{ name: "April", short: "Apr", days: 30 },
		{ name: "May", days: 31 },
		{ name: "June", short: "Jun", days: 30 },
		{ name: "July", short: "Jul", days: 31 },
		{ name: "August", short: "Aug", days: 31 },
		{ name: "September", short: "Sep", days: 30 },
		{ name: "October", short: "Oct", days: 31 },
		{ name: "November", short: "Nov", days: 30 },
		{ name: "December", short: "Dec", days: 31 },
	],
	weekdays: [
		{ name: "Sunday", short: "Sun" },
		{ name: "Monday", short: "Mon" },
		{ name: "Tuesday", short: "Tue" },
		{ name: "Wednesday", short: "Wed" },
		{ name: "Thursday", short: "Thu" },
		{ name: "Friday", short: "Fri" },
		{ name: "Saturday", short: "Sat" },
	],
	// 1 January of the year 1 was a Monday, counting back by today's rules.
	firstWeekday: 1,
	leap: [{ month: 1, days: 1, every: 4, offset: 0, skip: 100, keep: 400 }],
	// Real dates: 15 March 44 BCE is "March 15, 44 BCE"; a date in the Common Era is
	// written without it, and read with or without it. There's no year 0: 1 BCE is
	// followed by 1 CE.
	eras: [
		{ name: "Before Common Era", short: "BCE", before: true },
		{ name: "Common Era", short: "CE", start: 1, quiet: true },
	],
	moons: [{ name: "Moon", cycle: 29.530588, shift: 730124.76, color: "#d8d4c8" }],
	hoursPerDay: 24,
	minutesPerHour: 60,
	format: "{month} {d}, {y} {era}",
	// Today is the computer's date.
	today: "system",
};

export const REACH = {
	chronicles: CALENDAR_FORMAT,
	name: "Reckoning of the Reach",
	months: [
		{ name: "Thawmoot", short: "Thaw", days: 30 },
		{ name: "Seedwake", short: "Seed", days: 30 },
		{ name: "Greenrise", short: "Green", days: 30 },
		{ name: "Brightday", days: 1, festival: true },
		{ name: "Highsun", short: "High", days: 30 },
		{ name: "Emberwane", short: "Ember", days: 30 },
		{ name: "Reaping", short: "Reap", days: 30 },
		{ name: "Lanternfall", days: 1, festival: true },
		{ name: "Hollowmere", short: "Hollow", days: 30 },
		{ name: "Mistfall", short: "Mist", days: 30 },
		{ name: "Frostfall", short: "Frost", days: 30 },
		{ name: "Longnight", days: 1, festival: true },
		{ name: "Deepcold", short: "Deep", days: 30 },
		{ name: "Ashwane", short: "Ash", days: 30 },
		{ name: "Stillwater", short: "Still", days: 30 },
		{ name: "Turning", days: 1, festival: true },
	],
	weekdays: [
		{ name: "Firstday", short: "Fi" },
		{ name: "Hearthday", short: "He" },
		{ name: "Marketday", short: "Ma" },
		{ name: "Toilday", short: "To" },
		{ name: "Wanday", short: "Wa" },
		{ name: "Restday", short: "Re" },
	],
	firstWeekday: 0,
	// Every fourth year, Lanternfall lasts two days.
	leap: [{ month: 7, days: 1, every: 4, offset: 0 }],
	eras: [
		{ name: "Before the Founding", short: "BF", before: true },
		{ name: "After the Founding", short: "AF", start: 1 },
	],
	moons: [
		{ name: "Varn", cycle: 32, shift: 3, color: "#d9d2bd", size: 16 },
		{ name: "Sella", cycle: 11.5, shift: 0, color: "#9fb7c9", size: 11 },
	],
	// Holidays by rule: a day of a month, a weekday, a moon, and one every seven years.
	holidays: [
		{ name: "Founding Day", when: "1 Thawmoot" },
		{ name: "Muster Day", when: "2nd Marketday of Thawmoot" },
		{ name: "Varn's Vigil", when: "first full Varn of the year", color: "#b9a77a" },
		{ name: "Grand Moot", when: "Turning every 7 years from 1036 AF" },
	],
	hoursPerDay: 24,
	minutesPerHour: 60,
	format: "{d} {month} {y} {era}",
	today: "1 Thawmoot 1042 AF",
	// The Sailors' Count is another calendar of the same world.
	world: "The Reach",
	worldOffset: 0,
};

/**
 * A second calendar of the Reach, kept by its sailors: thirteen months of 28 days
 * and a seven-day week, counted from 1 Thawmoot 600 AF. The same moons, so their new
 * moons are shifted to its own count.
 */
export const SAILORS = {
	chronicles: CALENDAR_FORMAT,
	name: "Sailors' Count",
	months: ["Ebb", "Flood", "Brine", "Gull", "Kelp", "Shoal", "Squall", "Haar", "Reef", "Rime", "Wrack", "Spindrift", "Slack"].map((name) => ({ name, days: 28 })),
	weekdays: ["Calmday", "Swellday", "Gustday", "Galeday", "Stormday", "Ebbday", "Floodday"].map((name) => ({ name, short: name.slice(0, 2) })),
	firstWeekday: 0,
	leap: [],
	eras: [{ name: "Tide Count", short: "TC", start: 1 }],
	moons: [
		{ name: "Varn", cycle: 32, shift: 3 - 218185, color: "#d9d2bd", size: 16 },
		{ name: "Sella", cycle: 11.5, shift: -218185, color: "#9fb7c9", size: 11 },
	],
	hoursPerDay: 24,
	minutesPerHour: 60,
	format: "{d} {month} {y} {era}",
	today: "28 Gull 443 TC",
	world: "The Reach",
	// 1 Ebb 1 TC is 1 Thawmoot 600 AF: day 218185 of the Reckoning.
	worldOffset: 218185,
};
