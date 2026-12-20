# Working on the AI Medicine Collective website

A guide for members of the team who help build the site with an AI
assistant. You don't need to know how to code: your AI writes the code, you
decide what it should do and check the result. Read this once before you
start.

## How it works, in one paragraph

The whole site lives in this GitHub repository. Nobody edits the live site
directly. You ask your AI for a change, it makes the change on its own copy
(a **branch**) and opens a **pull request**, which is a proposal. Netlify
then builds a private **preview** of the site with your change, at
`deploy-preview-<number>--ai-medicine-collective.netlify.app`, so you can
click through it. The site's owner reviews the pull request and **merges**
it, which publishes it to https://www.aimedicinecollective.com within a few
minutes. Nothing you or your AI do can reach the live site without that
merge, so you can't break it by experimenting.

## 1. One-time setup (about 15 minutes)

1. **Make a GitHub account** at https://github.com/signup if you don't have
   one, and send your username to the owner.
2. **Turn on two-factor authentication** (GitHub: your picture > Settings >
   Password and authentication). Your account can change a public site.
3. **Accept the invitation.** GitHub emails it to you, or you'll find it at
   https://github.com/DrZaff/ai-medicine-collective/invitations. It expires
   after 7 days; ask the owner for a new one if it does.

## 2. Connect your AI

Pick one. All of them read the project's rulebook (`CLAUDE.md`, and
`AGENTS.md` for other assistants) on their own, so they follow the same
rules.

### Option A: Claude Code in the browser or the Claude app (easiest)

Nothing to install. It needs a Claude plan that includes Claude Code.

1. Go to https://claude.ai/code (or open Code in the Claude app on your
   phone or computer).
2. When asked, **connect GitHub** and allow access to
   `DrZaff/ai-medicine-collective`. If the repository isn't offered, check
   that you accepted the invitation in step 1.3.
3. Start a session with that repository selected and type what you want.

Each session runs in its own temporary copy, so close it when you're done.
Work that was pushed to GitHub is kept; anything not pushed is lost.

### Option B: Claude Code on your own computer

For people comfortable with a terminal. It lets you see the site on your
computer while you work.

1. Install Git (https://git-scm.com/downloads) and Claude Code (follow
   https://code.claude.com/docs).
2. Copy the repository and start Claude in it:
   ```sh
   git clone https://github.com/DrZaff/ai-medicine-collective.git
   cd ai-medicine-collective
   claude
   ```
3. To look at the site locally, ask Claude to "serve the site and give me
   the address", or run `python3 -m http.server` and open
   http://localhost:8000.
4. Before each new piece of work, ask Claude to "update from main and start
   a new branch".

### Option C: another assistant (ChatGPT Codex, Cursor, Copilot)

Connect it to GitHub the way its own instructions describe, give it this
repository, and start every task with: "Read AGENTS.md and CLAUDE.md first
and follow them."

## 3. Doing a piece of work

1. **Say what you want, plainly, and what it's for.** For example: "On the
   Learning page, add this video to the videos fold, with a one-line
   note: [link]." Small, specific requests work best: one change per
   request.
2. **Let the AI make a branch and a pull request.** Ask it to "open a pull
   request when it's done". Claude in the browser names its branches
   `claude/...`; otherwise use `feature/<topic>`, `fix/<topic>` or
   `design/<topic>`.
3. **Check the preview.** The pull request shows a Netlify comment with the
   preview link after a few minutes. Look at the page on your phone and on a
   computer, and in both looks (the **Terminal** button at the top switches
   to the green terminal theme). Ask the AI to fix anything that looks
   wrong; the preview updates.
4. **Wait for the checks.** Two automatic checks run on every pull request
   ("Data, build, links and secrets" and "Pages open without errors"). If
   one fails, ask your AI: "The site checks failed on my pull request; find
   out why and fix it."
5. **Tell the owner it's ready.** The owner reviews and merges. You can't
   merge to `main` yourself; that's on purpose.

A good first message to your AI:

> Read CLAUDE.md. I want to [your change]. Make it on a new branch, check it
> in both themes at desktop and phone width, run the site checks, and open
> a pull request that says what changed and how you checked it.

## 4. The rules (non-negotiable)

- **No patient information, anywhere.** Not in pages, examples, screenshots,
  test data, chat messages or prompts to your AI. Every example case must be
  made up.
- **No secrets.** The repository is public: anyone in the world can read
  every file and every pull request. Never paste a password, API key or
  token into a file, a pull request, or your AI's chat. If one leaks, tell
  the owner at once so it can be changed.
- **Medical content needs a clinician's check.** Calculators, scores,
  dosing, criteria, evidence text and teaching material: say in the pull
  request exactly what a clinician should verify, with sources.
- **Leave the automations alone** unless the owner asked: the files under
  `.github/workflows/`, `social/` (merging a new caption there posts to
  Instagram), `newsletter/`, `blog/posts/`, `evidence/`, `netlify.toml` and
  existing files in `supabase/migrations/`.
- **Database changes are new migration files** that the owner runs by hand.
  Never ask your AI to connect to the database.
- **Both themes, both screen sizes.** Every visible change is checked in the
  default look and the terminal look, on a phone and a computer.

## 5. What your access can and can't do

- You can create branches, push to them, open pull requests and comment.
- You can't change `main` or merge; the owner does that.
- You can't see the stored secrets (API keys); nobody can read them back,
  and you don't need them.
- You *can* start the automations by hand (Actions tab). Don't: some of them
  cost money or post to Instagram.
- The database (Supabase) and hosting (Netlify) are separate accounts.
  You don't need them to work on the site.

## 6. Getting help

- Ask your AI first: "Explain what this pull request changes" or "Why did
  this check fail?" are good questions.
- Anything about access, secrets, the database, or whether something should
  be built at all: ask the owner.
- Found a mistake on the live site? Open an issue on GitHub (the Issues tab)
  with the page address and what's wrong.

## Leaving the team

Tell the owner; they'll remove your access. Close or hand over any pull
requests you still have open.
