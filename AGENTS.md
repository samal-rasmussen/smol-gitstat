# smol-gitstat

A small Node CLI that turns a git repository's history into a JSON file and
serves a local web frontend that graphs it. Published to npm as `smol-gitstat`;
users run `npx smol-gitstat` inside a repository. Usage and flags are in
[README.md](README.md).

This file is for people and agents changing the code. It covers what the
source cannot tell you: how the parts fit together, why they are built this
way, and what is easy to get wrong. Leave out anything a reader would find by
reading the code.

## Two projects in one repository

- **The CLI** is a single file, `src/index.js`. It runs `git log`, parses the
  output, writes the JSON and serves the frontend.
- **The web frontend** in `web/` is a separate project with its own
  `package.json`, checks, tests and documentation. Read
  [web/AGENTS.md](web/AGENTS.md) before changing anything there.

One run goes through these steps, all in `main()`:

1. `git log` is spawned and its output streamed, one chunk per commit.
2. Each chunk is parsed into a commit and written straight to the JSON file.
3. A local HTTP server serves `web/` as static files, plus one route that
   streams the JSON file just written.
4. The browser is opened on that server, and the frontend imports the JSON.

With `--stdout` or `--no-serve` the run ends after step 2.

The two projects meet in two places: the JSON format, and the path the CLI
serves the JSON at, `gitstat_result.json` next to the page, which the frontend
fetches on boot.

## Design decisions

- **Everything stays on the user's machine.** The server listens on 127.0.0.1
  only, and the frontend vendors its libraries instead of loading them from a
  CDN. Do not add anything that sends repository data, or any request,
  elsewhere.
- **History is streamed, never held in memory.** Git's output is split into
  one chunk per commit, and each commit is written out as soon as it is
  parsed, with the surrounding JSON written by hand. Memory use must not grow
  with the size of the history, so do not collect commits into an array or
  serialize the result in one piece.
- **The `git log` output is a private text protocol.** `getCommits()` defines
  it with a custom `--format`, and `parseCommitChunk()` reads it; change them
  together. Two things make it fragile. Commit bodies are free text and can
  contain lines that look like headers or file stats, which is why the body is
  fenced by a sentinel line and copied verbatim. And git's output depends on
  the user's git config, so anything the parser relies on is pinned with an
  explicit flag (path quoting, rename detection). A new git option needs the
  same care.
- **The JSON format is a contract.** The frontend reads it, and users keep old
  files and load them again later. So far the format has only grown and the
  frontend still reads older files; keep it that way. A format change touches
  the CLI, the frontend, and the frontend's test fixture. The
  format is described under "The JSON format" below.
- **The frontend is served as-is from the installed package.** Nothing is
  built between `web/` and what users run, which is why the frontend has to
  stay buildless. Only what `files` in the root `package.json` lists gets
  published, so a new source file or `web/` folder that is not added there
  works from a checkout and is missing after `npx`. Check with
  `npm pack --dry-run`.
- **stdout carries data, stderr carries messages.** `--stdout` exists for
  piping the JSON, so progress, the summary line and the server URL all go to
  stderr, and the progress line is drawn only on a terminal.

## The JSON format

The shape is the `Commit` and `FileChange` typedefs in `src/index.js`, wrapped
as `{ version, projects: [{ name, commits }] }`. What the types do not say:

- Timestamps are ISO 8601 strings with an offset.
- `message` is the subject, followed by a blank line and the body when there
  is one.
- A binary file has `isBinary: true` and zero counts.
- A renamed file carries its new path in `filepath` and the old one in
  `renameOf`.
- `rawAdditions` and `rawDeletions` always equal `additions` and `deletions`.
  The frontend ignores them.

Two limits of `git log --numstat` carry through to everything built on the
data. There is no similarity score for renames, so a pure rename is 0/0 and
contributes nothing. And merge commits arrive with an empty `files` array.

How the frontend validates and interprets the data is under "Data model" in
`web/AGENTS.md`.

## Conventions

- Plain ESM JavaScript with no build step. Types are JSDoc comments checked by
  `tsc --noEmit`.
- Tabs, double quotes, semicolons. Nothing enforces this for the CLI; match
  the file.
- Dependencies are few and pinned to exact versions. A new one needs a good
  reason.
- A flag lives in three places that must agree: `parseCliOptions()`,
  `getHelpText()` and the flags list in the README.
- Report an error by throwing; `main()`'s handler prints it to stderr and sets
  `process.exitCode`. Never call `process.exit()`, which can cut off output
  that is still being written.
- Commit messages follow `.agents/skills/commit/SKILL.md`. Never add agent or
  AI attribution to a commit.
- `CLAUDE.md` only imports this file. Edit `AGENTS.md`.

## Working in the repo

```sh
npm install
npm run check                                  # the CLI's only automated gate
node src/index.js --no-serve -o /tmp/out.json  # generate, then inspect the JSON
node src/index.js -o /tmp/out.json             # full run: generate, serve, open the browser
```

The CLI has no tests. Verify a change by running it against this repository
and a larger one whose history has renames, binary files, merges and non-ASCII
paths, then reading the JSON. Pass `-o` when running inside this repository:
the default `gitstat_result.json` lands in the working directory and is not
gitignored.

Test against a **full** clone. `git log --numstat` needs blob contents, so on
a partial clone (`--filter=blob:none`) git fetches every blob lazily and the
run effectively hangs.

Changes under `web/` go through that project's own checks, listed in
`web/AGENTS.md`.

## Releasing

Bump `version` in `package.json`, then run `npm run release`. It runs only the
CLI's type check before publishing, so run the frontend's checks yourself
first. The frontend ships inside the same package: a frontend-only change
reaches users only through a new release.
