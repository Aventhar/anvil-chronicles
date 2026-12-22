/**
 * A block's style window: its look's fields, grouped, over the vault's look. The block
 * shows each change as it's made; Save writes the look into the block's lines, Cancel
 * puts the block back as it was.
 */

import { App, ButtonComponent, Modal, Setting } from "obsidian";
import type { PaletteStore } from "./kit/palette-store";
import { lookRows } from "./look-fields";
import { guardUnsaved, UnsavedGuard } from "./kit/ui/unsaved";
import { sameValue } from "./kit/same";
import { LOOK_GROUPS, Look, LookPlace, PLACE_NAMES } from "./views/look";

export interface LookModalOptions {
	/** The block's look now. */
	look: Look;
	/** What the block shows now: the window offers what styles it, or everything when asked. */
	place: LookPlace;
	/** The vault's, which the block's unset fields follow. */
	vault: Look;
	fonts: () => string[];
	palette: PaletteStore | null;
	/** Shows a look on the block while the window is open; null puts the block's own back. */
	preview: (look: Look | null) => void;
	save: (look: Look) => Promise<void>;
}

export class LookModal extends Modal {
	private draft: Look;
	private saved = false;
	private guard: UnsavedGuard;
	/** Every field, not only those the block's view uses. */
	private everything = false;

	constructor(
		app: App,
		private options: LookModalOptions
	) {
		super(app);
		this.draft = { ...options.look };
		this.guard = guardUnsaved(this, {
			changed: () => !sameValue(this.draft, this.options.look),
			save: () => this.saveAndClose(),
			message: "This block's style has changes that aren't saved.",
		});
	}

	onOpen(): void {
		this.modalEl.addClass("anvil-chronicles-modal", "ac-look-modal");
		this.titleEl.setText("Block style");
		this.draw();
	}

	private async saveAndClose(): Promise<void> {
		this.saved = true;
		await this.options.save({ ...this.draft });
		this.guard.leave();
		this.close();
	}

	onClose(): void {
		this.contentEl.empty();
		if (!this.saved) this.options.preview(null);
	}

	private draw(): void {
		const el = this.contentEl;
		const scroll = el.scrollTop;
		el.empty();
		const view = PLACE_NAMES[this.options.place];
		el.createDiv({
			cls: "setting-item-description ac-look-intro",
			text: "How this block looks. What you leave unset follows the vault's style, in Settings → Anvil-Chronicles → Style. It's saved as lines in the block.",
		});
		new Setting(el)
			.setName("Every view's settings")
			.setDesc(
				this.everything
					? `Showing every setting, with the views each changes. The block shows the ${view} view now.`
					: `Showing the settings that change the ${view} view. Turn on to also set how the block looks in its other views.`
			)
			.addToggle((t) =>
				t.setValue(this.everything).onChange((on) => {
					this.everything = on;
					this.draw();
				})
			);
		const rows = lookRows({
			places: this.everything,
			app: this.app,
			look: this.draft,
			under: this.options.vault,
			fonts: this.options.fonts,
			palette: this.options.palette,
			changed: (redraw) => {
				this.options.preview({ ...this.draft });
				if (redraw) this.draw();
			},
		});
		for (const group of LOOK_GROUPS) {
			const shown = rows.filter((r) => r.field.group === group && (this.everything || r.field.places.includes(this.options.place)));
			if (!shown.length) continue;
			new Setting(el).setName(group).setHeading();
			for (const row of shown) {
				const setting = new Setting(el).setName(row.name).setDesc(row.desc);
				row.render(setting);
			}
		}
		const buttons = el.createDiv({ cls: "modal-button-container" });
		new ButtonComponent(buttons).setButtonText("Clear all").onClick(() => {
			this.draft = {};
			this.options.preview({});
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
