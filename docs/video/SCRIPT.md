# ForkHell demo: recording script

Record **one file per scene**. Name each file with its number, e.g. `01-intro.m4a`, and put them all in one folder.
Any format works: `.m4a` (Voice Memos / QuickTime), `.mp3`, `.wav`.

Then build the video:

```bash
python3 docs/video/build.py --recordings ~/Desktop/forkhell-voice
```

- Silence at the start and end of each file is cut off, and the voice is cleaned and levelled.
- The video fits around your timing. Aim for **about 145 seconds of talking in total**, to land near 2:40.
- Add `--crypt-fx` if you want the deep, echoing horror effect on your own voice.

| # | File | Aim | Say this |
|---|---|---|---|
| 1 | `01-intro` | ~8 s | Every repo has a backlog. Some issues have been rotting for years, and nobody knows where they live in the code. This is ForkHell. |
| 2 | `02-overview` | ~15 s | Give ForkHell any public GitHub repo. Here, Express. In seconds it reads the code, and tells you what the project is, how to run it, where it starts, and which files everything depends on. No sign-in. No AI key. |
| 3 | `03-map` | ~12 s | The map shows every module as a grave, and every arrow is an import. Click one to see its job, its key files, and what it connects to. This is Flask, split into its real parts. |
| 4 | `04-issues` | ~27 s | ForkHell ranks every open issue by its haunt score: age, silence, and pain. Pick one. Issue 7532 says that subdomains breaks on IPv6 hosts. ForkHell matches the issue against the code, and points straight at the subdomains getter in request.js, line 383. That is exactly where the bug lives. It also finds five earlier pull requests that tried to fix it. |
| 5 | `05-spec` | ~19 s | One click binds the issue into a Kiro spec. Requirements in EARS form, taken from the issue's expected and actual results. A design built from the code evidence. And a test-first task list that ends in a pull request. Anything ForkHell had to guess is marked "refine", so Kiro checks it first. |
| 6 | `06-start` | ~5 s | New to the repo? "Start here" gives you a reading order, and good first issues. |
| 7 | `07-cli` | ~11 s | The same engine runs in your terminal. Type forkhell, and the crypt opens, with thunder. It remembers your repo, so you just type issues, fix, or explain. |
| 8 | `08-cli-fix` | ~5 s | Fix writes the spec straight into your clone, and shows where the demon hides. |
| 9 | `09-mcp` | ~12 s | For AI agents, ForkHell is an MCP server. Five tools let Kiro explain a repo, rank its issues, find the code, and write the spec, before it touches a single line. |
| 10 | `10-dungeon` | ~9 s | And if you'd rather fight your backlog, descend into the dungeon. Commits are rooms. Issues are monsters. Click one, and bind it to a spec. |
| 11 | `11-kiro` | ~9 s | ForkHell was built entirely in Kiro Crew, with specs, steering, four hooks, and seventeen property-based tests that caught a real bug. |
| 12 | `12-end` | ~5 s | ForkHell. Find the bugs that haunt your repo, and send them back to the grave. |

**Tips:** a quiet room, phone or mic about a hand's width away, one clean take per file. Leave a second of silence before you speak, and the builder trims it.
