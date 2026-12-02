<p align="center"><img src="web/icon.svg" width="96" alt=""></p>

<h1 align="center">docket-gdd</h1>

<p align="center">Write a game design document, one guided step at a time.</p>

docket-gdd is a local web app for planning a game. It walks you through a fixed set of steps, from the concept and core systems to content, screens and a production plan, and each step asks a few questions with a short explanation and an example. Fill them in and the design document builds up as you go.

- **Start from a document** (optional): paste a design or notes you already wrote, or pick a text file, and the AI fills in the cards it answers. What the document doesn't say stays empty.
- **Guided steps**: a suggested order, but you can move freely and come back.
- **Fits your game**: answer a few questions about your game (combat, quests, story, ...) and steps it doesn't need are switched off.
- **Wireframes**: sketch each screen with simple boxes on a grid.
- **Stays consistent**: when you change an earlier answer, the later steps that rely on it are marked for review.
- **Export**: Markdown, and a print view you can save as PDF.
- **AI review** (optional): a second pair of eyes on the whole document, with findings per step. Apply one to have the AI fix it (you see what changed and can undo), or ignore it and it won't come up again. It reports only what blocks or matters, and **Auto review** repeats review and apply until nothing important is left.

Everything runs on your machine. There are no dependencies to install, and nothing is sent anywhere.

> docket-gdd is at an early stage, and the questions on the rail are in Korean only so far.

## Getting started

Needs Node.js 22+ on macOS, Windows or Linux.

```bash
git clone https://github.com/ruridev/docket-gdd.git
cd docket-gdd
npm start
```

Open http://127.0.0.1:4620 and create your account.

## Security

docket-gdd listens on `127.0.0.1` only and keeps your documents in `data/`, readable by your user only. Don't run it on a PC you share with other people. Only the pages in `DOCKET_FRAME_ANCESTORS` (by default `http://localhost:4600`) may show it in a frame; set `DOCKET_FRAME_ANCESTORS="'self'"` to allow none.

**AI review** and **Start from a document** are optional and run only when you click them: docket-gdd sends the design (or the document) to the [Claude Code](https://claude.com/claude-code) CLI on your PC (`claude`), with no tools, so it cannot read or change files. The text then goes to Anthropic as with any Claude Code use. The AI changes your design only when you click Apply, Apply all or Auto review, and every change can be undone. Start from a document creates a new project and leaves your existing ones unchanged; the import can be undone too.

## License

[MIT](LICENSE)
