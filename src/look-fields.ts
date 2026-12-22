/**
 * The look's fields, shared by Settings (the vault's look) and a block's style window
 * (its own, over the vault's). Each field left unset follows what's under it: the
 * vault's look for a block, the theme for the vault. Rows are given as name,
 * description and a render, so Settings can list them as definitions and the window
 * draw them as Settings, as Anvil-Landmarks' look fields are.
 */

import { App, Notice, Setting } from "obsidian";
import { FontPickerModal, fontLabel } from "./kit/ui/font-picker";
import { ColorPickerModal, resolveColor } from "./kit/ui/color-picker";
import { colorReferencesIn } from "./kit/palette";
import type { PaletteStore } from "./kit/palette-store";
import { PictureFileModal } from "./picture-modal";
import { LOOK_FIELDS, Look, LookField, placesText, readLookValue } from "./views/look";

export interface LookRow {
	field: LookField;
	name: string;
	desc: string;
	render(setting: Setting): void;
}

export interface LookFieldsOptions {
	app: App;
	/** The look being changed: the vault's, or a block's. */
	look: Look;
	/** For a block's look, the vault's, which its unset fields follow; null for the vault's own. */
	under: Look | null;
	/** The Import fonts tool's families, offered first in the font picker. */
	fonts: () => string[];
	palette: PaletteStore | null;
	/** Whether to say which views each field changes. */
	places: boolean;
	/** Called after each change; `redraw` when the rows should be drawn again to show it. */
	changed: (redraw: boolean) => void;
}

/** A palette color by its name, anything else as written. */
function colorName(value: string, palette: PaletteStore | null): string {
	const refs = colorReferencesIn(value);
	if (refs.length !== 1 || refs[0].start !== 0 || refs[0].end !== value.length) return value;
	return palette?.find(refs[0].id)?.name ?? refs[0].fallback ?? value;
}

export function lookRows(options: LookFieldsOptions): LookRow[] {
	const { look, under, changed } = options;
	const back = under ? "Back to the vault's" : "Back to the theme's";
	/** What an unset field follows, in words. */
	const follows = (field: LookField, words: (value: string) => string): string => {
		const below = under?.[field.key];
		return below ? `the vault's, ${words(below)}` : field.theme;
	};
	const reset = (setting: Setting, field: LookField): void => {
		setting.addExtraButton((b) =>
			b
				.setIcon("rotate-ccw")
				.setTooltip(back)
				.setDisabled(look[field.key] === undefined)
				.onClick(() => {
					delete look[field.key];
					changed(true);
				})
		);
	};

	return LOOK_FIELDS.map((field): LookRow => {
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
					const swatch = setting.controlEl.createEl("button", { cls: "ac-swatch", attr: { "aria-label": `Pick ${field.name.toLowerCase()}` } });
					const shown = value ?? under?.[field.key] ?? "";
					swatch.style.setProperty("--ac-swatch", shown || "transparent");
					if (!shown) swatch.addClass("is-unset");
					swatch.addEventListener("click", (evt) => {
						evt.preventDefault();
						new ColorPickerModal(
							options.app,
							field.name,
							shown ? resolveColor(shown, swatch) : null,
							(picked) => {
								look[field.key] = picked;
								changed(true);
							},
							{ palette: options.palette }
						).open();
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
						const below = under?.[field.key];
						d.addOption("", below ? `The vault's: ${label(below)}` : `Default: ${field.theme}`);
						for (const [v, text] of field.choices ?? []) d.addOption(v, text);
						d.setValue(value ?? "").onChange((v) => {
							if (v) look[field.key] = v;
							else delete look[field.key];
							changed(true);
						});
					});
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
						t.inputEl.addEventListener("blur", () => {
							const text = t.getValue().trim();
							if (text === (value ?? "")) return;
							if (text) look[field.key] = text;
							else delete look[field.key];
							changed(true);
						});
					});
					setting.addExtraButton((b) =>
						b
							.setIcon("image")
							.setTooltip("Choose a picture")
							.onClick(() =>
								new PictureFileModal(options.app, "A picture for the background", (file) => {
									look[field.key] = file.path;
									changed(true);
								}).open()
							)
					);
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
							new FontPickerModal(options.app, options.fonts, (picked) => {
								look[field.key] = picked;
								changed(true);
							}).open();
						})
					);
					reset(setting, field);
				},
			};
		}
		return {
			field,
			name: field.name,
			desc: `${field.desc} From ${field.min} to ${field.max}. Empty follows ${follows(field, (v) => (field.kind === "percent" ? v : `${v} pixels`))}.`,
			render: (setting) => {
				setting.addText((t) => {
					t.inputEl.type = "number";
					t.inputEl.min = String(field.min);
					t.inputEl.max = String(field.max);
					t.inputEl.addClass("ac-number");
					t.setPlaceholder(under?.[field.key] ?? "")
						.setValue(value ?? "")
						.onChange((text) => {
							if (!text.trim()) {
								delete look[field.key];
								changed(false);
								return;
							}
							const read = readLookValue(field.key, text);
							if ("problem" in read) return;
							look[field.key] = read.value;
							changed(false);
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
			},
		};
	}
}
