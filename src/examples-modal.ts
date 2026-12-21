/**
 * Installing the samples: where they go, chosen in a modal like Anvil-Landmarks' and
 * Anvil-Layouts', then written by the plugin. A file already there is kept.
 */

import { AbstractInputSuggest, App, Modal, Notice, Setting, TFolder } from "obsidian";
import { cleanFolder } from "./examples";

export interface ExampleReport {
	/** Notes written. */
	written: number;
	/** Files left as they were, because something was already at that path. */
	kept: string[];
	/** Whether the Reckoning of the Reach was added, the vault not having it. */
	calendarsAdded: string[];
	/** Whether the vault's own Reckoning of the Reach was put in the Reach's world, to line up with the Sailors' Count. */
	worldSet: boolean;
}

export interface ExampleInstaller {
	installExamples(folder: string): Promise<ExampleReport>;
	/** Where the samples are offered to go: Samples/Chronicles in the Anvil folder. */
	examplesFolder(): string;
}

/** Suggests the vault's folders as the box is typed in. */
class FolderSuggest extends AbstractInputSuggest<TFolder> {
	constructor(
		app: App,
		private input: HTMLInputElement
	) {
		super(app, input);
	}

	getSuggestions(query: string): TFolder[] {
		const lower = query.toLowerCase();
		return this.app.vault
			.getAllLoadedFiles()
			.filter((f): f is TFolder => f instanceof TFolder && !f.isRoot())
			.filter((f) => f.path.toLowerCase().includes(lower))
			.sort((a, b) => a.path.localeCompare(b.path));
	}

	renderSuggestion(folder: TFolder, el: HTMLElement): void {
		el.setText(folder.path);
	}

	selectSuggestion(folder: TFolder): void {
		this.setValue(folder.path);
		this.input.dispatchEvent(new Event("input"));
		this.close();
	}
}

export class ExamplesModal extends Modal {
	private folder: string;
	private busy = false;

	constructor(
		app: App,
		private plugin: ExampleInstaller,
		/** Opens the guide note once installed. */
		private openNote: (path: string) => void
	) {
		super(app);
		this.folder = plugin.examplesFolder();
	}

	onOpen(): void {
		this.titleEl.setText("Install samples");
		this.contentEl.createEl("p", {
			text:
				"A small invented history of the Reach, seventeen event notes from the Last of the Old Kings to the Spring Muster, " +
				"and a note called The Reach that shows them as timelines, a year, months and a day.",
		});
		this.contentEl.createEl("p", {
			text:
				"They're dated in the Reckoning of the Reach, which is added to your calendars if you don't have it. " +
				"They go in the folder you choose; a file already there by the same name is kept, not replaced.",
		});

		let install: HTMLButtonElement | null = null;
		new Setting(this.contentEl)
			.setName("Folder")
			.setDesc("A new folder is created if needed.")
			.addText((text) => {
				text.setValue(this.folder).onChange((value) => {
					this.folder = value;
					if (install) install.disabled = this.busy || !cleanFolder(value);
				});
				text.inputEl.addClass("ac-examples-folder");
				new FolderSuggest(this.app, text.inputEl);
			});

		new Setting(this.contentEl)
			.addButton((btn) => btn.setButtonText("Cancel").onClick(() => this.close()))
			.addButton((btn) => {
				install = btn.buttonEl;
				btn
					.setButtonText("Install")
					.setCta()
					.onClick(async () => {
						if (this.busy) return;
						this.busy = true;
						btn.setDisabled(true).setButtonText("Installing…");
						try {
							const folder = cleanFolder(this.folder);
							const report = await this.plugin.installExamples(folder);
							new Notice(describe(report, folder), 10000);
							this.close();
							this.openNote(`${folder}/The Reach.md`);
						} catch (err) {
							new Notice(`Couldn't install the samples: ${err instanceof Error ? err.message : String(err)}`);
							this.busy = false;
							btn.setDisabled(false).setButtonText("Install");
						}
					});
			});
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

function describe(report: ExampleReport, folder: string): string {
	const notes = report.written === 1 ? "1 note" : `${report.written} notes`;
	const parts = [`Installed the samples in ${folder}: ${notes} written`];
	if (report.kept.length) parts.push(`${report.kept.length} already there and kept`);
	if (report.calendarsAdded.length) parts.push(`${report.calendarsAdded.join(" and ")} added to your calendars`);
	if (report.worldSet) parts.push("your Reckoning of the Reach put in the world The Reach");
	return `${parts.join("; ")}.`;
}
