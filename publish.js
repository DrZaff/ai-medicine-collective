/* =========================================================
   Moderation page: review and publish blog drafts and their
   Instagram carousels (admins only; migration 029).

   Each open "Blog draft: <date>" pull request is read from GitHub's public
   API (no sign-in, about 60 look-ups an hour per network): the post file and
   the slides at the draft's latest commit, its checks, and the drafting
   agent's notes. Everything is drawn with textContent, because the post text
   comes from an AI draft. PUBLISH calls publish_blog_draft(date), which starts
   .github/workflows/publish-blog-draft.yml; merging the draft posts the
   Instagram carousel by itself. The Instagram part lists the last runs of
   instagram-publish.yml and can start it again for one date
   (repost_instagram), which never posts the same carousel twice.

   Loaded after auth.js, hub.js and script.js, which share one global scope:
   every top-level name here starts with PUBLISH_ or publish.
   ========================================================= */

const PUBLISH_REPO = "DrZaff/ai-medicine-collective";
const PUBLISH_API = `https://api.github.com/repos/${PUBLISH_REPO}`;
const PUBLISH_RAW = `https://raw.githubusercontent.com/${PUBLISH_REPO}`;
const PUBLISH_CHECKS = ["Data, build, links and secrets", "Pages open without errors"];
const PUBLISH_MAX_SLIDES = 8;
const PUBLISH_SECTIONS = { med_ed: "Med-ed review", ai_vs_human: "AI vs Physician" };
const PUBLISH_VERDICTS = {
  ai_help_improved: "AI helped improve",
  ai_help_no_benefit: "AI help: no difference",
  ai_help_harmed: "AI help made it worse",
  ai_ahead: "AI outperformed physicians",
  humans_ahead: "Physicians outperformed AI",
  comparable: "Comparable",
  mixed: "Mixed results",
};

async function publishGitHub(path) {
  const response = await fetch(`${PUBLISH_API}${path}`, { headers: { Accept: "application/vnd.github+json" } });
  if (!response.ok) {
    const limited = response.status === 403 || response.status === 429;
    throw new Error(limited
      ? "GitHub allows about 60 look-ups an hour from one network and that has run out. Try again later, or review the drafts on GitHub."
      : `GitHub answered ${response.status}.`);
  }
  return response.json();
}

async function publishRaw(sha, path, as) {
  const response = await fetch(`${PUBLISH_RAW}/${sha}/${path}`);
  if (!response.ok) throw new Error(`Could not read ${path} (${response.status}).`);
  return as === "json" ? response.json() : response.text();
}

function publishNiceDate(date) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US",
    { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" });
}

function publishLink(text, href) {
  const link = el("a", "", text);
  if (/^https:\/\//.test(String(href || ""))) link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function publishSetStatus(status, text, isError) {
  status.textContent = text;
  status.classList.toggle("is-error", Boolean(isError));
}

function initDraftPublisher() {
  const app = document.getElementById("moderate-publish");
  if (!app) return;

  let ready = true; // false before migration 029 has run

  // The post as members will read it: headline, intro, then each review
  function postPreview(post) {
    const box = el("div", "draft-post");
    box.append(el("h4", "draft-headline", post.headline || "(no headline)"));
    if (post.intro) box.append(el("p", "draft-intro", post.intro));
    (post.items || []).forEach((item) => {
      const review = el("div", "draft-item");
      const tags = el("p", "draft-tags");
      tags.append(el("span", "member-tag", PUBLISH_SECTIONS[item.section] || item.category || "Review"));
      if (item.verdict && PUBLISH_VERDICTS[item.verdict]) tags.append(el("span", "member-tag", PUBLISH_VERDICTS[item.verdict]));
      const source = el("p", "note draft-source");
      source.append(`${item.source || ""}${item.published ? ` · ${publishNiceDate(item.published)}` : ""} · `,
        publishLink("Open the source", item.url));
      review.append(tags, el("p", "draft-title", item.title || ""), source);
      if (item.why_it_matters) {
        const why = el("p", "draft-why");
        why.append(el("strong", "", "Why it matters: "), item.why_it_matters);
        review.append(why);
      }
      if (item.summary) {
        const fold = el("details", "draft-summary");
        fold.append(el("summary", "", "Read the summary"), el("p", "", item.summary));
        review.append(fold);
      }
      if (item.teaser) review.append(el("p", "note", `// Email teaser: ${item.teaser}`));
      box.append(review);
    });
    return box;
  }

  // The carousel: slides 01.jpg, 02.jpg, ... until one is missing
  function slidesPreview(sha, date, caption) {
    const box = el("div", "draft-instagram");
    box.append(el("p", "draft-label", "// Instagram carousel"));
    const row = el("div", "draft-slides");
    for (let n = 1; n <= PUBLISH_MAX_SLIDES; n += 1) {
      const name = String(n).padStart(2, "0");
      const link = publishLink("", `${PUBLISH_RAW}/${sha}/social/${date}/${name}.jpg`);
      link.className = "draft-slide";
      const img = el("img");
      img.src = link.href;
      img.alt = `Slide ${n}`;
      img.loading = "lazy";
      img.width = 216;
      img.height = 270;
      img.addEventListener("error", () => link.remove());
      link.append(img);
      row.append(link);
    }
    box.append(row);
    if (caption) {
      const fold = el("details", "draft-summary");
      fold.append(el("summary", "", "Instagram caption"), el("p", "draft-caption", caption));
      box.append(fold);
    } else {
      box.append(el("p", "note", "// No caption.txt: this draft has no Instagram post."));
    }
    return box;
  }

  // Wait for the pull request to show as merged (the workflow takes about a minute)
  async function watchMerge(number, status, actions) {
    for (let i = 0; i < 24; i += 1) {
      await new Promise((r) => setTimeout(r, 15000));
      try {
        const pr = await publishGitHub(`/pulls/${number}`);
        if (pr.merged_at) {
          publishSetStatus(status, "> PUBLISHED. The post is on the site within a few minutes; the Instagram carousel goes up once its slides are live, and members with blog alerts get an email.");
          actions.replaceChildren(publishLink("> Watch the Instagram post", `https://github.com/${PUBLISH_REPO}/actions/workflows/instagram-publish.yml`));
          return;
        }
        if (pr.state === "closed") {
          publishSetStatus(status, "> The pull request was closed without publishing.", true);
          return;
        }
      } catch (err) {
        console.error(err);
      }
    }
    publishSetStatus(status, "> Still not published after six minutes. Open the publish job to see what happened.", true);
    actions.append(publishLink("> Open the publish job", `https://github.com/${PUBLISH_REPO}/actions/workflows/publish-blog-draft.yml`));
  }

  async function draftCard(pr, date) {
    const card = el("article", "draft-card");
    const head = el("div", "draft-head");
    head.append(el("h3", "draft-date", `Briefing for ${publishNiceDate(date)}`),
      publishLink(`> Open on GitHub (#${pr.number})`, pr.html_url));
    card.append(head);

    const sha = pr.head.sha;
    const [post, caption, checks] = await Promise.all([
      publishRaw(sha, `blog/posts/${date}.json`, "json").catch((err) => err),
      publishRaw(sha, `social/${date}/caption.txt`).catch(() => ""),
      publishGitHub(`/commits/${sha}/check-runs?per_page=100`).catch((err) => err),
    ]);

    // Checks: both required ones must have passed (the workflow checks again)
    let checksOk = false;
    const checkLine = el("p", "note draft-checks");
    if (checks instanceof Error) {
      checkLine.textContent = "// Could not read the checks.";
    } else {
      const results = PUBLISH_CHECKS.map((name) => {
        const runs = checks.check_runs.filter((run) => run.name === name)
          .sort((a, b) => String(a.completed_at).localeCompare(String(b.completed_at)));
        const last = runs[runs.length - 1];
        return last ? (last.status === "completed" ? last.conclusion : "running") : "missing";
      });
      checksOk = results.every((r) => r === "success");
      checkLine.textContent = checksOk ? "// Site checks passed ✓"
        : `// Site checks: ${PUBLISH_CHECKS.map((name, i) => `${name}: ${results[i]}`).join("; ")}`;
      checkLine.classList.toggle("is-error", !checksOk && !results.includes("running"));
    }
    card.append(checkLine);

    if (post instanceof Error) {
      card.append(el("p", "account-status is-error", `> ${post.message}`));
      return card;
    }
    card.append(postPreview(post), slidesPreview(sha, date, caption));

    if (pr.body) {
      const notes = el("details", "draft-summary");
      notes.append(el("summary", "", "Notes from the drafting agent"), el("p", "draft-caption", pr.body));
      card.append(notes);
    }

    const status = el("p", "account-status");
    const actions = el("div", "mod-actions draft-actions");
    const publish = button("PUBLISH POST + INSTAGRAM", "btn btn--primary", async () => {
      const reviews = (post.items || []).length;
      const ask = `Publish the briefing for ${publishNiceDate(date)}?\n\n`
        + `"${post.headline}" (${reviews} review${reviews === 1 ? "" : "s"}) goes on the site, members with blog alerts get an email`
        + `${caption ? ", and the slides are posted to Instagram" : ""}.\n\nHave you checked the sources? This can't be undone from here.`;
      if (!window.confirm(ask)) return;
      publish.disabled = true;
      publishSetStatus(status, "> Starting the publish job...");
      const { error } = await db.rpc("publish_blog_draft", { p_date: date });
      if (error) {
        publish.disabled = false;
        publishSetStatus(status, `> FAILED: ${error.message}`, true);
        return;
      }
      publishSetStatus(status, "> Publishing... this usually takes about a minute.");
      watchMerge(pr.number, status, actions);
    });
    if (!ready) {
      publish.disabled = true;
      publishSetStatus(status, "> Publishing from this page needs migration 029. Until then, merge on GitHub.");
    } else if (!checksOk) {
      publish.disabled = true;
      publishSetStatus(status, "> Publish is available once the site checks pass.");
    }
    actions.append(publish);
    card.append(actions, status);
    return card;
  }

  // The last few Instagram runs, and a button to start one again for a date
  async function instagramPanel() {
    const box = el("div", "draft-card");
    box.append(el("h3", "draft-date", "Instagram"),
      el("p", "note", "// Each published post's carousel goes up by itself. If one didn't (Instagram sometimes refuses for a while), post it again here: it is never posted twice."));
    try {
      const runs = await publishGitHub("/actions/workflows/instagram-publish.yml/runs?per_page=5");
      const list = el("ul", "mod-list");
      runs.workflow_runs.forEach((run) => {
        const item = el("li", "mod-row");
        const result = run.status === "completed" ? (run.conclusion === "success" ? "done ✓" : run.conclusion) : "running";
        const who = el("div", "account-who");
        who.append(el("span", "account-name", run.display_title || run.name),
          el("span", "note", `// ${formatDate(run.created_at)} · ${result}`));
        item.append(who, publishLink("> Details", run.html_url));
        list.append(item);
      });
      if (runs.workflow_runs.length) box.append(list);
    } catch (err) {
      box.append(el("p", "note", `// ${err.message}`));
    }

    const form = el("form", "draft-repost");
    const label = el("label", "", "Post date ");
    const input = el("input");
    input.type = "date";
    input.required = true;
    input.value = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
    label.append(input);
    const go = el("button", "btn", "POST TO INSTAGRAM AGAIN");
    go.type = "submit";
    go.disabled = !ready;
    const status = el("p", "account-status");
    form.append(label, go);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!window.confirm(`Post the carousel for ${publishNiceDate(input.value)} to Instagram? If it is already there, nothing happens.`)) return;
      go.disabled = true;
      publishSetStatus(status, "> Starting...");
      const { error } = await db.rpc("repost_instagram", { p_date: input.value });
      go.disabled = false;
      publishSetStatus(status, error ? `> FAILED: ${error.message}`
        : "> Started. It waits for the slides to be live, then posts; reload in a few minutes to see it in the list.", Boolean(error));
    });
    box.append(form, status);
    return box;
  }

  async function load() {
    const fold = el("details", "resource-group mod-section mod-fold");
    fold.open = true;
    const summary = el("summary", "resource-summary", "// Blog drafts and Instagram");
    const body = el("div", "resource-body");
    body.append(el("p", "note", "// Read each draft and its sources, then publish. Publishing puts the post on the site, emails members who get blog alerts, and posts the slides to Instagram."),
      loadingBlock());
    fold.append(summary, body);
    app.replaceChildren(fold);

    const { error: logError } = await db.from("site_publish_log").select("id").limit(1);
    ready = !logError;

    const parts = [];
    try {
      const pulls = await publishGitHub("/pulls?state=open&per_page=50");
      const drafts = pulls
        .map((pr) => ({ pr, match: /^Blog draft: (\d{4}-\d{2}-\d{2})$/.exec(pr.title) }))
        .filter(({ pr, match }) => match && pr.head.ref === `blog/${match[1]}`
          && pr.head.repo && pr.head.repo.full_name === PUBLISH_REPO)
        .sort((a, b) => a.match[1].localeCompare(b.match[1]));
      summary.textContent = `// Blog drafts and Instagram (${drafts.length} waiting)`;
      if (!drafts.length) {
        parts.push(el("p", "note", "// No blog drafts are waiting. New ones arrive on Monday, Wednesday and Friday mornings."));
      }
      for (const { pr, match } of drafts) parts.push(await draftCard(pr, match[1]));
    } catch (err) {
      parts.push(el("p", "account-status is-error", `> ${err.message}`));
    }
    parts.push(await instagramPanel());
    body.replaceChildren(body.firstChild, ...parts);
  }

  (async () => {
    const { profile } = await getSessionAndProfile();
    if (!profile || profile.role !== "admin") return;
    load();
  })();
}

document.addEventListener("DOMContentLoaded", initDraftPublisher);
