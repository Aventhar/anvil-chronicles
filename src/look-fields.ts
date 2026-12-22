/**
 * The style's fields, for the style window and the block editor: the vault's style, a saved style over it,
 * or a block's own over its saved style and the vault's. Each field left unset follows
 * what's under it, and the theme under everything. Rows are given as name, description
 * and a render, as Anvil-Landmarks' style fields are. Fields that change nothing as
 * things stand (the grid's, with no grid; a picture's, with no picture) aren't given.
 */

import { App, Notice, Setting } from "obsidian";
import { FontPickerModal, fontLabel } from "./kit/ui/font-picker";
import { addColorSwatch, addPictureButton, addResetButton, colorName } from "./kit/ui/fields";
import type { PaletteStore } from "./kit/palette-store";
import { LOOK_FIELDS, Look, LookField, lookFieldApplies, placesText, readLookValue } from "./views/look";

export interface LookRow {
	field: LookField;
	name: string;
	desc: string;
	render(setting: Setting): void;
}

/** A style under the one being changed, which its unset fields follow. */
export interface UnderStyle {
	/** In "Back to …": "the vault's style", "Parchment". */
	label: string;
	/** In "Following …": "the vault's", "Parchment's". */
	owner: string;
	look: Look;
}

/** The styles under one, nearest first, as one style: what its unset fields show. */
export function mergeUnder(under: readonly UnderStyle[]): Look {
	return Object.assign({}, ...[...under].reverse().map((u) => u.look)) as Look;
}

export interface LookFieldsOptions {
	app: App;
	/** The style being changed: the vault's, a saved style, or a block's. */
	look: Look;
	/** The styles under it, nearest first; none for the vault's own, which follows the theme. */
	under: readonly UnderStyle[];
	/** The Import fonts tool's families, offered first in the font picker. */
	fonts: () => string[];
	palette: PaletteStore | null;
	/** Whether to say which views each field changes. */
	places: boolean;
	/** Called after each change; `redraw` when the rows should be drawn again to show it. */
	changed: (redraw: boolean) => void;
}

/** Where the palette is kept, for the color picker's hint. */
const PALETTE_HOME = "Settings → Anvil-Chronicles → Colors";

export function lookRows(options: LookFieldsOptions): LookRow[] {
	const { look, changed } = options;
	const under = options.under.length ? mergeUnder(options.under) : null;
	const back = options.under.length ? `Back to ${options.under[0].label}` : "Back to the theme's";
	/** What an unset field follows, in words. */
	const follows = (field: LookField, words: (value: string) => string): string => {
		const from = options.under.find((u) => u.look[field.key] !== undefined);
		return from ? `${from.owner}, ${words(from.look[field.key] ?? "")}` : field.theme;
	};
	/** Every field has one, shown while the field is set. */
	const reset = (setting: Setting, field: LookField): void =>
		addResetButton(setting, back, look[field.key] !== undefined, () => {
			delete look[field.key];
			changed(true);
		});

	return LOOK_FIELDS.filter((field) => lookFieldApplies(field.key, look, under)).map((field): LookRow => {
		const row = lookRow(field);
		const where = options.places ? placesText(field) : "";
		return where ? { ...row, desc: `${where} ${row.desc}` } : row;
	});

	function lookRow(field: LookField): LookRow {
		const value = look[field.key];
		if (field.kind === "color") {
			const name = (v: string): string => colorName(v, options.palette);
			return {
				field,
				name: field.name,
				desc: `${field.desc} ${value ? `Now ${name(value)}.` : `Following ${follows(field, name)}.`}`,
				render: (setting) => {
					addColorSwatch(setting, {
						app: options.app,
						title: field.name,
						value: value ?? "",
						unset: under?.[field.key] ?? "transparent",
						palette: options.palette,
						paletteHome: PALETTE_HOME,
						pick: (picked) => {
							look[field.key] = picked;
							changed(true);
						},
					});
					reset(setting, field);
				},
			};
		}
		if (field.kind === "choice") {
			const label = (v: string): string => field.choices?.find(([c]) => c === v)?.[1].split(",")[0] ?? v;
			return {
				field,
				name: field.name,
				desc: `${field.desc} ${value ? "" : `Following ${follows(field, label)}.`}`.trim(),
				render: (setting) => {
					setting.addDropdown((d) => {
						const from = options.under.find((u) => u.look[field.key] !== undefined);
						const owner = from ? from.owner[0].toUpperCase() + from.owner.slice(1) : "";
						d.addOption("", from ? `${owner}: ${label(from.look[field.key] ?? "")}` : `Default: ${field.theme}`);
						for (const [v, text] of field.choices ?? []) d.addOption(v, text);
						d.setValue(value ?? "").onChange((v) => {
							if (v) look[field.key] = v;
							else delete look[field.key];
							changed(true);
						});
					});
					reset(setting, field);
				},
			};
		}
		if (field.kind === "picture") {
			return {
				field,
				name: field.name,
				desc: `${field.desc} ${value ? `Now ${value}.` : `Following ${follows(field, (v) => v)}.`}`,
				render: (setting) => {
					setting.addText((t) => {
						t.setPlaceholder(under?.[field.key] ?? "Pictures/parchment.jpg").setValue(value ?? "");
						t.inputEl.setAttr("aria-label", field.name);
						t.inputEl.addEventListener("blur", () => {
							const text = t.getValue().trim();
							if (text === (value ?? "")) return;
							if (text) look[field.key] = text;
							else delete look[field.key];
							changed(true);
						});
					});
					addPictureButton(setting, options.app, (file) => {
						look[field.key] = file.path;
						changed(true);
					});
					reset(setting, field);
				},
			};
		}
		if (field.kind === "slice") {
			return {
				field,
				name: field.name,
				desc: `${field.desc} Empty follows ${follows(field, (v) => v)}.`,
				render: (setting) => {
					setting.addText((t) => {
						t.setPlaceholder(under?.[field.key] ?? field.theme).setValue(value ?? "");
						t.inputEl.addClass("ac-number");
						t.inputEl.setAttr("aria-label", field.name);
						t.inputEl.addEventListener("blur", () => {
							const text = t.getValue().trim();
							if (text === (value ?? "")) return;
							const read = text ? readLookValue(field.key, text) : null;
							if (read && "problem" in read) {
								new Notice(read.problem);
								t.setValue(value ?? "");
								return;
							}
							if (read) look[field.key] = read.value;
							else delete look[field.key];
							changed(true);
						});
					});
					reset(setting, field);
				},
			};
		}
		if (field.kind === "font") {
			return {
				field,
				name: field.name,
				desc: `${field.desc} ${value ? `Now ${fontLabel(value)}.` : `Following ${follows(field, fontLabel)}.`} Fonts from Anvil-Tools' Import fonts tool come first.`,
				render: (setting) => {
					setting.addButton((b) =>
						b.setButtonText(value ? fontLabel(value) : "Choose…").onClick(() => {
							new FontPickerModal(
								options.app,
								options.fonts,
								(picked) => {
									look[field.key] = picked;
									changed(true);
								},
								value ?? ""
							).open();
						})
					);
					reset(setting, field);
				},
			};
		}
		return {
			field,
			name: field.name,
			desc: `${field.desc} From ${field.min} to ${field.max}. Empty follows ${follows(field, (v) => (field.kind === "size" ? `${v} pixels` : v))}.`,
			render: (setting) => {
				// Its reset button shows while it's set: shown or hidden as it's typed, not redrawn, so focus stays.
				let resetEl: Element | null = null;
				const set = (): void => {
					resetEl?.toggleClass("anvil-hidden", look[field.key] === undefined);
					changed(false);
				};
				setting.addText((t) => {
					t.inputEl.type = "number";
					t.inputEl.min = String(field.min);
					t.inputEl.max = String(field.max);
					t.inputEl.addClass("ac-number");
					t.inputEl.setAttr("aria-label", field.name);
					t.setPlaceholder(under?.[field.key] ?? "")
						.setValue(value ?? "")
						.onChange((text) => {
							if (!text.trim()) {
								delete look[field.key];
								set();
								return;
							}
							const read = readLookValue(field.key, text);
							if ("problem" in read) return;
							look[field.key] = read.value;
							set();
						});
					t.inputEl.addEventListener("blur", () => {
						const text = t.getValue().trim();
						const read = text ? readLookValue(field.key, text) : null;
						if (read && "problem" in read) {
							new Notice(read.problem);
							t.setValue(look[field.key] ?? "");
						}
					});
				});
				reset(setting, field);
				resetEl = setting.controlEl.lastElementChild;
			},
		};
	}
}
