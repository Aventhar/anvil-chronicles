/**
 * A block's timeline drawn as a list down the page: each event's date, then its name,
 * how long it lasted, how it repeats and, for one of another calendar, its date there.
 */

import { ChronicleEvent, ownWhen } from "../events/events";
import { lengthInWords } from "./layout";
import { DrawContext, emptyText, eventLink, paintEvent, timelineBounds, whenText } from "./parts";

export function renderTimeline(ctx: DrawContext, root: HTMLElement, events: ChronicleEvent[]): void {
	const { calendar } = ctx;
	const { from, to } = timelineBounds(root, calendar, ctx.spec);
	const shown = events.filter((e) => (from === null || e.to > from) && (to === null || e.from < to));
	if (!shown.length) {
		root.createDiv({ cls: "ac-empty", text: emptyText(calendar, ctx.host.dateProperty()) });
		return;
	}
	const line = root.createEl("ol", { cls: "ac-line" });
	for (const event of shown) {
		const item = line.createEl("li", { cls: "ac-event" });
		if (event.end) item.addClass("is-span");
		if (ctx.edit?.selected() === event.path) item.addClass("is-selected");
		paintEvent(item, event);
		item.createDiv({ cls: "ac-when", text: whenText(calendar, event) });
		const what = item.createDiv({ cls: "ac-what" });
		eventLink(ctx, what, event);
		if (event.end) what.createSpan({ cls: "ac-length", text: lengthInWords(calendar, event.to - event.from) });
		if (event.repeat) what.createSpan({ cls: "ac-repeats", text: event.repeat.text });
		if (event.source) what.createSpan({ cls: "ac-own-date", text: ownWhen(event) });
	}
}
