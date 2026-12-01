<p align="center"><img src="web/icon.svg" width="96" alt=""></p>

<h1 align="center">docket-gdd</h1>

<p align="center">Write a game design document, one guided step at a time.</p>

docket-gdd is a local web app for planning a game. It walks you through a fixed set of steps, from the concept to the core systems, and each step asks a few questions with a short explanation and an example. Fill them in and the design document builds up as you go.

- **Guided steps**: a suggested order, but you can move freely and come back.
- **Fits your game**: answer a few questions about your game (combat, quests, story, ...) and steps it doesn't need are switched off.
- **Stays consistent**: when you change an earlier answer, the later steps that rely on it are marked for review.
- **Export**: Markdown, and a print view you can save as PDF.
- **AI review** (optional): a second pair of eyes on the whole document, with findings per step. Apply one to have the AI fix it (you see what changed and can undo), or ignore it and it won't come up again.

Everything runs on your machine. There are no dependencies to install, and nothing is sent anywhere.

> docket-gdd is at an early stage: it covers the concept and the core systems so far.

## Getting started

Needs Node.js 22+ on macOS, Windows or Linux.

```bash
git clone https://github.com/ruridev/docket-gdd.git
cd docket-gdd
npm start
```

Open http://127.0.0.1:4620 and create your account.

## Security

docket-gdd listens on `127.0.0.1` only and keeps your documents in `data/`, readable by your user only. Don't run it on a PC you share with other people.

**AI review** is optional and runs only when you click it: docket-gdd sends the design to the [Claude Code](https://claude.com/claude-code) CLI on your PC (`claude`), with no tools, so it cannot read or change files. The text then goes to Anthropic as with any Claude Code use. The AI changes your design only when you click Apply on a finding, and every change can be undone.

## License

[MIT](LICENSE)
