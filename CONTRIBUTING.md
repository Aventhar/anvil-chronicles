# Contributing to Anvil-Chronicles

Thanks for helping. Bug reports, ideas and pull requests are all welcome.

## Reporting a bug

Open an [issue](https://github.com/aventhar/anvil-chronicles/issues) and include:

- your Anvil-Chronicles and Obsidian versions, and whether you're on desktop or mobile;
- what you did, what you expected, and what happened instead;
- the block, if one is involved: its `anvil-chronicles` lines. Leave out anything
  private;
- the calendar, if one is involved: its name, or its file from the `Calendars` folder
  in your Anvil folder;
- anything the block's problems list says, and any errors in the developer console
  (`Ctrl+Shift+I`, or `Cmd+Opt+I` on macOS) that mention Anvil-Chronicles.

Report a security issue privately, not in a public issue. Use GitHub's
[private vulnerability reporting](https://github.com/aventhar/anvil-chronicles/security/advisories/new).

## Suggesting a feature

Open an issue that describes what you're trying to do with your world's time, not only
the setting you want. A calendar or a history you'd like to show is the most useful
example. [DESIGN.md](DESIGN.md) explains what the plugin is meant to do and what it
leaves to other plugins. Read it before proposing something large.

## Pull requests

For anything bigger than a small fix, open an issue first so we can agree on the
approach.

Requires Node.js 20.19 or later.

```
npm install
npm run dev     # watch and rebuild on save
npm run check   # typecheck
npm test        # tests
npm run lint    # Obsidian's plugin review rules, for the code and styles.css
npm run build   # typecheck and production bundle
```

Before you open the pull request, `check`, `test`, `lint` and `build` must pass. The
release workflow runs the same checks. Some things to keep in mind:

- **minAppVersion.** Don't use an Obsidian API newer than the `minAppVersion` in
  `manifest.json`, and don't raise it without a good reason.
- **Popout windows.** Blocks and the block editor can be in their own window. Create
  elements and check types against the window they're in (`el.doc`, `el.win`), not
  the global `document` or `window`.
- **Notes are the user's.** The plugin writes to notes only when the user asks it to
  (saving the block editor, giving a note a date), and through the kit's `processNote`,
  so typing not yet saved in an open note isn't lost. A block or a date it can't read
  is left as it is, with its problems listed. See
  [What it changes in your vault](README.md#what-it-changes-in-your-vault).
- **No network or remote code.** The samples come inside the plugin; it sends nothing
  anywhere.
- **The kit is generated.** `src/kit/` comes from anvil-kit's `npm run sync`. Change
  anvil-kit, not the copy here.
- **Tests.** Logic that runs without Obsidian (calendars, dates, repeats, conversion
  between calendars, block lines, styles) belongs in plain modules with tests in
  `test/`. Add or update tests with your change.
- **Docs.** If you change what a user sees or does, update the README, the user
  manual.

Keep each pull request to one change, and describe in it what you tested inside
Obsidian.

## License

By contributing, you agree that your work is released under the project's
[MIT License](LICENSE).
