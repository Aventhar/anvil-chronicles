/**
 * A window onto another note's calendar or timeline, as Anvil-Landmarks shows another
 * note's scene: `show: "[[The Reach#The whole history]]"`. It draws that block with the
 * window's own lines over it, and again whenever the block changes. It has no pencil:
 * the block is changed in its own note, or in its tab.
 */

import { Component, MarkdownRenderChild, TFile } from "obsidian";
import { ChronicleBlock } from "./render";
import type { ViewHost } from "./parts";
import { findBlockFences } from "./fences";
import { readBlockSpec } from "./spec";
import { pickBlock, readShowLine, windowSpec } from "./show";

export class ShowBlock extends MarkdownRenderChild {
	private block: Component | null = null;
	/** What it drew from last: the shown note, the block's lines and where they are. */
	private drawn: string | null = null;
	private shownPath = "";

	constructor(
		containerEl: HTMLElement,
		private host: ViewHost,
		/** The window's own lines, its `show:` line among them. */
		private source: string,
		/** The note the window is in, which its link is read from. */
		private sourcePath: string,
		/** Opens the shown block in a tab of its own; none when the window is in one. */
		private openInTab?: (note: string, index: number) => void
	) {
		super(containerEl);
	}

	onload(): void {
		const { vault } = this.host.app;
		this.registerEvent(
			vault.on("modify", (file) => {
				if (file.path === this.shownPath) void this.draw();
			})
		);
		// A note made, renamed or deleted can change which note the link names.
		this.registerEvent(
			vault.on("rename", (file, oldPath) => {
				if (oldPath === this.sourcePath) this.sourcePath = file.path;
				void this.draw();
			})
		);
		this.registerEvent(vault.on("delete", (file) => file.path === this.shownPath && void this.draw()));
		this.registerEvent(vault.on("create", () => !this.shownPath && void this.draw()));
		void this.draw();
	}

	private clear(): void {
		if (this.block) this.removeChild(this.block);
		this.block = null;
		this.containerEl.empty();
	}

	/** Says why there's nothing to show, where the block would be. */
	private notice(text: string): void {
		this.clear();
		this.drawn = null;
		this.containerEl.createDiv({ cls: "anvil-chronicles ac-show-notice", text });
	}

	private async draw(): Promise<void> {
		const { app } = this.host;
		const target = readShowLine(this.source);
		if (!target) return;
		// "[[#The whole history]]" is a block of the window's own note.
		const file = target.note ? app.metadataCache.getFirstLinkpathDest(target.note, this.sourcePath) : app.vault.getFileByPath(this.sourcePath);
		this.shownPath = file instanceof TFile ? file.path : "";
		if (!(file instanceof TFile)) {
			this.notice(target.note ? `"${target.note}" isn't a note in the vault.` : `show: needs a note to show, such as "[[The Reach#The whole history]]".`);
			return;
		}
		const text = await app.vault.cachedRead(file);
		const fences = findBlockFences(text);
		const index = pickBlock(text, fences, target.part);
		if (index < 0) {
			this.notice(target.part ? `${file.basename} has no calendar or timeline at "${target.part}": a block's title, a heading over it, or ^ and its block id.` : `${file.basename} has no calendar or timeline.`);
			return;
		}
		const fence = fences[index];
		if (readShowLine(fence.source)) {
			this.notice(`That block in ${file.basename} is a window too: show the block it shows instead.`);
			return;
		}
		const key = `${file.path}\n${index}\n${fence.source}`;
		if (key === this.drawn) return;
		this.clear();
		this.drawn = key;
		const { openInTab } = this;
		this.block = this.addChild(
			new ChronicleBlock(this.containerEl.createDiv(), this.host, windowSpec(readBlockSpec(fence.source), this.source), file.path, {
				openInTab: openInTab ? () => openInTab(file.path, index) : undefined,
			})
		);
	}
}
