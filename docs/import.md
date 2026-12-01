# Import a design you already wrote

If you already have a design document, you don't have to copy it into the cards by hand. A
[Claude Code](https://claude.com/claude-code) skill that comes with docket-gdd reads your document
(Markdown, plain text or PDF, one file or a folder) and saves it as a new project. It keeps your
words and invents nothing: cards your document does not answer stay empty, so the rail shows what
is still undecided. Your existing projects are not changed.

## Set up the skill

Link the skill folder into your Claude Code skills, from the docket-gdd folder:

macOS and Linux:

```bash
mkdir -p ~/.claude/skills
ln -s "$PWD/skills/docket-gdd-import" ~/.claude/skills/docket-gdd-import
```

Windows (PowerShell):

```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\.claude\skills" | Out-Null
New-Item -ItemType Junction -Path "$env:USERPROFILE\.claude\skills\docket-gdd-import" -Target "$PWD\skills\docket-gdd-import"
```

Start a new Claude Code session so it picks up the skill.

## Use it

Ask Claude Code something like "import `~/notes/my-game.md` into docket-gdd". It reports what went
into each card, what went into memos, and which cards are still empty. Reload docket-gdd to see the
new project.

The document goes to Anthropic as with any Claude Code use. docket-gdd itself sends nothing.

## The import tool

The skill uses `tools/gdd.mjs`, which you can also run yourself:

| Command | What it does |
|---|---|
| `node tools/gdd.mjs cards` | Prints every card, its fields, options and limits as JSON. |
| `node tools/gdd.mjs check <file>` | Checks a design file against the cards. Writes nothing. |
| `node tools/gdd.mjs import <file>` | Checks it, then saves it as a new project in `data/projects/`. |

A design file is `{ "title": ..., "values": { card: { field: value } }, "memos": { card: text } }`.
Anything that would not fit or would be lost (an unknown card or field, text over 1000 characters,
too many rows, a pick that matches no item) stops the import and is listed with where it is.
