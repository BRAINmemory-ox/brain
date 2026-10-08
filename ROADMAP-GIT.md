# Repository roadmap — how to upload Brain to GitHub, commit by commit

The work is done and audited, but there is no history: there never was a repository. This document
explains how to rebuild it so that the repository tells the real process, with **18 ordered
commits**, each with its message, its files and its tag.

The delivery package (`Brain-git-paso-a-paso.rar`) contains one folder per step (`PASO-01` … `PASO-18`)
with exactly the files that go into that commit, and an `INSTRUCCIONES.md` with the commands to
copy and paste. There is nothing to decide: copy the folder, run the command, move on.

---

## Why this order

The order is neither alphabetical nor arbitrary: each commit adds **one piece that can be explained on its own**.

1. First the skeleton and the licence: a repository has to have a face from commit 1.
2. Then the cryptographic core (`keccak` + signature recovery), which is the only thing that makes
   the rest verifiable: without a signature there is no wallet, and without a wallet there is no account.
3. Then the fact store, the telemetry and token discovery.
4. The MCP server arrives when all its pieces already exist.
5. The console and the assets, when there is a server to talk to.
6. Payment is wired up afterwards: `set-token.js` and the billing tests.
7. The infrastructure (systemd, nginx, log without the query header) goes before the documents,
   because the documents describe that infrastructure.
8. And finally the documents: installation guide, launch runbook, plan, audits,
   changelog and handover.

Result: `git log` reads like the project, not like a file dump.

## Tags

| Tag | Commit | What it means |
|---|---|---|
| `v0.1.0` | step 6 | MCP server working with the four tools |
| `v0.5.0` | step 12 | complete, deployable product, billing connected |
| `v1.0.0` | step 18 | audited, documented and ready for the token |

## Before you start

- **Never upload `data/`.** It contains key hashes, payments and user memories. The
  `.gitignore` from step 1 already excludes it; even so, check with `git status` before every push that
  nothing from `data/`, no `.env` and no `*.log` appears.
- **Never upload keys.** Not the deployer's, not `PONS_SECRET`, not the value of `PONS_SLUG`, not anyone's
  API key. If one appears in a commit, the history has to be rewritten before
  publishing (`git filter-repo`) — better not to get there.
- **Decide visibility before the first push.** The repository contains the billing logic. If it is
  published, anyone can read it; if it is to stay closed, the repository goes **private** and
  only what matters (README, guide, audits) is published elsewhere. The default
  recommendation is **private** until the token is live.

## Publish (once, at the end)

```bash
# in the project folder, after step 18
git remote add origin git@github.com:<usuario>/brain.git
git branch -M main
git push -u origin main
git push --tags
```

If the repository was created with content (a GitHub README), it has to be brought in first:

```bash
git pull --rebase origin main --allow-unrelated-histories
```

## GitHub settings (5 minutes, a lot of credibility)

- **Description:** `Permanent memory for AI agents — MCP server. $BRAIN`
- **Topics:** `mcp`, `ai-agents`, `memory`, `json-rpc`, `nodejs`, `web3`, `brain`
- **Social preview:** upload `og.png` (1280×640 approx., it is already in the repository).
- **Default branch:** `main`. Enable *Require a pull request before merging* only if there is going to be
  more than one person touching code.
- **Releases:** create a release for `v1.0.0` with the notes that are already in `CHANGELOG.md`.
- **About → Website:** the console's private link does **not** go here. If you want a
  public link, let it be to the documentation, not the console.

## Dates

The 18 commits can be created with today's date or spread out with the real dates of the work
(`git commit --date="2026-11-26 18:00 -0400"`). Spreading them is optional: what gives credibility is not
the calendar, it is that each commit makes sense and the final tree is the one in production.

## How to check it is going well

After each step:

```bash
git log --oneline --decorate -1     # the step's message
git show --stat HEAD                # the files that went in
git status                          # no data/, no .env, clean
```

When step 18 is finished:

```bash
git log --oneline --decorate        # 18 commits, three tags
git tag                             # v0.1.0, v0.5.0, v1.0.0
```

## If something goes wrong

| Symptom | What to do |
|---|---|
| `data/` slipped into a commit | `git rm -r --cached data && git commit -m "chore: stop tracking data"`; if it is already published, rewrite history |
| A step came out empty | `git commit --allow-empty` no: check that you copied the right folder |
| Wrong message on the last commit | `git commit --amend -m "…"` (only if it has not been published) |
| You want to undo a local commit | `git reset --soft HEAD~1` and repeat the step |

---

The complete plan, file by file and with the exact commands, is in the `INSTRUCCIONES.md` of the
delivery package. This document explains the why; that one, the how.
