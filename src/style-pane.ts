/**
 * A style's fields, as the style window and the block editor draw them: the saved
 * style a block follows, a switch between the fields of the view shown and every
 * view's, then each group of fields under its heading. Changes are made to the style
 * given, and told; the caller shows them and draws the pane again when asked.
 */

import { App, Notice, Setting } from "obsidian";
import type { PaletteStore } from "./kit/palette-store";
import { askText } from "./kit/ui/pickers";
import { UnderStyle, lookRows } from "./look-fields";
import { LOOK_GROUPS, Look, LookPlace, PLACE_NAMES } from "./views/look";
import type { StyleDraft } from "./views/render";

/** For a block's style: the saved styles it can follow, and making a new one. */
export interface SavedStyleChoice {
	names(): string[];
	get(name: string): Look | null;
	/** Why a name can't be a new saved style's, or null when it can. */
	nameProblem(name: string): string | null;
	create(name: string, look: Look): Promise<void>;
}

export interface StylePaneOptions {
	app: App;
	/** The style being changed: changed in place. */
	style: StyleDraft;
	/** What the block shows, so the pane offers what styles it; null for every field, always. */
	place: LookPlace | null;
	/** Whether every view's fields show, not only those of what the block shows. */
	everything: boolean;
	setEverything(on: boolean): void;
	/** The style of every block, under the one changed; null when that's the one changed. */
	vault: Look | null;
	/** For a block's style: the saved styles to follow. */
	saved?: SavedStyleChoice;
	fonts: () => string[];
	palette: PaletteStore | null;
	/** After each change; `redraw` when the pane should be drawn again to show it. */
	changed(redraw: boolean): void;
}

/** The styles under the one changed, nearest first: its saved style, then the vault's. */
function underOf(options: StylePaneOptions): UnderStyle[] {
	const under: UnderStyle[] = [];
	const name = options.style.saved;
	const saved = name ? options.saved?.get(name) : null;
	if (saved) under.push({ label: name, owner: `${name}'s`, look: saved });
	if (options.vault) under.push({ label: "the style of every block", owner: "the vault's", look: options.vault });
	return under;
}

export function drawStylePane(el: HTMLElement, options: StylePaneOptions): void {
	const { place, everything } = options;
	if (options.saved) drawSavedChoice(el, options, options.saved);
	if (place !== null) {
		const view = PLACE_NAMES[place];
		new Setting(el)
			.setName("Every view's style")
			.setDesc(
				everything
					? `Showing every style setting, with the views each changes. The block shows the ${view} view now.`
					: `Showing the style settings that change the ${view} view. Turn on to also set how the block looks in its other views.`
			)
			.addToggle((t) => t.setValue(everything).onChange((on) => options.setEverything(on)));
	}
	const rows = lookRows({
		places: everything,
		app: options.app,
		look: options.style.look,
		under: underOf(options),
		fonts: options.fonts,
		palette: options.palette,
		changed: (redraw) => options.changed(redraw),
	});
	for (const group of LOOK_GROUPS) {
		const shown = rows.filter((r) => r.field.group === group && (everything || (place !== null && r.field.places.includes(place))));
		if (!shown.length) continue;
		new Setting(el).setName(group).setHeading();
		for (const row of shown) {
			const setting = new Setting(el).setName(row.name).setDesc(row.desc);
			row.render(setting);
		}
	}
}

/** The saved style the block follows, and a button to save what it shows as a new one. */
function drawSavedChoice(el: HTMLElement, options: StylePaneOptions, choice: SavedStyleChoice): void {
	const style = options.style;
	const names = choice.names();
	const name = style.saved;
	const own = Object.keys(style.look).length;
	const setting = new Setting(el)
		.setName("Saved style")
		.setDesc(
			name
				? `This block follows ${name}, with ${own ? `${own === 1 ? "1 setting" : `${own} settings`} of its own over it` : "nothing of its own"}. Saved styles are in Settings → Anvil-Chronicles → Blocks.`
				: names.length
					? "A named style from Settings → Anvil-Chronicles → Blocks, for blocks to share: the fields below change this block only."
					: "None yet. Style this block, then save its style under a name for other blocks to follow."
		);
	if (names.length || name) {
		setting.addDropdown((d) => {
			d.addOption("", "None");
			for (const n of names) d.addOption(n, n);
			// A style deleted while a block still names it, kept so saving doesn't lose the line.
			if (name && !names.some((n) => n.toLowerCase() === name.toLowerCase())) d.addOption(name, `${name} (missing)`);
			d.setValue(names.find((n) => n.toLowerCase() === name.toLowerCase()) ?? name).onChange((value) => {
				style.saved = value;
				options.changed(true);
			});
		});
	}
	setting.addButton((b) =>
		b
			.setButtonText("Save as new style…")
			.setDisabled(own === 0)
			.onClick(async () => {
				const named = await askText(options.app, {
					title: "New style",
					label: "Name",
					desc: "Blocks follow it with a line: style: and its name.",
					placeholder: "Parchment",
					confirm: "Save",
					check: (value) => choice.nameProblem(value),
				});
				if (named === null) return;
				// What the block shows, its saved style and its own keys, kept as one style it now follows.
				const under = name ? (choice.get(name) ?? {}) : {};
				await choice.create(named, { ...under, ...style.look });
				style.saved = named;
				for (const key of Object.keys(style.look)) delete style.look[key as keyof Look];
				options.changed(true);
				new Notice(`Saved the style ${named}. Save the block for it to follow it.`);
			})
	);
}
