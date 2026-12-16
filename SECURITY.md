# Security

## Reporting a problem

Please don't open a public issue for a security problem.

1. Use GitHub's private report: the **Security** tab of this repository, then **Report a vulnerability**.
2. If you can't use GitHub, write to hola@540deg.com with the subject "Perigee security".

Tell us what you found, how to reproduce it and which version of Perigee you use (`perigee --version`). We answer within five working days.

## What this covers

The `perigee` command of this repository.

## What to know before you use it

- A workflow is code. Perigee runs it with your permissions, and its agents act with them too, so only run the ones you know.
- A routes file is JSON, but an `"exec": true` rule runs the code block of an agent's prompt with `sh -c`. Check the routes of someone else's repository before you use them.
- `--dangerously-skip-permissions` removes the permissions of the agents. Use it only in an isolated environment.

## Supported versions

Only the latest version on `main` gets fixes.
