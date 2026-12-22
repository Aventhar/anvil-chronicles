/**
 * The style window: the style of every block, or a saved style, from Settings. A
 * block's own style is changed in the block editor, with the same fields (style-pane.ts). What it styles shows each change as it's
 * made; Save keeps it (in the block's lines, or in settings), Cancel puts things back
 * as they were. A block's window also picks the saved style the block follows, and
 * saves what it shows as a new one.
 */

import { App, ButtonComponent, Modal } from "obsidian";
import type { PaletteStore } from "./kit/palette-store";
import { descriptionsAsHelp } from "./kit/ui/fields";
import { guardUnsaved, UnsavedGuard } from "./kit/ui/unsaved";
import { sameValue } from "./kit/same";
import type { Look, LookPlace } from "./views/look";
import type { StyleDraft } from "./views/render";
import { SavedStyleChoice, drawStylePane } from "./style-pane";

export type { SavedStyleChoice } from "./style-pane";

export interface LookModalOptions {
	/** "Edit block style", "Edit Parchment". */
	title: string;
	/** A line under the title: what the style changes, and where else it's set. */
	intro: string;
	/** What the unsaved-changes question says. */
	unsaved: string;
	/** The style now: a block's saved style and its own keys; empty `saved` for the others. */
	style: StyleDraft;
	/** What the block shows now, so the window offers what styles it; null for every field. */
	place: LookPlace | null;
	/** The style of every block, under the one changed; null when that's the one changed. */
	vault: Look | null;
	/** For a block's style: the saved styles to follow. */
	saved?: SavedStyleChoice;
	fonts: () => string[];
	palette: PaletteStore | null;
	/** Shows a style while the window is open; null puts back the one saved. */
	preview: (style: StyleDraft | null) => void;
	save: (style: StyleDraft) => Promise<void>;
}

export class LookModal extends Modal {
	private draft: StyleDraft;
	private saved = false;
	private guard: UnsavedGuard;
	/** Every field, not only those the block's view uses. Always, without a view. */
	private everything: boolean;

	constructor(
		app: App,
		private options: LookModalOptions
	) {
		super(app);
		this.draft = { saved: options.style.saved, look: { ...options.style.look } };
		this.everything = options.place === null;
		this.guard = guardUnsaved(this, {
			changed: () => !sameValue(this.draft, this.options.style),
			save: () => this.saveAndClose(),
			message: options.unsaved,
		});
	}

	onOpen(): void {
		// Explanations sit in a "?" beside each name, so the window reads as a list of names.
		descriptionsAsHelp(this.contentEl);
		this.modalEl.addClass("anvil-chronicles-modal", "ac-look-modal");
		this.titleEl.setText(this.options.title);
		this.draw();
	}

	private async saveAndClose(): Promise<void> {
		this.saved = true;
		await this.options.save({ saved: this.draft.saved, look: { ...this.draft.look } });
		this.guard.leave();
		this.close();
	}

	onClose(): void {
		this.contentEl.empty();
		if (!this.saved) this.options.preview(null);
	}

	private showDraft(): void {
		this.options.preview({ saved: this.draft.saved, look: { ...this.draft.look } });
	}

	private draw(): void {
		const el = this.contentEl;
		const scroll = el.scrollTop;
		el.empty();
		el.createDiv({ cls: "setting-item-description ac-look-intro", text: this.options.intro });
		drawStylePane(el, {
			app: this.app,
			style: this.draft,
			place: this.options.place,
			everything: this.everything,
			setEverything: (on) => {
				this.everything = on;
				this.draw();
			},
			vault: this.options.vault,
			saved: this.options.saved,
			fonts: this.options.fonts,
			palette: this.options.palette,
			changed: (redraw) => {
				this.showDraft();
				if (redraw) this.draw();
			},
		});
		const buttons = el.createDiv({ cls: "modal-button-container" });
		new ButtonComponent(buttons).setButtonText("Clear all").onClick(() => {
			// The block's own fields; the saved style it follows is chosen above.
			this.draft = { saved: this.draft.saved, look: {} };
			this.showDraft();
			this.draw();
		});
		new ButtonComponent(buttons).setButtonText("Cancel").onClick(() => {
			this.guard.leave();
			this.close();
		});
		new ButtonComponent(buttons)
			.setButtonText("Save")
			.setCta()
			.onClick(() => void this.saveAndClose());
		el.scrollTop = scroll;
	}
}
