# Contributing to Perigee

Thanks for taking a look. Contributions are welcome, big or small.

## Found a bug, or missing something?

Open an [issue](https://github.com/540/perigee/issues). Tell us what you ran, what you expected and what happened. The output of `perigee --version` helps too.

Not sure where to start? These are good first picks:

- The issues labelled [`help wanted`](https://github.com/540/perigee/labels/help%20wanted).
- The two [limits](README.md#limits) of Perigee: `isolation: 'worktree'` and the nested `workflow()`.

## Sending a pull request

1. For a big change, open an issue first and tell us what you want to do. It saves you work if we see it differently.
2. Set up the project:

   ```bash
   git clone https://github.com/540/perigee.git
   cd perigee
   npm install
   ```

3. Make your change, with a test that fails without it.
4. Run `npm run check`. It runs the type check, the linter and the tests, and CI runs it again on every pull request. A pull request needs it green.

A few things that are easy to miss:

- The files in `**/__cases__/*.cases.ts` are generated tables of test cases. Don't edit them by hand.
- If you add or change one of those tables, `npm run mutate -- <file.cases.ts>` must leave no `survived` or `no-test` cell.
- The files in `test/fixtures/` are recordings of the real CLIs. Record them again with the scripts in `scripts/`; don't write them by hand.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org), in English: `fix(codex-cli): …`, `feat(routes): …`.

[CLAUDE.md](CLAUDE.md) has the full list of commands and a tour of the code.

## Adding a backend

A backend is what runs one agent CLI. Perigee has four, and a fifth is a great contribution.

[docs/backends.md](docs/backends.md#adding-a-backend) walks you through it step by step: the `Backend` interface, where to register it, the fake binary for the tests, the recordings and the docs. The `antigravity-cli` backend is the most recent one, so it is a good example to copy from.

## Security

Please don't open a public issue for a security problem. [SECURITY.md](SECURITY.md) says how to report it in private.

## License

Perigee is under the [Apache License 2.0](LICENSE). By contributing, you agree that your contribution is under that license too.
