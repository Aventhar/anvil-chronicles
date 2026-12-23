/**
 * Where the block editor lives: a dialog over the workspace, or a tab (a window is a
 * tab in a window of its own), as Settings → Blocks says, like Anvil-Landmarks' scene
 * editor.
 *
 * Unsaved changes are never closed away without asking. A dialog asks before it
 * closes, with the kit's guardUnsaved: every way of closing it (Escape, its close
 * button, a click outside) comes through close(). A tab or window can't be stopped
 * from closing, so it asks just after: Save writes the changes, Keep editing opens the
 * editor again with them, and only Discard lets them go.
 */

import { App, ItemView, Modal, ViewStateResult, WorkspaceLeaf } from "obsidian";
import { guardUnsaved } from "../kit/ui/unsaved";
import type { BlockShown } from "../views/render";
import { findBlockFences } from "../views/fences";
import { BlockEditor, BlockEditorOptions } from "./block-editor";

export const EDITOR_VIEW_TYPE = "anvil-chronicles-editor";

/** A block the editor edits from a tab: its note, and its place among the note's blocks. */
export interface EditorTarget {
	note: string;
	index: number;
}

/** What an editor tab closed with unsaved changes had, to save it or open it again. */
export interface EditorState {
	target: EditorTarget;
	/** The block's lines when the editor opened. */
	source: string;
	shown: BlockShown | null;
	/** The editor's snapshot. */
	draft: string;
}

/** What the editor's tab needs from the plugin. */
export interface EditorPlugin {
	app: App;
	/** Everything the editor needs for a block in a tab, written back by its place in the note. */
	editorOptions(target: EditorTarget, source: string, shown: BlockShown | null): BlockEditorOptions;
	/** What the block showed, for a tab being opened on it, once; null for its own view. */
	takeShown(): BlockShown | null;
	/** The changes an editor tab opened to keep editing should start with, once. */
	takeEditorRestore(): EditorState | null;
	/** A tab or window closed with unsaved changes: ask what to do with them. */
	unsavedEditorClosed(state: EditorState): void;
}

export class BlockEditorModal extends Modal {
	private editor: BlockEditor;

	constructor(app: App, options: BlockEditorOptions) {
		super(app);
		// Every way of closing it (Escape, its X, a click outside) asks first, with changes not saved.
		const guard = guardUnsaved(this, {
			changed: () => this.editor.isDirty(),
			save: async () => {
				await this.editor.save();
			},
			message: "This block has changes that aren't saved.",
		});
		const leave = (): void => {
			guard.leave();
			this.close();
		};
		this.editor = new BlockEditor(app, options, { saved: leave, cancel: leave });
	}

	onOpen(): void {
		this.modalEl.addClass("anvil-chronicles-modal", "ac-editor-modal");
		this.titleEl.setText("Edit block");
		this.contentEl.addClass("ac-editor-host");
		this.editor.load();
		this.editor.build(this.contentEl, this.modalEl);
	}

	onClose(): void {
		this.editor.unload();
		this.contentEl.empty();
	}
}

export class BlockEditorView extends ItemView {
	private editor: BlockEditor | null = null;
	private target: EditorTarget | null = null;
	/** Closed by its own Save or Cancel: nothing to ask about. */
	private leaving = false;

	constructor(
		leaf: WorkspaceLeaf,
		private plugin: EditorPlugin
	) {
		super(leaf);
		// The editor is a page of its own, never taken for a note.
		this.navigation = false;
	}

	getViewType(): string {
		return EDITOR_VIEW_TYPE;
	}

	getDisplayText(): string {
		const title = this.editor ? `Edit ${this.editor.title}` : "Block editor";
		return this.editor?.isDirty() ? `${title} •` : title;
	}

	getIcon(): string {
		return "pencil";
	}

	/** The block this tab edits, so a second tab isn't opened on it. */
	get editing(): EditorTarget | null {
		return this.target;
	}

	getState(): Record<string, unknown> {
		return this.target ? { ...this.target } : {};
	}

	async setState(state: unknown, result: ViewStateResult): Promise<void> {
		const next = state as Partial<EditorTarget> | null;
		if (typeof next?.note === "string") {
			const target = { note: next.note, index: Number.isInteger(next.index) ? Number(next.index) : 0 };
			if (!this.target || this.target.note !== target.note || this.target.index !== target.index) await this.edit(target);
		}
		await super.setState(state, result);
	}

	async onOpen(): Promise<void> {
		this.contentEl.addClass("ac-editor-host", "ac-editor-view");
	}

	async onClose(): Promise<void> {
		const editor = this.editor;
		const unsaved = editor && this.target && !this.leaving && editor.isDirty() ? { target: this.target, source: editor.options.source, shown: editor.options.shown, draft: editor.snapshot() } : null;
		this.clear();
		if (unsaved) this.plugin.unsavedEditorClosed(unsaved);
	}

	private clear(): void {
		if (this.editor) this.removeChild(this.editor);
		this.editor = null;
		this.contentEl.empty();
	}

	/**
	 * Opens the editor on a block, with changes kept from a tab that closed with them.
	 * Not named open: that's the View's own, which puts the view in its tab.
	 */
	private async edit(target: EditorTarget): Promise<void> {
		this.clear();
		this.target = target;
		const restore = this.plugin.takeEditorRestore();
		const shown = this.plugin.takeShown();
		const file = this.app.vault.getFileByPath(target.note);
		const fence = file ? findBlockFences(await this.app.vault.cachedRead(file))[target.index] : undefined;
		const source = restore?.source ?? fence?.source;
		if (source === undefined) {
			this.contentEl.createDiv({ cls: "ac-block-view-notice", text: file ? `${file.basename} has no calendar or timeline here anymore.` : `The note "${target.note}" isn't in the vault anymore.` });
			this.retitle();
			return;
		}
		const close = (): void => {
			this.leaving = true;
			this.leaf.detach();
		};
		const editor = new BlockEditor(this.app, this.plugin.editorOptions(target, source, restore ? restore.shown : shown), {
			saved: close,
			cancel: close,
			changed: () => this.retitle(),
		});
		this.editor = this.addChild(editor);
		editor.build(this.contentEl, this.containerEl);
		if (restore) editor.restore(restore.draft);
		this.retitle();
	}

	/** Obsidian redraws a tab's title only when asked, and asking isn't in its public API. */
	private retitle(): void {
		(this.leaf as unknown as { updateHeader?: () => void }).updateHeader?.();
	}
}
