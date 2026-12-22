/**
 * An `anvil-chronicles` block: a day, a week, a month, a year or a timeline of a
 * calendar, with the events of the notes it picks, in its style and frame, under a
 * strip with its title and toolbar. Redrawn when a calendar or its style changes, and
 * when an event it shows (or might) changes; moving between days, months and years,
 * and zooming a timeline, is the block's own, and isn't saved. The Anvil sidebar draws
 * its small calendar with the same class, and a block's own tab too.
 *
 * The views themselves are in calendar-views.ts, timeline-list.ts and
 * timeline-scale.ts; the toolbar in block-toolbar.ts.
 */

import { MarkdownRenderChild } from "obsidian";
import { isPicture } from "../kit/pictures";
import { pictureFrameCss } from "../kit/frames";
import { toolButton } from "../kit/ui/toolbar";
import type { Calendar } from "../calendar/model";
import type { StoredCalendar } from "../calendar/store";
import { parseDate, todayIn } from "../calendar/dates";
import { fromDay, yearStart } from "../calendar/reckon";
import type { EventChange } from "../events/index";
import { ChronicleEvent, byTime, matchesFilter, occurrencesBetween, worldEvents } from "../events/events";
import { BlockSpec, BlockView, TimelineStyle, dateProblem } from "./spec";
import { pageOf, weekSpan } from "./layout";
import { COMPACT_KEYS, Look, LookKey, LookPlace, lookClasses, lookVariables, patternOf, placeOf } from "./look";
import { DrawContext, EditHooks, MoonDetail, ViewHost } from "./parts";
import { pageSpan, renderDay, renderMonth, renderWeek, renderYear } from "./calendar-views";
import { renderTimeline } from "./timeline-list";
import { ScaleContext, ScaleWindow, renderScale } from "./timeline-scale";
import { BlockState, BlockTool, addViewTools, finishToolbar } from "./block-toolbar";
import { DrawnFor, changeReaches } from "./redraw";

export { HOVER_SOURCE, holidayLabel, litPath } from "./parts";
export type { EditHooks, EventSource, ToolbarPlace, ViewHost } from "./parts";

/** A style as a style window or the block editor changes it: the saved style it names, and its own keys over that. */
export interface StyleDraft {
	saved: string;
	look: Look;
}

/** Where a block is when its editor opens: what it shows, and where. */
export interface BlockShown {
	view: BlockView;
	style: TimelineStyle;
	focus: number | null;
}

/** How a block is drawn, besides its spec: the Anvil sidebar's small calendar, a block's own tab. */
export interface BlockOptions {
	/** Smaller, for a narrow panel. */
	compact?: boolean;
	/** Buttons above to switch between the day, month and year. */
	switcher?: boolean;
	/** Days to pick out, end exclusive: the note's own event, in the sidebar. */
	mark?: { from: number; to: number } | null;
	/** Told when the view or the day shown changes. */
	onMove?: (view: BlockView, day: number) => void;
	/** A button that opens the block editor, told what the block shows; none in the sidebar or the editor. */
	editBlock?: (shown: BlockShown) => void;
	/** A button to show the block in a tab of its own; none in the sidebar or in that tab. */
	openInTab?: () => void;
	/** In the block editor's preview: what its events do there. */
	edit?: EditHooks;
}

export class ChronicleBlock extends MarkdownRenderChild {
	/** What the toolbar changes, until the note is opened again. */
	private state: BlockState;
	/** Watches the scaled timeline's width, to draw it again when that changes. */
	private resize: ResizeObserver | null = null;
	/** What it drew last, to tell whether a change of events reaches it; null to draw again on any. */
	private drawnFor: DrawnFor | null = null;

	constructor(
		containerEl: HTMLElement,
		private host: ViewHost,
		private spec: BlockSpec,
		private sourcePath: string,
		private options: BlockOptions = {}
	) {
		super(containerEl);
		this.state = { view: spec.view, style: spec.style, holidays: spec.holidays, others: spec.others, focus: null, window: null };
	}

	onload(): void {
		this.render();
		this.register(this.host.calendars.onChange(() => this.render()));
		this.register(this.host.events.onChange((change) => this.eventsChanged(change)));
		this.register(this.host.onLookChange(() => this.render()));
		this.register(() => this.resize?.disconnect());
	}

	/**
	 * Draws it with other settings: the block editor's, as they're changed. The view and
	 * what shows follow them when they change; the day it's on and its zoom stay.
	 */
	update(spec: BlockSpec): void {
		const before = this.spec;
		this.spec = spec;
		const state = this.state;
		if (spec.view !== before.view) state.view = spec.view;
		if (spec.style !== before.style) state.style = spec.style;
		if (spec.holidays !== before.holidays) state.holidays = spec.holidays;
		if (spec.others !== before.others) state.others = spec.others;
		if (spec.calendar !== before.calendar || spec.date !== before.date) state.focus = null;
		if (spec.from !== before.from || spec.to !== before.to || spec.calendar !== before.calendar) state.window = null;
		this.render();
	}

	/** Brings days into sight: the day, week, month or year they start in, or a timeline to scale's window around them. */
	reveal(from: number, to: number): void {
		const state = this.state;
		if (state.view !== "timeline") {
			state.focus = from;
		} else if (state.style === "scale" && state.window) {
			const w = state.window;
			if (from >= w.start && to <= w.end) return;
			const span = Math.max(w.end - w.start, (to - from) * 1.5);
			const middle = (from + to) / 2;
			state.window = { start: middle - span / 2, end: middle + span / 2 };
		} else return;
		this.render();
	}

	/** Shows a view on a day: the sidebar's, when its note changes. */
	show(view: BlockView, day: number): void {
		this.state.view = view;
		this.state.focus = day;
		this.render();
	}

	/** Draws again only when an event it shows, or might, has changed. */
	private eventsChanged(change: EventChange): void {
		const drawn = this.drawnFor;
		if (change.all || !drawn || changeReaches(drawn, change.events, (name) => this.host.calendars.get(name)?.calendar ?? null)) this.render();
	}

	private stored(): StoredCalendar | null {
		return this.spec.calendar ? this.host.calendars.get(this.spec.calendar) : this.host.defaultCalendar();
	}

	/** The block's style: the saved style it names (or the one being tried), and its own keys over that. */
	private styleNow(): { under: Look; own: Look; saved: string; missing: boolean } {
		const vault = this.host.look();
		const saved = this.spec.savedStyle;
		const own = this.spec.look;
		const named = saved ? this.host.savedStyle(saved) : null;
		return { under: named ? { ...vault, ...named } : vault, own, saved, missing: Boolean(saved) && !named };
	}

	render(): void {
		const el = this.containerEl;
		const { compact } = this.options;
		const state = this.state;
		el.empty();
		this.resize?.disconnect();
		this.resize = null;
		this.drawnFor = null;
		const root = el.createDiv({ cls: ["anvil-chronicles", `ac-${state.view}`] });
		if (compact) root.addClass("ac-compact");
		const { under, own, saved, missing } = this.styleNow();
		const get = (key: LookKey): string | undefined => own[key] ?? under[key];
		root.setCssProps(lookVariables(under, own, compact ? COMPACT_KEYS : undefined));
		if (!compact) root.addClasses(lookClasses(under, own));
		if (this.options.edit) root.addClass("is-editing");
		if (!compact) this.drawFrame(root, get);
		// A picture and a grid, not in the sidebar's small calendar.
		const picture = compact ? null : this.pictureUrl(get("picture"));
		const pattern = !compact && patternOf(under, own) !== null;
		const backed = Boolean(picture || pattern || (!compact && get("background")));
		// A strip with the title and the toolbar, above or below; in the sidebar, the title alone.
		const strip = compact ? null : root.createDiv({ cls: "ac-strip" });
		if (this.spec.title) (strip ?? root).createDiv({ cls: "ac-block-title", text: this.spec.title });
		const bar = strip ? strip.createDiv({ cls: "ac-toolbar" }) : null;
		const problems = missing ? [`No saved style is named "${saved}". Saved styles are in Settings → Anvil-Chronicles → Blocks.`] : [];
		const stored = this.stored();
		if (!stored) {
			this.drawProblems(root, null, problems);
			const message = !this.host.calendars.ready
				? "Reading calendars…"
				: this.spec.calendar
					? `No calendar is named "${this.spec.calendar}". Calendars are in Settings → Anvil-Chronicles.`
					: "There's no calendar yet. Add one in Settings → Anvil-Chronicles.";
			root.createDiv({ cls: "ac-empty", text: message });
			if (strip && bar) finishToolbar(this.host.app, root, strip, bar, this.blockTools(), this.host.toolbarPlace() === "below");
			return;
		}
		const calendar = stored.calendar;
		const { folders, tags } = this.spec;
		// Its own events, and those of the other calendars of its world, converted.
		const events = worldEvents(
			calendar,
			this.host.events.all().filter((e) => matchesFilter(e, { calendar: e.calendar, folders, tags })),
			(name) => this.host.calendars.get(name)?.calendar ?? null,
			state.others
		).sort(byTime);
		if (state.focus === null) state.focus = this.startDay(calendar, events);
		this.drawProblems(root, calendar, problems);
		if (this.options.switcher) this.switcher(root);
		const actions = { render: () => this.render(), go: (view: BlockView, day: number) => this.go(view, day), step: (day: number) => this.step(day) };
		if (bar) addViewTools(bar, state, calendar, actions);
		// The view itself, with the background color, picture and grid behind it alone:
		// not behind the title, the toolbar or the block's frame.
		const stage = root.createDiv({ cls: "ac-stage" });
		if (backed) stage.addClass("has-back");
		if (picture) {
			stage.setCssProps({ "--ac-picture": `url("${picture.replace(/["\\]/g, "\\$&")}")` });
			stage.addClass("has-picture");
		}
		if (pattern) stage.addClass("has-pattern");
		const detail = get("moon-detail");
		const moonDetail: MoonDetail = detail === "magnify" || detail === "always" || detail === "none" ? detail : "hover";
		const ctx = this.context(calendar, bar !== null, Number(get("events-per-day") ?? 3), moonDetail);
		// Day, week, month and year show each time a repeating event falls, and the holidays.
		const each = (span: { start: number; end: number }): ChronicleEvent[] => occurrencesBetween(calendar, events, span.start, span.end, state.holidays);
		const shows = (span: { start: number; end: number } | null): void => {
			this.drawnFor = { calendar, folders, tags, others: state.others, span };
		};
		const focus = state.focus;
		if (state.view === "day") {
			const span = { start: focus, end: focus + 1 };
			shows(span);
			renderDay(ctx, stage, each(span), focus);
		} else if (state.view === "week") {
			const span = weekSpan(calendar, focus);
			shows(span);
			renderWeek(ctx, stage, each(span), span);
		} else if (state.view === "month") {
			const span = pageSpan(calendar, pageOf(calendar, fromDay(calendar, focus)));
			shows(span);
			renderMonth(ctx, stage, each(span), focus);
		} else if (state.view === "year") {
			const year = fromDay(calendar, focus).year;
			const span = { start: yearStart(calendar, year), end: yearStart(calendar, year + 1) };
			shows(span);
			renderYear(ctx, stage, each(span), focus);
		} else {
			shows(null);
			if (state.style === "scale") renderScale(this.scaleContext(ctx, bar, under, own), stage, events);
			else renderTimeline(ctx, stage, events);
		}
		if (strip && bar) finishToolbar(this.host.app, root, strip, bar, this.blockTools(), this.host.toolbarPlace() === "below");
	}

	/** What the views draw with. */
	private context(calendar: Calendar, hasToolbar: boolean, eventsPerDay: number, moonDetail: MoonDetail): DrawContext {
		return {
			host: this.host,
			spec: this.spec,
			calendar,
			sourcePath: this.sourcePath,
			owner: this,
			hasToolbar,
			go: (view, day) => this.go(view, day),
			step: (day) => this.step(day),
			marked: (day) => {
				const mark = this.options.mark;
				return !!mark && day >= mark.from && day < mark.to;
			},
			eventsPerDay,
			moonDetail,
			edit: this.options.edit ?? null,
		};
	}

	/** What the scaled timeline draws with: where it's looking, the toolbar for its zoom, its style's sizes. */
	private scaleContext(ctx: DrawContext, bar: HTMLElement | null, under: Look, own: Look): ScaleContext {
		const state = this.state;
		return {
			...ctx,
			vaultLook: under,
			look: own,
			get window(): ScaleWindow | null {
				return state.window;
			},
			set window(next: ScaleWindow | null) {
				state.window = next;
			},
			toolbarEl: bar,
			tool: (id, icon, label, run) => (bar ? toolButton(bar, { id, icon, label, run }) : null),
			observe: (observer) => {
				this.resize?.disconnect();
				this.resize = observer;
			},
		};
	}

	/** The block's own buttons, after the view's: its editor, its own tab. */
	private blockTools(): BlockTool[] {
		const tools: BlockTool[] = [];
		const { editBlock, openInTab } = this.options;
		if (editBlock) {
			const { view, style, focus } = this.state;
			tools.push({ id: "edit", icon: "pencil", label: "Edit block", run: () => editBlock({ view, style, focus }) });
		}
		if (openInTab) tools.push({ id: "external-link", icon: "external-link", label: "Open in tab", run: openInTab });
		return tools;
	}

	/** What it shows now, as its style sees it. */
	shownPlace(): LookPlace {
		return placeOf(this.state.view, this.state.style);
	}

	/** Shows what the block showed when its editor opened: the view and the day it was on. */
	showAsWas(shown: BlockShown): void {
		this.state.view = shown.view;
		this.state.style = shown.style;
		this.state.focus = shown.focus;
		this.render();
	}

	/**
	 * The block's frame: a border of its own when its color, thickness or line is set,
	 * a frame picture drawn as the suite draws them (kit pictureFrameCss), and room
	 * inside for either, or for its padding.
	 */
	private drawFrame(root: HTMLElement, get: (key: LookKey) => string | undefined): void {
		const width = get("border-width");
		const border = (get("border-color") ?? width ?? get("border-style")) !== undefined && width !== "0";
		if (border) root.addClass("has-border");
		const url = this.pictureUrl(get("frame-picture"));
		// Drawn in the border's own space when it has a thickness of its own, else in an invisible one.
		const ownWidth = border && width !== undefined;
		root.setCssProps(pictureFrameCss(url ? { url, slice: get("frame-slice"), width: ownWidth ? `${width}px` : undefined, repeat: get("frame-repeat") } : null, ownWidth));
		if (border || url || get("padding") !== undefined) root.addClass("has-frame");
	}

	/** Day, Week, Month and Year, to switch between, the one shown pressed. */
	private switcher(root: HTMLElement): void {
		const bar = root.createDiv({ cls: "ac-switcher" });
		for (const view of ["day", "week", "month", "year"] as const) {
			const b = bar.createEl("button", { text: view[0].toUpperCase() + view.slice(1), attr: { "aria-pressed": String(this.state.view === view) } });
			if (this.state.view === view) b.addClass("is-active");
			b.addEventListener("click", () => this.go(view, this.state.focus ?? 0));
		}
	}

	/** Where a month or year view opens: the block's date, today, or the first event. */
	private startDay(calendar: Calendar, events: ChronicleEvent[]): number {
		const given = this.spec.date ? parseDate(calendar, this.spec.date) : null;
		if (given) return given.day;
		return todayIn(calendar)?.day ?? events[0]?.from ?? yearStart(calendar, 1);
	}

	/**
	 * What's wrong with the block's lines, above what it shows: drawn each time, with
	 * its date checked against the calendar it's shown in, so a date that can't be read
	 * is said at once.
	 */
	private drawProblems(root: HTMLElement, calendar: Calendar | null, more: string[]): void {
		const problems = [...this.spec.problems, ...more];
		const date = calendar ? dateProblem(calendar, this.spec.date) : null;
		if (date) problems.push(date);
		if (!problems.length) return;
		const list = root.createEl("ul", { cls: "ac-problems" });
		for (const problem of problems) list.createEl("li", { text: problem });
	}

	private go(view: BlockView, day: number): void {
		this.state.view = view;
		this.state.focus = day;
		this.render();
		this.options.onMove?.(view, day);
	}

	/** Steps to another day, month or year of the same view. */
	private step(day: number): void {
		this.state.focus = day;
		this.render();
		this.options.onMove?.(this.state.view, day);
	}

	/** A picture's address, from a path or a link to it, or null when there's none such. */
	private pictureUrl(written: string | undefined): string | null {
		if (!written) return null;
		const link = written.replace(/^!?\[\[|\]\]$/g, "").split("|")[0].trim();
		const { app } = this.host;
		const file = app.metadataCache.getFirstLinkpathDest(link, this.sourcePath) ?? app.vault.getFileByPath(link);
		return file && isPicture(file.path) ? app.vault.getResourcePath(file) : null;
	}
}
