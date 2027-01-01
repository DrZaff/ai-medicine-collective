// === AI Medicine Collective - shared page behavior ===
// (Sign-in, account and moderation code lives in auth.js.)

// "2026-10-07" -> "Oct 7, 2026". Anything that isn't a plain date comes back unchanged.
function niceDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso))) return iso;
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US",
    { timeZone: "UTC", year: "numeric", month: "short", day: "numeric" });
}

/* ========= ALL PAGES: two looks, one site ========= */

// The site has two themes. "modern" (clean, light) is what everyone sees
// first (the dark Anatomy Plate look); "terminal" is the original
// green-on-black design, switched on with the Terminal button. The choice is remembered on this device. A one-line
// script in each page's <head> applies it before the page is drawn; this
// code adds the button and the transition. style.css is the terminal look
// and the shared layout; modern.css restyles it when <html> has class "modern".
const THEME_STORAGE_KEY = "amc-theme";

function siteTheme() {
  return document.documentElement.classList.contains("terminal") ? "terminal" : "modern";
}

function setSiteTheme(theme) {
  document.documentElement.className = theme === "terminal" ? "terminal" : "modern";
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // not remembered; the page still switches
  }
  document.querySelectorAll(".theme-toggle").forEach((btn) => {
    // a terminal prompt for the round phone button; the words stay for
    // screen readers (modern.css hides them visually on phones only). Both
    // looks are dark now, so the button names the look it switches to.
    const label = document.createElement("span");
    label.className = "theme-toggle-label";
    label.textContent = theme === "terminal" ? "[ EXIT TERMINAL ]" : "Terminal";
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
      'stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 10l3 2-3 2M12 15h5"/></svg>';
    btn.append(label);
    btn.setAttribute("aria-pressed", String(theme === "terminal"));
  });
}

// A curtain of falling digits covers the page, the theme changes behind it,
// and the curtain fades away.
function matrixCurtain(onCovered) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !document.createElement("canvas").getContext) {
    onCovered();
    return;
  }
  const canvas = document.createElement("canvas");
  canvas.className = "matrix-curtain";
  canvas.setAttribute("aria-hidden", "true");
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  document.body.append(canvas);
  const ctx = canvas.getContext("2d");
  ctx.scale(ratio, ratio);

  const cell = width < 600 ? 14 : 18;
  const tail = 16; // glowing digits behind each column's leading edge
  ctx.font = `bold ${cell}px "Courier New", monospace`;
  ctx.textBaseline = "top";
  // Speeds scale with the window, so the curtain takes about the same time
  // (a little over a second) on a phone and on a tall monitor
  const columns = Array.from({ length: Math.ceil(width / cell) }, () => ({
    y: -Math.random() * height * 0.35,            // staggered start: a ragged curtain edge
    speed: (height * (1 + Math.random() * 0.8)) / 30,
  }));
  const digit = () => String(Math.floor(Math.random() * 10));

  let covered = false;
  let last = 0;
  function frame(now) {
    if (now - last < 28) return requestAnimationFrame(frame); // about 35 frames a second
    last = now;
    let lowest = Infinity;
    columns.forEach((column, i) => {
      const x = i * cell;
      column.y += column.speed;
      lowest = Math.min(lowest, column.y);
      // solid black above the tail, then the digits fading up from the leading edge
      ctx.fillStyle = "#000";
      ctx.fillRect(x, 0, cell, Math.max(0, column.y + cell));
      for (let k = 0; k < tail; k++) {
        const y = column.y - k * cell;
        if (y < -cell || y > height) continue;
        ctx.fillStyle = k === 0 ? "#d7ffe6" : `rgba(0, 255, 102, ${(1 - k / tail).toFixed(2)})`;
        ctx.fillText(digit(), x + 2, y);
      }
    });
    if (lowest - tail * cell > height) {
      // the whole screen is black: change the theme behind it, then lift
      if (!covered) {
        covered = true;
        onCovered();
        canvas.classList.add("is-lifting");
        setTimeout(() => canvas.remove(), 650);
      }
      return;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function initThemeToggle() {
  const header = document.querySelector(".terminal-frame header");
  if (!header) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "theme-toggle";
  btn.title = "Switch between the new design and the original terminal design";
  let busy = false;
  btn.addEventListener("click", () => {
    if (busy) return;
    if (siteTheme() === "modern") {
      busy = true;
      matrixCurtain(() => {
        setSiteTheme("terminal");
        busy = false;
      });
    } else {
      // back to light: a short fade is enough
      document.documentElement.classList.add("theme-fading");
      setTimeout(() => {
        setSiteTheme("modern");
        document.documentElement.classList.remove("theme-fading");
      }, 180);
    }
  });
  header.prepend(btn);

  // On phones the menu is folded away, so every page but the home page gets
  // a Home button beside it (hidden on wider screens, where the menu has one)
  const brand = header.querySelector(".headline a");
  const onHome = /(^|\/)(index(\.html)?)?$/.test(window.location.pathname);
  if (brand && !onHome && !header.querySelector(".home-button")) {
    const home = document.createElement("a");
    home.className = "home-button";
    home.href = brand.getAttribute("href");
    home.setAttribute("aria-label", "Home");
    home.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
      'stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/></svg>' +
      "<span>[ HOME ]</span>";
    header.prepend(home);
  }
  setSiteTheme(siteTheme());
}

document.addEventListener("DOMContentLoaded", initThemeToggle);

// The footer lists every page (built from the header's own links, so the paths
// are right on every page), with the Collective's name and Instagram in the light design
// Footer names for the header's plain links (the header writes them in capitals)
const FOOTER_NAMES = { hub: "Member Creations" };
const LEGAL_PAGES = [["terms.html", "Terms of use"], ["privacy.html", "Privacy"], ["corrections.html", "Corrections"]];

function initFooterNav() {
  const footer = document.querySelector(".terminal-frame .footer");
  const links = [...document.querySelectorAll(".terminal-frame header .nav a")]
    .filter((link) => !link.matches(".nav-cta, .nav-account"));
  if (!footer || !links.length || footer.querySelector(".footer-nav")) return;
  const nav = document.createElement("nav");
  nav.className = "footer-nav";
  nav.setAttribute("aria-label", "Site");
  const brand = document.querySelector(".terminal-frame .headline a");
  if (brand) {
    const name = document.createElement("a");
    name.className = "footer-brand m-only";
    name.href = brand.getAttribute("href");
    name.textContent = "AI Medicine Collective";
    nav.append(name);
  }
  // The header menu is kept lean (Member Creations, Build with us, About),
  // so the footer lists every page: Home, Member Creations, Games, the
  // pages of the two groups and Our vision
  const prefix = brand ? brand.getAttribute("href").replace(/[^/]*$/, "") : "";
  const row = document.createElement("div");
  row.className = "footer-links";
  const plain = (href, text) => {
    const a = document.createElement("a");
    a.href = href;
    a.textContent = text;
    a.className = "as-written";
    return a;
  };
  row.append(plain(`${prefix}index.html`, "Home"));
  links.forEach((link) => {
    const href = link.getAttribute("href") || "";
    const group = MENU_GROUPS.find((g) => g.menu === pageOf(href));
    if (group) {
      row.append(...groupLinks(group, href.replace(/[^/]*$/, ""), "as-written"));
      return;
    }
    row.append(plain(href, FOOTER_NAMES[pageOf(href)] || link.textContent.trim()));
    if (pageOf(href) === "hub") row.append(plain(`${prefix}games.html`, "Games"));
  });
  const vision = plain(`${prefix}index.html#vision`, "Our vision");
  vision.setAttribute("data-vision", "");
  row.append(vision);
  const instagram = document.createElement("a");
  instagram.className = "m-only";
  instagram.href = "https://www.instagram.com/aimedicinecollective/";
  instagram.target = "_blank";
  instagram.rel = "noopener noreferrer";
  instagram.textContent = "Instagram";
  row.append(instagram);
  nav.append(row);

  // Terms and privacy, on every page
  const legal = document.createElement("div");
  legal.className = "footer-links footer-legal";
  LEGAL_PAGES.forEach(([page, label]) => {
    const a = document.createElement("a");
    a.href = prefix + page;
    a.textContent = label;
    legal.append(a);
  });
  nav.append(legal);
  footer.prepend(nav);

  // The independence note and disclaimer sit at the very bottom, inside the footer
  const note = document.querySelector(".terminal-frame .site-note");
  if (note) footer.append(note);
}

document.addEventListener("DOMContentLoaded", initFooterNav);

// "Our vision": a pop-up opened by any link marked data-vision (the home
// page's hero and the menu on every page), or by arriving at #vision
const VISION = {
  title: "Our vision",
  paragraphs: [
    "Medical education has always been shaped from the ground up. Many of the tools a generation of physicians " +
      "learned from, like Anki, Pathoma, Sketchy and Boards and Beyond, started with one learner or a small group, " +
      "not a large company.",
    "That's no accident. Physicians are curious by nature, and when we find a better way to learn or work, we want " +
      "to share it.",
    "What held most good ideas back was never the idea. It was time and money. AI has changed that: a resident with " +
      "a clear idea can now build in a weekend what once took a team and a budget.",
    "What's missing now is organization: a place to bring this work together, share what we build, learn from each " +
      "other, and turn scattered side projects into tools people rely on.",
    "That's why we built the AI Medicine Collective, a home for clinicians who create. Share a tool, borrow an idea, " +
      "find a collaborator, and see what the evidence says about AI in medicine.",
    "If this vision speaks to you, join us. Let's build something remarkable.",
  ],
  signoff: "Built by clinicians, for clinicians.",
};

function initVision() {
  let dialog = null;

  function build() {
    const make = (tag, className, text) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    // Links to other pages: relative to where this page sits
    const prefix = /\/(member|features)\/[^/]*$/.test(window.location.pathname) ? "../" : "";
    dialog = make("dialog", "vision-dialog");
    dialog.setAttribute("aria-labelledby", "vision-title");
    const close = make("button", "vision-close", "\u00d7");
    close.type = "button";
    close.setAttribute("aria-label", "Close");
    close.addEventListener("click", () => dialog.close());
    const body = make("div", "vision-body");
    const title = make("h2", "vision-title", VISION.title);
    title.id = "vision-title";
    body.append(make("p", "vision-kicker", "// AI Medicine Collective"), title);
    VISION.paragraphs.forEach((text) => body.append(make("p", "vision-text", text)));
    body.append(make("p", "vision-signoff", VISION.signoff));
    body.tabIndex = 0;   // the text scrolls on its own; arrow keys work in it
    const actions = make("div", "vision-actions");
    const join = make("a", "btn btn--primary", "> Join the Collective");
    join.href = `${prefix}join.html`;
    join.hidden = readSignedInRole() !== null;   // members don't need asking
    const tools = make("a", "btn", "> See member creations");
    tools.href = `${prefix}hub.html`;
    actions.append(join, tools);
    // Outside the scrolling text, so the x and the buttons are always in view
    dialog.append(close, body, actions);
    // a click on the backdrop (outside the box) closes it
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", () => {
      if (window.location.hash === "#vision") history.replaceState(null, "", window.location.pathname + window.location.search);
    });
    document.body.append(dialog);   // initTerminalMarks' observer handles its "// " and "> "
  }

  function open(event) {
    if (event) event.preventDefault();
    if (!dialog) build();
    if (typeof dialog.showModal === "function" && !dialog.open) dialog.showModal();
  }

  document.addEventListener("click", (event) => {
    const link = event.target.closest("[data-vision]");
    if (!link) return;
    // On another page the menu link goes to the home page's #vision; open it here instead
    open(event);
  });
  if (window.location.hash === "#vision") open();
}

document.addEventListener("DOMContentLoaded", initVision);

// The terminal voice puts "// " before captions, "> " before prompts and
// "< " before back links, and wraps the site name in "::". Those marks are
// part of the text all over the pages and scripts. This wraps each one in a
// <span class="t-only">, which the modern theme hides, so the same text
// reads naturally in both looks. It also catches text added later.
// Text that people wrote themselves (chat, comments, descriptions, blog
// posts) is never touched.
const TERMINAL_MARK = /^(\s*)(\/\/ |> |< )/;
const RAW_TEXT = ".t-only, .chat-body, .hub-description, .hub-comment-body, .request-details, .member-profile-text, " +
  ".blog-headline, .blog-intro, .blog-item-title, .blog-summary, .blog-why, .blog-archive-list a, .inbox-thread, " +
  ".review-title, .review-summary, .review-text, .review-list, .review-study-title, " +
  ".faq-question, .faq-text, .faq-source-title, " +
  "textarea, script, style, code, pre, [contenteditable], [contenteditable] *";

function markTerminalText(textNode) {
  const parent = textNode.parentElement;
  if (!parent || parent.closest(RAW_TEXT)) return;
  const match = TERMINAL_MARK.exec(textNode.data);
  const isButton = parent.matches(BUTTON_TEXT);
  if (!match) {
    if (isButton) sentenceCaseStatus(textNode);
    return;
  }
  const mark = document.createElement("span");
  mark.className = "t-only";
  mark.textContent = match[2];
  textNode.data = textNode.data.slice(match[0].length);
  parent.insertBefore(mark, textNode);
  if (match[2] === "> " && (isButton || parent.closest(STATUS_TEXT))) sentenceCaseStatus(textNode);
}

// Status and error lines start with a phrase in capitals ("> COULD NOT
// SAVE. Please try again."). The terminal look keeps the capitals; the
// default look reads it as a sentence ("Could not save. Please try
// again."). Both versions stay in the page, one hidden in each look.
const STATUS_TEXT = ".account-status, .account-form-status, .join-status, .blog-status, " +
  ".loading-label, .empty-state-title, .is-error, [role=status]";
// Buttons and button-like links written in capitals ("SIGN IN WITH GOOGLE")
// get the same treatment. Tabs and filters are labels and keep their capitals.
const BUTTON_TEXT = "button:not(.filter-btn, .hub-tab:not(.copy-btn), .nav-toggle, .theme-toggle), .btn, .account-mod-link, .chat-project-link";
const CAPS_RUN = /^(?:[A-Z0-9(][A-Z0-9'’(),/&+-]*(?:\.\.\.|[.:!?])?(?:\s+|$))+/;
const KEEP_CAPS = /\b(ai|faq|png|jpeg|webp|mb|pdf|url|id|phi|ok)\b/g;

function sentenceCaseStatus(textNode) {
  const run = (CAPS_RUN.exec(textNode.data) || [""])[0];
  if ((run.match(/[A-Z]/g) || []).length < 4) return;
  const plain = run.toLowerCase()
    .replace(/\bgoogle\b/g, "Google")
    .replace(/\bapp store\b/g, "App Store")
    .replace(KEEP_CAPS, (word) => word.toUpperCase())
    .replace(/(^|[.!?]\s+|welcome,\s+)([a-z])/g, (all, lead, letter) => lead + letter.toUpperCase());
  const terminal = document.createElement("span");
  terminal.className = "t-only";
  terminal.textContent = run;
  const modern = document.createElement("span");
  modern.className = "m-only";
  modern.textContent = plain;
  textNode.data = textNode.data.slice(run.length);
  textNode.parentNode.insertBefore(terminal, textNode);
  textNode.parentNode.insertBefore(modern, textNode);
}

function markTerminalTextIn(node) {
  if (node.nodeType === Node.TEXT_NODE) return markTerminalText(node);
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const found = [];
  while (walker.nextNode()) found.push(walker.currentNode);
  found.forEach(markTerminalText);
}

function initTerminalMarks() {
  // ":: AI MEDICINE COLLECTIVE ::" -> the name on its own in the modern look
  document.querySelectorAll(".headline a").forEach((link) => {
    const name = /^::\s*(.*?)\s*::$/.exec(link.textContent.trim());
    if (!name) return;
    const before = document.createElement("span");
    before.className = "t-only";
    before.textContent = ":: ";
    const after = before.cloneNode();
    after.textContent = " ::";
    link.replaceChildren(before, name[1], after);
  });

  markTerminalTextIn(document.body);
  new MutationObserver((changes) => {
    for (const change of changes) {
      if (change.type === "characterData") markTerminalText(change.target);
      else change.addedNodes.forEach(markTerminalTextIn);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
}

document.addEventListener("DOMContentLoaded", initTerminalMarks);

/* ========= ALL PAGES: SIGN IN / ACCOUNT link ========= */

// Supabase keeps the signed-in session in localStorage under this key (set in
// auth.js). Pages that don't load the Supabase library just check whether it
// exists, to relabel "SIGN IN" links as "ACCOUNT". This is cosmetic only:
// access to member data is enforced by the database.
const AUTH_STORAGE_KEY = "sb-ahwnarhmuzxgjindreuz-auth-token";

// auth.js also remembers the person's role here after it loads their profile,
// so other pages can show the Members area links without a database call.
// Also cosmetic: someone who edits this value only sees links to pages that
// will still refuse them.
const MEMBER_ROLE_HINT_KEY = "amc-member-role";
const MEMBER_UNREAD_HINT_KEY = "amc-unread"; // unread inbox messages, also from auth.js

function readSignedInRole() {
  try {
    if (!localStorage.getItem(AUTH_STORAGE_KEY)) return null;
    return localStorage.getItem(MEMBER_ROLE_HINT_KEY) || "";
  } catch {
    return null; // localStorage unavailable (private mode, blocked)
  }
}

function initAccountLinks() {
  const role = readSignedInRole();

  document.querySelectorAll("[data-account-link]").forEach((link) => {
    if (!link.dataset.signedOutLabel) link.dataset.signedOutLabel = link.textContent;
    link.textContent = role === null ? link.dataset.signedOutLabel : link.dataset.accountLink;
  });

  // JOIN links are for people who haven't signed in yet
  document.querySelectorAll("[data-signed-out-only]").forEach((link) => {
    link.hidden = role !== null;
  });
  // ...and a few things only make sense once someone has
  document.querySelectorAll("[data-signed-in-only]").forEach((item) => {
    item.hidden = role === null;
  });

  // Status strip, top right of the frame: signed in or not, and as what
  const strip = document.querySelector(".terminal-frame > .horizontal-rule:first-child");
  if (strip) {
    const labels = { member: "MEMBER", moderator: "MODERATOR", admin: "ADMIN", pending: "PENDING" };
    strip.dataset.status = role === null
      ? "[ SIGNED OUT ]"
      : labels[role] ? `[ SIGNED IN · ${labels[role]} ]` : "[ SIGNED IN ]";
    if (role === null) delete strip.dataset.signedIn;
    else strip.dataset.signedIn = "";
  }

  renderMembersBar(role);
}

// A row of links to the members-only pages, under the header on every page.
function renderMembersBar(role) {
  document.querySelectorAll(".members-bar").forEach((bar) => bar.remove());
  if (!["member", "moderator", "admin"].includes(role)) return;

  const header = document.querySelector(".terminal-frame header");
  const accountLink = document.querySelector("[data-account-link]");
  if (!header || !accountLink) return;

  // Pages in member/ link upward with "../"; reuse whatever prefix this page
  // uses. The live site rewrites "account.html" to "/account", so accept both.
  const prefix = accountLink.getAttribute("href").replace(/account(\.html)?$/, "");
  const here = window.location.pathname.split("/").pop().replace(/\.html$/, "");

  let unread = 0;
  try {
    unread = parseInt(localStorage.getItem(MEMBER_UNREAD_HINT_KEY), 10) || 0;
  } catch {
    // no count shown
  }

  // The member's own shortcuts. (Requests, the member list and meetings are
  // under Community in the main menu.)
  const items = [
    ["chat", "CHAT"],
    ["inbox", unread > 0 ? `INBOX (${unread})` : "INBOX"],
  ];
  if (role === "moderator" || role === "admin") items.push(["moderate", "MODERATION"]);

  const bar = document.createElement("nav");
  bar.className = "members-bar";
  bar.setAttribute("aria-label", "Members area");

  const label = document.createElement("span");
  label.className = "members-bar-label";
  label.textContent = "// MEMBERS:";
  bar.append(label);

  for (const [page, text] of items) {
    const link = document.createElement("a");
    link.href = `${prefix}${page}.html`;
    link.textContent = text;
    if (page === here) link.setAttribute("aria-current", "page");
    if (page === "inbox" && unread > 0) link.classList.add("members-bar-unread");
    bar.append(link);
  }

  // Sit just above the dashed rule that closes the header
  const rules = header.querySelectorAll(".horizontal-rule");
  const lastRule = rules[rules.length - 1];
  if (lastRule) header.insertBefore(bar, lastRule);
  else header.append(bar);
}

document.addEventListener("DOMContentLoaded", initAccountLinks);
// auth.js fires this after it learns (or clears) the role on the current page
window.addEventListener("amc-role-changed", initAccountLinks);

/* ========= ALL PAGES: mark the current page in the menu ========= */

// The menu has three destinations (2026-12-28, from the group's vote: sharing
// creations comes first): Member Creations, and two groups of pages, "Build
// with us" and "About". A page inside a group shows a row of tabs for the
// group's pages (drawn here, so the pages themselves need no markup), and the
// group's menu item is marked as the current one.
const MENU_GROUPS = [
  {
    menu: "requests",
    label: "Build with us",
    tabs: [["requests", "PROBLEM BOARD", "Problem board"], ["learn", "LEARN", "Learn"],
      ["schedule", "MEETINGS", "Meetings"], ["chat", "CHAT", "Chat"]],
    also: [],
  },
  {
    menu: "about",
    label: "About",
    tabs: [["about", "ABOUT", "About"], ["members", "MEMBERS", "Members"], ["blog", "BRIEFINGS", "Briefings"],
      ["ai-vs-physician", "AI VS PHYSICIAN", "AI vs Physician"], ["faq", "FAQS", "FAQs"]],
    also: ["directory", "profile", "inbox"],   // pages that belong here without a tab of their own
  },
];

// A group's pages as links, named as written ("AI vs Physician"); prefix is
// "../" on the pages in member/
// (Pages in MEMBERS_ONLY_PAGES are marked "(members only)".)
const MEMBERS_ONLY_PAGES = new Set(["schedule", "chat", "requests"]);

function groupLinks(group, prefix, className) {
  return group.tabs.map(([page, , name]) => {
    const link = document.createElement("a");
    link.className = className;
    link.href = `${prefix}${page}.html`;
    link.textContent = name;
    if (MEMBERS_ONLY_PAGES.has(page)) {
      const tag = document.createElement("span");
      tag.className = "nav-members-tag";
      tag.textContent = "(members only)";
      link.append(" ", tag);
    }
    return link;
  });
}

const pageOf = (href) => (href || "").split("/").pop().replace(/\.html$/, "");

function initCurrentNav() {
  const path = window.location.pathname;
  let here = path.split("/").pop().replace(/\.html$/, "") || "index";
  const inMemberFolder = /\/member\/[^/]*$/.test(path);
  if (inMemberFolder) here = "members"; // the hand-made profile pages
  if (here === "appstore" || here === "projects" || here === "tools" || here === "signature-card-studio") here = "hub";
  if (here === "resources" || here.startsWith("course-")) here = "learn";
  if (here === "ai-vs-human") here = "ai-vs-physician";

  const group = MENU_GROUPS.find((g) => g.tabs.some(([page]) => page === here) || g.also.includes(here));
  const menuPage = group ? group.menu : here;

  // Build with us and About open a drop-down of their pages (on phones the
  // folded menu lists those pages instead of the group's name)
  document.querySelectorAll(".terminal-frame header .nav > a").forEach((link) => {
    const owner = MENU_GROUPS.find((g) => g.menu === pageOf(link.getAttribute("href")));
    if (!owner) return;
    const wrap = document.createElement("span");
    wrap.className = "nav-group";
    const drop = document.createElement("span");
    drop.className = "nav-drop";
    const prefix = (link.getAttribute("href") || "").replace(/[^/]*$/, "");
    groupLinks(owner, prefix, "nav-sub").forEach((sub) => {
      if (pageOf(sub.getAttribute("href")) === here) sub.setAttribute("aria-current", "page");
      drop.append(sub);
    });
    link.classList.add("nav-group-link");
    link.replaceWith(wrap);
    wrap.append(link, drop);
  });

  document.querySelectorAll(".nav > a, .nav-group > a").forEach((link) => {
    if (pageOf(link.getAttribute("href")) === menuPage) link.setAttribute("aria-current", "page");
  });

  // The group's tabs, at the top of the page
  const main = document.querySelector(".terminal-frame main");
  if (!group || !main || main.querySelector(".section-tabs")) return;
  const prefix = inMemberFolder ? "../" : "";
  const tabs = document.createElement("nav");
  tabs.className = "section-tabs";
  tabs.setAttribute("aria-label", group.label);
  for (const [page, text] of group.tabs) {
    const link = document.createElement("a");
    link.className = "hub-tab";
    link.href = `${prefix}${page}.html`;
    link.textContent = text;
    if (page === here) link.setAttribute("aria-current", "page");
    tabs.append(link);
  }
  main.prepend(tabs);
}

document.addEventListener("DOMContentLoaded", initCurrentNav);

/* ========= DEFAULT LOOK: plate headers (Anatomy Plate, 2026-12-20) ========= */

// Each page opens like a plate in an atlas: "Plate 05 · Evidence" above its
// title. Numbers follow the footer's page order, so they never repeat; the
// name is the menu group's, or the page's own. The label is m-only, so the
// terminal theme never shows it. Home's plate line is drawn by CSS.
const PLATE_ORDER = [["index", "Home"], ["hub", "Member Creations"], ["games", "Games"], ["requests", "Problem board"],
  ["learn", "Learn"], ["schedule", "Meetings"], ["chat", "Chat"], ["about", "About"], ["members", "Members"],
  ["blog", "Briefings"], ["ai-vs-physician", "AI vs Physician"], ["faq", "FAQs"]];

function initPlates() {
  let here = window.location.pathname.split("/").pop().replace(/\.html$/, "") || "index";
  if (here.startsWith("briefing-")) here = "blog";
  if (here === "ai-vs-human") here = "ai-vs-physician";
  if (here.startsWith("course-")) here = "learn";
  const index = PLATE_ORDER.findIndex(([page]) => page === here);
  const title = document.querySelector(".terminal-frame main .section-title");
  if (index < 0 || !title || document.querySelector(".plate-label")) return;
  const group = MENU_GROUPS.find((g) => g.tabs.some(([page]) => page === here));
  const label = document.createElement("p");
  label.className = "plate-label m-only";
  label.textContent = `Plate ${String(index + 1).padStart(2, "0")} \u00b7 ${group ? group.label : PLATE_ORDER[index][1]}`;
  title.before(label);
}

document.addEventListener("DOMContentLoaded", initPlates);

/* ========= ALL PAGES: collapsible menu on phones ========= */

// Adds a "> MENU" button before each .nav. CSS only collapses the nav
// (and shows the button) at phone widths; desktop is unaffected.
function initMobileNav() {
  document.querySelectorAll(".nav").forEach((nav, i) => {
    if (!nav.id) nav.id = i ? `site-nav-${i}` : "site-nav";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "nav-toggle";
    btn.setAttribute("aria-controls", nav.id);
    btn.setAttribute("aria-expanded", "false");
    btn.innerHTML =
      '<span>&gt; MENU</span><span class="nav-toggle-icon" aria-hidden="true">[+]</span>';

    const icon = btn.querySelector(".nav-toggle-icon");

    function setOpen(open) {
      nav.classList.toggle("is-open", open);
      btn.setAttribute("aria-expanded", String(open));
      icon.textContent = open ? "[-]" : "[+]";
    }

    btn.addEventListener("click", () => setOpen(!nav.classList.contains("is-open")));

    // Escape closes an open menu
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && nav.classList.contains("is-open")) {
        setOpen(false);
        btn.focus();
      }
    });

    nav.classList.add("nav--collapsible");
    nav.parentNode.insertBefore(btn, nav);
  });
}

document.addEventListener("DOMContentLoaded", initMobileNav);

/* ========= HOME PAGE: live panels ========= */

// The same public address and publishable key as auth.js (public by design).
// The home page doesn't load the Supabase library; it asks for the newest
// published projects, which anyone may read, with a plain request.
const PUBLIC_API_URL = "https://ahwnarhmuzxgjindreuz.supabase.co/rest/v1";
const PUBLIC_API_KEY = "sb_publishable_3C4xXn0j3GiunX-t6cd0HQ_ze_yTErT";

// Fills "Latest briefing" and "Newest from members". If a request fails the
// briefing keeps the plain text already in index.html and the newest list
// stays hidden. Text only, never HTML.
function initHome() {
  const briefing = document.getElementById("home-briefing");
  if (!briefing) return; // not on the home page

  const node = (tag, className, text) => {
    const made = document.createElement(tag);
    if (className) made.className = className;
    if (text !== undefined) made.textContent = text;
    return made;
  };

  (async () => {
    try {
      const response = await fetch("blog/index.json", { cache: "no-cache" });
      const index = response.ok ? await response.json() : [];
      const entry = Array.isArray(index) ? index[0] : null;
      if (!entry || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) return;

      const link = node("a", "home-card-title", entry.headline);
      link.href = `blog.html?date=${entry.date}`;
      const nodes = [node("p", "home-card-meta", niceDate(entry.date)), link];

      try {
        const post = await (await fetch(`blog/posts/${entry.date}.json`)).json();
        const intro = String(post.intro || "");
        // about two lines, cut at a word
        const short = intro.length > 200 ? `${intro.slice(0, 200).replace(/\s+\S*$/, "")}…` : intro;
        if (short) nodes.push(node("p", "home-card-text", short));
      } catch {
        // headline alone is fine
      }
      briefing.replaceChildren(...nodes);
    } catch {
      // keep the plain text
    }
  })();

  (async () => {
    const section = document.getElementById("home-newest");
    const list = document.getElementById("home-newest-list");
    if (!section || !list) return;
    try {
      const response = await fetch(`${PUBLIC_API_URL}/projects?select=id,title,category,description,` +
        "author:profiles!projects_author_id_fkey(full_name)&kind=eq.project&status=eq.published" +
        "&order=created_at.desc&limit=4", { headers: { apikey: PUBLIC_API_KEY } });
      const rows = response.ok ? await response.json() : [];
      if (!Array.isArray(rows) || !rows.length) return;
      list.replaceChildren(...rows.map((row) => {
        const item = node("li", "newest-item");
        const link = node("a", "newest-name", row.title);
        link.href = `hub.html?project=${encodeURIComponent(row.id)}`;
        const by = (row.author && row.author.full_name) || "a member";
        item.append(link, node("p", "newest-text", String(row.description || "").replace(/\s+/g, " ").trim()),
          node("p", "newest-by", `${row.category} \u00b7 by ${by}`));
        return item;
      }));
      section.hidden = false;
    } catch {
      // the list stays hidden
    }
  })();
}

document.addEventListener("DOMContentLoaded", initHome);

// The home hero's backdrop: points drifting slowly, joined by faint lines
// when they come close, and drawn towards the pointer. The colour comes from
// the canvas's CSS colour, so each theme sets its own. It only runs while
// the hero is on screen, and holds still for people who ask for less motion.
function initHeroNet() {
  const canvas = document.querySelector(".hero-net");
  if (!canvas || !canvas.getContext) return;
  const hero = canvas.parentElement;
  const context = canvas.getContext("2d");
  // Still for people who ask for less motion, and on phones (a static texture)
  const still = window.matchMedia("(prefers-reduced-motion: reduce), (max-width: 600px)").matches;
  let width = 0;
  let height = 0;
  let points = [];
  let pointer = null;
  let running = false;
  let frame = 0;
  let colour = "110 231 183";

  function readColour() {
    const match = /(\d+),\s*(\d+),\s*(\d+)/.exec(getComputedStyle(canvas).color);
    if (match) colour = `${match[1]} ${match[2]} ${match[3]}`;
  }

  function size() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = hero.clientWidth;
    height = hero.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = Math.round(Math.min(90, Math.max(28, (width * height) / 11000)));
    points = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      dx: (Math.random() - 0.5) * 0.28,
      dy: (Math.random() - 0.5) * 0.28,
      r: 1 + Math.random() * 1.6,
    }));
  }

  let onScreen = true;

  function draw() {
    if (!canvas.offsetWidth) {
      running = false;
      return;
    }
    if (frame++ % 60 === 0) readColour();
    context.clearRect(0, 0, width, height);
    const reach = 130;
    for (const point of points) {
      if (!still) {
        point.x += point.dx;
        point.y += point.dy;
        if (point.x < 0 || point.x > width) point.dx *= -1;
        if (point.y < 0 || point.y > height) point.dy *= -1;
        if (pointer) {
          const px = pointer.x - point.x;
          const py = pointer.y - point.y;
          const far = Math.hypot(px, py);
          if (far < 160 && far > 1) {
            point.x += (px / far) * 0.25;
            point.y += (py / far) * 0.25;
          }
        }
      }
    }
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      for (let j = i + 1; j < points.length; j++) {
        const b = points[j];
        const far = Math.hypot(a.x - b.x, a.y - b.y);
        if (far > reach) continue;
        context.strokeStyle = `rgb(${colour} / ${(1 - far / reach) * 0.35})`;
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(a.x, a.y);
        context.lineTo(b.x, b.y);
        context.stroke();
      }
      if (pointer) {
        const far = Math.hypot(a.x - pointer.x, a.y - pointer.y);
        if (far < 160) {
          context.strokeStyle = `rgb(${colour} / ${(1 - far / 160) * 0.5})`;
          context.beginPath();
          context.moveTo(a.x, a.y);
          context.lineTo(pointer.x, pointer.y);
          context.stroke();
        }
      }
      context.fillStyle = `rgb(${colour} / 0.75)`;
      context.beginPath();
      context.arc(a.x, a.y, a.r, 0, Math.PI * 2);
      context.fill();
    }
    if (running && !still) requestAnimationFrame(draw);
  }

  function start() {
    if (running) return;
    running = true;
    requestAnimationFrame(draw);
  }

  size();
  readColour();
  draw();
  window.addEventListener("resize", () => {
    size();
    if (still) draw();
  });
  hero.addEventListener("pointermove", (event) => {
    const box = hero.getBoundingClientRect();
    pointer = { x: event.clientX - box.left, y: event.clientY - box.top };
  });
  hero.addEventListener("pointerleave", () => {
    pointer = null;
  });
  // the theme button changes the colour: redraw at once when it does
  new MutationObserver(() => {
    readColour();
    if (still) draw();
    else if (onScreen) start();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  if (still) return;
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries) => {
      onScreen = entries.some((entry) => entry.isIntersecting);
      if (onScreen) start();
      else running = false;
    }).observe(hero);
  } else {
    start();
  }
}

document.addEventListener("DOMContentLoaded", initHeroNet);

// The new look's hero (modern.css): a cloud of points in the shape of a heart,
// with its great vessels, that beats, turns towards the pointer and, as the
// page is scrolled past the hero, re-forms as the Collective's [+]. Drawn only
// in that look and only while the hero is on screen; one still frame for
// people who ask for less motion.
function initHeart() {
  const canvas = document.querySelector(".hero-heart");
  if (!canvas || !canvas.getContext) return;
  const hero = canvas.closest(".hero");
  const pin = canvas.closest(".hero-scroll") || hero;
  const context = canvas.getContext("2d");
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const rand = (low, high) => low + Math.random() * (high - low);
  let width = 0;
  let height = 0;
  let narrow = false;
  let points = [];
  let running = false;
  let onScreen = true;
  let progress = 0;
  let room = 0; // on a phone, the height above the hero's words
  let drift = 0; // how far the heart rides down as the page scrolls
  const turn = { x: 0, y: 0, tx: 0, ty: 0 };
  // index.html?heartmap: a view for checking which part of the heart each
  // point belongs to (scripts/heart/label_parts.py): the heart holds still,
  // each part has its own colour, a drag turns it, the legend shows one part
  // on its own, and a button starts and stops the beat
  const mapView = /[?&]heartmap\b/.test(window.location.search);
  const mapTurn = { yaw: 0, pitch: 0 };
  let mapBeat = false;
  let mapOnly = -1;
  const MAP_COLOURS = [
    [255, 70, 70], [255, 160, 40], [60, 140, 255], [180, 100, 255], [80, 235, 255],
    [255, 110, 210], [255, 235, 80], [70, 225, 120], [255, 255, 255], [140, 140, 150], [200, 255, 120],
  ];
  const MAP_SHADES = 8;

  const norm = ([x, y, z]) => {
    const length = Math.hypot(x, y, z) || 1;
    return [x / length, y / length, z / length];
  };

  // The heart is an original sculpted model of the adult heart's outside
  // (no scan or patient data), cut into 36 horizontal rings like a scan, with
  // eight coronary arteries traced on it (scripts/heart/). data/heart.json
  // holds each point's position and outward normal; x is the patient's left,
  // y is up and z comes towards the viewer.
  let model = null;
  // Numbered callouts (Anatomy Plate): a label on a leader line names each
  // part while it faces the viewer; wide screens only, never in the [+]
  const CALLOUTS = [["aorta", "Aorta"], ["pulmonary artery", "Pulmonary trunk"],
    ["superior vena cava", "Superior vena cava"], ["right atrium", "Right atrium"],
    ["left ventricle", "Left ventricle"], ["right ventricle", "Right ventricle"]];
  let calloutOf = [];
  let proxy = null; // the simplified mesh, for hiding what is behind
  let proxyScreen = null;
  let proxyMotion = [];
  const centre = [0, 0, 0]; // the middle of the heart, which it turns about
  const reach = { heart: 1, logo: 1 };
  // The heart's own frame, found from its coronary arteries, which run in
  // its grooves: the right coronary and circumflex arteries trace the AV
  // groove between atria and ventricles (a plane through it splits the
  // chambers: “base” is its normal, pointing to the atria), the apex is the
  // point furthest from it on the other side, the long axis runs from the
  // apex to the middle of the groove, and the anterior and posterior
  // descending arteries trace the septum, which splits the right ventricle
  // from the left (“left” points from the right ventricle to the left)
  const frame = { groove: [0, 0, 0], base: [0, 1, 0], apex: [0, -1, 0], axis: [0, 1, 0], length: 1, left: [1, 0, 0], atria: [0, 0.5, 0] };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => {
    const size = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / size, a[1] / size, a[2] / size];
  };
  function findAxes() {
    const along = (pattern) => {
      const found = [];
      for (const path of model.coronaries || []) {
        if (!pattern.test(path.name)) continue;
        for (let i = 0; i + 5 < path.points.length; i += 6) found.push([path.points[i] / 1000, path.points[i + 1] / 1000, path.points[i + 2] / 1000]);
      }
      return found;
    };
    const groove = along(/right coronary|circumflex/);
    if (groove.length < 10) return;
    const mid = [0, 0, 0];
    for (const g of groove) for (let k = 0; k < 3; k++) mid[k] += g[k] / groove.length;
    // the groove's plane: the two directions it spreads most in (power
    // iteration on its spread), and the base is square to both
    const spread = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (const g of groove) {
      const d = sub(g, mid);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) spread[i * 3 + j] += d[i] * d[j];
    }
    const times = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
    let first = [1, 0.3, 0.2];
    for (let i = 0; i < 60; i++) first = unit(times(spread, first));
    let second = unit(cross(first, [0.2, 1, 0.3]));
    for (let i = 0; i < 60; i++) {
      const v = times(spread, second);
      const along1 = dot(v, first);
      second = unit([v[0] - along1 * first[0], v[1] - along1 * first[1], v[2] - along1 * first[2]]);
    }
    let base = unit(cross(first, second));
    if (base[1] < 0) base = base.map((v) => -v);
    let apex = points[0].home;
    let low = Infinity;
    for (const point of points) {
      const h = dot(sub(point.home, mid), base);
      if (h < low) {
        low = h;
        apex = point.home;
      }
    }
    const axis = unit(sub(mid, apex));
    const septum = along(/anterior descending|posterior descending/);
    // across the septum: square to the long axis and to the line from the
    // front of the septum to its back
    let front = [0, 0, 0];
    for (const q of septum) {
      const d = sub(q, mid);
      const sign = d[2] >= 0 ? 1 : -1;
      const off = dot(d, axis);
      for (let k = 0; k < 3; k++) front[k] += sign * (d[k] - off * axis[k]);
    }
    let left = unit(cross(axis, unit(front)));
    if (left[0] < 0) left = left.map((v) => -v);
    // the atria's middle, for their own squeeze
    const atria = [0, 0, 0];
    let count = 0;
    for (const point of points) {
      const h = dot(sub(point.home, mid), base);
      if (h > 0.1 && h < 0.5) {
        for (let k = 0; k < 3; k++) atria[k] += point.home[k];
        count++;
      }
    }
    if (count) for (let k = 0; k < 3; k++) atria[k] /= count;
    Object.assign(frame, { groove: mid, base, apex, axis, length: dot(sub(mid, apex), axis), left, atria: count ? atria : mid });
  }

  // How each point moves in the beat, worked out from its part when the
  // data file is built (label_parts.py, four characters a point):
  //   v: how much it is ventricle (0 to 1), and lv: how much of that is
  //      the left ventricle, which squeezes harder than the right;
  //   a: how much it is atrium: its wall moves straight inward, along the
  //      surface's own normal;
  //   follow: how far it is carried down when the base descends: fully at
  //      the AV groove, less up the atria (their roof is held by the veins),
  //      and along a vessel only from its root, tapering to nothing over a
  //      few centimetres (ROOTS), as a real artery stretches about a fifth
  //      of its length rather than kinking.
  // The weights are averaged over about 7 mm where two parts meet, so
  // neighbouring points never tear apart.
  // per vessel: how far its root is carried (null: as far as the atrial
  // wall it enters), over what length (model units) that fades out, and
  // how much of it the rest of the vessel keeps (the aortic arch moves a
  // little with the whole heart); the arteries leave the ventricles' base,
  // the veins enter the atria
  const ROOTS = {
    aorta: [1, 0.6, 0.3],
    "pulmonary artery": [1, 0.5],
    "inferior vena cava": [null, 0.8], // a short stub: it rides with the atrium
    "superior vena cava": [null, 0.4],
    "pulmonary veins": [null, 0.4],
  };
  const B36 = "0123456789abcdefghijklmnopqrstuvwxyz";
  // the systolic pulse: how far an artery's wall swells out (model units,
  // about 1.8 mm, more than a real aorta's few per cent so it can be seen),
  // and in how many steps of delay it travels along the vessel
  const PULSE = 0.03;
  const PULSES = 8;
  // (each point's motion also holds its fixed place in the heart's frame,
  // worked out once here, so each frame is a few multiplications a point)
  const motionOf = (index, home, part, normal) => {
    const names = model.parts || [];
    const code = typeof model.motion === "string" && index >= 0 ? model.motion.slice(index * 4, index * 4 + 4) : "";
    const height = dot(sub(home, frame.groove), frame.base); // above (+) or below the AV groove
    // where it lies along the long axis, apex 0 to the AV groove 1, its
    // offset from the axis and the direction it turns in
    const fromApex = sub(home, frame.apex);
    const along = dot(fromApex, frame.axis);
    const off = [fromApex[0] - along * frame.axis[0], fromApex[1] - along * frame.axis[1], fromApex[2] - along * frame.axis[2]];
    const turned = cross(frame.axis, off);
    const m = {
      v: 0, lv: 0.5, a: 0, follow: 0, pulse: 0, pb: 0,
      along, t: clamp(along / frame.length), wring: clamp(1 - height / 0.3),
      ox: off[0], oy: off[1], oz: off[2], tx: turned[0], ty: turned[1], tz: turned[2],
      nx: normal[0], ny: normal[1], nz: normal[2],
    };
    if (code.length < 4) {
      // no motion data: guess the part from its height
      m.v = height < 0 ? 1 : 0;
      m.a = height >= 0 && height < 0.4 ? 1 : 0;
      m.follow = height < 0.4 ? 1 : 0.15;
      return m;
    }
    const digit = (i) => B36.indexOf(code[i]);
    const root = ROOTS[names[part] || ""];
    let follow = 1 - 0.6 * clamp(height / 0.45);
    if (root) {
      const fade = clamp((digit(3) * 0.02) / root[1]);
      const keep = root[2] || 0;
      follow = (root[0] === null ? follow : root[0]) * (keep + (1 - keep) * 0.5 * (1 + Math.cos(Math.PI * fade)));
    }
    // (the auricles count for about half: they are thin lobes, and moved
    // in as far as the atrial walls they would pinch shut)
    m.v = digit(0) / 9;
    m.lv = digit(1) / 9;
    m.a = digit(2) / 9;
    m.follow = follow;
    // the arteries swell as the ventricles empty into them, the swelling
    // running out from the heart (PULSES: how late it reaches this point)
    if (/aorta|pulmonary artery/.test(names[part] || "")) {
      // (fading in over the first centimetre, so the root stays joined to
      // the ventricle it leaves)
      m.pulse = PULSE * clamp((digit(3) * 0.02) / 0.16);
      m.pb = Math.min(PULSES - 1, Math.round(((digit(3) * 0.02) / 1.4) * (PULSES - 1)));
    }
    return m;
  };

  // The [+] logo, as strokes of light
  const STROKES = [
    [-0.98, -0.72, -0.98, 0.72], [-0.98, -0.72, -0.68, -0.72], [-0.98, 0.72, -0.68, 0.72],
    [0.98, -0.72, 0.98, 0.72], [0.98, -0.72, 0.68, -0.72], [0.98, 0.72, 0.68, 0.72],
    [-0.42, 0, 0.42, 0], [0, -0.42, 0, 0.42],
  ];
  const strokeLengths = STROKES.map(([x1, y1, x2, y2]) => Math.hypot(x2 - x1, y2 - y1));
  const totalLength = strokeLengths.reduce((sum, length) => sum + length, 0);
  function logoPoint() {
    let pick = Math.random() * totalLength;
    let index = 0;
    while (pick > strokeLengths[index]) pick -= strokeLengths[index++];
    const [x1, y1, x2, y2] = STROKES[index];
    const t = Math.random();
    return [x1 + (x2 - x1) * t + rand(-0.028, 0.028), y1 + (y2 - y1) * t + rand(-0.028, 0.028), rand(-0.03, 0.03)];
  }

  function build() {
    points = [];
    if (!model) return;
    // phones draw every other point
    const every = narrow ? 2 : 1;
    // each point's part (label_parts.py): one character per point, the
    // rings first and then each coronary in turn
    const labels = typeof model.labels === "string" ? model.labels : "";
    let offset = 0;
    const add = (list, vessel) => {
      for (let i = 0; i + 5 < list.length; i += 6 * every) {
        const code = labels.charCodeAt(offset + i / 6);
        points.push({
          home: [list[i] / 1000, list[i + 1] / 1000, list[i + 2] / 1000],
          normal: [list[i + 3] / 100, list[i + 4] / 100, list[i + 5] / 100],
          vessel,
          part: code >= 97 ? code - 87 : code >= 48 ? code - 48 : -1,
          index: offset + i / 6,
          motion: null,
          v: 0, // how much it is ventricle and atrium, for its glow (motionOf)
          a: 0,
        });
      }
      offset += list.length / 6;
    };
    add(model.rings, 0);
    findAxes();
    // the middle of the heart's box: it turns about this point
    const lowest = [9, 9, 9];
    const highest = [-9, -9, -9];
    for (const point of points) {
      for (let k = 0; k < 3; k++) {
        lowest[k] = Math.min(lowest[k], point.home[k]);
        highest[k] = Math.max(highest[k], point.home[k]);
      }
    }
    for (let k = 0; k < 3; k++) centre[k] = (lowest[k] + highest[k]) / 2;
    // the great vessels are cut off at the top: their last rings fade out
    // rather than ending in flat dashed lines
    for (const point of points) point.cap = clamp((highest[1] - point.home[1]) / 0.24);
    if (model.proxy && !proxy) {
      proxy = {
        vertices: Float32Array.from(model.proxy.vertices, (value) => value / 1000),
        faces: Uint16Array.from(model.proxy.faces),
      };
      proxyScreen = new Float32Array(proxy.vertices.length);
    }
    model.coronaries.forEach((path) => add(path.points, 1));
    for (const point of points) if (point.cap === undefined) point.cap = 1;
    // each point flies to the part of the logo in the same direction from
    // the centre, so the heart unfolds into the [+] rather than scattering
    const turnOf = ([x, y]) => Math.atan2(y - 0.05, x);
    const logo = points.map(logoPoint).sort((a, b) => turnOf(a) - turnOf(b));
    points.sort((a, b) => turnOf(a.home) - turnOf(b.home));
    points.forEach((point, index) => {
      point.logo = logo[index];
      point.delay = ((1.15 - point.home[1]) / 2.3) * 0.35 + Math.random() * 0.08;
    });
    // how far the heart, and the [+], reach below their centre
    reach.heart = centre[1] - lowest[1];
    reach.logo = Math.max(...logo.map((l) => -l[1]));
    // how each point, and each corner of the hidden mesh, moves in the beat
    for (const point of points) {
      point.motion = motionOf(point.index, point.home, point.part, point.normal);
      point.v = point.motion.v;
      point.a = point.motion.a;
    }
    // the hidden mesh moves with its nearest point (label_parts.py)
    const nearest = model.proxy && model.proxy.nearest;
    proxyMotion = [];
    if (proxy) {
      const labels = typeof model.labels === "string" ? model.labels : "";
      const lists = [model.rings, ...model.coronaries.map((path) => path.points)];
      const normalAt = (index) => {
        for (const list of lists) {
          if (index < list.length / 6) return [list[index * 6 + 3] / 100, list[index * 6 + 4] / 100, list[index * 6 + 5] / 100];
          index -= list.length / 6;
        }
        return [0, 0, 0];
      };
      for (let i = 0; i < proxy.vertices.length; i += 3) {
        const home = [proxy.vertices[i], proxy.vertices[i + 1], proxy.vertices[i + 2]];
        const index = nearest ? nearest[i / 3] : -1;
        const code = index >= 0 ? labels.charCodeAt(index) : NaN;
        proxyMotion.push(motionOf(index, home, code >= 97 ? code - 87 : code >= 48 ? code - 48 : -1, index >= 0 ? normalAt(index) : [0, 0, 0]));
      }
    }
  }

  function size() {
    const wasNarrow = narrow;
    width = hero.clientWidth;
    height = hero.clientHeight;
    narrow = width <= 720;
    // phones draw a little finer than one dot per screen pixel and only as
    // tall as the heart needs, which keeps every frame on time
    const ratio = Math.min(window.devicePixelRatio || 1, narrow ? 1.5 : 2);
    // on a phone, the room above the words
    const kicker = hero.querySelector(".hero-kicker");
    room = kicker ? Math.max(120, kicker.offsetTop - 14) : height * 0.45;
    const tall = narrow ? Math.min(height, Math.round(room + 30)) : height;
    canvas.style.height = narrow ? `${tall}px` : "";
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(tall * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (model && (!points.length || wasNarrow !== narrow)) build();
    // the scan field behind the heart (modern.css) centres on it
    hero.style.setProperty("--scan-x", `${Math.round(narrow ? width * 0.5 : width * 0.68)}px`);
    hero.style.setProperty("--scan-y", `${Math.round(narrow ? room * 0.5 : height * 0.53)}px`);
  }

  // One cardiac cycle, about 55 beats a minute (1.1 s), in the real order
  // and always the same rhythm: the atria contract first, slowly and evenly
  // (about 260 ms, half in and half out), the impulse waits at the AV node,
  // then the ventricles contract and relax (about 440 ms, starting some
  // 310 ms after the atria began, a long-normal PR interval, so the two are
  // seen apart), then the whole heart rests until the next beat. The
  // ventricles squeeze in a little faster than they let go (40% in, 60%
  // out), as muscle does; every curve is a smooth cosine, never a twitch.
  const CYCLE = 1.1;
  function beat(seconds) {
    const phase = (seconds % CYCLE) / CYCLE;
    const wave = (start, length, rise) => {
      const t = (phase - start) / length;
      if (t <= 0 || t >= 1) return 0;
      return t < rise ? 0.5 - 0.5 * Math.cos((Math.PI * t) / rise) : 0.5 + 0.5 * Math.cos((Math.PI * (t - rise)) / (1 - rise));
    };
    // the arteries swell while the ventricles eject, a little later the
    // further out (the pulse wave)
    for (let i = 0; i < PULSES; i++) pulses[i] = wave(0.3 + (0.08 * i) / (PULSES - 1), 0.5, 0.3);
    return { atria: wave(0, 0.24, 0.5), ventricles: wave(0.28, 0.4, 0.4) };
  }
  const pulses = new Float32Array(PULSES);
  const NO_PULSE = new Float32Array(PULSES);

  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  const clamp = (value) => Math.max(0, Math.min(1, value));

  // Colours, made once: the heart is red (deep crimson in shadow, warm
  // pink-white where the light falls), the scanning slice brightens it, and
  // as it becomes the [+] it turns to the logo's colours (--heart-logo-*)
  const SHADES = 32; // fine steps, so a dot never jumps in brightness
  const LIT_STEPS = 3;
  const HUES = 5;
  const mix = (a, b, t) => a.map((value, index) => Math.round(value + (b[index] - value) * t));
  // the heart's colours are tokens in theme.css ("r g b"), with these as
  // the fallback
  const heartStyle = getComputedStyle(canvas);
  const tone = (name, fallback) => {
    const found = /(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(heartStyle.getPropertyValue(name));
    return found ? found.slice(1, 4).map(Number) : fallback;
  };
  const HEART_DEEP = tone("--heart-deep", [196, 30, 52]);
  const HEART = tone("--heart", [255, 66, 82]);
  const HEART_LIGHT = tone("--heart-light", [255, 214, 216]);
  const LOGO_DEEP = tone("--heart-logo-deep", [45, 190, 200]);
  const LOGO_LIGHT = tone("--heart-logo-light", [225, 255, 245]);
  const STYLES = [];
  for (let s = 0; s < SHADES; s++) {
    for (let l = 0; l < LIT_STEPS; l++) {
      for (let h = 0; h < HUES; h++) {
        const shade = s / (SHADES - 1);
        const lit = l / (LIT_STEPS - 1);
        const white = Math.min(1, shade * shade * 0.75 + lit * 0.45);
        const alpha = Math.min(1, 0.1 + 0.95 * shade + 0.4 * lit);
        const red = white < 0.4 ? mix(HEART_DEEP, HEART, white / 0.4) : mix(HEART, HEART_LIGHT, (white - 0.4) / 0.6);
        const mint = mix(LOGO_DEEP, LOGO_LIGHT, white);
        STYLES.push(`rgb(${mix(red, mint, h / (HUES - 1)).join(" ")} / ${alpha.toFixed(2)})`);
      }
    }
  }
  const buckets = STYLES.map(() => []);
  const mapBuckets = mapView ? Array.from({ length: MAP_COLOURS.length * MAP_SHADES }, () => []) : [];
  const LIGHT = norm([-0.45, 0.6, 0.66]);
  const SPIN = (Math.PI * 2) / 24;
  const SPIN_LINGER = 0.62; // the front turns at 0.38 of the average speed, the back at 1.62
  const DEPTH_CELL = 4; // pixels per cell of the depth map
  const DEPTH_SLACK = 0.06; // model units: the simplified mesh is not exact
  const DEPTH_FADE = 0.12; // and over this depth a point fades out behind it
  let depthMap = null;
  let depthCols = 0;
  let depthRows = 0;
  let depthLeft = 0;
  let depthTop = 0;

  const INK = tone("--ap-ink-rgb", [15, 13, 12]);
  const PARCHMENT = tone("--ap-parchment-rgb", [237, 230, 214]);
  const ARTERIAL = tone("--ap-arterial-rgb", [224, 65, 58]);
  // where the hero's words end, measured now and then (a label on the
  // left of the heart never crosses them)
  let wordsEdge = 0, wordsChecked = 0;
  function drawCallouts(labelling, left, right, morph) {
    const sides = [[], []];
    if (labelling && wordsChecked-- <= 0) {
      wordsChecked = 30;
      const from = canvas.getBoundingClientRect().left;
      wordsEdge = Math.max(0, ...[...hero.querySelectorAll(".hero-kicker, .hero-title, .hero-text, .hero-actions")]
        .map((node) => node.getBoundingClientRect().right - from));
    }
    context.font = '500 14px "Instrument Sans", system-ui, sans-serif';
    for (const c of calloutOf) {
      if (!c) continue;
      const seen = labelling && c.total > 0 && c.xs.length > 8 && c.xs.length / c.total > 0.3;
      if (seen) {
        // anchor on the visible point nearest the part's middle, so it
        // always sits on the surface (an arch's middle is in the air)
        const mx = c.xs.reduce((a, b) => a + b, 0) / c.xs.length;
        const my = c.ys.reduce((a, b) => a + b, 0) / c.ys.length;
        let best = 0, far = Infinity;
        for (let i = 0; i < c.xs.length; i++) {
          const d = (c.xs[i] - mx) ** 2 + (c.ys[i] - my) ** 2;
          if (d < far) { far = d; best = i; }
        }
        const follow = c.placed && !still ? 0.2 : 1;
        c.x += (c.xs[best] - c.x) * follow;
        c.y += (c.ys[best] - c.y) * follow;
        c.placed = true;
      }
      c.shown = still ? (seen ? 1 : 0) : c.shown + ((seen ? 1 : 0) - c.shown) * 0.12;
      if (!labelling || c.shown < 0.02) continue;
      const leftX = Math.max(150, left - 28);
      const fits = leftX - 26 - context.measureText(c.name).width > wordsEdge + 16;
      sides[c.x < (left + right) / 2 && fits ? 0 : 1].push(c);
    }
    const fade = 1 - morph / 0.15;
    sides.forEach((side, s) => {
      side.sort((a, b) => a.y - b.y);
      let last = -Infinity;
      for (const c of side) { c.ly = Math.max(c.y, last + 30); last = c.ly; }
      for (const c of side) {
        const alpha = c.shown * fade;
        context.font = '500 14px "Instrument Sans", system-ui, sans-serif';
        const room = 26 + context.measureText(c.name).width + 8;
        const lx = s ? Math.min(width - room, right + 28) : Math.max(room, left - 28);
        const dir = s ? 1 : -1;
        context.strokeStyle = `rgb(${PARCHMENT.join(" ")} / ${(0.45 * alpha).toFixed(2)})`;
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(c.x, c.y);
        context.lineTo(lx - dir * 12, c.ly);
        context.lineTo(lx, c.ly);
        context.stroke();
        context.fillStyle = `rgb(${PARCHMENT.join(" ")} / ${alpha.toFixed(2)})`;
        context.beginPath();
        context.arc(c.x, c.y, 2.5, 0, Math.PI * 2);
        context.fill();
        const cx = lx + dir * 10;
        context.fillStyle = `rgb(${INK.join(" ")} / ${(0.9 * alpha).toFixed(2)})`;
        context.strokeStyle = `rgb(${ARTERIAL.join(" ")} / ${alpha.toFixed(2)})`;
        context.beginPath();
        context.arc(cx, c.ly, 10, 0, Math.PI * 2);
        context.fill();
        context.stroke();
        context.fillStyle = `rgb(${PARCHMENT.join(" ")} / ${alpha.toFixed(2)})`;
        context.font = '500 11px "Spline Sans Mono", ui-monospace, monospace';
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(String(c.number), cx, c.ly + 0.5);
        context.font = '500 14px "Instrument Sans", system-ui, sans-serif';
        context.textAlign = s ? "left" : "right";
        context.fillText(c.name, cx + dir * 16, c.ly + 0.5);
      }
    });
  }

  function draw(now) {
    if (!document.documentElement.classList.contains("modern") || !canvas.offsetWidth) {
      running = false;
      return;
    }
    const seconds = still ? 0 : now / 1000;
    // the scroll is read here, once a frame, so the heart moves in step
    // with the page rather than a frame behind it
    if (!still) readProgress();
    // the change into the [+] follows the scroll but never faster than
    // about a second, so a quick flick still shows the heart becoming it
    const step = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 0;
    lastFrame = now;
    shownProgress = still ? progress : shownProgress + (progress - shownProgress) * (1 - Math.exp(-step / (narrow ? 0.6 : 0.45)));
    if (Math.abs(progress - shownProgress) < 0.002) shownProgress = progress;
    const shown = shownProgress.toFixed(3);
    if (shown !== lastShown) hero.style.setProperty("--p", (lastShown = shown));
    const morph = shownProgress;
    // on a phone the heart holds its place on the screen while it becomes
    // the [+], as far as the words coming up beneath it allow (the [+] is
    // smaller than the heart, so it can follow them down)
    if (narrow && !still && !mapView) {
      const below = (reach.heart + (reach.logo * logoScale - reach.heart) * ease(morph)) * 1.1;
      drift = Math.max(0, Math.min(window.scrollY, room + 2 - room * 0.5 - below * Math.min(width * 0.5, room / 2.35)));
    }
    turn.x += (turn.tx - turn.x) * 0.06;
    turn.y += (turn.ty - turn.y) * 0.06;
    const face = 1 - ease(morph);
    // the heart turns all the way round, once every 24 seconds, about its
    // own centre: slowly while its front faces the viewer, quickly past the
    // back (which reads as a shapeless mass); as it becomes the [+] it
    // unwinds the shortest way back to facing the viewer
    const round = (seconds * SPIN) % (Math.PI * 2);
    const spin = still ? 0 : round - SPIN_LINGER * Math.sin(round);
    const yaw = mapView ? -0.6 + mapTurn.yaw : (-0.6 + Math.atan2(Math.sin(spin), Math.cos(spin)) + turn.x * 0.5) * face;
    const pitch = mapView ? 0.3 + mapTurn.pitch : (0.3 + (still ? 0 : turn.y * 0.25)) * face;
    const resting = still || (mapView && !mapBeat);
    const cycle = resting ? { atria: 0, ventricles: 0 } : beat(seconds);
    const swell = resting ? NO_PULSE : pulses;
    const atria = cycle.atria * face;
    const ventricles = cycle.ventricles * face;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosX = Math.cos(pitch);
    const sinX = Math.sin(pitch);
    // on a phone the heart (and the [+] after it) fills the space above the
    // words (it may reach a little into them; they sit above it)
    // (a little below the middle, with clear dark space above it)
    const scale = narrow ? Math.min(width * 0.5, room / 2.35) : Math.min(width * 0.22, height * 0.32);
    const centreX = narrow ? width * 0.5 : width * 0.68;
    const centreY = (narrow ? room * 0.5 : height * 0.53) + drift;
    const dotSize = narrow ? 1.7 : 2.2;
    const logoSize = narrow ? logoScale : 0.64;

    // the heart's shape at this moment of the beat, centred, each part
    // moving as it does in a real heart (motionOf gives every point its
    // share), in the heart's own frame (findAxes):
    // - the atria contract first, their walls moving straight in; the
    //   veins that enter them hold still;
    // - then the ventricles contract: the AV groove is pulled down the long
    //   axis towards an apex that barely moves (the base descends about
    //   1.2 cm), carrying the atria part of the way; the walls draw in
    //   towards the axis, the left ventricle more than the right; and the
    //   ventricles wring, the apex turning about 16 degrees anticlockwise
    //   and the base about 6 degrees clockwise as seen from the apex;
    // - meanwhile the atria refill and swell a little, and the great
    //   vessels move only at their roots
    const shape = (out, m) => {
      const inward = 1 - ventricles * m.v * (0.09 + 0.07 * m.lv);
      const angle = ventricles * m.v * m.wring * (0.1 * m.t - 0.28 * (1 - m.t));
      const c = angle ? Math.cos(angle) * inward : inward;
      const sn = angle ? Math.sin(angle) * inward : 0;
      const slide = m.along - 0.2 * ventricles * m.t * m.follow;
      // the atrial walls move straight in (about 4.5 mm), then fill and
      // swell a little
      // (and an artery's wall swells out with the pulse)
      const atrial = m.a * (0.075 * atria - 0.015 * ventricles) - m.pulse * swell[m.pb] * face;
      const axis = frame.axis;
      const apex = frame.apex;
      out[0] = apex[0] + axis[0] * slide + m.ox * c + m.tx * sn - m.nx * atrial - centre[0];
      out[1] = apex[1] + axis[1] * slide + m.oy * c + m.ty * sn - m.ny * atrial - centre[1];
      out[2] = apex[2] + axis[2] * slide + m.oz * c + m.tz * sn - m.nz * atrial - centre[2];
    };
    const at = [0, 0, 0];

    // Hiding what is behind: the simplified mesh is drawn into a small
    // depth map (one cell per DEPTH_CELL pixels), and a point further back
    // than the surface in front of it is left out, so the far side's rings
    // and arteries never cross the near side
    const hide = face > 0.02 && proxy;
    const cellSize = narrow ? 6 : DEPTH_CELL;
    if (hide) {
      const v = proxy.vertices;
      let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
      for (let i = 0; i < v.length; i += 3) {
        shape(at, proxyMotion[i / 3]);
        const rx = at[0] * cosY + at[2] * sinY;
        const rz = -at[0] * sinY + at[2] * cosY;
        const ry = at[1] * cosX - rz * sinX;
        const depth = at[1] * sinX + rz * cosX;
        const perspective = 3.4 / (3.4 - depth);
        const px = (centreX + rx * scale * perspective) / cellSize;
        const py = (centreY - ry * scale * perspective) / cellSize;
        proxyScreen[i] = px;
        proxyScreen[i + 1] = py;
        proxyScreen[i + 2] = depth;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
      // the map covers only the heart's own box on screen
      depthLeft = Math.floor(minX) - 1;
      depthTop = Math.floor(minY) - 1;
      const cols = Math.ceil(maxX) - depthLeft + 2;
      const rows = Math.ceil(maxY) - depthTop + 2;
      if (!depthMap || depthMap.length < cols * rows) depthMap = new Float32Array(cols * rows);
      depthMap.fill(-9, 0, cols * rows);
      depthCols = cols;
      depthRows = rows;
      const f = proxy.faces;
      for (let i = 0; i < f.length; i += 3) {
        const a = f[i] * 3;
        const b = f[i + 1] * 3;
        const c = f[i + 2] * 3;
        const ax = proxyScreen[a] - depthLeft, ay = proxyScreen[a + 1] - depthTop, az = proxyScreen[a + 2];
        const bx = proxyScreen[b] - depthLeft, by = proxyScreen[b + 1] - depthTop, bz = proxyScreen[b + 2];
        const cx = proxyScreen[c] - depthLeft, cy = proxyScreen[c + 1] - depthTop, cz = proxyScreen[c + 2];
        const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        if (Math.abs(area) < 1e-6) continue;
        const left = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
        const right = Math.min(cols - 1, Math.ceil(Math.max(ax, bx, cx)));
        const top = Math.max(0, Math.floor(Math.min(ay, by, cy)));
        const bottom = Math.min(rows - 1, Math.ceil(Math.max(ay, by, cy)));
        for (let y = top; y <= bottom; y++) {
          for (let x = left; x <= right; x++) {
            const w0 = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / area;
            const w1 = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / area;
            const w2 = 1 - w0 - w1;
            if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;
            const z = w0 * az + w1 * bz + w2 * cz;
            const cell = y * cols + x;
            if (z > depthMap[cell]) depthMap[cell] = z;
          }
        }
      }
    }

    context.clearRect(0, 0, width, height);
    context.globalCompositeOperation = "source-over";
    for (const bucket of buckets) bucket.length = 0;
    const labelling = !mapView && !narrow && morph < 0.15;
    let left = Infinity, right = -Infinity;
    for (const c of calloutOf) if (c) { c.xs.length = 0; c.ys.length = 0; c.total = 0; }
    for (const point of points) {
      const t = ease(clamp((morph - point.delay) / 0.6));
      const l = point.logo;
      shape(at, point.motion);
      const x = at[0] + (l[0] * logoSize - at[0]) * t;
      const y = at[1] + (l[1] * logoSize - at[1]) * t;
      const z = at[2] + (l[2] - at[2]) * t;
      // turn about the vertical axis, then tip towards the pointer
      const rx = x * cosY + z * sinY;
      const rz = -x * sinY + z * cosY;
      const ry = y * cosX - rz * sinX;
      const depth = y * sinX + rz * cosX;
      const perspective = 3.4 / (3.4 - depth);
      const sx = centreX + rx * scale * perspective;
      const sy = centreY - ry * scale * perspective;
      // behind the near surface? (only while it is still a heart)
      // (a point fades out as it goes behind, never pops: how hidden it is
      // grows with how far behind the near surface it lies)
      let hidden = 0;
      if (hide && t < 1) {
        const col = Math.round(sx / cellSize) - depthLeft;
        const row = Math.round(sy / cellSize) - depthTop;
        if (col >= 0 && row >= 0 && col < depthCols && row < depthRows) {
          const behind = depthMap[row * depthCols + col] - DEPTH_SLACK - depth;
          if (behind > 0) hidden = face * (1 - t) * Math.min(1, behind / DEPTH_FADE);
        }
      }
      const callout = labelling ? calloutOf[point.part] : null;
      if (callout) callout.total++;
      if (labelling) { if (sx < left) left = sx; if (sx > right) right = sx; }
      if (point.vessel && hidden > 0.5) continue;
      const n = point.normal;
      const nx = n[0] * cosY + n[2] * sinY;
      const nz0 = -n[0] * sinY + n[2] * cosY;
      const ny = n[1] * cosX - nz0 * sinX;
      const nz = n[1] * sinX + nz0 * cosX;
      if (callout && hidden < 0.3 && nz > 0.25) { callout.xs.push(sx); callout.ys.push(sy); }
      // light: what faces the viewer is lit by a lamp above and to the
      // left and the outline glows; what is hidden is a faint ghost
      let shade;
      if (nz >= 0) {
        const diffuse = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
        shade = 0.42 + 0.55 * diffuse + 0.55 * (1 - nz) ** 3;
      } else {
        shade = 0.09 * (1 + nz);
      }
      if (point.vessel) {
        if (nz < 0.05 && hidden === 0 && !hide) continue;
        shade = Math.max(shade, 0.95 * Math.min(1, Math.max(0, nz) * 4));
      }
      shade += 0.2 * ventricles * point.v + 0.45 * atria * point.a;
      shade *= 1 - (1 - point.cap) * 0.9 * (1 - t);
      shade += (0.05 - shade) * hidden;
      shade += (0.75 - shade) * t;
      const dot = dotSize * perspective;
      if (mapView) {
        if (point.part < 0 || (mapOnly >= 0 && point.part !== mapOnly)) continue;
        mapBuckets[point.part * MAP_SHADES + Math.round(clamp(shade) * (MAP_SHADES - 1))].push(sx - dot / 2, sy - dot / 2, dot);
        continue;
      }
      const lit = 0;
      // points are drawn in batches of one colour each (building a colour
      // for every point on every frame was most of the cost)
      buckets[(Math.round(clamp(shade) * (SHADES - 1)) * LIT_STEPS + Math.round(lit * (LIT_STEPS - 1))) * HUES + Math.round(t * (HUES - 1))].push(sx - dot / 2, sy - dot / 2, dot);
    }
    mapBuckets.forEach((bucket, index) => {
      if (!bucket.length) return;
      const shade = (index % MAP_SHADES) / (MAP_SHADES - 1);
      context.fillStyle = `rgb(${MAP_COLOURS[Math.floor(index / MAP_SHADES) % MAP_COLOURS.length].join(" ")} / ${(0.15 + 0.85 * shade).toFixed(2)})`;
      context.beginPath();
      for (let i = 0; i < bucket.length; i += 3) context.rect(bucket[i], bucket[i + 1], bucket[i + 2], bucket[i + 2]);
      context.fill();
      bucket.length = 0;
    });
    buckets.forEach((bucket, index) => {
      if (!bucket.length) return;
      context.fillStyle = STYLES[index];
      context.beginPath();
      for (let i = 0; i < bucket.length; i += 3) context.rect(bucket[i], bucket[i + 1], bucket[i + 2], bucket[i + 2]);
      context.fill();
    });
    context.globalCompositeOperation = "source-over";
    drawCallouts(labelling, left, right, morph);
    if (running) requestAnimationFrame(draw);
  }

  // the map view's legend and controls (see mapView)
  function showMap() {
    const names = Array.isArray(model.parts) ? model.parts : [];
    const panel = document.createElement("div");
    panel.className = "heart-map";
    panel.style.cssText = "position:absolute;left:12px;top:12px;z-index:5;padding:10px 12px;border-radius:12px;background:rgb(0 0 0 / 0.78);color:#fff;font:13px/1.5 system-ui,sans-serif;max-width:220px";
    const title = document.createElement("strong");
    title.textContent = names.length ? "Heart map: drag to turn" : "No part labels in data/heart.json";
    panel.append(title);
    const rows = names.map((name, index) => {
      const row = document.createElement("button");
      row.type = "button";
      row.style.cssText = "display:flex;align-items:center;gap:8px;width:100%;padding:2px 4px;border:0;border-radius:6px;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer";
      const swatch = document.createElement("span");
      swatch.style.cssText = `width:12px;height:12px;border-radius:50%;flex:none;background:rgb(${MAP_COLOURS[index % MAP_COLOURS.length].join(" ")})`;
      const count = points.filter((point) => point.part === index).length;
      row.append(swatch, `${name} (${count})`);
      row.addEventListener("click", () => {
        mapOnly = mapOnly === index ? -1 : index;
        rows.forEach((other, i) => (other.style.background = i === mapOnly ? "rgb(255 255 255 / 0.18)" : "none"));
      });
      panel.append(row);
      return row;
    });
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.textContent = "Start the beat";
    toggle.style.cssText = "margin-top:8px;padding:4px 10px;border:1px solid #fff;border-radius:999px;background:none;color:inherit;font:inherit;cursor:pointer";
    toggle.addEventListener("click", () => {
      mapBeat = !mapBeat;
      toggle.textContent = mapBeat ? "Stop the beat" : "Start the beat";
    });
    panel.append(toggle);
    hero.style.position = "relative";
    // the hero's words step back so the colours can be read
    for (const child of hero.children) if (child !== canvas) child.style.opacity = "0.12";
    panel.style.textTransform = "none";
    for (const button of panel.querySelectorAll("button")) button.style.textTransform = "none";
    // on a phone the legend runs across the bottom, the names side by side
    if (narrow) {
      panel.style.cssText += ";position:fixed;z-index:50;top:auto;bottom:12px;right:12px;max-width:none;font-size:12px";
      title.style.display = "block";
      for (const row of rows) row.style.cssText += ";display:inline-flex;width:auto;margin-right:6px";
    }
    (narrow ? document.body : hero).append(panel);
    // drag anywhere on the hero to turn the heart
    let from = null;
    hero.style.touchAction = "none";
    hero.style.userSelect = "none";
    hero.addEventListener("pointerdown", (event) => {
      if (event.target.closest(".heart-map")) return;
      from = { x: event.clientX, y: event.clientY, yaw: mapTurn.yaw, pitch: mapTurn.pitch };
    });
    window.addEventListener("pointermove", (event) => {
      if (!from) return;
      mapTurn.yaw = from.yaw + (event.clientX - from.x) * 0.01;
      mapTurn.pitch = Math.max(-1.4, Math.min(1.4, from.pitch + (event.clientY - from.y) * 0.01));
    });
    window.addEventListener("pointerup", () => (from = null));
  }

  function start() {
    if (running || still || !onScreen || !points.length) return;
    running = true;
    requestAnimationFrame(draw);
  }

  // The hero fills the screen below the header; modern.css reads --head
  function fitHeader() {
    const header = document.querySelector(".terminal-frame > header");
    pin.style.setProperty("--head", `${header ? header.offsetHeight : 0}px`);
  }

  // The heart turns into the [+] while the hero scrolls away: it starts
  // once the page has moved a little and is done when the hero is about 40%
  // gone (20% on a phone), so no scrolling is spent without the page moving
  function readProgress() {
    const scrolled = mapView ? 0 : Math.max(0, window.scrollY);
    // (a phone has less room above the words, so the [+] forms sooner and
    // moves with the page rather than riding down into the text)
    progress = narrow ? clamp((scrolled - height * 0.03) / (height * 0.2)) : clamp((scrolled - height * 0.04) / (height * 0.4));
    // (on a phone the heart holds its place while it changes: see draw)
    drift = still || narrow ? 0 : Math.min(scrolled, height) * 0.6;
    if (still || !running) shownProgress = progress;
  }
  let lastShown = "";
  let shownProgress = 0;
  const logoScale = 0.58; // the [+] on a phone, against the heart's size
  let lastFrame = 0;

  fitHeader();
  size();
  readProgress();
  // the words' web fonts can move where the room above them ends
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { size(); if (still) draw(0); });
  fetch("data/heart.json")
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => {
      if (!data || !Array.isArray(data.rings)) return;
      model = data;
      calloutOf = [];
      CALLOUTS.forEach(([part, name], index) => {
        const at = (Array.isArray(data.parts) ? data.parts : []).indexOf(part);
        if (at >= 0) calloutOf[at] = { number: index + 1, name, xs: [], ys: [], total: 0, x: 0, y: 0, shown: 0, placed: false };
      });
      build();
      if (mapView) showMap();
      if (still) draw(0);
      else start();
    })
    .catch(() => {});
  window.addEventListener("resize", () => {
    fitHeader();
    size();
    if (still) draw(0);
  });
  if (!still) {
    // (while it draws, each frame reads the scroll itself)
    window.addEventListener("scroll", () => {
      if (!running) readProgress();
    }, { passive: true });
    hero.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse") return;
      turn.tx = (event.clientX / window.innerWidth) * 2 - 1;
      turn.ty = (event.clientY / window.innerHeight) * 2 - 1;
    });
    hero.addEventListener("pointerleave", () => {
      turn.tx = 0;
      turn.ty = 0;
    });
  }
  // the theme button: start when the new look comes back
  new MutationObserver(() => {
    if (still) draw(0);
    else start();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  if (still) return;
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries) => {
      onScreen = entries.some((entry) => entry.isIntersecting);
      if (onScreen) start();
      else running = false;
    }).observe(hero);
  } else {
    start();
  }
}

// (built just after the page first paints, so the words never wait for it)
document.addEventListener("DOMContentLoaded", () => {
  if ("requestIdleCallback" in window) requestIdleCallback(initHeart, { timeout: 300 });
  else setTimeout(initHeart, 0);
});

// Home page Member Creations: a short gameplay clip plays over a game's
// screenshot while its card is on screen, and pauses when it leaves. Nothing
// is downloaded until the card comes near; people who ask for less motion
// keep the still picture.
function initGameClips() {
  const clips = document.querySelectorAll("video[data-clip]");
  if (!clips.length || !("IntersectionObserver" in window)) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const seen = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      const video = entry.target;
      if (entry.isIntersecting) {
        video.play().then(() => video.classList.add("is-playing")).catch(() => {});
      } else {
        video.pause();
      }
    });
  }, { threshold: 0.4 });
  clips.forEach((video) => seen.observe(video));
}

document.addEventListener("DOMContentLoaded", initGameClips);

// The new look's cards: a soft pool of light follows the mouse across a card
// (modern.css reads --mx and --my). Mouse only, and not for reduced motion.
function initSpotlight() {
  if (window.matchMedia("(prefers-reduced-motion: reduce), (hover: none)").matches) return;
  const CARDS = ".home-card, .showcase-card, .home-band, .tile, .tool-card, .dash-card, .creation-card, .evidence-card, " +
    ".glance-card, .course-card, .game-card, .blog-item, .hub-detail, a.roster-card, a.project-item, .faq-item";
  let lit = null;
  document.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || !document.documentElement.classList.contains("modern")) return;
    const card = event.target.closest ? event.target.closest(CARDS) : null;
    if (lit && lit !== card) {
      lit.style.removeProperty("--mx");
      lit.style.removeProperty("--my");
    }
    lit = card;
    if (!card) return;
    const box = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${Math.round(event.clientX - box.left)}px`);
    card.style.setProperty("--my", `${Math.round(event.clientY - box.top)}px`);
  }, { passive: true });
}

document.addEventListener("DOMContentLoaded", initSpotlight);

// Numbers marked data-count (filled from real data, never typed in) count up
// once when they come into view. Without the script, or for reduced motion,
// they simply show their value.
function initCountUp(root) {
  const marked = [...(root || document).querySelectorAll("[data-count]")];
  if (!marked.length) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still || !("IntersectionObserver" in window)) return;
  // numbers that sit together (the review card's readout) roll up one
  // after another; each starts once it is a quarter of the way up the
  // screen, so it is seen rather than finished before anyone looks
  const watcher = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      watcher.unobserve(entry.target);
      const node = entry.target;
      const target = Number(node.dataset.count);
      if (!Number.isFinite(target)) continue;
      const siblings = node.parentElement && node.parentElement.parentElement
        ? [...node.parentElement.parentElement.querySelectorAll("[data-count]")]
        : [node];
      const wait = Math.max(0, siblings.indexOf(node)) * 140;
      node.textContent = "0";
      setTimeout(() => {
        node.classList.add("is-counting");
        const begin = performance.now();
        const step = (now) => {
          const t = Math.min(1, (now - begin) / 1200);
          node.textContent = String(Math.round(target * (1 - (1 - t) ** 3)));
          if (t < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }, wait);
    }
  }, { threshold: 1, rootMargin: "0px 0px -25% 0px" });
  marked.forEach((node) => watcher.observe(node));
}

/* ========= TOOLS PAGE: launcher ========= */

// Icons for the Collective's own apps, by web address. Everything else gets
// a lettered tile. `desktop` adds the apps' "use on computer" layout link.
const TOOL_ICONS = {
  "acid-base-calculator.netlify.app": { icon: "images/applogos/ABG_logo_512.png", desktop: true },
  "heart-score-calculator.netlify.app": { icon: "images/applogos/HS_logo_512.png", desktop: true },
  "qtc-calc.netlify.app": { icon: "images/applogos/QTc_logo_512.png", desktop: true },
  "thyroid-cascader.netlify.app": { icon: "images/applogos/TC_logo_512.png", desktop: true },
  "va-night-algorithm.netlify.app": { icon: "images/applogos/NF_logo_512.png", desktop: true },
};
const TOOL_RECENT_KEY = "amc-recent-tools"; // ids of the last few tools opened, this device only
const TOOL_USED_KEY = "amc-tool-used";      // auth.js ticks "Try a tool" when this is set

// (The Tools page itself is drawn by hub.js, which uses the three constants above.)

/* ========= MEMBERS PAGE: program filter ========= */

// Builds ALL / IM / MED-PEDS / EM buttons from the cards' data-program
// values. Without JavaScript the full roster simply shows.
function initRosterFilter() {
  const bar = document.querySelector(".filter-bar[data-filter-for]");
  if (!bar) return; // not on members page

  const grid = document.getElementById(bar.dataset.filterFor);
  if (!grid) return;

  const cards = [...grid.querySelectorAll("[data-program]")];
  const labels = { all: "ALL", im: "IM", medpeds: "MED/PEDS", em: "EM" };
  const programs = ["all", ...new Set(cards.map((c) => c.dataset.program))];

  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "Filter members by program");

  const buttons = programs.map((program) => {
    const count =
      program === "all"
        ? cards.length
        : cards.filter((c) => c.dataset.program === program).length;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "filter-btn";
    btn.dataset.program = program;
    btn.textContent = `${labels[program] || program.toUpperCase()} (${count})`;
    btn.setAttribute("aria-pressed", String(program === "all"));
    bar.appendChild(btn);
    return btn;
  });

  bar.addEventListener("click", (e) => {
    const btn = e.target.closest(".filter-btn");
    if (!btn) return;

    const program = btn.dataset.program;
    buttons.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
    cards.forEach((card) => {
      card.hidden = program !== "all" && card.dataset.program !== program;
    });
  });

  bar.hidden = false;
}

document.addEventListener("DOMContentLoaded", initRosterFilter);

/* ========= BLOG PAGE: briefings ========= */

// Reads blog/index.json (built on deploy by scripts/blog_agent/build_index.py)
// and renders one post from blog/posts/<date>.json. Post text comes from an
// AI draft, so everything is inserted as text, never as HTML.
// "Report an error" under each briefing and the AI vs Physician paper: an
// email to the editors naming what is wrong, and the corrections policy
const CORRECTIONS_EMAIL = "contact@aimedicinecollective.com";

function errorReportNote(what) {
  const note = document.createElement("p");
  note.className = "note error-report";
  const mail = document.createElement("a");
  mail.href = `mailto:${CORRECTIONS_EMAIL}?subject=${encodeURIComponent(`Correction: ${what}`)}` +
    `&body=${encodeURIComponent(`Page: ${location.href}\n\nWhat is wrong, and the source that shows it:\n`)}`;
  mail.textContent = "Report an error";
  const policy = document.createElement("a");
  policy.href = "corrections.html";
  policy.textContent = "how we handle corrections";
  note.append("// Spotted a mistake? ", mail, " (", policy, ").");
  return note;
}

function initBlog() {
  const app = document.getElementById("blog-app");
  if (!app) return; // not on blog page

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const safeHref = (url) => {
    try {
      const parsed = new URL(url);
      return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : null;
    } catch {
      return null;
    }
  };

  const showStatus = (text) => {
    app.replaceChildren(el("p", "blog-status", text));
  };

  const VERDICT_NAMES = {
    ai_ahead: "AI outperformed physicians", humans_ahead: "Physicians outperformed AI", comparable: "Comparable",
    mixed: "Mixed results",
    ai_help_improved: "AI helped improve", ai_help_no_benefit: "AI help: no difference", ai_help_harmed: "AI help made it worse",
  };

  function renderPost(post) {
    const article = el("article", "blog-post");
    article.append(
      el("p", "blog-date", `// ${niceDate(post.date)}`),
      el("h3", "blog-headline", post.headline),
      el("p", "blog-intro", post.intro)
    );

    const list = el("ol", "blog-items");
    for (const item of post.items || []) {
      const li = el("li", "blog-item");
      // Newer posts have two reviews, each labelled by section; older ones
      // carry only a category.
      const SECTION_NAMES = { med_ed: "Med-ed review", ai_vs_human: "AI vs physician" };
      const head = el("div", "blog-item-head");
      const labels = el("div", "blog-item-labels");
      labels.append(el("span", "blog-cat", SECTION_NAMES[item.section] || item.category));
      if (VERDICT_NAMES[item.verdict]) {
        labels.append(el("span", `blog-cat blog-verdict blog-verdict--${item.verdict}`, VERDICT_NAMES[item.verdict]));
      }
      // What was compared, so the verdict can't be misread
      const compared = /^ai_help_/.test(item.verdict) ? "Physicians with vs without AI"
        : ["ai_ahead", "humans_ahead", "comparable"].includes(item.verdict) ? "AI alone vs physicians" : "";
      if (compared) labels.append(el("span", "blog-compare", compared));
      head.append(labels);
      if (item.section === "ai_vs_human") li.classList.add("blog-item--versus");

      const href = safeHref(item.url);
      if (href) {
        const link = el("a", "blog-item-title", item.title);
        link.href = href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        head.append(link);
      } else {
        head.append(el("span", "blog-item-title", item.title));
      }

      // Takeaway first; the fuller summary folds away so the feed can be skimmed
      const why = el("p", "blog-why");
      why.append(el("span", "blog-why-label", "Why it matters"), item.why_it_matters);
      const more = el("details", "blog-more");
      more.append(el("summary", null, "Read the summary"), el("p", "blog-summary", item.summary));

      li.append(head, el("p", "blog-source", `${item.source} · ${niceDate(item.published)}`), why, more);
      list.append(li);
    }
    article.append(list);

    if (post.tags && post.tags.length) {
      const tags = el("div", "blog-tags");
      post.tags.forEach((tag) => tags.append(el("span", "blog-tag", tag)));
      article.append(tags);
    }
    article.append(errorReportNote(`briefing of ${niceDate(post.date)}`));
    return article;
  }

  // The archive is a grid of small covers (drawn in CSS, in the style of the
  // Instagram covers), grouped by month, each with its head-to-head verdict
  function renderArchive(index, currentDate) {
    const section = el("section", "blog-archive");
    section.append(el("h3", "subsection-title", "// Archive"));
    let month = "";
    let list = null;
    for (const entry of index.slice(0, 60)) {
      const name = new Date(`${entry.date}T12:00:00Z`).toLocaleDateString("en-US",
        { timeZone: "UTC", year: "numeric", month: "long" });
      if (name !== month) {
        month = name;
        list = el("ul", "blog-archive-list");
        section.append(el("p", "blog-archive-month", `// ${month}`), list);
      }
      const li = el("li");
      const link = el("a", "archive-card");
      link.href = `blog.html?date=${encodeURIComponent(entry.date)}`;
      if (entry.date === currentDate) link.setAttribute("aria-current", "page");
      const cover = el("span", "archive-cover");
      cover.append(el("span", "archive-kicker", niceDate(entry.date)), el("span", "archive-headline", entry.headline));
      link.append(cover);
      const verdicts = (entry.verdicts || []).filter((verdict) => VERDICT_NAMES[verdict]);
      if (verdicts.length) {
        const labels = el("span", "archive-labels");
        verdicts.forEach((verdict) => labels.append(el("span", `blog-cat blog-verdict blog-verdict--${verdict}`, VERDICT_NAMES[verdict])));
        link.append(labels);
      }
      li.append(link);
      list.append(li);
    }
    return section;
  }

  (async () => {
    let index;
    try {
      const response = await fetch("blog/index.json", { cache: "no-cache" });
      index = response.ok ? await response.json() : [];
    } catch {
      index = [];
    }

    if (!Array.isArray(index) || index.length === 0) {
      showStatus("> No briefings yet. The first one is on its way.");
      return;
    }

    const requested = app.dataset.date || new URLSearchParams(location.search).get("date");
    const entry = index.find((e) => e.date === requested) || index[0];

    try {
      const response = await fetch(`blog/posts/${encodeURIComponent(entry.date)}.json`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const post = await response.json();
      app.replaceChildren(renderPost(post), renderArchive(index, entry.date));
      document.title = `${post.headline} – AI Medicine Collective`;
    } catch {
      showStatus("> Couldn't load this briefing. Please try again later.");
    }
  })();
}

document.addEventListener("DOMContentLoaded", initBlog);

// "Email me new blog posts" on the Blog page (migration 026). The page does
// not load the Supabase library: the account page switches alerts on, and
// auth.js leaves this hint (its BLOG_ALERTS_STORAGE_KEY) when they are on.
// Cosmetic only: who is emailed is decided by the database.
const BLOG_ALERT_HINT_KEY = "amc-blog-alerts";

function initBlogAlerts() {
  const box = document.getElementById("blog-alerts");
  if (!box) return;
  const btn = box.querySelector(".blog-alerts-btn");
  const note = box.querySelector(".blog-alerts-note");
  const on = box.querySelector(".blog-alerts-on");
  const role = readSignedInRole();
  let hintOn = false;
  try {
    hintOn = localStorage.getItem(BLOG_ALERT_HINT_KEY) === "on";
  } catch {
    // no hint: show the button
  }
  const approved = ["member", "moderator", "admin"].includes(role);

  if (approved && hintOn) {
    btn.hidden = true;
    note.hidden = true;
    on.hidden = false;
    return;
  }
  if (role === null) {
    note.textContent = "Blog alerts are for members, and joining is free. Sign up and we'll switch them on once you're approved.";
  } else if (approved) {
    btn.href = "account.html?alerts=blog#blog-alerts";
    note.textContent = "One short email when a new post goes up. Switch it off any time on your account page.";
  } else {
    note.textContent = "Blog alerts are for approved members. Press the button and they'll switch on once you're approved.";
  }
}

document.addEventListener("DOMContentLoaded", initBlogAlerts);

/* ========= AI VS PHYSICIAN: the living review ========= */

// Draws evidence/ai-vs-human.json: a paper rewritten each month by the
// "Living review" job from a register of studies, and approved by a person
// before it is published. Everything is written with textContent, because the
// text comes from an AI draft. Also fills the teaser on the Learning page.
function initLivingReview() {
  const app = document.getElementById("review-app");
  const feature = document.getElementById("home-review");   // the home page's featured card
  if (!app && !feature) return;

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  };
  const VERDICTS = {
    ai_ahead: "AI outperformed physicians", humans_ahead: "Physicians outperformed AI", comparable: "Comparable",
    ai_help_improved: "AI helped improve", ai_help_no_benefit: "AI help: no difference",
    ai_help_harmed: "AI help made it worse", mixed: "Mixed results",
  };
  const DOMAINS = {
    diagnosis: "Diagnosis", imaging: "Imaging", management: "Management", documentation: "Documentation",
    communication: "Communication", education: "Education", procedures: "Procedures",
  };
  const longDate = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US",
    { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" });

  // One dot per study, in two rows (one per kind of comparison), coloured by
  // which way the result went; each dot links to the study in the paper.
  // Under each row, the verdicts in words with their counts.
  const DIRECTION = {
    ai_help_improved: "up", ai_ahead: "up", ai_help_no_benefit: "even", comparable: "even",
    ai_help_harmed: "down", humans_ahead: "down", mixed: "mixed",
  };
  function verdictChart(studies) {
    const ROWS = [
      ["Physicians with vs without AI", ["ai_help_improved", "ai_help_no_benefit", "ai_help_harmed", "mixed"]],
      ["AI alone vs physicians", ["ai_ahead", "comparable", "humans_ahead", "mixed"]],
    ];
    const alone = (study) => ["ai_ahead", "humans_ahead", "comparable"].includes(study.verdict) ||
      (study.verdict === "mixed" && study.comparison === "ai_alone");
    const figure = el("figure", "verdict-chart");
    let n = 0;
    ROWS.forEach(([heading, order], row) => {
      const mine = studies.filter((study) => VERDICTS[study.verdict] && alone(study) === (row === 1));
      if (!mine.length) return;
      const block = el("div", "verdict-row");
      const dots = el("div", "verdict-dots");
      const legend = el("p", "verdict-legend");
      order.forEach((verdict) => {
        const these = mine.filter((study) => study.verdict === verdict);
        these.forEach((study) => {
          const dot = el("a", `verdict-dot verdict-dot--${DIRECTION[verdict]}`);
          dot.href = `ai-vs-physician.html#study-${encodeURIComponent(study.id)}`;
          dot.title = `${study.title} (${VERDICTS[verdict]})`;
          dot.setAttribute("aria-label", dot.title);
          dot.style.setProperty("--i", String(n++));
          dots.append(dot);
        });
        if (these.length) {
          const key = el("span", "verdict-key");
          key.append(el("i", `verdict-dot verdict-dot--${DIRECTION[verdict]}`), `${VERDICTS[verdict]} `, el("b", null, String(these.length)));
          legend.append(key);
        }
      });
      block.append(el("p", "verdict-row-label", heading), dots, legend);
      figure.append(block);
    });
    return figure;
  }

  fetch("evidence/ai-vs-human.json", { cache: "no-cache" })
    .then((response) => (response.ok ? response.json() : null))
    .catch(() => null)
    .then((review) => {
      const ready = review && Array.isArray(review.studies) && Array.isArray(review.sections) && review.sections.length;
      if (feature && ready) {
        const plain = (text) => String(text).replace(/\s*\[S\d+\]/g, "");
        const meta = el("p", "home-card-meta",
          `Edition ${review.edition} · ${review.studies.length} studies · updated ${longDate(review.updated)}`);
        const title = el("a", "home-card-title", "How AI is changing what physicians can do");
        title.href = "ai-vs-physician.html";
        const nodes = [meta, title];
        // The new look's readout: the edition's own numbers, counting up
        const readout = el("dl", "home-readout m-only");
        const landmarkCount = review.studies.filter((study) => study.tier === "landmark").length;
        [[review.studies.length, "studies weighed"], [landmarkCount, "landmark studies"], [review.edition, "edition"]]
          .forEach(([value, label]) => {
            if (!Number.isFinite(Number(value))) return;
            const item = el("div", "home-readout-item");
            const number = el("dd", "home-readout-value", String(value));
            number.dataset.count = String(value);
            item.append(el("dt", "home-readout-label", label), number);
            readout.append(item);
          });
        if (readout.children.length) nodes.push(readout);
        // One finding from the current edition, word for word (its own qualifications intact)
        const finding = (review.key_findings || [])[0];
        if (finding) {
          const box = el("blockquote", "home-finding");
          box.append(el("span", "home-finding-label", "Key finding"), el("p", null, plain(finding)));
          nodes.push(box);
        }
        feature.replaceChildren(...nodes);
        initCountUp(feature);
      }
      if (!app) return;
      if (!ready) {
        const empty = el("div", "empty-state");
        empty.append(
          el("p", "empty-state-title", "> THE FIRST EDITION IS BEING PREPARED"),
          el("p", "empty-state-text", "This page will hold a paper that weighs the published evidence on AI and physician performance, with every claim tied to its source. It is drafted by an AI agent, checked by the Collective, and rewritten every month.")
        );
        app.replaceChildren(empty);
        return;
      }

      // Landmark studies first (newest first), then the rest; studies are
      // numbered in that order, so a citation's number finds its card
      const newest = (a, b) => String(b.published).localeCompare(String(a.published));
      const landmarks = review.studies.filter((study) => study.tier === "landmark").sort(newest);
      const others = review.studies.filter((study) => study.tier !== "landmark").sort(newest);
      const studies = [...landmarks, ...others];
      const number = new Map(studies.map((study, i) => [study.id, i + 1]));
      const byId = new Map(studies.map((study) => [study.id, study]));

      const STRENGTH = { strong: "Strong evidence", moderate: "Moderate evidence", limited: "Limited evidence" };
      const DESIGN = { rct: "Randomised trial", prospective: "Prospective study", retrospective: "Retrospective study",
        cross_sectional: "Reader or vignette study", other: "Other design" };
      const SETTING = { real_patients: "Real patients", real_records: "Real records", images: "Images", simulated: "Written cases" };
      const COMPARED = { ai_alone: "AI alone vs physicians", clinician_with_ai: "Physicians with vs without AI", both: "Both comparisons" };
      const CHECKED = { full_text: "Checked against the full paper", abstract: "Checked against the abstract" };

      // "... performance [S4][S9]." -> text with numbered links to the studies
      const cited = (tag, className, text) => {
        const node = el(tag, className);
        String(text).split(/(\[S\d+\])/).forEach((part) => {
          const id = /^\[(S\d+)\]$/.exec(part);
          if (!id) return node.append(part);
          if (!number.has(id[1])) return;
          const link = el("a", "review-cite", `[${number.get(id[1])}]`);
          link.href = `#study-${id[1]}`;
          node.append(link);
        });
        return node;
      };
      const citedIds = (...texts) => [...new Set(texts.join(" ").match(/S\d+/g) || [])].filter((id) => byId.has(id));
      const firstSentence = (text) => (String(text).match(/^.*?[.!?](?=\s+[A-Z]|\s*$)/) || [String(text)])[0];

      // How sure a section can be: from the design of the landmark studies it
      // cites (strength: randomised or prospective, with real patients or records)
      const confidence = (ids) => {
        const cites = ids.map((id) => byId.get(id)).filter((study) => study.tier === "landmark");
        const strong = cites.filter((study) => study.strength === "strong").length;
        if (strong >= 3 && strong / cites.length >= 0.7) return ["high", "High confidence", cites.length];
        if (strong >= 1) return ["moderate", "Moderate confidence", cites.length];
        return ["low", "Low confidence", cites.length];
      };
      const sectionIds = review.sections.map((section, i) => `q-${i + 1}`);

      const article = el("article", "review");
      article.append(
        el("p", "review-meta", `// Edition ${review.edition} · Updated ${longDate(review.updated)} · ${landmarks.length} landmark studies · ${studies.length} studies in all`),
        el("h3", "review-title", review.title),
        cited("p", "review-summary", review.summary)
      );

      // Print, cite and the FAQ, at the top
      const citation = `AI Medicine Collective. ${review.title}. Edition ${review.edition}, updated ${longDate(review.updated)}. ` +
        "https://www.aimedicinecollective.com/ai-vs-physician.html";
      const tools = el("div", "review-tools");
      const print = el("button", "btn review-tool", "Print or save as PDF");
      print.type = "button";
      print.addEventListener("click", () => {
        article.querySelectorAll("details").forEach((fold) => { fold.dataset.wasOpen = fold.open ? "1" : ""; fold.open = true; });
        document.body.classList.add("print-review");
        window.print();
      });
      window.addEventListener("afterprint", () => {
        document.body.classList.remove("print-review");
        article.querySelectorAll("details[data-was-open]").forEach((fold) => { fold.open = fold.dataset.wasOpen === "1"; });
      });
      const cite = el("a", "btn review-tool", "Cite this edition");
      cite.href = "#cite";
      const faq = el("a", "btn review-tool", "FAQs");
      faq.href = "faq.html";
      tools.append(print, cite, faq);
      article.append(tools);

      // The questions at a glance: each section's question, bottom line and confidence
      const glance = el("section", "review-section review-glance");
      glance.append(el("h4", "review-heading", "The questions at a glance"));
      const cards = el("div", "glance-grid");
      review.sections.forEach((section, i) => {
        const line = section.bottom_line || firstSentence((section.paragraphs || [])[0] || "");
        const outlook = /heading/i.test(section.heading);
        const [level, label, n] = confidence(citedIds(line, ...(section.paragraphs || [])));
        const card = el("a", `glance-card glance-card--${outlook ? "outlook" : level}`);
        card.href = `#${sectionIds[i]}`;
        card.append(
          el("span", "glance-q", section.question || section.heading),
          el("span", "glance-line", line.replace(/\s*\[S\d+\]/g, "")),
          el("span", `confidence confidence--${outlook ? "outlook" : level}`, outlook ? "Interpretation" : `${label} · ${n} landmark ${n === 1 ? "study" : "studies"}`)
        );
        cards.append(card);
      });
      glance.append(cards, el("p", "note", "// Confidence comes from the landmark studies each answer cites: high when most are randomised or prospective studies with real patients or real records, moderate when at least one is, low when none is."));
      article.append(glance);

      // How the studies came out: one dot per study, a row per kind of study
      const count = (...verdicts) => studies.filter((study) => verdicts.includes(study.verdict)).length;
      const tallies = verdictChart(studies);
      const mixed = count("mixed");
      article.append(tallies, el("p", "note", `// ${mixed ? `Mixed results: ${mixed} ${mixed === 1 ? "study" : "studies"}. ` : ""}` +
        "A count of studies, not a score: they differ in size, design and how close they are to real practice."));

      if (review.key_findings && review.key_findings.length) {
        const box = el("section", "review-findings");
        box.append(el("h4", "review-heading", "Key findings"));
        const list = el("ol", "review-list");
        review.key_findings.forEach((finding) => list.append(cited("li", null, finding)));
        box.append(list);
        article.append(box);
      }

      // The evidence map: where the landmark studies are, by comparison and
      // setting; a cell shows its studies in the list below
      const MAP_ROWS = [["ai_alone", "AI alone vs physicians"], ["clinician_with_ai", "Physicians with vs without AI"], ["both", "Both comparisons"]];
      const MAP_COLS = ["real_patients", "real_records", "images", "simulated"];
      const mapBlock = el("section", "review-section");
      mapBlock.append(el("h4", "review-heading", "The evidence map"),
        el("p", "review-text", "Where the landmark studies are: what was compared, and how close to real care. Empty cells are gaps in the evidence. Choose a cell to see its studies."));
      const map = el("div", "evidence-map");
      map.setAttribute("role", "table");
      map.setAttribute("aria-label", "Landmark studies by comparison and setting");
      const head = el("div", "evidence-map-row");
      head.setAttribute("role", "row");
      head.append(el("span", "evidence-map-corner"));
      MAP_COLS.forEach((col) => {
        const th = el("span", "evidence-map-col", SETTING[col]);
        th.setAttribute("role", "columnheader");
        head.append(th);
      });
      map.append(head);
      let showCell = () => {};
      MAP_ROWS.forEach(([comparison, name]) => {
        const row = el("div", "evidence-map-row");
        row.setAttribute("role", "row");
        const th = el("span", "evidence-map-label", name);
        th.setAttribute("role", "rowheader");
        row.append(th);
        MAP_COLS.forEach((setting) => {
          const these = landmarks.filter((study) => study.comparison === comparison && study.setting === setting);
          const cell = el(these.length ? "button" : "span", `evidence-map-cell${these.length ? "" : " evidence-map-cell--empty"}`);
          cell.setAttribute("role", "cell");
          if (these.length) {
            cell.type = "button";
            cell.append(el("b", null, String(these.length)));
            const marks = el("span", "evidence-map-marks");
            these.forEach((study) => marks.append(el("i", `ev-mark ev-mark--${study.strength || "limited"}`)));
            cell.append(marks);
            cell.setAttribute("aria-label", `${these.length} ${these.length === 1 ? "study" : "studies"}: ${name}, ${SETTING[setting]}`);
            cell.addEventListener("click", () => showCell(comparison, setting, `${name} · ${SETTING[setting]}`));
          } else {
            cell.textContent = "–";
            cell.setAttribute("aria-label", `No landmark studies: ${name}, ${SETTING[setting]}`);
          }
          row.append(cell);
        });
        map.append(row);
      });
      const key = el("p", "evidence-map-key");
      Object.entries(STRENGTH).forEach(([level, label]) => {
        const item = el("span", null);
        item.append(el("i", `ev-mark ev-mark--${level}`), label);
        key.append(item);
      });
      mapBlock.append(map, key);
      article.append(mapBlock);

      // The sections, each answering a question
      review.sections.forEach((section, i) => {
        const block = el("section", "review-section");
        block.id = sectionIds[i];
        const line = section.bottom_line || "";
        const outlook = /heading/i.test(section.heading);
        const ids = citedIds(line, ...(section.paragraphs || []));
        const [level, label, n] = confidence(ids);
        block.append(el("p", "review-eyebrow", section.heading), el("h4", "review-heading", section.question || section.heading));
        const answer = el("div", "review-answer");
        answer.append(el("span", `confidence confidence--${outlook ? "outlook" : level}`,
          outlook ? "Interpretation, not direct evidence" : `${label} · ${n} landmark ${n === 1 ? "study" : "studies"}`));
        if (line) answer.append(cited("p", "review-bottom-line", line));
        block.append(answer);
        (section.paragraphs || []).forEach((paragraph) => block.append(cited("p", "review-text", paragraph)));
        article.append(block);
      });

      if (review.open_questions && review.open_questions.length) {
        const block = el("section", "review-section");
        block.append(el("h4", "review-heading", "What the evidence cannot tell us yet"));
        const list = el("ul", "review-list");
        review.open_questions.forEach((question) => list.append(cited("li", null, question)));
        block.append(list);
        article.append(block);
      }

      // One study, as a card
      const studyCard = (study) => {
        const item = el("li", "review-study");
        item.id = `study-${study.id}`;
        item.dataset.comparison = study.comparison || "";
        item.dataset.setting = study.setting || "";
        let safe = null;
        try {
          const url = new URL(study.url);
          if (url.protocol === "https:" || url.protocol === "http:") safe = url.href;
        } catch {
          // no link
        }
        const title = el(safe ? "a" : "span", "review-study-title", study.title);
        if (safe) {
          title.href = safe;
          title.target = "_blank";
          title.rel = "noopener noreferrer";
        }
        const labels = el("div", "review-study-labels");
        if (STRENGTH[study.strength]) labels.append(el("span", `blog-cat ev-badge ev-badge--${study.strength}`, STRENGTH[study.strength]));
        if (VERDICTS[study.verdict]) labels.append(el("span", `blog-cat review-verdict review-verdict--${study.verdict}`, VERDICTS[study.verdict]));
        if (DESIGN[study.design_class]) labels.append(el("span", "blog-cat", DESIGN[study.design_class]));
        if (SETTING[study.setting]) labels.append(el("span", "blog-cat", SETTING[study.setting]));
        if (!study.tier && DOMAINS[study.domain]) labels.append(el("span", "blog-cat", DOMAINS[study.domain]));
        if (COMPARED[study.comparison]) labels.append(el("span", "blog-compare", COMPARED[study.comparison]));
        const source = [study.source, niceDate(study.published),
          study.citations ? `cited ${Number(study.citations).toLocaleString("en-US")} times` : "",
          CHECKED[study.checked] || ""].filter(Boolean).join(" · ");
        item.append(title, el("p", "blog-source", source), labels);
        const fold = el("details", "review-study-more");
        fold.append(el("summary", null, "What it found"));
        if (study.design) fold.append(el("p", "review-study-who", `Design: ${study.design}`));
        const who = [study.ai_system && `AI: ${study.ai_system}`, study.humans && `Clinicians: ${study.humans}`].filter(Boolean).join(" · ");
        if (who) fold.append(el("p", "review-study-who", who));
        fold.append(el("p", "review-text", study.finding));
        if (study.limitation) {
          const limit = el("p", "review-study-limit");
          limit.append(el("span", "blog-why-label", "The catch"), study.limitation);
          fold.append(limit);
        }
        item.append(fold);
        return item;
      };

      // The landmark studies, which the paper is built on
      const register = el("section", "review-section");
      register.id = "landmarks";
      register.append(el("h4", "review-heading", `The landmark studies (${landmarks.length})`),
        el("p", "review-text", "The strongest and most influential studies: randomised or prospective where possible, with real patients, in leading journals, and widely cited. Each was checked against its paper before it joined the review."));
      const filter = el("p", "review-filter");
      filter.hidden = true;
      const list = el("ol", "review-studies");
      landmarks.forEach((study) => list.append(studyCard(study)));
      register.append(filter, list);
      article.append(register);

      showCell = (comparison, setting, label) => {
        list.querySelectorAll(".review-study").forEach((item) => {
          item.hidden = !(item.dataset.comparison === comparison && item.dataset.setting === setting);
        });
        const clear = el("button", "btn review-tool", "Show all");
        clear.type = "button";
        clear.addEventListener("click", () => {
          list.querySelectorAll(".review-study").forEach((item) => { item.hidden = false; });
          filter.hidden = true;
        });
        filter.replaceChildren(`Showing: ${label}. `, clear);
        filter.hidden = false;
        register.scrollIntoView({ behavior: "smooth", block: "start" });
      };

      // The appendix: every other study the paper draws on
      if (others.length) {
        const appendix = el("details", "review-section review-appendix");
        appendix.id = "appendix";
        appendix.append(el("summary", "review-heading", `Appendix: other studies (${others.length})`));
        appendix.append(el("p", "review-text", "Newer, smaller or more specialised studies the paper also cites. They add detail and counter-examples; the conclusions rest on the landmark studies."));
        const more = el("ol", "review-studies");
        more.style.counterReset = `study ${landmarks.length}`;
        others.forEach((study) => more.append(studyCard(study)));
        appendix.append(more);
        article.append(appendix);
      }

      // A citation to a study inside a closed fold opens the fold first
      const reveal = () => {
        const target = /^#study-S\d+$/.test(location.hash) && document.getElementById(location.hash.slice(1));
        if (!target) return;
        target.hidden = false;
        for (let node = target.parentElement; node; node = node.parentElement) {
          if (node.tagName === "DETAILS") node.open = true;
        }
        target.scrollIntoView({ block: "start" });
      };
      window.addEventListener("hashchange", reveal);

      const method = el("details", "review-section review-method");
      method.append(el("summary", "review-heading", "How the landmark studies are chosen"));
      [
        "Every month an AI agent reads new PubMed abstracts and preprints that compare AI with clinicians, and grades each study on its design (randomised, prospective, retrospective, or a one-off reader or vignette study), its setting (real patients, real records, images or written cases) and its journal and citations (NIH iCite). Studies are ranked on those grades.",
        "Only studies of clinical decisions (diagnosis, imaging, management, procedures, and AI answering patients' medical questions) can become landmark studies. Studies of workflow and education are cited from the appendix.",
        "Before a study joins the review, its record is checked against its full text where it is openly available, otherwise its abstract, and corrected where needed. The editors approve the list, and every edition is reviewed by a person before it is published.",
      ].forEach((text) => method.append(el("p", "review-text", text)));
      article.append(method);

      if (review.changes && review.changes.length) {
        const block = el("section", "review-section");
        block.append(el("h4", "review-heading", "What changed"));
        const log = el("ul", "review-list review-log");
        review.changes.slice(0, 12).forEach((change) => {
          const added = (change.added || []).length;
          log.append(el("li", null, `Edition ${change.edition}, ${longDate(change.date)}: ${change.text}` +
            (added ? ` (${added} ${added === 1 ? "study" : "studies"} added)` : "")));
        });
        block.append(log);
        article.append(block);
      }

      // Cite this edition
      const citeBlock = el("section", "review-section review-cite-block");
      citeBlock.id = "cite";
      const copy = el("button", "btn review-tool", "Copy citation");
      copy.type = "button";
      copy.addEventListener("click", () => {
        copyText(`${citation} Accessed ${longDate(new Date().toISOString().slice(0, 10))}.`)
          .then(() => { copy.textContent = "Copied"; })
          .catch(() => { copy.textContent = "Select the text to copy it"; });
      });
      citeBlock.append(el("h4", "review-heading", "Cite this edition"), el("p", "review-citation", citation), copy);
      article.append(citeBlock);

      // The FAQ, at the end of the article
      const faqLink = el("a", "review-faq");
      faqLink.href = "faq.html";
      faqLink.append(el("span", "review-faq-kicker", "Next"),
        el("span", "review-faq-title", "FAQs: AI in medicine, answered from the evidence"),
        el("span", "review-faq-text", "Short, sourced answers to the questions clinicians, trainees and builders ask most."));
      article.append(faqLink);

      article.append(el("p", "note", "// Drafted by an AI agent from the studies listed above and reviewed by the Collective before publishing. It is a summary of research, not clinical guidance: read the original paper before relying on any result."));
      article.append(errorReportNote(`AI vs Physician, edition ${review.edition || ""}`.trim()));
      app.replaceChildren(article);
      reveal();
    });
}

document.addEventListener("DOMContentLoaded", initLivingReview);

/* ========= MEMBER PROFILE: copy email button ========= */

// Copy text to the clipboard; falls back to a hidden textarea where the
// Clipboard API is unavailable (e.g. pages opened over plain http).
function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text);
  }

  return new Promise((resolve, reject) => {
    const temp = document.createElement("textarea");
    temp.value = text;
    temp.setAttribute("readonly", "");
    temp.style.position = "fixed";
    temp.style.opacity = "0";
    document.body.appendChild(temp);
    temp.select();
    const ok = document.execCommand("copy");
    temp.remove();
    ok ? resolve() : reject(new Error("Copy command failed"));
  });
}

function initCopyEmailButton() {
  const btn = document.querySelector(".copy-email-btn");
  const emailSpan = document.querySelector(".profile-email-address");

  if (!btn || !emailSpan) return; // not on a member profile

  const originalText = btn.textContent;

  btn.addEventListener("click", () => {
    const email = emailSpan.textContent.trim();
    if (!email) return;

    copyText(email)
      .then(() => {
        btn.textContent = "COPIED!";
        btn.classList.add("copied");
      })
      .catch(() => {
        btn.textContent = "COPY FAILED";
      })
      .finally(() => {
        setTimeout(() => {
          btn.textContent = originalText;
          btn.classList.remove("copied");
        }, 1200);
      });
  });
}

document.addEventListener("DOMContentLoaded", initCopyEmailButton);

/* ========= LEARNING PAGE: videos ========= */

// Nothing is loaded from YouTube until someone presses "Play here"; then the
// button's card gets the player (YouTube's no-cookie address). Without
// JavaScript the "Open on YouTube" link still works.
function initVideoCards() {
  document.addEventListener("click", (e) => {
    const button = e.target.closest(".video-play");
    if (!button) return;
    const card = button.closest(".video-card");
    const id = card && card.dataset.video;
    if (!id || !/^[A-Za-z0-9_-]{6,20}$/.test(id) || card.querySelector("iframe")) return;

    const frame = document.createElement("iframe");
    frame.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
    frame.title = (card.querySelector(".video-title") || {}).textContent || "Video";
    frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
    frame.allowFullscreen = true;
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    const holder = document.createElement("div");
    holder.className = "video-frame";
    holder.append(frame);
    card.append(holder);
    button.remove();
    frame.focus();
  });
}

document.addEventListener("DOMContentLoaded", initVideoCards);

/* ========= ABOUT PAGE: flyer lightbox ========= */

function initFlyerLightbox() {
  const thumbs = document.querySelectorAll(".resource-thumb img");
  if (!thumbs.length) return; // no flyers on this page

  // Create overlay once
  const overlay = document.createElement("div");
  overlay.className = "lightbox-overlay hidden";
  overlay.innerHTML = `
    <div class="lightbox-inner">
      <button type="button" class="lightbox-close" aria-label="Close image">CLOSE</button>
      <img class="lightbox-img" src="" alt="" />
    </div>
  `;
  document.body.appendChild(overlay);

  const imgEl = overlay.querySelector(".lightbox-img");
  const closeBtn = overlay.querySelector(".lightbox-close");
  let lastThumb = null;

  function openLightbox(thumb) {
    lastThumb = thumb;
    imgEl.src = thumb.dataset.full || thumb.src;
    imgEl.alt = thumb.alt;
    overlay.classList.remove("hidden");
    closeBtn.focus();
  }

  function closeLightbox() {
    overlay.classList.add("hidden");
    imgEl.src = "";
    if (lastThumb) lastThumb.focus();
  }

  thumbs.forEach((thumb) => {
    // Make thumbnails reachable and openable from the keyboard
    thumb.tabIndex = 0;
    thumb.setAttribute("role", "button");

    thumb.addEventListener("click", () => openLightbox(thumb));
    thumb.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openLightbox(thumb);
      }
    });
  });

  // Close when clicking outside the image
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closeLightbox();
  });

  closeBtn.addEventListener("click", closeLightbox);

  // Escape key closes lightbox
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !overlay.classList.contains("hidden")) {
      closeLightbox();
    }
  });
}

document.addEventListener("DOMContentLoaded", initFlyerLightbox);

/* ========= ABOUT PAGE: guide avatar (idle loop <-> intro) ========= */

function initGuideAvatar() {
  const guide = document.querySelector(".guide");
  const idle = document.getElementById("guide-idle");
  const intro = document.getElementById("guide-intro");
  const playBtn = document.getElementById("guide-play");
  const stopBtn = document.getElementById("guide-stop");
  const ccBtn = document.getElementById("guide-cc");
  const statusText = document.getElementById("guide-status-text");

  if (!guide || !idle || !intro || !playBtn) return; // not on about page

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  function setStatus(text) {
    if (statusText) statusText.textContent = "> " + text;
  }

  function startIdle() {
    if (reduceMotion.matches) {
      idle.pause(); // show the still poster frame instead
      return;
    }
    idle.play().catch(() => {}); // autoplay may be blocked; poster still shows
  }

  function showIdle() {
    intro.pause();
    guide.classList.remove("is-playing");
    playBtn.innerHTML = "&#9654; PLAY INTRO";
    stopBtn.classList.add("hidden");
    setStatus("GUIDE ONLINE");
    startIdle();
  }

  function playIntro() {
    guide.classList.add("is-playing");
    idle.pause();
    intro.play().catch(() => showIdle());
    playBtn.innerHTML = "&#10074;&#10074; PAUSE";
    stopBtn.classList.remove("hidden");
    setStatus("TRANSMITTING INTRO");
  }

  function pauseIntro() {
    intro.pause();
    playBtn.innerHTML = "&#9654; RESUME";
    setStatus("INTRO PAUSED");
  }

  playBtn.addEventListener("click", () => {
    if (!guide.classList.contains("is-playing")) {
      intro.currentTime = 0;
      playIntro();
    } else if (intro.paused) {
      playIntro();
    } else {
      pauseIntro();
    }
  });

  stopBtn.addEventListener("click", () => {
    showIdle();
    intro.currentTime = 0;
    playBtn.focus();
  });

  intro.addEventListener("ended", () => {
    showIdle();
    intro.currentTime = 0;
  });

  // Captions on/off
  if (ccBtn && intro.textTracks.length) {
    const track = intro.textTracks[0];
    track.mode = "showing";

    ccBtn.addEventListener("click", () => {
      const on = track.mode !== "showing";
      track.mode = on ? "showing" : "hidden";
      ccBtn.textContent = on ? "CC: ON" : "CC: OFF";
      ccBtn.setAttribute("aria-pressed", String(on));
    });
  } else if (ccBtn) {
    ccBtn.classList.add("hidden");
  }

  reduceMotion.addEventListener("change", () => {
    if (!guide.classList.contains("is-playing")) startIdle();
  });

  startIdle();
}

document.addEventListener("DOMContentLoaded", initGuideAvatar);
