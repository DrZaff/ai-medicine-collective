// === AI Medicine Collective: the Problem board ===
//
// Loaded on requests.html, after the Supabase library and auth.js (it uses
// db, el, button, formatDate, loadingBlock, emptyState and
// getSessionAndProfile from there; the scripts share one global scope, so
// top-level names here must not repeat names in the other scripts).
//
// Members post an everyday problem in medicine, upvote the ones they share,
// and claim one to build a fix (the tables still say "tool_requests"). Members-only, enforced by the
// database (migration 009), not by this file.

const REQUEST_COLUMNS =
  "id, title, details, status, created_at, " +
  "author:profiles!tool_requests_author_id_fkey(id, full_name), " +
  "claimer:profiles!tool_requests_claimed_by_fkey(id, full_name), " +
  "project:projects(id, title, kind)";

const REQUEST_STATUS_LABELS = { open: "OPEN", claimed: "BEING BUILT", done: "BUILT" };

// What "Copy a starter prompt" puts on the clipboard: something a person who
// has never written code can paste into any AI chat to get a first version.
function starterPrompt(request) {
  return [
    "I work in medicine and I don't write code. Help me build a small tool for this problem:",
    "",
    request.title,
    ...(request.details ? ["", request.details] : []),
    "",
    "First ask me up to five short questions about who uses it, when, and what a good result looks like. " +
      "Then build the simplest version that works, as one HTML file I can open in my browser, " +
      "and tell me in plain words how to try it and what to check.",
    "",
    "Rules: use made-up example data only, never patient information. Don't send anything to an outside service. " +
      "If it calculates or recommends anything clinical, show the formula and its published source so I can check it.",
  ].join("\n");
}

function initRequestsPage() {
  const app = document.getElementById("requests-app");
  if (!app) return;

  let me = null;
  let filter = "open";
  const isModerator = () => me.role === "moderator" || me.role === "admin";

  const status = el("p", "account-status hub-status");
  status.setAttribute("role", "status");
  const say = (text, isError) => {
    status.textContent = text || "";
    status.classList.toggle("is-error", !!isError);
  };

  // Runs a change, then redraws the board
  async function act(work, failText) {
    say("> WORKING...");
    const { error } = await work();
    if (error) {
      console.error(error);
      say(failText, true);
      return;
    }
    say("");
    await load();
  }

  function requestForm() {
    const wrap = el("details", "account-details request-form");
    wrap.append(el("summary", "account-details-summary", "+ Post a problem"));

    const form = el("form", "account-details-form");
    const title = el("input", "join-input");
    title.id = "request-title";
    title.type = "text";
    title.required = true;
    title.minLength = 5;
    title.maxLength = 120;
    title.placeholder = "Finding who is on call takes me ten minutes…";
    const titleLabel = el("label", "join-label", "What's the problem?");
    titleLabel.htmlFor = title.id;
    const titleRow = el("div", "join-row join-row--stacked");
    titleRow.append(titleLabel, title);

    const details = el("textarea", "join-input");
    details.id = "request-details";
    details.rows = 3;
    details.maxLength = 1000;
    details.placeholder = "Who runs into it, and how often? What would a good fix do? (optional)";
    const detailsLabel = el("label", "join-label", "Details");
    detailsLabel.htmlFor = details.id;
    const detailsRow = el("div", "join-row join-row--stacked");
    detailsRow.append(detailsLabel, details);

    const send = el("button", "join-submit", "> Post problem");
    send.type = "submit";
    form.append(titleRow, detailsRow, send,
      el("p", "join-hint", "// Visible to members. No patient information: describe the problem, not a patient."));

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const text = title.value.trim();
      if (text.length < 5) return;
      send.disabled = true;
      await act(() => db.from("tool_requests").insert({
        author_id: me.id,
        title: text,
        details: details.value.trim() || null,
      }), "> COULD NOT POST YOUR PROBLEM. Please try again.");
      send.disabled = false;
    });

    wrap.append(form);
    return wrap;
  }

  function requestCard(request, votes, mine, myProjects) {
    const card = el("article", "request-card");

    // Upvote: a toggle. Built requests keep their count but can't be voted on.
    const voted = mine.has(request.id);
    const vote = button(`▲ ${votes}`, "request-vote", () => act(
      () => (voted
        ? db.from("tool_request_votes").delete().eq("request_id", request.id).eq("user_id", me.id)
        : db.from("tool_request_votes").insert({ request_id: request.id, user_id: me.id })),
      "> COULD NOT SAVE YOUR VOTE. Please try again."));
    vote.setAttribute("aria-pressed", String(voted));
    vote.setAttribute("aria-label", voted ? `Remove your vote (${votes} votes)` : `Upvote (${votes} votes)`);
    vote.disabled = request.status === "done";

    const body = el("div", "request-body");
    const head = el("div", "hub-card-head");
    head.append(el("span", "project-title", request.title),
      el("span", `member-tag request-${request.status}`, REQUEST_STATUS_LABELS[request.status]));
    body.append(head);
    if (request.details) body.append(el("p", "request-details", request.details));
    body.append(el("p", "hub-card-meta",
      `// ${(request.author && request.author.full_name) || "Member"} · ${formatDate(request.created_at)}`));

    const actions = el("div", "request-actions");
    const claimedByMe = request.claimer && request.claimer.id === me.id;

    if (request.status === "open") {
      actions.append(button("> I'll build this", "hub-tab hub-tab--submit", () => act(
        () => db.rpc("claim_tool_request", { target: request.id }),
        "> COULD NOT CLAIM IT. Someone may have just picked it up.")));
    } else if (request.status === "claimed") {
      actions.append(el("span", "note", claimedByMe
        ? "// You're building this."
        : `// ${(request.claimer && request.claimer.full_name) || "A member"} is building this.`));
      if (claimedByMe || isModerator()) {
        // Optionally point at the finished, published project
        const pick = el("select", "join-input request-pick");
        pick.setAttribute("aria-label", "The published creation that solves this problem");
        const none = el("option", null, "No project to link");
        none.value = "";
        pick.append(none);
        for (const project of myProjects) {
          const option = el("option", null, project.title);
          option.value = project.id;
          pick.append(option);
        }
        actions.append(
          pick,
          button("> Mark built", "hub-tab", () => act(
            () => db.rpc("complete_tool_request", { target: request.id, built: pick.value || null }),
            "> COULD NOT MARK IT BUILT. Please try again.")),
          button("Release", "hub-tab", () => act(
            () => db.rpc("release_tool_request", { target: request.id }),
            "> COULD NOT RELEASE IT. Please try again."))
        );
      }
    } else if (request.project) {
      const link = el("a", "account-mod-link", `> OPEN: ${request.project.title}`);
      link.href = `${request.project.kind === "material" ? "learn.html" : "hub.html"}?project=${encodeURIComponent(request.project.id)}`;
      actions.append(link);
    } else {
      actions.append(el("span", "note",
        `// Built by ${(request.claimer && request.claimer.full_name) || "a member"}.`));
    }

    // A first message for the member's own AI assistant: nothing is sent from here
    if (request.status !== "done") actions.append(copyButton("Copy a starter prompt", () => starterPrompt(request)));

    const mayDelete = isModerator() || (request.author && request.author.id === me.id && request.status === "open");
    if (mayDelete) {
      actions.append(button("Delete", "hub-tab request-delete", () => {
        if (!window.confirm("Delete this problem? This can't be undone.")) return;
        act(() => db.from("tool_requests").delete().eq("id", request.id),
          "> COULD NOT DELETE IT. Please try again.");
      }));
    }

    if (request.author && request.author.id !== me.id) actions.append(reportButton("request", request.id));
    body.append(actions);
    card.append(vote, body);
    return card;
  }

  async function load() {
    const [requests, votes, projects] = await Promise.all([
      db.from("tool_requests").select(REQUEST_COLUMNS).order("created_at", { ascending: false }),
      db.from("tool_request_votes").select("request_id, user_id"),
      db.from("projects").select("id, title").eq("author_id", me.id).eq("status", "published")
        .order("created_at", { ascending: false }),
    ]);
    if (requests.error || votes.error) {
      console.error(requests.error || votes.error);
      app.replaceChildren(el("p", "account-status is-error", "> THE PROBLEM BOARD ISN'T AVAILABLE YET. Please try again later."));
      return;
    }

    const counts = new Map();
    const mine = new Set();
    for (const row of votes.data) {
      counts.set(row.request_id, (counts.get(row.request_id) || 0) + 1);
      if (row.user_id === me.id) mine.add(row.request_id);
    }

    const tabs = el("div", "filter-bar");
    tabs.setAttribute("role", "group");
    tabs.setAttribute("aria-label", "Filter problems by status");
    for (const [key, label] of [["open", "OPEN"], ["claimed", "BEING BUILT"], ["done", "BUILT"]]) {
      const n = requests.data.filter((r) => r.status === key).length;
      const tab = button(`${label} (${n})`, "filter-btn", () => { filter = key; load(); });
      tab.setAttribute("aria-pressed", String(filter === key));
      tabs.append(tab);
    }

    // Most wanted first; ties go to the newer request
    const shown = requests.data
      .filter((r) => r.status === filter)
      .sort((a, b) => (counts.get(b.id) || 0) - (counts.get(a.id) || 0));

    const nodes = [requestForm(), tabs, status];
    if (!shown.length) {
      nodes.push(filter === "open"
        ? emptyState("// No open problems yet", "What wastes ten minutes of your day? Post it above and see who else has the same problem.")
        : emptyState(filter === "claimed" ? "// Nothing being built right now" : "// Nothing built yet",
          "Pick an open problem and say you'll build a fix."));
    } else {
      const list = el("div", "request-list");
      shown.forEach((request) => list.append(
        requestCard(request, counts.get(request.id) || 0, mine, projects.data || [])));
      nodes.push(list);
    }
    app.replaceChildren(...nodes);
  }

  (async () => {
    app.replaceChildren(loadingBlock("> CHECKING ACCESS..."));
    try {
      const { session, profile } = await getSessionAndProfile();
      const gate = (text, linkText) => {
        const link = el("a", "account-mod-link", linkText);
        link.href = "account.html";
        app.replaceChildren(el("p", "account-status", "> MEMBERS ONLY"), el("p", null, text), link);
      };
      if (!session) {
        return gate("Sign in to see the problems members have posted, vote, and add your own.",
          "> SIGN IN OR REQUEST MEMBERSHIP");
      }
      if (!profile || !["member", "moderator", "admin"].includes(profile.role)) {
        return gate("Your membership isn't active yet. The board opens once a moderator approves you.", "> CHECK YOUR STATUS");
      }
      me = profile;
      await load();
    } catch (err) {
      console.error(err);
      app.replaceChildren(el("p", "account-status is-error", "> COULD NOT LOAD THE BOARD. Please refresh the page."));
    }
  })();
}

document.addEventListener("DOMContentLoaded", initRequestsPage);
