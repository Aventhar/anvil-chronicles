/**
 * Anvil-Chronicles' section of the Anvil sidebar (src/kit/sidebar.ts): the note in
 * front's date, in its calendar, with a small calendar to click through, by day,
 * month or year, and the events just before and after it. A note with no date gets
 * the default calendar, on today, and a button to give it today's date.
 */

import { App, Component, Keymap, TFile } from "obsidian";
import { SIDEBAR_ORDER, SidebarNote, SidebarSection } from "./kit/sidebar";
import type { StoredCalendar } from "./calendar/store";
import type { EventIndex } from "./events/index";
import { formatDate, formatRange, todayIn } from "./calendar/dates";
import { yearStart } from "./calendar/reckon";
import { ChronicleEvent, byTime, convertEvent, whenIn, worldEvents } from "./events/events";
import { sameWorld, shiftBetween } from "./calendar/world";
import { lengthInWords } from "./views/layout";
import { BlockView, emptySpec } from "./views/spec";
import { ChronicleBlock, HOVER_SOURCE, ViewHost } from "./views/render";

export const SECTION_ID = "anvil-chronicles.date";

/** How many events before the note's, and after, "Around then" lists. */
const AROUND = 2;

/** What the section needs from the plugin, besides what a block does. */
export interface ChroniclesSectionHost extends ViewHost {
	/** Every event in the vault, with each note's own and its problem. */
	events: EventIndex;
	/** The calendar a note names, by name; the default without one. */
	calendarNamed(name: string): StoredCalendar | null;
}

export function chroniclesSection(host: ChroniclesSectionHost): SidebarSection {
	// The view chosen last, kept while the plugin runs: the next note opens on it too.
	let chosenView: BlockView = "month";
	return {
		id: SECTION_ID,
		plugin: "anvil-chronicles",
		title: "Chronicles",
		// The note's own, but after the scene and layout it's shown in.
		order: SIDEBAR_ORDER.chronicles,
		open(el, panel) {
			el.addClass("ac-side");
			const life = new Component();
			life.load();
			const summaryEl = el.createDiv({ cls: "ac-side-summary" });
			const calendarEl = el.createDiv({ cls: "ac-side-calendar" });
			const aroundEl = el.createDiv({ cls: "ac-side-around" });
			let note: SidebarNote = { file: null, leaf: null };
			let block: ChronicleBlock | null = null;
			// What the small calendar was drawn for: drawn again only when that changes.
			let drawnFor = "";

			const draw = (): void => {
				const file = note.file instanceof TFile && note.file.extension === "md" ? note.file : null;
				const event = file ? host.events.get(file.path) : null;
				const problem = file && !event ? host.events.problemOf(file.path) : null;
				const stored = event ? host.calendarNamed(event.calendar) : host.defaultCalendar();
				drawSummary(summaryEl, host, file, event, problem?.problem ?? null, stored);
				drawAround(aroundEl, host, event, file?.path ?? "");

				const key = stored ? `${stored.path}|${file?.path ?? ""}|${event?.from ?? ""}|${event?.to ?? ""}` : "";
				if (key === drawnFor) return;
				drawnFor = key;
				if (block) life.removeChild(block);
				block = null;
				calendarEl.empty();
				if (!stored) return;
				const calendar = stored.calendar;
				const spec = { ...emptySpec(), view: chosenView, calendar: calendar.name };
				block = new ChronicleBlock(calendarEl.createDiv(), host, spec, file?.path ?? "", {
					compact: true,
					switcher: true,
					mark: event ? { from: event.from, to: event.to } : null,
					onMove: (view) => {
						chosenView = view;
					},
				});
				life.addChild(block);
				const start = event?.from ?? todayIn(calendar)?.day ?? yearStart(calendar, 1);
				block.show(chosenView, start);
			};

			const stopEvents = host.events.onChange(draw);
			const stopCalendars = host.calendars.onChange(() => {
				drawnFor = "";
				draw();
				// Calendars read after the panel first asked (at startup, or a reload): ask again.
				panel.refresh();
			});
			return {
				shows: () => host.calendars.all().length > 0,
				update(next) {
					note = next;
					draw();
				},
				close() {
					stopEvents();
					stopCalendars();
					life.unload();
				},
			};
		},
	};
}

/** The note's date in words, or why it has none that can be used. */
function drawSummary(
	el: HTMLElement,
	host: ChroniclesSectionHost,
	file: TFile | null,
	event: ChronicleEvent | null,
	problem: string | null,
	stored: StoredCalendar | null
): void {
	el.empty();
	if (event && stored) {
		const calendar = stored.calendar;
		el.createDiv({ cls: "ac-side-when", text: event.end ? formatRange(calendar, event.start, event.end) : formatDate(calendar, event.start) });
		const facts = [calendar.name];
		if (event.end) facts.push(lengthInWords(calendar, event.to - event.from));
		if (event.repeat) facts.push(`repeats ${event.repeat.text}`);
		el.createDiv({ cls: "ac-side-facts", text: facts.join(" · ") });
		// The same days in the other calendars of its world.
		const others = host.calendars.all().filter((s) => s.calendar !== calendar && sameWorld(s.calendar, calendar));
		if (others.length) {
			const list = el.createEl("ul", { cls: "ac-side-worlds" });
			for (const other of others) {
				const shift = shiftBetween(calendar, other.calendar);
				if (shift === null) continue;
				const there = convertEvent(event, calendar, other.calendar, shift);
				const li = list.createEl("li");
				li.createSpan({ cls: "ac-side-world-name", text: other.calendar.name });
				li.createSpan({ text: whenIn(other.calendar, there.start, there.end) });
			}
		}
		return;
	}
	if (problem) {
		el.createDiv({ cls: "ac-side-problem", text: problem });
		return;
	}
	if (!file) {
		el.createDiv({ cls: "ac-side-facts", text: stored ? stored.calendar.name : "" });
		return;
	}
	const property = host.dateProperty();
	el.createDiv({ cls: "ac-side-facts", text: `This note has no date. Give it one with the ${property} property.` });
	const today = stored ? todayIn(stored.calendar) : null;
	if (!stored || !today) return;
	const words = formatDate(stored.calendar, today);
	const button = el.createEl("button", { cls: "ac-side-date", text: `Date it ${words}` });
	button.addEventListener("click", () => {
		void host.app.fileManager.processFrontMatter(file, (frontmatter: Record<string, unknown>) => {
			frontmatter[property] = words;
		});
	});
}

/** The events just before and after the note's, in its calendar. */
function drawAround(el: HTMLElement, host: ChroniclesSectionHost, event: ChronicleEvent | null, sourcePath: string): void {
	el.empty();
	if (!event) return;
	const stored = host.calendarNamed(event.calendar);
	if (!stored) return;
	// Its calendar's events, and the other calendars' of its world, converted.
	const all = worldEvents(stored.calendar, host.events.all(), (name) => host.calendars.get(name)?.calendar ?? null).sort(byTime);
	const at = all.findIndex((e) => e.path === event.path);
	if (at < 0) return;
	const before = all.slice(Math.max(0, at - AROUND), at);
	const after = all.slice(at + 1, at + 1 + AROUND);
	if (!before.length && !after.length) return;
	el.createDiv({ cls: "ac-side-heading", text: "Around then" });
	const list = el.createEl("ul", { cls: "ac-side-list" });
	const item = (e: ChronicleEvent, own = false): void => {
		const li = list.createEl("li", { cls: own ? "is-own" : "" });
		if (own) li.createSpan({ cls: "ac-side-own", text: e.title });
		else link(host.app, li, e, sourcePath);
		li.createSpan({ cls: "ac-when", text: whenIn(stored.calendar, e.start, e.end) });
	};
	for (const e of before) item(e);
	item(event, true);
	for (const e of after) item(e);
}

/** A link to an event's note, opened as any internal link is, with its hover preview. */
function link(app: App, parent: HTMLElement, event: ChronicleEvent, sourcePath: string): void {
	const a = parent.createEl("a", { cls: "internal-link ac-link", text: event.title, href: event.path, attr: { "data-href": event.path } });
	const hoverParent = { hoverPopover: null };
	a.addEventListener("click", (evt) => {
		evt.preventDefault();
		void app.workspace.openLinkText(event.path, sourcePath, Keymap.isModEvent(evt));
	});
	a.addEventListener("mouseover", (evt) => {
		app.workspace.trigger("hover-link", { event: evt, source: HOVER_SOURCE, hoverParent, targetEl: a, linktext: event.path, sourcePath });
	});
}
