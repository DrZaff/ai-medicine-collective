// Local design preview. Posts require a verified account. Board data stays on this device.
(() => {
  const key = "aimc-board-preview-v2";
  const examples = [
    ["Find the right hospital protocol", "Our policies live in three different places. I want one search box that links to the current document.", 42],
    ["Make shift swaps easier", "When someone needs coverage, we spend hours comparing calendars. Could we see eligible swaps at a glance?", 31],
    ["Turn lecture slides into practice questions", "I’d like a short quiz after each lecture, with every answer linked back to the original slide.", 26, 2]
  ];
  const list = document.querySelector("#problems");
  const filter = document.querySelector("#board-filter");
  const status = document.querySelector("#board-status");
  const dialog = document.querySelector("#post-dialog");
  let rows = examples.map(([title, details, votes, seed = 0]) => ({title, details, votes, seed, claims: []}));
  try { rows = JSON.parse(localStorage.getItem(key)) || rows; } catch {}
  function node(tag, text) {
    const n = document.createElement(tag);
    n.textContent = text;
    return n;
  }
  function update(message) {
    try { localStorage.setItem(key, JSON.stringify(rows)); } catch { message = "Preview changes only last until reload."; }
    status.textContent = message;
    draw();
  }
  const score = row => row.votes + Number(!!row.voted);
  const count = row => row.seed + row.claims.length;
  const state = row => count(row) ? "In progress" : "Open";
  let viewer = "guest";
  function sync() {
    try { rows = JSON.parse(localStorage.getItem(key)) || rows; } catch {}
    draw();
  }
  window.addEventListener("storage", e => { if (e.key === key) sync(); });
  document.addEventListener("DOMContentLoaded", () => {
    if (typeof db === "undefined") return;
    db.auth.onAuthStateChange((event, session) => {
      viewer = session?.user?.id || "guest";
      sync();
    });
  });
  function draw() {
    const shown = rows.filter(row => filter.selectedIndex < 2 || state(row) === filter.value);
    if (filter.selectedIndex === 0) shown.sort((a,b) => score(b) - score(a));
    list.replaceChildren();
    if (!shown.length) list.append(node("p", "No problems in this view yet."));
    shown.forEach(row => {
      const item = node("article", "");
      const vote = node("button", "▲\n" + score(row));
      vote.className = "board-vote";
      vote.setAttribute("aria-pressed", String(!!row.voted));
      vote.setAttribute("aria-label", "Upvote " + row.title + ", " + score(row) + " votes");
      vote.onclick = () => {
        row.voted = !row.voted;
        update(row.voted ? "Vote added" : "Vote removed");
        list.querySelectorAll(".board-vote")[Array.from(list.querySelectorAll("h3")).findIndex(h => h.textContent === row.title)]?.focus({preventScroll:true});
      };
      const copy = node("div", "");
      copy.append(node("h3", row.title), node("p", row.details));
      const mine = row.claims.includes(viewer);
      const total = count(row);
      if (total) copy.append(node("small", total + (total === 1 ? " builder" : " builders") + (mine ? " · including you" : "")));
      const action = node("button", mine ? "Release claim" : total ? "Join builders" : "I’ll build this");
      action.onclick = () => {
        if (mine) row.claims = row.claims.filter(id => id !== viewer);
        else row.claims.push(viewer);
        filter.selectedIndex = 0;
        update(mine ? "Your claim was released." : "You’re building this. Others can join too.");
      };
      item.append(vote, copy, action);
      list.append(item);
    });
  }
  filter.onchange = () => {status.textContent = "";draw();};
  const gate = document.querySelector("#account-gate");
  const post = document.querySelector("#post-form");
  async function account() {
    try {
      const {data, error} = await db.auth.getUser();
      if (!error && data.user && !data.user.is_anonymous) return data.user.id;
    } catch {}
    return null;
  }
  function showPost(id) {
    gate.hidden = !!id;
    post.hidden = !id;
    dialog.setAttribute("aria-label", id ? "Post a problem" : "Sign in to post a problem");
    dialog.removeAttribute("aria-labelledby");
    if (!dialog.open) dialog.showModal();
  }
  let author;
  document.querySelector("#post-problem").onclick = async () => {
    author = await account();
    showPost(author);
  };
  document.querySelector("#cancel").onclick = () => dialog.close();
  document.querySelector("#post-form").onsubmit = async event => {
    event.preventDefault();
    const form = event.target;
    const title = form.querySelector("input").value.trim();
    const details = form.querySelector("textarea").value.trim();
    if (title.length < 5 || !details) return;
    const submit = form.querySelector("button[type=submit]");
    submit.disabled = true;
    const id = await account();
    submit.disabled = false;
    if (!dialog.open) return;
    if (!id || id !== author) return showPost(null);
    sync();
    rows.unshift({title, details, votes:0, seed:0, claims:[], author:id});
    filter.selectedIndex = 1;
    update("Added to local preview");
    form.reset();
    dialog.close();
  };
  draw();
})();
