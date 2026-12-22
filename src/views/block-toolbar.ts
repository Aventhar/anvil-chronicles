/**
 * A block's toolbar: the view, today and what shows first (the scaled timeline adds
 * its zoom), then the block's own buttons, its style and settings and its own tab.
 * The suite's buttons (kit toolButton), in the order the person drags them into, the
 * same on every block.
 */

import { App, Menu } from "obsidian";
import { makeReorderable } from "../kit/ui/reorder";
import { toolButton } from "../kit/ui/toolbar";
import type { Calendar } from "../calendar/model";
import { todayIn } from "../calendar/dates";
import type { BlockView, TimelineStyle } from "./spec";
import type { ScaleWindow } from "./timeline-scale";

/** What the toolbar changes on a block, until the note is opened again: none of it is saved. */
export interface BlockState {
	view: BlockView;
	style: TimelineStyle;
	holidays: boolean;
	others: boolean;
	/** The day the day, week, month or year view is on; null until first drawn. */
	focus: number | null;
	/** The days the scaled timeline shows; null until first drawn, or fitted. */
	window: ScaleWindow | null;
}

/** What the toolbar's buttons do to their block. */
export interface ToolbarActions {
	render(): void;
	go(view: BlockView, day: number): void;
	step(day: number): void;
}

/** A button the block adds after the view's: its style, its settings, its own tab. */
export interface BlockTool {
	id: string;
	icon: string;
	label: string;
	run: () => void;
}

/** The order buttons are dragged into, kept for every block. */
const ORDER_KEY = "anvil-chronicles.block-toolbar";

/** The buttons every view has: the view, today, what shows. */
export function addViewTools(bar: HTMLElement, state: BlockState, calendar: Calendar, actions: ToolbarActions): void {
	const viewName = state.view === "timeline" ? (state.style === "scale" ? "Timeline to scale" : "Timeline") : state.view[0].toUpperCase() + state.view.slice(1);
	toolButton(bar, {
		id: "view",
		icon: "chevron-down",
		label: "Switch view, until the note is opened again",
		text: viewName,
		run: (evt) => {
			const menu = new Menu();
			const pick = (title: string, view: BlockView, style?: TimelineStyle): void => {
				menu.addItem((item) =>
					item
						.setTitle(title)
						.setChecked(state.view === view && (!style || state.style === style))
						.onClick(() => {
							if (style) state.style = style;
							actions.go(view, state.focus ?? 0);
						})
				);
			};
			pick("Day", "day");
			pick("Week", "week");
			pick("Month", "month");
			pick("Year", "year");
			menu.addSeparator();
			pick("Timeline", "timeline", "list");
			pick("Timeline to scale", "timeline", "scale");
			menu.showAtMouseEvent(evt);
		},
	});
	const today = todayIn(calendar);
	if (today && !(state.view === "timeline" && state.style === "list")) {
		toolButton(bar, {
			id: "today",
			icon: "calendar-check",
			label: "Go to today",
			run: () => {
				if (state.view !== "timeline") return actions.step(today.day);
				const w = state.window;
				if (!w) return;
				const half = (w.end - w.start) / 2;
				state.window = { start: today.day + 0.5 - half, end: today.day + 0.5 + half };
				actions.render();
			},
		});
	}
	toolButton(bar, {
		id: "show",
		icon: "eye",
		label: "Choose what shows",
		run: (evt) => {
			const menu = new Menu();
			const toggle = (title: string, key: "holidays" | "others"): void => {
				menu.addItem((item) =>
					item
						.setTitle(title)
						.setChecked(state[key])
						.onClick(() => {
							state[key] = !state[key];
							actions.render();
						})
				);
			};
			if (state.view !== "timeline") toggle("Holidays", "holidays");
			toggle("Other calendars' events", "others");
			menu.showAtMouseEvent(evt);
		},
	});
}

/**
 * Adds the block's own buttons, puts every button in the person's order, and the strip
 * in its place: below the block when the settings say so. A toolbar left empty goes.
 */
export function finishToolbar(app: App, root: HTMLElement, strip: HTMLElement, bar: HTMLElement, tools: BlockTool[], below: boolean): void {
	for (const tool of tools) toolButton(bar, tool);
	if (!bar.childElementCount) bar.remove();
	else makeReorderable(app, bar, ORDER_KEY);
	if (below) {
		root.append(strip);
		root.addClass("ac-strip-below");
	}
}
