/**
 * What every view of a block draws with: what a view is told about its block, the
 * header with its arrows, links to events' notes, holidays, moons and dates in words.
 * The views are in calendar-views.ts, timeline-list.ts and timeline-scale.ts; the
 * block that holds them, in render.ts.
 */

import { App, Component, Keymap, setIcon } from "obsidian";
import { Calendar, MOON_SIZES, Moon } from "../calendar/model";
import type { CalendarStore, StoredCalendar } from "../calendar/store";
import { formatDate, formatRange, ordinal, parseDate, spanOf, todayIn } from "../calendar/dates";
import { PHASE_NAMES, phaseIndex, yearStart } from "../calendar/reckon";
import type { EventChange } from "../events/index";
import { ChronicleEvent, ownWhen } from "../events/events";
import type { BlockSpec, BlockView } from "./spec";
import type { Look } from "./look";

/** Where a block's events come from: every event in the vault, or the block editor's, with its changes. */
export interface EventSource {
	all(): ChronicleEvent[];
	/** Called after events change; returns what stops it. */
	onChange(callback: (change: EventChange) => void): () => void;
}

/**
 * What a block in the block editor's preview does with its events: picks one out to
 * change, moves or stretches it when it's dragged, adds one where a day is
 * double-clicked. Links select rather than open their notes.
 */
export interface EditHooks {
	/** The path of the event being changed, if any. */
	selected(): string | null;
	select(path: string): void;
	/** Whether an event can be dragged: one that doesn't repeat, of a note. */
	canDrag(event: ChronicleEvent): boolean;
	/** Moves an event by a number of days. */
	move(path: string, days: number): void;
	/** Moves an event's end by a number of days. */
	stretch(path: string, days: number): void;
	/** Adds an event on a day. */
	create(day: number): void;
}

/** What a block needs from the plugin: the Anvil sidebar's small calendar is one too. */
export interface ViewHost {
	app: App;
	calendars: CalendarStore;
	events: EventSource;
	/** The calendar a block without one shows. */
	defaultCalendar(): StoredCalendar | null;
	/** The property a note gives its date in, first of those read: "anv-date". */
	dateProperty(): string;
	/** The vault's style, which a block's own is laid over. */
	look(): Look;
	/** The saved style a block names with `style:`, by name, or null when there's none such. */
	savedStyle(name: string): Look | null;
	/** Called when the vault's style changes; returns what stops it. */
	onLookChange(callback: () => void): () => void;
	/** Where a block's toolbar sits: above it or below it. */
	toolbarPlace(): ToolbarPlace;
}

export type ToolbarPlace = "above" | "below";

/** What a view is given to draw with: its block's calendar and settings, and how to move it. */
export interface DrawContext {
	host: ViewHost;
	spec: BlockSpec;
	calendar: Calendar;
	sourcePath: string;
	/** The block, which hover previews of its links belong to. */
	owner: Component;
	/** Whether the block has a toolbar: Today is there then, not in the header. */
	hasToolbar: boolean;
	/** Shows another view on a day. */
	go(view: BlockView, day: number): void;
	/** Steps to another day, week, month or year of the same view. */
	step(day: number): void;
	/** Whether a day is one of those picked out: the note's own, in the sidebar. */
	marked(day: number): boolean;
	/** How many events a day of a month lists before "+ 2 more". */
	eventsPerDay: number;
	/** In the block editor's preview: what its events do there. */
	edit: EditHooks | null;
	/** What a month's or a week's moons show besides themselves. */
	moonDetail: MoonDetail;
}

/** What a day's moons show besides themselves: magnified with their phase when pointed at, magnified, their phase written, or nothing. */
export type MoonDetail = "hover" | "magnify" | "always" | "none";

/** An event's own color, from its note, on what draws it: its name, its dot, its bar. */
export function paintEvent(el: HTMLElement, event: ChronicleEvent): void {
	if (!event.color) return;
	el.setCssProps({ "--ac-event": event.color, "--ac-dot-color": event.color });
}

/** The name page previews know Anvil-Chronicles' links by, in Settings → Page preview. */
export const HOVER_SOURCE = "anvil-chronicles";

/** The month, week, day or year at the top of a view, with arrows to step through them. */
export function drawHeader(
	ctx: DrawContext,
	root: HTMLElement,
	title: string,
	onTitle: { label: string; run: () => void } | null,
	step: (by: number) => void,
	unit: string
): void {
	const head = root.createDiv({ cls: "ac-head" });
	const button = (icon: string, label: string, run: () => void): void => {
		const b = head.createEl("button", { cls: "clickable-icon ac-nav", attr: { "aria-label": label } });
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
	const today = todayIn(ctx.calendar);
	// A block with a toolbar has Today there.
	if (today && !ctx.hasToolbar) {
		const b = head.createEl("button", { cls: "ac-today", text: "Today" });
		b.addEventListener("click", () => ctx.step(today.day));
	}
}

/** A link to an event's note, opened as any internal link is, with its hover preview. */
export function eventLink(ctx: DrawContext, parent: HTMLElement, event: ChronicleEvent): void {
	if (event.holiday) {
		holidayLabel(parent, event);
		return;
	}
	const { app } = ctx.host;
	const edit = ctx.edit;
	if (edit) {
		// In the block editor: a name that picks its event out, not a link that leaves.
		const name = parent.createEl("a", { cls: "ac-link ac-edit-link", text: event.title, attr: { "data-path": event.path, role: "button", tabindex: "0" } });
		if (edit.selected() === event.path) name.addClass("is-selected");
		const pick = (evt: Event): void => {
			evt.preventDefault();
			evt.stopPropagation();
			edit.select(event.path);
		};
		name.addEventListener("click", pick);
		name.addEventListener("keydown", (evt) => {
			if (evt.key === "Enter" || evt.key === " ") pick(evt);
		});
		return;
	}
	const a = parent.createEl("a", { cls: "internal-link ac-link", text: event.title, href: event.path, attr: { "data-href": event.path } });
	a.addEventListener("click", (evt) => {
		evt.preventDefault();
		void app.workspace.openLinkText(event.path, ctx.sourcePath, Keymap.isModEvent(evt));
	});
	a.addEventListener("mouseover", (evt) => {
		app.workspace.trigger("hover-link", {
			event: evt,
			source: HOVER_SOURCE,
			hoverParent: ctx.owner,
			targetEl: a,
			linktext: event.path,
			sourcePath: ctx.sourcePath,
		});
	});
}

/** A calendar's holiday, by name: it has no note to link to. */
export function holidayLabel(parent: HTMLElement, event: ChronicleEvent): void {
	const label = parent.createSpan({ cls: "ac-holiday", text: event.title, attr: { title: `${event.title}: ${event.repeat?.text ?? ""}` } });
	if (event.holiday?.color) label.style.setProperty("--ac-holiday", event.holiday.color);
}

/** An event of whole days, drawn on the days themselves; a month or a year is listed above. */
export const isDayEvent = (event: ChronicleEvent): boolean => event.start.precision === "day" && (!event.end || event.end.precision === "day");

/** When an event was, in words: "July 20, 1969", "1939 – 1945". */
export function whenText(calendar: Calendar, event: ChronicleEvent): string {
	return event.end ? formatRange(calendar, event.start, event.end) : formatDate(calendar, event.start);
}

/** An event's name, and for one of another calendar, its date there. */
export const titleWithOwnDate = (event: ChronicleEvent): string => (event.source ? `${event.title} (${ownWhen(event)})` : event.title);

/** How a repeating event repeats, and for "every year", how many years it's been: "every year · 32nd". */
export function repeatWords(event: ChronicleEvent): string {
	const words = event.repeat?.text ?? "";
	return event.years ? `${words} · ${ordinal(event.years)}` : words;
}

/** What a timeline or calendar with no events says: how to give a note a date. */
export function emptyText(calendar: Calendar, property: string): string {
	const sample = formatDate(calendar, todayIn(calendar) ?? { day: yearStart(calendar, 1), precision: "day" });
	return `No events yet. Give a note a date in ${calendar.name}, as a property: ${property}: ${sample}`;
}

/** A timeline's from: and to:, as days; a date that can't be read is said so, and left open. */
export function timelineBounds(root: HTMLElement, calendar: Calendar, spec: BlockSpec): { from: number | null; to: number | null } {
	const bound = (text: string, edge: "start" | "end"): number | null => {
		if (!text) return null;
		const moment = parseDate(calendar, text);
		if (!moment) {
			root.createDiv({ cls: "ac-problems", text: `"${text}" isn't a date in ${calendar.name}.` });
			return null;
		}
		return spanOf(calendar, moment)[edge];
	};
	return { from: bound(spec.from, "start"), to: bound(spec.to, "end") };
}

/** A moon's phase, drawn: lit on the right as it waxes, on the left as it wanes. */
export function moonIcon(parent: HTMLElement, moon: Moon, phase: number, titled = true): SVGSVGElement {
	const size = String(moon.size ?? MOON_SIZES.normal);
	const svg = parent.createSvg("svg", { cls: "ac-moon", attr: { viewBox: "0 0 12 12", width: size, height: size } });
	if (titled) svg.createSvg("title").textContent = moonText(moon, phase);
	svg.createSvg("circle", { cls: "ac-moon-dark", attr: { cx: "6", cy: "6", r: "5" } });
	const lit = svg.createSvg("path", { cls: "ac-moon-lit", attr: { d: litPath(phase, 6, 6, 5) } });
	if (moon.color) lit.style.setProperty("fill", moon.color);
	return svg;
}

/** A moon and its phase, in words: "Varn: waxing gibbous". */
export const moonText = (moon: Moon, phase: number): string => `${moon.name}: ${PHASE_NAMES[phaseIndex(phase)].toLowerCase()}`;

/**
 * A day's moons in a month or a week, with the detail the block's style asks for:
 * pointed at, a moon shows magnified above the block (days clip what's in them), with
 * its phase in words or without; or its phase is written beside it; or nothing more
 * than its tooltip.
 */
export function moonsWithDetail(ctx: DrawContext, parent: HTMLElement, moons: Moon[], phaseOf: (moon: Moon) => number): void {
	const detail = ctx.moonDetail;
	parent.toggleClass("has-names", detail === "always");
	for (const moon of moons) {
		const phase = phaseOf(moon);
		if (detail === "always") {
			const item = parent.createSpan({ cls: "ac-moon-item" });
			moonIcon(item, moon, phase, false);
			item.createSpan({ cls: "ac-moon-name", text: PHASE_NAMES[phaseIndex(phase)].toLowerCase() });
			item.setAttr("aria-label", moonText(moon, phase));
			continue;
		}
		const svg = moonIcon(parent, moon, phase, detail === "none");
		if (detail === "none") continue;
		svg.setAttr("aria-label", moonText(moon, phase));
		svg.setAttr("role", "img");
		let zoom: HTMLElement | null = null;
		svg.addEventListener("pointerenter", () => {
			const root = svg.closest<HTMLElement>(".anvil-chronicles");
			if (!root || zoom) return;
			const at = svg.getBoundingClientRect();
			const box = root.getBoundingClientRect();
			zoom = root.createDiv({ cls: "ac-moon-zoom" });
			const big = { ...moon, size: Math.max(40, (moon.size ?? MOON_SIZES.normal) * 3) };
			moonIcon(zoom, big, phase, false);
			if (detail === "hover") {
				const words = zoom.createDiv({ cls: "ac-moon-zoom-text" });
				words.createDiv({ cls: "ac-moon-zoom-name", text: moon.name });
				words.createDiv({ text: PHASE_NAMES[phaseIndex(phase)].toLowerCase() });
			}
			// Centered on the moon, kept inside the block.
			const width = zoom.offsetWidth;
			const height = zoom.offsetHeight;
			const left = Math.min(Math.max(0, at.left + at.width / 2 - box.left - width / 2), Math.max(0, box.width - width));
			const top = Math.min(Math.max(0, at.top + at.height / 2 - box.top - height / 2), Math.max(0, box.height - height));
			zoom.setCssProps({ "--ac-zoom-x": `${left}px`, "--ac-zoom-y": `${top}px` });
		});
		svg.addEventListener("pointerleave", () => {
			zoom?.remove();
			zoom = null;
		});
	}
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
