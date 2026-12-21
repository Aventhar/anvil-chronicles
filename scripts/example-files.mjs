// The sample notes the build carries in main.js: every file under
// examples/Anvil-Chronicles Examples, as [path from examples/, text], in a fixed order.
// They're text only and small, so they ship with the plugin rather than being
// downloaded, and install the same without a connection.

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

export const EXAMPLES_ROOT = "Anvil-Chronicles Examples";

/** [path from examples/, text], sorted by path. Hidden files are left out. */
export function exampleFiles(examplesDir = "examples") {
	const files = [];
	const walk = (rel) => {
		for (const entry of readdirSync(join(examplesDir, rel), { withFileTypes: true })) {
			if (entry.name.startsWith(".")) continue;
			const path = `${rel}/${entry.name}`;
			if (entry.isDirectory()) walk(path);
			else if (entry.isFile()) files.push([path, readFileSync(join(examplesDir, path), "utf8")]);
		}
	};
	walk(EXAMPLES_ROOT);
	// By code unit, not locale: the same order on every machine.
	return files.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}
