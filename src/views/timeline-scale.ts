/**
 * A block's timeline drawn to scale: a strip of dates in years, months or days to suit
 * the zoom, with its line, and each event in the first row with room, a dot or, for one
 * that lasted, a bar. Time runs across, or down; the strip sits before the events, after
 * them, or in the middle with events on both sides. Dragged to move along; zoomed with
 * its toolbar buttons, or Ctrl or Cmd and the scroll wheel. Where it's looking is the
 * block's, kept while the note is open.
 */

import { Platform } from "obsidian";
import { todayIn } from "../calendar/dates";
import type { ChronicleEvent } from "../events/events";
import { AxisPlace, crossLayout, packRows, ticksFor } from "./scale";
import { Look, lookNumber, lookValue } from "./look";
import { DrawContext, emptyText, eventLink, paintEvent, timelineBounds, whenText } from "./parts";

/** The days a scaled timeline shows, start to end. */
export interface ScaleWindow {
	start: number;
	end: number;
}

/** What the scaled timeline needs from its block, besides what every view does. */
export interface ScaleContext extends DrawContext {
	/** The vault's style and the block's, for the dot size and row height. */
	vaultLook: Look;
	look: Look;
	/** Where it's looking: null until first drawn, or after Fit. */
	window: ScaleWindow | null;
	/** A button in the block's toolbar, or null for a block without one. */
	tool(id: string, icon: string, label: string, run: () => void): HTMLElement | null;
	/** The toolbar, while it's filled: the zoom buttons go before its "what shows" button. */
	toolbarEl: HTMLElement | null;
	/** Watches the timeline's size, stopped when the block is drawn again or goes. */
	observe(observer: ResizeObserver): void;
}

/** The scaled timeline's height per row of events, in pixels, unless its style says. */
const ROW_HEIGHT = 26;
/** About how far apart its date marks are, in pixels: across, and down. */
const TICK_SPACING = 90;
const TICK_SPACING_DOWN = 48;
/** Its height when time runs down, unless its style says. */
const DOWN_HEIGHT = 480;
/** Room between the strip's line and the nearest events, and at the outer edge. */
const GAP = 12;
/** How far a pointer moves before a press on an event is a drag rather than a click. */
const DRAG_SLOP = 4;

/** Which way time runs, and where the strip of dates sits, as the block's style says. */
function shapeOf(ctx: ScaleContext): { down: boolean; place: AxisPlace; hidden: boolean } {
	const down = lookValue(ctx.vaultLook, ctx.look, "scale-direction") === "down";
	const place = lookValue(ctx.vaultLook, ctx.look, "axis-place");
	const hidden = lookValue(ctx.vaultLook, ctx.look, "event-names") === "hover";
	return { down, place: place === "middle" || place === "end" ? place : "start", hidden };
}

/** What an event's pinned label is known by, as it's drawn again. */
const keyOf = (event: ChronicleEvent): string => event.path || `${event.title}@${event.from}`;

/** The timeline's length along time, in pixels: its width across, its height down. */
const lengthOf = (frame: HTMLElement, down: boolean): number => (down ? frame.clientHeight : frame.clientWidth);

export function renderScale(ctx: ScaleContext, root: HTMLElement, events: ChronicleEvent[]): void {
	const { from, to } = timelineBounds(root, ctx.calendar, ctx.spec);
	const shown = events.filter((e) => (from === null || e.to > from) && (to === null || e.from < to));
	if (!shown.length) {
		root.createDiv({ cls: "ac-empty", text: emptyText(ctx.calendar, ctx.host.dateProperty()) });
		return;
	}
	const first = from ?? Math.min(...shown.map((e) => e.from));
	const last = to ?? Math.max(...shown.map((e) => e.to));
	const pad = Math.max(1, (last - first) * 0.04);
	const fit = { start: first - pad, end: last + pad };
	ctx.window ??= { ...fit };
	const { down } = shapeOf(ctx);

	const frame = root.createDiv({ cls: ["ac-scale", down ? "is-down" : "is-across"] });
	if (down) frame.style.setProperty("height", `${lookNumber(ctx.vaultLook, ctx.look, "scale-height") ?? DOWN_HEIGHT}px`);
	const draw = (): void => drawScale(ctx, frame, shown);
	// Where a pointer is along time, from 0 at the start to 1 at the end.
	const along = (evt: MouseEvent): number => {
		const box = frame.getBoundingClientRect();
		const length = down ? box.height : box.width;
		return length ? (down ? evt.clientY - box.top : evt.clientX - box.left) / length : 0.5;
	};
	const zoom = (factor: number, at = 0.5): void => {
		const w = ctx.window;
		if (!w) return;
		const span = clampSpan(w.end - w.start, factor, fit.end - fit.start);
		const center = w.start + (w.end - w.start) * at;
		ctx.window = { start: center - span * at, end: center + span * (1 - at) };
		draw();
	};
	// In the block's toolbar, after the view and before what shows.
	const before = ctx.toolbarEl?.querySelector<HTMLElement>('[data-anvil-item="show"]') ?? null;
	// Their ids are the icons they had when released.
	for (const [id, icon, label, run] of [
		["zoom-out", "zoom-out", "Zoom out", () => zoom(2)],
		["zoom-in", "zoom-in", "Zoom in", () => zoom(0.5)],
		[
			"maximize-2",
			"maximize",
			"Fit every event",
			() => {
				ctx.window = { ...fit };
				draw();
			},
		],
	] as const) {
		const b = ctx.tool(id, icon, label, run);
		if (b && before) before.before(b);
	}
	// Under the view, outside its background.
	// On phones and tablets a finger moves a timeline sideways, but scrolls the page past one that runs down.
	const touch = Platform.isMobile;
	const way = down ? "up or down (with a mouse; Shift and scroll)" : "sideways";
	const zooming = touch ? (down ? "use the buttons to zoom" : "pinch or use the buttons to zoom") : "Ctrl or Cmd and scroll to zoom";
	let hint: string;
	if (ctx.edit) {
		const along = touch && down ? "" : `Drag elsewhere ${way} to move along; `;
		const then = along ? zooming : zooming.charAt(0).toUpperCase() + zooming.slice(1);
		hint = `Drag an event to move it, or its bar's end to change how long it lasts; double-click to add one. ${along}${then}.`;
	} else if (touch && down) hint = "Use the buttons to zoom.";
	else hint = `Drag ${way} to move; ${zooming}.`;
	(root.parentElement ?? root).createDiv({ cls: "ac-scale-hint", text: hint });
	const edit = ctx.edit;
	if (edit) {
		// A double-click where there's no event adds one on that day.
		frame.addEventListener("dblclick", (evt) => {
			const w = ctx.window;
			if (!w || !lengthOf(frame, down) || (evt.target as HTMLElement).closest(".ac-scale-event.is-editable, .ac-link")) return;
			edit.create(Math.floor(w.start + along(evt) * (w.end - w.start)));
		});
	}

	// Ctrl or Cmd with the wheel, or a pinch, zooms where the pointer is; sideways (or with Shift), moves.
	frame.addEventListener(
		"wheel",
		(evt) => {
			const w = ctx.window;
			const length = lengthOf(frame, down);
			if (!w || !length) return;
			if (evt.ctrlKey || evt.metaKey) {
				evt.preventDefault();
				zoom(Math.exp(evt.deltaY * 0.01), along(evt));
				return;
			}
			const moves = down ? evt.shiftKey : Math.abs(evt.deltaX) > Math.abs(evt.deltaY) || evt.shiftKey;
			if (!moves) return;
			evt.preventDefault();
			const delta = down ? evt.deltaY || evt.deltaX : evt.shiftKey ? evt.deltaY : evt.deltaX;
			const by = (delta / length) * (w.end - w.start);
			ctx.window = { start: w.start + by, end: w.end + by };
			draw();
		},
		{ passive: false }
	);
	// Two fingers pinched together or apart zoom it about the point between them, across.
	// Down, fingers scroll the page past it.
	const touches = new Map<number, number>();
	let pinch: { spread: number; window: ScaleWindow; at: number } | null = null;
	// Set once a pinch starts, until the next touch: a finger left on it doesn't drag it then.
	let pinched = false;
	let pinchQueued = 0;
	const spread = (): number => {
		const [a = 0, b = 0] = [...touches.values()];
		return Math.max(Math.abs(a - b), 1);
	};
	if (!down) {
		frame.addEventListener("pointerdown", (evt) => {
			if (evt.pointerType !== "touch") return;
			if (!touches.size) pinched = false;
			touches.set(evt.pointerId, evt.clientX);
			if (touches.size !== 2 || !ctx.window) return;
			const box = frame.getBoundingClientRect();
			const [a = 0, b = 0] = [...touches.values()];
			pinch = { spread: spread(), window: ctx.window, at: box.width ? ((a + b) / 2 - box.left) / box.width : 0.5 };
			pinched = true;
			frame.removeClass("is-dragging");
		});
		frame.addEventListener("pointermove", (evt) => {
			if (!touches.has(evt.pointerId)) return;
			touches.set(evt.pointerId, evt.clientX);
			if (!pinch || touches.size < 2) return;
			const { window: w, at } = pinch;
			const span = clampSpan(w.end - w.start, pinch.spread / spread(), fit.end - fit.start);
			const center = w.start + (w.end - w.start) * at;
			ctx.window = { start: center - span * at, end: center + span * (1 - at) };
			if (pinchQueued) return;
			pinchQueued = frame.win.requestAnimationFrame(() => {
				pinchQueued = 0;
				draw();
			});
		});
		const lift = (evt: PointerEvent): void => {
			touches.delete(evt.pointerId);
			if (touches.size < 2) pinch = null;
		};
		frame.addEventListener("pointerup", lift);
		frame.addEventListener("pointercancel", lift);
	}

	// Dragged anywhere but on a link; in the block editor, an event dragged moves it.
	frame.addEventListener("pointerdown", (evt) => {
		if (evt.button !== 0) return;
		if (edit && dragEvent(ctx, frame, evt, down)) return;
		if ((evt.target as HTMLElement).closest("a")) return;
		// Down, a finger scrolls the page past it: moving through time is the mouse's and the pen's.
		if (down && evt.pointerType === "touch") return;
		const start = down ? evt.clientY : evt.clientX;
		const startWindow = ctx.window;
		const length = lengthOf(frame, down);
		if (!startWindow || !length) return;
		// A press that doesn't move selects the event it's on, or lets it go: its line, and its name when names are hidden.
		const pressed = (evt.target as HTMLElement).closest(".ac-scale-dot, .ac-scale-bar")?.closest<HTMLElement>(".ac-scale-event")?.dataset.key ?? "";
		capture(frame, evt.pointerId);
		frame.addClass("is-dragging");
		let queued = 0;
		const move = (e: PointerEvent): void => {
			if (pinched) return;
			const by = ((start - (down ? e.clientY : e.clientX)) / length) * (startWindow.end - startWindow.start);
			ctx.window = { start: startWindow.start + by, end: startWindow.end + by };
			if (queued) return;
			queued = frame.win.requestAnimationFrame(() => {
				queued = 0;
				draw();
			});
		};
		const stop = (e: PointerEvent): void => {
			frame.removeEventListener("pointermove", move);
			frame.removeClass("is-dragging");
			if (pinched || e.type !== "pointerup" || Math.abs((down ? e.clientY : e.clientX) - start) >= DRAG_SLOP) return;
			const pinned = pressed && frame.dataset.pinned !== pressed ? pressed : "";
			if (pinned === (frame.dataset.pinned ?? "")) return;
			frame.dataset.pinned = pinned;
			draw();
		};
		frame.addEventListener("pointermove", move);
		frame.addEventListener("pointerup", stop, { once: true });
		frame.addEventListener("pointercancel", stop, { once: true });
	});

	let size = "";
	const resize = new ResizeObserver(() => {
		const now = `${frame.clientWidth}x${frame.clientHeight}`;
		// Across, its height follows what's drawn: only its width matters.
		const key = down ? now : String(frame.clientWidth);
		if (key === size) return;
		size = key;
		draw();
	});
	resize.observe(frame);
	ctx.observe(resize);
	draw();
}

/** An event as it's placed: where it starts and ends along time, and its name's place and size. */
interface Laid {
	event: ChronicleEvent;
	/** Where it starts and ends along time, in pixels. */
	start: number;
	end: number;
	/** Across: its name's start along time, and whether it's before the event. */
	labelAt: number;
	flipped: boolean;
	/** Its name's width. */
	labelWidth: number;
}

function drawScale(ctx: ScaleContext, frame: HTMLElement, events: ChronicleEvent[]): void {
	const { calendar } = ctx;
	const { down, place, hidden } = shapeOf(ctx);
	// Drawn again as it's moved: where it's scrolled to sideways stays.
	const scrolled = frame.scrollLeft;
	frame.empty();
	const w = ctx.window;
	// Not laid out yet: drawn when it is, by the resize observer. In a PDF, a page's width.
	const length = lengthOf(frame, down) || (down ? DOWN_HEIGHT : 700);
	const breadth = (down ? frame.clientWidth : frame.clientHeight) || 700;
	if (!w) return;
	const perDay = length / (w.end - w.start);
	const at = (day: number): number => (day - w.start) * perDay;
	const side = down ? "top" : "left";

	// The strip of dates, and its marks.
	const strip = frame.createDiv({ cls: "ac-scale-axis" });
	for (const tick of ticksFor(calendar, w.start, w.end, Math.floor(length / (down ? TICK_SPACING_DOWN : TICK_SPACING)))) {
		const mark = strip.createDiv({ cls: "ac-tick", text: tick.label });
		if (tick.major) mark.addClass("is-major");
		mark.style.setProperty(side, `${at(tick.day)}px`);
	}
	// Bigger text needs more room: a minor mark's label that would run into its
	// neighbor's is left out, the mark itself kept. Year and other major labels stay.
	const marks = Array.from(strip.querySelectorAll<HTMLElement>(".ac-tick"));
	const keep = marks.map((m) => m.hasClass("is-major"));
	const extent = (m: HTMLElement): [number, number] => (down ? [m.offsetTop, m.offsetTop + m.offsetHeight + 2] : [m.offsetLeft, m.offsetLeft + m.offsetWidth + 6]);
	const clear = (i: number): boolean => {
		const [a, b] = extent(marks[i]);
		return marks.every((m, j) => j === i || !keep[j] || extent(m)[1] <= a || extent(m)[0] >= b);
	};
	// Not laid out (a PDF drawn before it's measured): every label stays. Down, the strip
	// has no width of its own until it's given one below, so the frame tells.
	const laidOut = (down ? frame.offsetWidth : strip.offsetWidth) > 0;
	if (!laidOut) keep.fill(true);
	for (let i = 0; i < marks.length; i++) if (!keep[i] && clear(i)) keep[i] = true;
	marks.forEach((m, i) => {
		if (keep[i]) return;
		m.setAttr("title", m.textContent ?? "");
		m.empty();
	});
	// Down, the strip is as wide as its widest date.
	// It only grows as it's moved along, so the timeline doesn't jump as dates of other widths come into view.
	const stripSize = down ? Math.max(laidOut ? Math.max(48, ...marks.map((m) => m.offsetWidth)) + 4 : 96, Number(frame.dataset.stripWidth) || 0) : strip.offsetHeight || 32;
	if (down) frame.dataset.stripWidth = String(stripSize);

	// Names are measured in the block's own font and size, so bigger text gets room.
	const probe = frame.createDiv({ cls: "ac-scale-label ac-scale-probe" });
	const probeLink = probe.createEl("a", { cls: "internal-link ac-link", text: "Hg" });
	const textHeight = Math.ceil(probeLink.getBoundingClientRect().height || 18);
	const probeStyle = frame.win.getComputedStyle(probeLink);
	const font = probeStyle.font;
	// A name's background has room at its sides, as wide as the name needs too.
	const namePad = (parseFloat(probeStyle.paddingLeft) || 0) + (parseFloat(probeStyle.paddingRight) || 0);
	probe.remove();
	const measure = frame.doc.createElement("canvas").getContext("2d");
	if (measure && font) measure.font = font;
	const nameWidth = (title: string): number => Math.ceil((measure && font ? measure.measureText(title).width : title.length * 7) + namePad);
	const dotSize = lookNumber(ctx.vaultLook, ctx.look, "dot-size") ?? 10;
	const line = lookNumber(ctx.vaultLook, ctx.look, "line-width") ?? 1;

	// Each event's reach along time, its name after it, to find it a row (or a column).
	// Every event, not only those in sight, so the timeline keeps its size as it's moved
	// along: it changes only as it's zoomed.
	// A name sits inside its bar when it fits there, else after it, so the bar's end doesn't cross it.
	const lead = (event: ChronicleEvent, length = Infinity, labelWidth = 0): number =>
		event.end ? (down || length >= labelWidth + 4 ? 4 : length + 6) : dotSize / 2 + 6;
	const reaches = events.map((event) => {
		const start = at(event.from);
		const end = event.end ? Math.max(at(event.to), start + 4) : start;
		// A name that shows when pointed at has its date below it, and is as wide as the wider.
		const labelWidth = Math.max(nameWidth(event.title), hidden ? nameWidth(whenText(calendar, event)) : 0) + 8;
		const laid: Laid = { event, start, end, labelAt: start + lead(event, end - start, labelWidth), flipped: false, labelWidth };
		// Names hidden until pointed at take no room: only the dot or the bar does.
		if (hidden) {
			const half = Math.max(dotSize, 4) / 2;
			return { item: laid, left: start - half, right: Math.max(end, start + half) };
		}
		// Down, its name is beside it, as tall as a line of text, centered on where it starts.
		if (down) return { item: laid, left: start - textHeight / 2, right: Math.max(end, start + textHeight / 2) };
		const barEnd = event.end ? end : start + dotSize / 2;
		return { item: laid, left: start, right: Math.max(barEnd, laid.labelAt + labelWidth) };
	});
	const { placed: all, rows } = packRows(reaches, down ? 4 : 8);
	// Only those in sight are drawn.
	const placed = all.filter((p) => p.item.event.to >= w.start && p.item.event.from <= w.end);
	if (hidden) {
		// A label that shows when pointed at: before its event near the far edge, after it elsewhere.
		for (const { item } of placed) {
			if (down) continue;
			const before = item.start - item.labelWidth - (item.event.end ? 4 : dotSize / 2 + 2);
			if (item.labelAt + item.labelWidth > length && before >= 0) {
				item.labelAt = before;
				item.flipped = true;
			}
		}
	} else if (!down) {
		// Across, a name keeps in sight while its bar runs on past the left edge, and goes
		// before its event near the right edge: each only where its row has room.
		const byRow = new Map<number, typeof all>();
		for (const p of all) byRow.set(p.row, [...(byRow.get(p.row) ?? []), p]);
		for (const row of byRow.values()) {
			row.sort((a, b) => a.left - b.left);
			row.forEach((p, i) => {
				const { item } = p;
				if (item.event.to < w.start || item.event.from > w.end) return;
				const next = row[i + 1]?.left ?? Infinity;
				const prev = row[i - 1]?.right ?? -Infinity;
				if (item.start < 0) item.labelAt = Math.max(item.labelAt, Math.min(lead(item.event), next - item.labelWidth - 8));
				const before = item.start - item.labelWidth - (item.event.end ? 4 : dotSize / 2 + 2);
				if (item.labelAt + item.labelWidth > length && before >= 0 && before >= prev + 8) {
					item.labelAt = before;
					item.flipped = true;
				}
			});
		}
	}

	// Across, every row is as tall; down, each column is as wide as its widest name.
	const rowHeight = lookNumber(ctx.vaultLook, ctx.look, "row-height") ?? Math.max(ROW_HEIGHT, textHeight + 8, dotSize + 8);
	const barSize = lookNumber(ctx.vaultLook, ctx.look, "bar-height");
	const marker = down ? Math.max(dotSize, barSize ?? 12) : 0;
	const sizes = Array.from({ length: Math.max(1, rows) }, (_, row) =>
		down ? Math.max(marker + 8, ...all.filter((p) => p.row === row).map((p) => marker + 10 + (hidden ? 0 : p.item.labelWidth))) : rowHeight
	);
	frame.style.setProperty("--ac-row", `${rowHeight}px`);
	const gaps = { events: lookNumber(ctx.vaultLook, ctx.look, "line-gap") ?? GAP, dates: lookNumber(ctx.vaultLook, ctx.look, "axis-gap") ?? 0 };
	const layout = crossLayout(sizes, place, stripSize, line, gaps.events, gaps.dates);
	// Down, a narrower stack sits at the right edge with the strip there, or centered with it in the middle;
	// a wider one scrolls sideways, first showing the strip.
	const shift = down ? (place === "end" ? Math.max(0, breadth - layout.total) : place === "middle" ? Math.max(0, (breadth - layout.total) / 2) : 0) : 0;
	const reach = Math.max(breadth, layout.total + shift);
	const cross = down ? "left" : "top";
	if (!down) frame.style.setProperty("height", `${layout.total}px`);
	strip.style.setProperty(cross, `${layout.strip + shift}px`);
	if (down) strip.style.setProperty("width", `${stripSize}px`);
	for (const where of layout.lines) {
		frame.createDiv({ cls: "ac-scale-line" }).style.setProperty(cross, `${where + shift}px`);
	}

	// Year marks and today, across everything, under the strip.
	const across = (el: HTMLElement): void => {
		if (down) el.style.setProperty("width", `${reach}px`);
	};
	// Down, as wide as every column, even with none in sight, so it scrolls the same.
	if (down) across(frame.createDiv({ cls: "ac-scale-spacer" }));
	for (const tick of strip.querySelectorAll<HTMLElement>(".ac-tick.is-major")) {
		const rule = frame.createDiv({ cls: "ac-scale-rule" });
		rule.style.setProperty(side, tick.style.getPropertyValue(side));
		across(rule);
	}
	const today = todayIn(calendar);
	if (today && today.day >= w.start && today.day <= w.end) {
		const now = frame.createDiv({ cls: "ac-scale-now", attr: { "aria-label": "Today" } });
		now.style.setProperty(side, `${at(today.day + 0.5)}px`);
		across(now);
	}
	// The selected event's line: the one picked out in the block editor, else the one clicked or tapped.
	const picked = ctx.edit ? ctx.edit.selected() : (frame.dataset.pinned ?? "");
	const chosen = picked ? events.find((e) => (ctx.edit ? e.path : keyOf(e)) === picked) : undefined;
	if (chosen) {
		for (const day of chosen.end ? [chosen.from, chosen.to] : [chosen.from + 0.5]) {
			if (day < w.start || day > w.end) continue;
			const mark = frame.createDiv({ cls: "ac-scale-picked", attr: { "aria-label": `Selected: ${chosen.title}` } });
			mark.style.setProperty(side, `${at(day)}px`);
			across(mark);
		}
	}
	if (down && reach > breadth && frame.dataset.scrolled !== place) {
		// Once for each placement, so it's left where it's scrolled to as it's dragged.
		frame.dataset.scrolled = place;
		frame.scrollLeft = place === "end" ? reach - breadth : place === "middle" ? Math.max(0, layout.strip + stripSize / 2 - breadth / 2) : 0;
	} else if (down) frame.scrollLeft = scrolled;

	const edit = ctx.edit;
	for (const { item, row } of placed) {
		const { event, start, end, labelAt, flipped, labelWidth } = item;
		const lane = layout.lanes[row];
		const size = sizes[row];
		const el = frame.createDiv({ cls: ["ac-scale-event", event.end ? "is-span" : "is-point"] });
		el.style.setProperty(cross, `${lane.offset + shift}px`);
		el.style.setProperty(down ? "width" : "height", `${size}px`);
		// Its name and date in a tooltip, unless they show in its popup.
		if (!hidden) el.setAttr("title", `${event.title}\n${whenText(calendar, event)}`);
		el.dataset.key = keyOf(event);
		if (frame.dataset.pinned === el.dataset.key) el.addClass("is-pinned");
		paintEvent(el, event);
		const editable = edit?.canDrag(event) ?? false;
		if (editable) {
			el.addClass("is-editable");
			el.dataset.path = event.path;
		}
		if (edit?.selected() === event.path) el.addClass("is-selected");
		// Down, a column's dots and bars run by the strip, its names beyond them; before the strip, mirrored.
		const middle = down ? (lane.before ? size - marker / 2 - 4 : marker / 2 + 4) : 0;
		if (down) el.style.setProperty("--ac-mark-at", `${middle}px`);
		if (event.end) {
			const bar = el.createDiv({ cls: "ac-scale-bar" });
			bar.style.setProperty(side, `${start}px`);
			bar.style.setProperty(down ? "height" : "width", `${Math.max(end - start, 4)}px`);
			if (editable) bar.createDiv({ cls: "ac-scale-handle", attr: { "aria-label": "Drag to change when it ends" } });
		} else {
			el.createDiv({ cls: "ac-scale-dot" }).style.setProperty(side, `${start}px`);
		}
		const label = el.createDiv({ cls: "ac-scale-label" });
		if (hidden) label.addClass("is-popup");
		if (down) {
			// Kept in sight while its bar runs on past the top.
			const top = Math.max(0, Math.min(start, length - textHeight / 2)) - textHeight / 2;
			label.style.setProperty("top", `${Math.max(0, top)}px`);
			label.style.setProperty("line-height", `${textHeight}px`);
			const room = size - marker - 10;
			if (lane.before) label.style.setProperty("right", `${size - middle + marker / 2 + 6}px`);
			else label.style.setProperty("left", `${middle + marker / 2 + 6}px`);
			label.style.setProperty("max-width", `${Math.max(room, labelWidth)}px`);
			if (lane.before) label.addClass("is-before");
		} else {
			// The name keeps in sight while its bar runs on past the left edge.
			if (flipped) label.addClass("is-before");
			label.style.setProperty("left", `${labelAt}px`);
		}
		eventLink(ctx, label, event);
		if (hidden) label.createDiv({ cls: "ac-scale-when", text: whenText(calendar, event) });
	}
}

/**
 * In the block editor, a press on an event that can move: dragged, the event follows
 * the pointer and moves by the days it was dragged; on the end of its bar, the bar
 * stretches and its end moves. A press without a drag is left to the click, which
 * picks it out. Returns whether the press was on such an event.
 */
function dragEvent(ctx: ScaleContext, frame: HTMLElement, evt: PointerEvent, down: boolean): boolean {
	const edit = ctx.edit;
	const target = evt.target as HTMLElement;
	const el = target.closest<HTMLElement>(".ac-scale-event.is-editable");
	const w = ctx.window;
	const length = lengthOf(frame, down);
	const path = el?.dataset.path;
	if (!edit || !el || !path || !w || !length) return false;
	const stretch = target.closest(".ac-scale-handle") !== null;
	const bar = el.querySelector<HTMLElement>(".ac-scale-bar");
	const barLength = (down ? bar?.offsetHeight : bar?.offsetWidth) ?? 0;
	const perDay = length / (w.end - w.start);
	const pointer = (e: PointerEvent): number => (down ? e.clientY : e.clientX);
	const start = pointer(evt);
	let moved = false;
	capture(frame, evt.pointerId);
	evt.preventDefault();
	const move = (e: PointerEvent): void => {
		const by = pointer(e) - start;
		if (!moved && Math.abs(by) < DRAG_SLOP) return;
		moved = true;
		el.addClass("is-dragged");
		if (stretch && bar) bar.style.setProperty(down ? "height" : "width", `${Math.max(4, barLength + by)}px`);
		else el.style.setProperty("transform", down ? `translateY(${by}px)` : `translateX(${by}px)`);
	};
	const stop = (e: PointerEvent): void => {
		frame.removeEventListener("pointermove", move);
		frame.removeEventListener("pointerup", stop);
		frame.removeEventListener("pointercancel", stop);
		if (!moved) {
			edit.select(path);
			return;
		}
		const days = Math.round((pointer(e) - start) / perDay);
		el.removeClass("is-dragged");
		el.style.removeProperty("transform");
		if (days === 0) {
			// Not dragged a whole day: back where it was.
			bar?.style.setProperty(down ? "height" : "width", `${barLength}px`);
			return;
		}
		if (stretch) edit.stretch(path, days);
		else edit.move(path, days);
	};
	frame.addEventListener("pointermove", move);
	frame.addEventListener("pointerup", stop);
	frame.addEventListener("pointercancel", stop);
	return true;
}

/** Keeps a pointer's moves coming to the timeline as it leaves it; a pointer the browser won't hand over is left be. */
function capture(frame: HTMLElement, pointer: number): void {
	try {
		frame.setPointerCapture(pointer);
	} catch {
		// Nothing to do: its moves still come while it's over the timeline.
	}
}

/** A span zoomed by a factor, kept between three days and a hundred times every event's. */
export function clampSpan(span: number, factor: number, all: number): number {
	return Math.min(Math.max(span * factor, 3), Math.max(all * 100, 3));
}
