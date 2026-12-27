# Piano Fox

Small fox games for children who start to play the piano: the child reads the notes and plays them on the real piano, or claps the rhythm, and the browser listens through the microphone.

**Status:** just started, there is nothing to play yet.
[DESIGN.md](DESIGN.md) describes the game, [TODO.md](TODO.md) the steps to it, and [docs/SURVEY.md](docs/SURVEY.md) what others did.

## Running

You need [Node.js](https://nodejs.org) 22.12 or newer, and [Git LFS](https://git-lfs.com) for the large files.

```
npm install
npm run dev        # http://localhost:5173
```

`npm run build` puts the page in `dist/`; `npm run preview` serves it.

## Development

* `npm test` runs the tests in `test/`; `npx vitest` runs them again on every change.
* `npm run typecheck` checks the types.
* GitHub runs the tests, the type check and the build on every push (see `.github/workflows/ci.yml`).
* The code is in `src/`, and its parts are listed in [DESIGN.md, section 10](DESIGN.md#10-technical-outline). Keep the logic apart from the browser, so that it can be tested without one.
* The built page has a Content Security Policy (see `vite.config.ts`): it runs only its own scripts and talks to no other site.
* The development server sends the headers for cross-origin isolation, so that WebAssembly can use several threads.

## License

MIT, see [LICENSE](LICENSE).
