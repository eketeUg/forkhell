# ForkHell demo: recording script

Record **one file per scene**. Name each file with its number and scene, e.g. `01-intro.m4a`, `02-what.m4a`, and put them all in one folder.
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
| 1 | `01-intro` | ~6 s | Every repo has a backlog. Some issues have been rotting for years, and nobody knows where they live in the code. |
| 2 | `02-what` | ~17 s | ForkHell is a repo scanner for developers and AI agents, dressed as a horror game. It explains how any GitHub repo works, ranks its issues by how haunted they are, finds where each bug hides in the code, and turns it into a ready Kiro spec. In your browser, your terminal, or your AI agent. |
| 3 | `03-overview` | ~11 s | Give it any public repo. Here, Express. In seconds it shows what the project is, how to run it, where it starts, and which files everything depends on. No sign-in. No AI key. |
| 4 | `04-map` | ~7 s | The map shows every module as a grave, and every arrow is an import. This is Flask, split into its real parts. |
| 5 | `05-issues` | ~22 s | Every open issue gets a haunt score: age, silence, and pain. Pick one. Issue 7532 says that subdomains breaks on IPv6 hosts. ForkHell points straight at the subdomains getter in request.js, line 383, where the bug lives. And it finds five earlier pull requests that tried to fix it. |
| 6 | `06-spec` | ~14 s | One click binds the issue into a Kiro spec. Requirements in EARS form, a design built from the code evidence, and a test-first task list that ends in a pull request. Anything guessed is marked "refine", so Kiro checks it first. |
| 7 | `07-start` | ~5 s | New to the repo? "Start here" gives you a reading order, and good first issues. |
| 8 | `08-cli` | ~11 s | The same engine runs in your terminal. Type forkhell, and the crypt opens, with thunder. It remembers your repo, so you just type issues, fix, or explain. |
| 9 | `09-cli-fix` | ~5 s | Fix writes the spec straight into your clone, and shows where the demon hides. |
| 10 | `10-mcp` | ~12 s | For AI agents, ForkHell is an MCP server. Five tools let Kiro explain a repo, rank its issues, find the code, and write the spec, before it touches a single line. |
| 11 | `11-dungeon` | ~7 s | Or fight your backlog in the dungeon. Commits are rooms. Issues are monsters. Click one, and bind it to a spec. |
| 12 | `12-kiro` | ~9 s | ForkHell was built entirely in Kiro Crew, with specs, steering, four hooks, and seventeen property-based tests that caught a real bug. |
| 13 | `13-end` | ~5 s | ForkHell. Find the bugs that haunt your repo, and send them back to the grave. |

**Tips:** a quiet room, phone or mic about a hand's width away, one clean take per file. Leave a second of silence before you speak, and the builder trims it.
