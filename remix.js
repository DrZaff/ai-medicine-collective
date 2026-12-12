// === AI Medicine Collective: Remix (remix.html) and running spin-offs (play.html) ===
//
// Loaded after the Supabase library, auth.js and hub.js (it uses db, el,
// button, copyText, getSessionAndProfile from auth.js and SITE_GAMES,
// SITE_CREATIONS, REMIX_COLUMNS, CREATION_CODE_BUCKET, uploadCreationCode,
// findSecrets and notifyOrganizersOfProject from hub.js; they share one global
// scope, so top-level names here must not repeat theirs).
//
// remix.html?id=<creation> or ?site=games/antibiose.html: approved members
// get a copy of an app's code (one web page), change it, try it and share it
// as a spin-off, which goes through moderator review like any creation. The
// original is never touched. Who may read which code is enforced by the
// database (migration 028), not by this file.
//
// Every app runs in a sandboxed frame WITHOUT allow-same-origin: it gets an
// opaque origin, so it can't read this site's sign-in, cookies or storage.
// Its own localStorage calls get an in-memory stand-in instead.

// Injected first into every app we run: a <base> for its relative links, and
// a memory-only localStorage/sessionStorage (the real ones throw in an opaque origin)
const REMIX_STORAGE_SHIM = "<script>(function(){function m(){var d={};return{getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null},setItem:function(k,v){d[String(k)]=String(v)},removeItem:function(k){delete d[String(k)]},clear:function(){d={}},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}}}var ok=true;try{window.localStorage.getItem('x')}catch(e){ok=false}if(!ok){try{Object.defineProperty(window,'localStorage',{value:m(),configurable:true});Object.defineProperty(window,'sessionStorage',{value:m(),configurable:true})}catch(e){}}})();<\/script>";

function remixAppDocument(html, baseHref) {
  const head = `<base href="${baseHref.replace(/"/g, "")}">${REMIX_STORAGE_SHIM}`;
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (tag) => tag + head) : head + html;
}

// The sandboxed frame an app runs in
function remixFrame(title) {
  const frame = el("iframe", "remix-frame");
  frame.title = title;
  frame.setAttribute("sandbox", "allow-scripts allow-forms allow-modals allow-popups allow-downloads allow-pointer-lock");
  frame.setAttribute("referrerpolicy", "no-referrer");
  frame.setAttribute("allow", "fullscreen");
  return frame;
}

// The folder a site app lives in, as a full address (for its relative links)
function remixSiteBase(path) {
  return new URL(path.replace(/[^/]*$/, ""), window.location.href).href;
}

// Rough size in tokens (about 3.3 characters each for code)
const remixTokens = (text) => Math.ceil(text.length / 3.3);

/* ========= Claude with the member's own key (optional) ========= */

// The member pays Anthropic directly; the key goes from their browser to
// api.anthropic.com and nowhere else (not to this site).
const REMIX_KEY_STORE = "amc-anthropic-key";
const REMIX_MODEL = "claude-opus-5-5";
// $ per million tokens for REMIX_MODEL (input, output), for the estimate shown
const REMIX_PRICE = { input: 4, output: 20 };

const REMIX_SYSTEM = [
  "You change a single-file web app (one HTML file with its CSS and JavaScript inside) for a member of the AI Medicine Collective, a community of clinicians who build AI tools.",
  "Reply with the COMPLETE updated file in one ```html code block: every line, never \"rest unchanged\" or other placeholders, because it replaces the file as it is.",
  "Change only what was asked; keep everything else working as before. Keep it one file with no build step.",
  "Never add trackers, ads, passwords or API keys, or code that sends what people type to another website.",
  "If the request would make a clinical tool give unsafe answers, make no change and explain why instead.",
  "After the code block, say what you changed in at most three short lines.",
].join("\n");

function remixPrompt(title, request, code) {
  return [
    `I'm remixing a web app called "${title}". It's one HTML file (below). Please make this change:`,
    "",
    request,
    "",
    "Rules:",
    "- Reply with the COMPLETE updated HTML file in a single ```html code block, so I can paste it back. Don't skip parts or write \"rest unchanged\".",
    "- Keep everything else working as before, and keep it one file with no build step.",
    "- Don't add trackers, ads, passwords or API keys, or code that sends data to other websites.",
    "- After the code block, list what you changed in at most three short lines.",
    "",
    "The current file:",
    "```html",
    code,
    "```",
  ].join("\n");
}

// The HTML file in an AI's answer: a ```html block, else <!DOCTYPE …</html>
function remixExtractHtml(text) {
  const fences = [...text.matchAll(/```(?:html|HTML)?[ \t]*\r?\n([\s\S]*?)```/g)].map((m) => m[1]);
  const fenced = fences.sort((a, b) => b.length - a.length)[0];
  if (fenced && /<(?:!doctype|html|body|script|div)/i.test(fenced)) return fenced.trim() + "\n";
  const start = text.search(/<!doctype html|<html[\s>]/i);
  const end = text.toLowerCase().lastIndexOf("</html>");
  if (start >= 0 && end > start) return text.slice(start, end + 7) + "\n";
  return null;
}

// Streams Claude's answer; onText(sofar) after each piece. Returns the full text.
async function remixAskClaude({ key, title, request, code, signal, onText }) {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    signal,
    headers: {
      "content-type": "application/json",
      "x-api-key": key,
      "anthropic-version": "2026-10-21",
      // the documented switch for calling the API straight from a browser
      "anthropic-dangerous-direct-browser-access": "true",
      // if Claude declines, the API retries on Anthropic's recommended fallback model
      "anthropic-beta": "server-side-fallback-2026-07-01",
    },
    body: JSON.stringify({
      model: REMIX_MODEL,
      max_tokens: 128000,
      stream: true,
      fallbacks: "default",
      output_config: { effort: "medium" },
      system: REMIX_SYSTEM,
      messages: [{
        role: "user",
        content: [
          { type: "text", text: `The app, "${title}":\n<app>\n${code}\n</app>` },
          { type: "text", text: `The change I want:\n${request}` },
        ],
      }],
    }),
  });

  if (!response.ok) {
    let message = `${response.status}`;
    try {
      const body = await response.json();
      message = (body.error && body.error.message) || message;
    } catch {
      // keep the status code
    }
    if (response.status === 401) throw new Error("Anthropic didn't accept that key. Check it at console.anthropic.com.");
    if (response.status === 429) throw new Error("Anthropic says you've hit a rate limit. Wait a minute and try again.");
    if (response.status === 400 && /credit|balance|billing/i.test(message)) throw new Error("Your Anthropic account has no credit left. Add some at console.anthropic.com.");
    throw new Error(`Anthropic answered: ${message}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  let stopReason = null;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let cut;
    while ((cut = buffer.indexOf("\n\n")) >= 0) {
      const chunk = buffer.slice(0, cut);
      buffer = buffer.slice(cut + 2);
      const data = chunk.split("\n").filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim()).join("");
      if (!data) continue;
      let event;
      try {
        event = JSON.parse(data);
      } catch {
        continue;
      }
      if (event.type === "content_block_delta" && event.delta && event.delta.type === "text_delta") {
        text += event.delta.text;
        onText(text);
      } else if (event.type === "message_delta" && event.delta) {
        stopReason = event.delta.stop_reason || stopReason;
      } else if (event.type === "error") {
        throw new Error((event.error && event.error.message) || "Anthropic reported an error.");
      }
    }
  }
  if (stopReason === "refusal") throw new Error("Claude declined this change. Try describing it differently.");
  if (stopReason === "max_tokens") throw new Error("The answer was cut off: this app may be too long to rewrite in one go. Try a smaller change, or edit the Code tab.");
  return text;
}

/* ========= remix.html ========= */

function initRemixPage() {
  const app = document.getElementById("remix-app");
  if (!app) return;
  const params = new URLSearchParams(window.location.search);
  const show = (...nodes) => app.replaceChildren(...nodes);
  const link = (text, href, className) => {
    const a = el("a", className, text);
    a.href = href;
    return a;
  };

  let me = null;
  let source = null; // { title, credit, code, base, category, remixOf, remixOfSite, back }
  let code = "";
  const history = [];
  let draftKey = "";

  async function loadSource() {
    const site = params.get("site");
    if (site) {
      const entry = [...SITE_GAMES, ...SITE_CREATIONS].find((e) => e.remix === site);
      if (!entry) return null;
      const response = await fetch(site, { cache: "no-cache" });
      if (!response.ok) throw new Error("fetch failed");
      return {
        title: entry.title,
        credit: `${entry.title} by AI Medicine Collective`,
        code: await response.text(),
        base: remixSiteBase(site),
        category: SITE_GAMES.includes(entry) ? "Games" : entry.group,
        remixOf: null,
        remixOfSite: site,
        back: `hub.html?site=${encodeURIComponent(entry.key)}`,
      };
    }
    const id = params.get("id");
    if (!id) return null;
    const { data: project, error } = await db.from("projects")
      .select(`id, title, category, status, ${REMIX_COLUMNS}, author:profiles!projects_author_id_fkey(id, full_name)`)
      .eq("id", id).maybeSingle();
    if (error) throw error;
    if (!project || !project.code_path) return null;
    if (!(project.remix_open || (project.author && project.author.id === me.id))) return null;
    const { data: blob, error: downloadError } = await db.storage.from(CREATION_CODE_BUCKET).download(project.code_path);
    if (downloadError) throw downloadError;
    return {
      title: project.title,
      credit: `${project.title} by ${(project.author && project.author.full_name) || "a member"}`,
      code: await blob.text(),
      base: new URL(".", window.location.href).href,
      category: HUB_KINDS.project.categories.includes(project.category) ? project.category : "Other",
      remixOf: project.id,
      remixOfSite: null,
      back: `hub.html?project=${encodeURIComponent(project.id)}`,
    };
  }

  function saveDraft() {
    try {
      if (code === source.code) localStorage.removeItem(draftKey);
      else localStorage.setItem(draftKey, code);
    } catch {
      // too big for this browser's storage: the work stays on the page
    }
  }

  function build() {
    const status = el("p", "account-status remix-status");
    status.setAttribute("role", "status");
    const say = (text, isError) => {
      status.textContent = text;
      status.classList.toggle("is-error", !!isError);
    };

    /* ---- left: the app (preview or code) ---- */
    const frame = remixFrame(`${source.title}: your version`);
    const codeBox = el("textarea", "join-input remix-code");
    codeBox.spellcheck = false;
    codeBox.setAttribute("aria-label", "The app's code");
    codeBox.wrap = "off";
    const codeWrap = el("div", "remix-code-wrap");
    codeWrap.hidden = true;
    const applyCode = button("> USE THIS CODE", "btn btn--primary", () => {
      setCode(codeBox.value, "> CODE UPDATED. The preview shows your version.");
      showTab("preview");
    });
    codeWrap.append(codeBox, applyCode);

    const tabs = el("div", "hub-toolbar remix-tabs");
    tabs.setAttribute("role", "tablist");
    const tabPreview = button("PREVIEW", "hub-tab", () => showTab("preview"));
    const tabCode = button("CODE", "hub-tab", () => showTab("code"));
    [tabPreview, tabCode].forEach((t) => t.setAttribute("role", "tab"));
    tabs.append(tabPreview, tabCode);
    function showTab(which) {
      frame.hidden = which !== "preview";
      codeWrap.hidden = which !== "code";
      tabPreview.setAttribute("aria-selected", String(which === "preview"));
      tabCode.setAttribute("aria-selected", String(which === "code"));
      if (which === "code") codeBox.value = code;
    }

    const refresh = () => { frame.srcdoc = remixAppDocument(code, source.base); };
    const undo = button("UNDO", "hub-tab", () => {
      if (!history.length) return;
      code = history.pop();
      saveDraft();
      refresh();
      codeBox.value = code;
      sync();
      say("> UNDONE.");
    });
    const reset = button("START OVER", "hub-tab", () => {
      if (code === source.code || !window.confirm("Go back to the original and drop your changes?")) return;
      history.push(code);
      code = source.code;
      saveDraft();
      refresh();
      codeBox.value = code;
      sync();
      say("> BACK TO THE ORIGINAL.");
    });
    const download = button("DOWNLOAD", "hub-tab", () => {
      const url = URL.createObjectURL(new Blob([code], { type: "text/html" }));
      const a = el("a");
      a.href = url;
      a.download = `${source.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "app"}-remix.html`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    });
    const tools = el("div", "remix-tools");
    tools.append(button("RELOAD", "hub-tab", refresh), undo, reset, download);
    const changed = el("p", "note remix-changed");

    function sync() {
      undo.disabled = !history.length;
      reset.disabled = code === source.code;
      changed.textContent = code === source.code
        ? "// This is still the original. Describe a change on the right, or edit the code."
        : `// Your version (${Math.round(new Blob([code]).size / 1024)} KB). Saved on this device until you share it or start over.`;
    }

    function setCode(next, message) {
      if (next === code) {
        say("> NOTHING CHANGED.");
        return;
      }
      history.push(code);
      if (history.length > 15) history.shift();
      code = next;
      saveDraft();
      refresh();
      sync();
      say(message);
    }

    const stage = el("section", "remix-stage");
    stage.append(tabs, frame, codeWrap, tools, changed);

    /* ---- right: the steps ---- */
    const steps = el("section", "remix-steps");

    // 1. what to change
    const ask = el("textarea", "join-input");
    ask.id = "remix-ask";
    ask.rows = 4;
    ask.maxLength = 4000;
    ask.placeholder = "e.g. Add a dark mode. Make the buttons bigger on phones. Add a timer that counts down from 60 seconds.";
    const askLabel = el("label", "join-label", "1. What would you change?");
    askLabel.htmlFor = ask.id;
    const needAsk = () => {
      if (ask.value.trim().length >= 3) return ask.value.trim();
      say("> FIRST WRITE WHAT YOU'D LIKE TO CHANGE.", true);
      ask.focus();
      return null;
    };

    // 2a. your own AI chat (free): copy, then paste back
    const tokens = remixTokens(source.code);
    const copy = button("> COPY FOR MY AI", "btn btn--primary", async () => {
      const request = needAsk();
      if (!request) return;
      try {
        await copyText(remixPrompt(source.title, request, code));
        say("> COPIED. Paste it into Claude, ChatGPT or another AI chat, then paste its whole answer below.");
      } catch {
        say("> COULD NOT COPY. Use the Code tab to copy the code by hand.", true);
      }
    });
    const paste = el("textarea", "join-input");
    paste.id = "remix-paste";
    paste.rows = 4;
    paste.placeholder = "Paste the AI's whole answer here (the code block is picked out for you).";
    const pasteLabel = el("label", "join-label", "Paste the answer");
    pasteLabel.htmlFor = paste.id;
    const usePaste = button("> TRY THIS VERSION", "btn", () => {
      const html = remixExtractHtml(paste.value);
      if (!html) {
        say("> NO WEB PAGE FOUND IN THAT ANSWER. Ask the AI for the complete file in one ```html code block.", true);
        return;
      }
      if (html.length < source.code.length * 0.5) {
        say("> THAT LOOKS LIKE PART OF THE FILE, NOT ALL OF IT. Ask the AI for the complete file, then paste again.", true);
        return;
      }
      setCode(html, "> HERE'S YOUR VERSION. Try it in the preview; Undo goes back.");
      paste.value = "";
      showTab("preview");
    });
    const own = el("div", "remix-way");
    own.append(el("h4", "remix-way-title", "2. Use your own AI chat (free)"),
      el("p", "note", "// Copies your request and the app's code. Your AI writes the new version; nothing is sent from this page."),
      copy, pasteLabel, paste, usePaste);
    if (tokens > 30000) {
      own.append(el("p", "note remix-size-note",
        `// This app is long (about ${Math.round(tokens / 1000)}k tokens). Free AI plans may refuse a file this size; Claude.ai and paid ChatGPT plans handle it. You can also edit the Code tab directly.`));
    }

    // 2b. your own Claude API key (optional, paid by you)
    const keyBox = el("details", "account-details remix-key");
    keyBox.append(el("summary", "account-details-summary", "// Or: let Claude make the change with your own API key"));
    const keyBody = el("div", "remix-key-body");
    const keyInput = el("input", "join-input");
    keyInput.id = "remix-key";
    keyInput.type = "password";
    keyInput.autocomplete = "off";
    keyInput.spellcheck = false;
    keyInput.placeholder = "sk-ant-…";
    const keyLabel = el("label", "join-label", "Your Anthropic API key");
    keyLabel.htmlFor = keyInput.id;
    const remember = el("input");
    remember.type = "checkbox";
    remember.id = "remix-key-remember";
    const rememberRow = el("label", "hub-confirm");
    rememberRow.append(remember, " Remember it on this device (otherwise it's forgotten when you close the tab)");
    try {
      const saved = localStorage.getItem(REMIX_KEY_STORE) || sessionStorage.getItem(REMIX_KEY_STORE);
      if (saved) keyInput.value = saved;
      remember.checked = !!localStorage.getItem(REMIX_KEY_STORE);
    } catch {
      // storage blocked: the key is typed each time
    }
    const estimate = () => {
      const input = remixTokens(code) + 600;
      const output = remixTokens(code) + 300;
      return (input * REMIX_PRICE.input + output * REMIX_PRICE.output) / 1e6;
    };
    const cost = el("p", "note");
    const forget = button("FORGET MY KEY", "hub-tab", () => {
      keyInput.value = "";
      remember.checked = false;
      try {
        localStorage.removeItem(REMIX_KEY_STORE);
        sessionStorage.removeItem(REMIX_KEY_STORE);
      } catch {
        // nothing stored
      }
      say("> KEY FORGOTTEN ON THIS DEVICE.");
    });
    let controller = null;
    const stop = button("STOP", "mod-decline", () => controller && controller.abort());
    stop.hidden = true;
    const run = button("> MAKE THE CHANGE WITH CLAUDE", "btn btn--primary", async () => {
      const request = needAsk();
      if (!request) return;
      const key = keyInput.value.trim();
      if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(key)) {
        say("> THAT DOESN'T LOOK LIKE AN ANTHROPIC API KEY (it starts with sk-ant-).", true);
        keyInput.focus();
        return;
      }
      try {
        if (remember.checked) {
          localStorage.setItem(REMIX_KEY_STORE, key);
          sessionStorage.removeItem(REMIX_KEY_STORE);
        } else {
          sessionStorage.setItem(REMIX_KEY_STORE, key);
          localStorage.removeItem(REMIX_KEY_STORE);
        }
      } catch {
        // fine: not remembered
      }
      controller = new AbortController();
      run.disabled = true;
      stop.hidden = false;
      say("> ASKING CLAUDE... This can take a few minutes for a long app.");
      try {
        const answer = await remixAskClaude({
          key, title: source.title, request, code, signal: controller.signal,
          onText: (sofar) => say(`> CLAUDE IS WRITING YOUR VERSION... ${Math.round(sofar.length / 1024)} KB so far`),
        });
        const html = remixExtractHtml(answer);
        if (!html) throw new Error("Claude's answer had no complete web page in it. Try again, or describe the change differently.");
        const notes = answer.slice(answer.lastIndexOf("```") + 3).trim().slice(0, 400);
        setCode(html, notes ? `> DONE. ${notes}` : "> DONE. Try your version in the preview; Undo goes back.");
        showTab("preview");
      } catch (err) {
        say(err.name === "AbortError" ? "> STOPPED. Nothing changed." : `> ${err.message}`, err.name !== "AbortError");
      } finally {
        run.disabled = false;
        stop.hidden = true;
        controller = null;
        cost.textContent = `// About $${estimate().toFixed(2)} per change for an app this size, billed by Anthropic to your account (model: Claude Opus 5.5).`;
      }
    });
    cost.textContent = `// About $${estimate().toFixed(2)} per change for an app this size, billed by Anthropic to your account (model: Claude Opus 5.5).`;
    keyBody.append(
      el("p", "note", "// Optional, and paid by you. Your key goes from this browser straight to Anthropic (api.anthropic.com), never to this site or its database. Get one at console.anthropic.com; set a monthly spend limit there."),
      keyLabel, keyInput, rememberRow, cost, run, stop, forget);
    keyBox.append(keyBody);

    // 3. share it
    const share = el("form", "remix-way remix-share");
    const title = el("input", "join-input");
    title.id = "remix-title";
    title.required = true;
    title.minLength = 3;
    title.maxLength = 120;
    title.value = `${source.title} (my version)`.slice(0, 120);
    const titleLabel = el("label", "join-label", "Name");
    titleLabel.htmlFor = title.id;
    const about = el("textarea", "join-input");
    about.id = "remix-about";
    about.rows = 3;
    about.required = true;
    about.minLength = 20;
    about.maxLength = 4000;
    about.placeholder = "What's different in your version, and who is it for?";
    const aboutLabel = el("label", "join-label", "What did you change?");
    aboutLabel.htmlFor = about.id;
    const openToo = el("input");
    openToo.type = "checkbox";
    openToo.checked = true;
    const openRow = el("label", "hub-confirm");
    openRow.append(openToo, " Let other members remix my version too");
    const noPhi = el("input");
    noPhi.type = "checkbox";
    noPhi.required = true;
    const phiRow = el("label", "hub-confirm");
    phiRow.append(noPhi, " I confirm it contains no patient information, passwords or keys.");
    const send = el("button", "join-submit", "> Share my spin-off");
    send.type = "submit";
    share.append(el("h4", "remix-way-title", "3. Share your spin-off"),
      el("p", "note", `// It's listed under ${source.title} with credit to its creator, once a moderator checks it. It runs in a sandbox, labelled as a modified version.`),
      titleLabel, title, aboutLabel, about, openRow, phiRow, send);
    share.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (code === source.code) {
        say("> YOU HAVEN'T CHANGED ANYTHING YET.", true);
        return;
      }
      if (about.value.trim().length < 20) {
        say("> PLEASE SAY A LITTLE MORE ABOUT WHAT YOU CHANGED (20+ CHARACTERS).", true);
        return;
      }
      send.disabled = true;
      say("> CHECKING AND UPLOADING YOUR VERSION...");
      const uploaded = await uploadCreationCode(me.id, code);
      if (uploaded.error) {
        send.disabled = false;
        say(uploaded.error, true);
        return;
      }
      const row = {
        author_id: me.id,
        kind: "project",
        title: title.value.trim(),
        category: source.category,
        description: about.value.trim(),
        code_path: uploaded.path,
        remix_open: openToo.checked,
        remix_of: source.remixOf,
        remix_of_site: source.remixOfSite,
      };
      const { error } = await db.from("projects").insert(row);
      if (error) {
        console.error(error);
        db.storage.from(CREATION_CODE_BUCKET).remove([uploaded.path]).catch(() => {});
        send.disabled = false;
        say(`> COULD NOT SHARE IT: ${error.message}`, true);
        return;
      }
      notifyOrganizersOfProject(me, row);
      try {
        localStorage.removeItem(draftKey);
      } catch {
        // nothing saved
      }
      const done = el("div", "account-panel");
      done.append(el("p", "account-status", "> SENT FOR REVIEW"),
        el("p", null, `Thanks! A moderator will check your version of ${source.title}. Once it's approved it appears under the original, with credit to its creator, and in Member Creations. You can follow it under My submissions.`),
        link("> MY SUBMISSIONS", "hub.html?view=mine", "account-mod-link"),
        link("< BACK TO THE ORIGINAL", source.back, "back-link"));
      show(done);
    });

    steps.append(askLabel, ask, own, keyBox, share);

    const head = el("div", "remix-head");
    head.append(el("p", "note", `// Remixing ${source.credit}. The original never changes.`),
      link("< BACK TO THE ORIGINAL", source.back, "back-link"));
    const layout = el("div", "remix-layout");
    layout.append(stage, steps);
    show(head, status, layout);
    refresh();
    showTab("preview");
    sync();
  }

  (async () => {
    show(loadingBlock());
    try {
      const { session, profile } = await getSessionAndProfile();
      if (!profile || !["member", "moderator", "admin"].includes(profile.role)) {
        const gate = el("div", "account-panel");
        gate.append(el("p", "account-status", "> MEMBERS ONLY"),
          el("p", null, "Remixing is for members of the Collective: make your own version of an app, then share it with credit to its creator. Anyone can use the apps themselves."),
          session ? link("> CHECK YOUR MEMBERSHIP", "account.html", "account-mod-link")
            : link("> JOIN FREE", "join.html", "btn btn--primary"),
          session ? "" : link("> SIGN IN", "account.html", "btn"));
        show(gate);
        return;
      }
      me = profile;
      if (!(await remixUpgraded())) {
        show(el("p", "account-status", "> REMIX IS COMING SOON."));
        return;
      }
      source = await loadSource();
      if (!source) {
        show(el("p", "account-status is-error", "> THIS CAN'T BE REMIXED"),
          el("p", "note", "// It may not be open to remixing, or it may have been removed."),
          link("> MEMBER CREATIONS", "hub.html", "account-mod-link"));
        return;
      }
      draftKey = `amc-remix:${source.remixOf || source.remixOfSite}`;
      code = source.code;
      try {
        const draft = localStorage.getItem(draftKey);
        if (draft && draft !== source.code) {
          code = draft;
          history.push(source.code);
        }
      } catch {
        // no saved draft
      }
      build();
    } catch (err) {
      console.error(err);
      show(el("p", "account-status is-error", "> COULD NOT LOAD THE APP. Please refresh the page."));
    }
  })();
}

/* ========= play.html: a published spin-off, sandboxed and labelled ========= */

function initPlayPage() {
  const app = document.getElementById("play-app");
  if (!app) return;
  const show = (...nodes) => app.replaceChildren(...nodes);
  const id = new URLSearchParams(window.location.search).get("id");

  (async () => {
    try {
      if (!id || !(await remixUpgraded())) throw new Error("missing");
      const { data: project, error } = await db.from("projects")
        .select(`id, title, category, status, ${REMIX_COLUMNS}, author:profiles!projects_author_id_fkey(id, full_name)`)
        .eq("id", id).maybeSingle();
      if (error) throw error;
      if (!project || !project.code_path || !project.remix_credit) {
        show(el("p", "account-status is-error", "> NOT FOUND"),
          el("p", "note", "// It may have been removed, or it isn't published yet."));
        return;
      }
      const { data: blob, error: downloadError } = await db.storage.from(CREATION_CODE_BUCKET).download(project.code_path);
      if (downloadError) throw downloadError;
      const html = await blob.text();

      document.title = `${project.title} – AI Medicine Collective`;
      const bar = el("div", "play-bar");
      const label = el("p", "play-label");
      label.append(el("strong", null, project.title),
        el("span", null, ` by ${(project.author && project.author.full_name) || "a member"}. Spin-off of ${project.remix_credit}: a modified version, not checked by the original creator.`));
      bar.append(label);
      if (project.category === "Clinical tools & calculators") {
        bar.append(el("p", "spinoff-warning", "Not for clinical use. A changed clinical tool may give wrong answers."));
      }
      if (project.status !== "published") bar.append(el("p", "note", "// Not published yet: you're seeing it as its author or a moderator."));
      const details = el("a", "back-link", "< DETAILS AND SUGGESTIONS");
      details.href = `hub.html?project=${encodeURIComponent(project.id)}`;
      bar.append(details);

      const frame = remixFrame(project.title);
      frame.classList.add("play-frame");
      const site = project.remix_of_site;
      frame.srcdoc = remixAppDocument(html, site ? remixSiteBase(site) : new URL(".", window.location.href).href);
      show(bar, frame);
    } catch (err) {
      console.error(err);
      show(el("p", "account-status is-error", "> COULD NOT LOAD THIS SPIN-OFF."),
        el("p", "note", "// Please refresh the page."));
    }
  })();
}

document.addEventListener("DOMContentLoaded", initRemixPage);
document.addEventListener("DOMContentLoaded", initPlayPage);
