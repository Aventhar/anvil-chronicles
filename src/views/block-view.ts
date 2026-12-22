/**
 * A block in a tab of its own, as Anvil-Landmarks opens a scene: the same block, with
 * room. It remembers the note and which block in it, follows the note when it's
 * renamed, and draws the block again when its lines change. Its pencil opens the
 * block editor, as in the note.
 */

import { Component, ItemView, TFile, ViewStateResult, WorkspaceLeaf } from "obsidian";
import { BlockShown, ChronicleBlock, ViewHost } from "./render";
import { findBlockFences } from "./fences";
import { readBlockSpec } from "./spec";
import { readShowLine } from "./show";
import { ShowBlock } from "./show-block";

export const BLOCK_VIEW_TYPE = "anvil-chronicles-block";

export interface BlockViewState extends Record<string, unknown> {
	/** The note holding the block. Not `file`: tools that tidy tabs read that as the file a tab shows. */
	note: string;
	/** Which `anvil-chronicles` block in the note, from 0. */
	index: number;
}

export class BlockView extends ItemView {
	private state: BlockViewState = { note: "", index: 0 };
	private block: Component | null = null;
	/** The block's lines as drawn: a change elsewhere in the note doesn't draw it again. */
	private drawn: string | null = null;
	private title = "";

	constructor(
		leaf: WorkspaceLeaf,
		private host: ViewHost,
		/** Opens the block editor on the block: its note, its place among the note's blocks, its lines. */
		private editBlock?: (note: string, index: number, source: string, shown: BlockShown) => void
	) {
		super(leaf);
	}

	getViewType(): string {
		return BLOCK_VIEW_TYPE;
	}

	getDisplayText(): string {
		const file = this.app.vault.getFileByPath(this.state.note);
		return this.title || file?.basename || "Chronicle";
	}

	getIcon(): string {
		return "calendar-days";
	}

	getState(): Record<string, unknown> {
		return { ...this.state };
	}

	async setState(state: unknown, result: ViewStateResult): Promise<void> {
		const next = state as Partial<BlockViewState> | null;
		if (typeof next?.note === "string") {
			this.state = { note: next.note, index: Number.isInteger(next.index) ? Number(next.index) : 0 };
			this.drawn = null;
			await this.draw();
		}
		await super.setState(state, result);
	}

	async onOpen(): Promise<void> {
		this.contentEl.addClass("ac-block-view");
		this.registerEvent(
			this.app.vault.on("modify", (file) => {
				if (file.path === this.state.note) void this.draw();
			})
		);
		this.registerEvent(
			this.app.vault.on("rename", (file, oldPath) => {
				if (oldPath !== this.state.note) return;
				this.state.note = file.path;
				this.app.workspace.requestSaveLayout();
				this.retitle();
			})
		);
		await this.draw();
	}

	async onClose(): Promise<void> {
		this.clear();
	}

	private clear(): void {
		if (this.block) this.removeChild(this.block);
		this.block = null;
		this.contentEl.empty();
	}

	/** Names the tab after the block's title, or its note. Obsidian doesn't redraw the header's title by itself. */
	private retitle(): void {
		(this.leaf as unknown as { updateHeader?: () => void }).updateHeader?.();
		this.containerEl.querySelector(".view-header-title")?.setText(this.getDisplayText());
	}

	private async draw(): Promise<void> {
		const file = this.app.vault.getFileByPath(this.state.note);
		if (!(file instanceof TFile)) {
			this.clear();
			this.drawn = null;
			if (this.state.note) this.contentEl.createDiv({ cls: "ac-block-view-notice", text: `The note "${this.state.note}" isn't in the vault anymore.` });
			return;
		}
		const fence = findBlockFences(await this.app.vault.cachedRead(file))[this.state.index];
		if (!fence) {
			this.clear();
			this.drawn = null;
			this.contentEl.createDiv({ cls: "ac-block-view-notice", text: `${file.basename} has no calendar or timeline here anymore.` });
			return;
		}
		if (fence.source === this.drawn) return;
		this.drawn = fence.source;
		this.clear();
		if (readShowLine(fence.source)) {
			// A window: what it shows, as in the note.
			this.title = "";
			this.block = this.addChild(new ShowBlock(this.contentEl.createDiv(), this.host, fence.source, file.path));
			this.retitle();
			return;
		}
		const spec = readBlockSpec(fence.source);
		this.title = spec.title;
		const { editBlock } = this;
		const index = this.state.index;
		const source = fence.source;
		this.block = this.addChild(
			new ChronicleBlock(this.contentEl.createDiv(), this.host, spec, file.path, {
				editBlock: editBlock ? (shown) => editBlock(file.path, index, source, shown) : undefined,
			})
		);
		this.retitle();
	}
}
