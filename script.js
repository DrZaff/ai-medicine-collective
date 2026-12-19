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
// first; "terminal" is the original green-on-black design, switched on with
// the Dark mode button. The choice is remembered on this device. A one-line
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
    // a moon for the light design's round phone button; the words stay for
    // screen readers (modern.css hides them visually on phones only)
    const label = document.createElement("span");
    label.className = "theme-toggle-label";
    label.textContent = theme === "terminal" ? "[ LIGHT MODE ]" : "Dark mode";
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
      'stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>';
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
  btn.title = "Switch between the light design and the original terminal design";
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
const FOOTER_NAMES = { hub: "Member Creations", learn: "Learn" };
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
  // The header menu is kept lean (Member Creations, Evidence, Learn,
  // Community), so the footer lists every page: Home, Member Creations,
  // Games, the Evidence pages, Learn, the Community pages and Our vision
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
  if (!match) return;
  const mark = document.createElement("span");
  mark.className = "t-only";
  mark.textContent = match[2];
  textNode.data = textNode.data.slice(match[0].length);
  parent.insertBefore(mark, textNode);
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

// The menu has five destinations. Two of them are groups of pages:
// "Evidence" and "Community". A page inside a group shows a row of tabs for
// the group's pages (drawn here, so the pages themselves need no markup),
// and the group's menu item is marked as the current one.
const MENU_GROUPS = [
  {
    menu: "blog",
    label: "Evidence",
    tabs: [["blog", "BRIEFINGS", "Briefings"], ["ai-vs-physician", "AI VS PHYSICIAN", "AI vs Physician"],
      ["faq", "FAQS", "FAQs"]],
    also: [],
  },
  {
    menu: "members",
    label: "Community",
    tabs: [["members", "MEMBERS", "Members"], ["schedule", "MEETINGS", "Meetings"], ["chat", "CHAT", "Chat"],
      ["requests", "REQUESTS", "Requests"]],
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

  // Evidence and Community open a drop-down of their pages (on phones the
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

// Fills "Latest briefing" and "Newest tools". If either request fails the
// panel keeps the plain text already in index.html. Text only, never HTML.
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

// The new look's hero (future.css): a cloud of points in the shape of a heart,
// with its great vessels, that beats, turns towards the pointer and, while the
// pinned hero is scrolled past, re-forms as the Collective's [+]. Drawn only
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
  const turn = { x: 0, y: 0, tx: 0, ty: 0 };

  // An anatomical heart, seen from the front: x is the patient's left (the
  // viewer's right), y is up, z comes towards the viewer. Each chamber and
  // vessel is a simple shape; blended together they make one surface.
  const norm = ([x, y, z]) => {
    const length = Math.hypot(x, y, z) || 1;
    return [x / length, y / length, z / length];
  };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  // an egg shape with its long axis along `axis`
  function egg(centre, axis, radii) {
    const u = norm(axis);
    const v = norm(Math.abs(u[2]) > 0.9 ? cross(u, [1, 0, 0]) : cross(u, [0, 0, 1]));
    const w = cross(u, v);
    const [r0, r1, r2] = radii;
    const shape = (x, y, z) => {
      const dx = x - centre[0];
      const dy = y - centre[1];
      const dz = z - centre[2];
      const a = (dx * u[0] + dy * u[1] + dz * u[2]) / r0;
      const b = (dx * v[0] + dy * v[1] + dz * v[2]) / r1;
      const c = (dx * w[0] + dy * w[1] + dz * w[2]) / r2;
      const k0 = Math.sqrt(a * a + b * b + c * c);
      const k1 = Math.sqrt((a / r0) ** 2 + (b / r1) ** 2 + (c / r2) ** 2);
      return k1 ? (k0 * (k0 - 1)) / k1 : -r0;
    };
    const reach = Math.max(r0, r1, r2);
    shape.low = centre[1] - reach;
    shape.high = centre[1] + reach;
    return shape;
  }
  // a tube from a to b whose radius goes from ra to rb
  function tube(a, b, ra, rb = ra) {
    const ba = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const bb = dot(ba, ba);
    const shape = (x, y, z) => {
      const px = x - a[0];
      const py = y - a[1];
      const pz = z - a[2];
      const h = Math.max(0, Math.min(1, (px * ba[0] + py * ba[1] + pz * ba[2]) / bb));
      const qx = px - ba[0] * h;
      const qy = py - ba[1] * h;
      const qz = pz - ba[2] * h;
      return Math.sqrt(qx * qx + qy * qy + qz * qz) - (ra + (rb - ra) * h);
    };
    shape.low = Math.min(a[1], b[1]) - Math.max(ra, rb);
    shape.high = Math.max(a[1], b[1]) + Math.max(ra, rb);
    return shape;
  }
  // a tube along a list of points
  const path = (list, radius) => list.slice(1).map((point, index) => tube(list[index], point, radius));

  // the aortic arch rises from the heart, turns back over the pulmonary
  // arteries and falls behind on the patient's left
  const arch = (t) => [0.08 - 0.3 * Math.cos(t), 0.72 + 0.24 * Math.sin(t), 0.02 - 0.7 * (t / Math.PI)];
  const archTop = (share, lean) => {
    const [x, y, z] = arch(share * Math.PI);
    return tube([x, y, z], [x + lean * 1.4, y + 0.3, z + 0.02], 0.07, 0.06);
  };
  const LEFT_VENTRICLE = egg([0.2, -0.3, -0.05], [0.42, -0.85, 0.12], [0.74, 0.47, 0.46]);
  const RIGHT_VENTRICLE = egg([-0.14, -0.2, 0.2], [0.55, -0.78, 0.12], [0.64, 0.44, 0.3]);
  const SHAPES = [
    LEFT_VENTRICLE,
    RIGHT_VENTRICLE,
    egg([-0.6, 0.12, 0.0], [0, 1, 0], [0.36, 0.32, 0.31]), // right atrium
    egg([-0.42, 0.4, 0.2], [0.4, 0.4, 0.7], [0.17, 0.12, 0.1]), // right auricle
    egg([0.14, 0.3, -0.4], [1, 0, 0], [0.42, 0.25, 0.25]), // left atrium
    egg([0.52, 0.28, 0.1], [1, -0.35, 0.6], [0.19, 0.1, 0.08]), // left auricle
    tube([-0.1, 0.15, 0.05], arch(0), 0.15), // ascending aorta
    ...path([0, 0.2, 0.4, 0.6, 0.8, 1].map((share) => arch(share * Math.PI)), 0.145), // arch
    tube(arch(Math.PI), [0.36, -0.35, -0.74], 0.13), // descending aorta
    archTop(0.3, -0.08), archTop(0.5, 0), archTop(0.7, 0.05), // the arch's three branches
    tube([-0.56, 0.2, -0.06], [-0.53, 1.02, -0.06], 0.12), // superior vena cava
    tube([-0.62, -0.1, -0.12], [-0.64, -0.5, -0.16], 0.12), // inferior vena cava
    tube([0.04, 0.12, 0.38], [0.18, 0.52, 0.12], 0.14, 0.13), // pulmonary trunk
    tube([0.18, 0.52, 0.12], [0.66, 0.5, -0.16], 0.1, 0.09), // left pulmonary artery
    ...path([[0.18, 0.52, 0.12], [-0.08, 0.54, -0.22], [-0.42, 0.5, -0.3]], 0.095), // right pulmonary artery
    tube([0.5, 0.38, -0.46], [0.8, 0.42, -0.5], 0.06), // pulmonary veins
    tube([0.5, 0.2, -0.46], [0.78, 0.16, -0.5], 0.06),
    tube([-0.18, 0.36, -0.48], [-0.4, 0.4, -0.56], 0.06),
  ];
  // the shapes melt together where they meet
  // (near the surface, a shape more than the blend's width away changes
  // nothing, so each slice only asks the shapes that reach its height)
  const BLEND = 0.09;
  const near = (y) => SHAPES.filter((shape) => shape.low - 0.15 < y && shape.high + 0.15 > y);
  function field(x, y, z, shapes = SHAPES) {
    let d = 9;
    for (const shape of shapes) {
      const e = shape(x, y, z);
      const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (e - d)) / BLEND));
      d = e + (d - e) * h - BLEND * h * (1 - h);
    }
    return d;
  }
  function normalAt([x, y, z]) {
    const e = 0.004;
    const shapes = near(y);
    return norm([
      field(x + e, y, z, shapes) - field(x - e, y, z, shapes),
      field(x, y + e, z, shapes) - field(x, y - e, z, shapes),
      field(x, y, z + e, shapes) - field(x, y, z - e, shapes),
    ]);
  }

  // The surface is drawn as a stack of slices, like a scan: in each level,
  // the outline of the heart (marching squares), with points set evenly along it
  function slicePoints(levels, budget) {
    const cells = 54;
    const low = -1.15;
    const step = 2.3 / cells;
    const segments = [];
    let total = 0;
    for (let level = 0; level < levels; level++) {
      const y = -1.08 + (2.36 * (level + 0.5)) / levels;
      const shapes = near(y);
      const grid = [];
      for (let i = 0; i <= cells; i++) {
        grid.push([]);
        for (let k = 0; k <= cells; k++) grid[i].push(field(low + i * step, y, low + k * step, shapes));
      }
      const cut = (i1, k1, i2, k2) => {
        const a = grid[i1][k1];
        const t = a / (a - grid[i2][k2]);
        return [low + (i1 + (i2 - i1) * t) * step, low + (k1 + (k2 - k1) * t) * step];
      };
      for (let i = 0; i < cells; i++) {
        for (let k = 0; k < cells; k++) {
          const crossings = [];
          if (grid[i][k] < 0 !== grid[i + 1][k] < 0) crossings.push(cut(i, k, i + 1, k));
          if (grid[i + 1][k] < 0 !== grid[i + 1][k + 1] < 0) crossings.push(cut(i + 1, k, i + 1, k + 1));
          if (grid[i][k + 1] < 0 !== grid[i + 1][k + 1] < 0) crossings.push(cut(i, k + 1, i + 1, k + 1));
          if (grid[i][k] < 0 !== grid[i][k + 1] < 0) crossings.push(cut(i, k, i, k + 1));
          for (let c = 0; c + 1 < crossings.length; c += 2) {
            const [a, b] = [crossings[c], crossings[c + 1]];
            const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
            segments.push([a, b, length, y, level]);
            total += length;
          }
        }
      }
    }
    const spacing = total / budget;
    const found = [];
    let along = Math.random() * spacing;
    for (const [a, b, length, y, level] of segments) {
      for (; along < length; along += spacing) {
        const t = along / length;
        const home = [a[0] + (b[0] - a[0]) * t, y, a[1] + (b[1] - a[1]) * t];
        found.push({ home, normal: normalAt(home), level, vessel: 0 });
      }
      along -= length;
    }
    return found;
  }

  // the coronary arteries, traced on the front of the heart: a line of
  // light found by looking along -z until it meets the surface
  function onFront(x, y) {
    let z = 1.4;
    const shapes = near(y);
    for (let step = 0; step < 80 && z > -1; step++) {
      const d = field(x, y, z, shapes);
      if (d < 0.002) break;
      z -= Math.max(d, 0.01);
    }
    return [x, y, z + 0.012];
  }
  // the anterior descending artery runs down the groove where the two
  // ventricles meet
  function groove(y) {
    let low = -0.6;
    let high = 0.8;
    for (let step = 0; step < 24; step++) {
      const x = (low + high) / 2;
      const [, , z] = onFront(x, y);
      if (LEFT_VENTRICLE(x, y, z) < RIGHT_VENTRICLE(x, y, z)) high = x;
      else low = x;
    }
    return (low + high) / 2;
  }
  function coronaryPoints(count) {
    const found = [];
    for (let index = 0; index < count; index++) {
      const y = 0.1 - Math.random() * 1.02;
      const x = groove(y);
      const home = onFront(x, y);
      found.push({ home, normal: normalAt(home), level: -1, vessel: 1 });
    }
    return found;
  }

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
    const count = narrow ? 2000 : 2800;
    const shell = slicePoints(narrow ? 22 : 27, Math.round(count * 0.95));
    points = shell.concat(coronaryPoints(count - shell.length));
    // each point flies to the part of the logo in the same direction from
    // the centre, so the heart unfolds into the [+] rather than scattering
    const turnOf = ([x, y]) => Math.atan2(y - 0.05, x);
    const logo = points.map(logoPoint).sort((a, b) => turnOf(a) - turnOf(b));
    points.sort((a, b) => turnOf(a.home) - turnOf(b.home));
    points.forEach((point, index) => {
      point.logo = logo[index];
      point.delay = ((1.15 - point.home[1]) / 2.3) * 0.35 + Math.random() * 0.08;
    });
  }

  function size() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const wasNarrow = narrow;
    width = hero.clientWidth;
    height = hero.clientHeight;
    narrow = width <= 720;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (!points.length || wasNarrow !== narrow) build();
  }

  // lub-dub, about 64 beats a minute
  function beat(seconds) {
    const phase = (seconds % 0.94) / 0.94;
    const pulse = (centre) => Math.exp(-(((phase - centre) / 0.045) ** 2));
    return pulse(0.06) + 0.6 * pulse(0.24);
  }

  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  const clamp = (value) => Math.max(0, Math.min(1, value));

  // Colours, made once: the heart is red (deep crimson in shadow, warm
  // pink-white where the light falls), the scanning slice brightens it, and
  // as it becomes the [+] it turns to the logo's mint
  const SHADES = 10;
  const LIT_STEPS = 3;
  const HUES = 5;
  const mix = (a, b, t) => a.map((value, index) => Math.round(value + (b[index] - value) * t));
  const STYLES = [];
  for (let s = 0; s < SHADES; s++) {
    for (let l = 0; l < LIT_STEPS; l++) {
      for (let h = 0; h < HUES; h++) {
        const shade = s / (SHADES - 1);
        const lit = l / (LIT_STEPS - 1);
        const white = Math.min(1, shade * shade * 0.75 + lit * 0.45);
        const alpha = Math.min(1, 0.1 + 0.95 * shade + 0.4 * lit);
        const red = white < 0.4 ? mix([196, 30, 52], [255, 66, 82], white / 0.4) : mix([255, 66, 82], [255, 214, 216], (white - 0.4) / 0.6);
        const mint = mix([45, 190, 200], [225, 255, 245], white);
        STYLES.push(`rgb(${mix(red, mint, h / (HUES - 1)).join(" ")} / ${alpha.toFixed(2)})`);
      }
    }
  }
  const buckets = STYLES.map(() => []);
  const LIGHT = norm([-0.45, 0.6, 0.66]);

  function draw(now) {
    if (!document.documentElement.classList.contains("modern") || !canvas.offsetWidth) {
      running = false;
      return;
    }
    const seconds = still ? 0 : now / 1000;
    const morph = clamp((progress - 0.1) / 0.7);
    turn.x += (turn.tx - turn.x) * 0.06;
    turn.y += (turn.ty - turn.y) * 0.06;
    const face = 1 - ease(morph);
    const yaw = (still ? -0.6 : 0.28 * Math.sin(seconds * 0.3) - 0.6 + turn.x * 0.5) * face;
    const pitch = (0.42 + (still ? 0 : turn.y * 0.25)) * face;
    const pulse = still ? 0 : beat(seconds) * face;
    const scan = 1.15 - ((seconds * 0.32) % 1) * 2.6;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosX = Math.cos(pitch);
    const sinX = Math.sin(pitch);
    const scale = narrow ? Math.min(width * 0.34, height * 0.14) : Math.min(width * 0.19, height * 0.31);
    const centreX = narrow ? width * 0.5 : width * 0.7;
    const centreY = narrow ? height * 0.29 : height * 0.5;
    const dotSize = narrow ? 1.5 : 1.8;

    context.clearRect(0, 0, width, height);
    context.globalCompositeOperation = "lighter";
    for (const bucket of buckets) bucket.length = 0;
    for (const point of points) {
      const t = ease(clamp((morph - point.delay) / 0.6));
      const h = point.home;
      const l = point.logo;
      // the ventricles squeeze on each beat; the vessels above barely move
      const squeeze = 1 - 0.05 * pulse * clamp((0.35 - h[1]) / 0.8);
      const hx = h[0] * squeeze;
      const hz = h[2] * squeeze;
      const x = hx + (l[0] - hx) * t;
      const y = h[1] - 0.1 + (l[1] - h[1] + 0.1) * t;
      const z = hz + (l[2] - hz) * t;
      // turn about the vertical axis, then tip towards the pointer
      const rx = x * cosY + z * sinY;
      const rz = -x * sinY + z * cosY;
      const ry = y * cosX - rz * sinX;
      const depth = y * sinX + rz * cosX;
      const n = point.normal;
      const nx = n[0] * cosY + n[2] * sinY;
      const nz0 = -n[0] * sinY + n[2] * cosY;
      const ny = n[1] * cosX - nz0 * sinX;
      const nz = n[1] * sinX + nz0 * cosX;
      // light: what faces the viewer is lit by a lamp above and to the
      // left, the outline glows, and what faces away is faint
      let shade;
      if (nz >= 0) {
        const diffuse = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
        shade = 0.34 + 0.5 * diffuse + 0.55 * (1 - nz) ** 3;
      } else {
        shade = 0.09 * (1 + nz);
      }
      if (point.vessel) shade = nz > 0.1 ? Math.max(shade, 0.85) : shade;
      shade += (0.75 - shade) * t;
      const perspective = 3.4 / (3.4 - depth);
      const sx = centreX + rx * scale * perspective;
      const sy = centreY - ry * scale * perspective;
      const lit = still ? 0 : Math.max(0, 1 - Math.abs(h[1] - scan) / 0.07) * face;
      const dot = dotSize * perspective;
      // points are drawn in batches of one colour each (building a colour
      // for every point on every frame was most of the cost)
      buckets[(Math.round(clamp(shade) * (SHADES - 1)) * LIT_STEPS + Math.round(lit * (LIT_STEPS - 1))) * HUES + Math.round(t * (HUES - 1))].push(sx - dot / 2, sy - dot / 2, dot);
    }
    buckets.forEach((bucket, index) => {
      if (!bucket.length) return;
      context.fillStyle = STYLES[index];
      for (let i = 0; i < bucket.length; i += 3) context.fillRect(bucket[i], bucket[i + 1], bucket[i + 2], bucket[i + 2]);
    });
    context.globalCompositeOperation = "source-over";
    if (running) requestAnimationFrame(draw);
  }

  function start() {
    if (running || still || !onScreen) return;
    running = true;
    requestAnimationFrame(draw);
  }

  // The hero fills the screen below the header, and pins under it where the
  // header stays put (above phone size); future.css reads these two values
  function fitHeader() {
    const header = document.querySelector(".terminal-frame > header");
    const tall = header ? header.offsetHeight : 0;
    const stays = header && getComputedStyle(header).position === "sticky";
    pin.style.setProperty("--head", `${tall}px`);
    pin.style.setProperty("--pin-top", stays ? `${tall}px` : "0px");
  }

  function readProgress() {
    const box = pin.getBoundingClientRect();
    const travel = pin.offsetHeight - window.innerHeight;
    progress = travel > 0 ? clamp(-box.top / travel) : 0;
    hero.style.setProperty("--p", progress.toFixed(3));
  }

  fitHeader();
  size();
  readProgress();
  draw(0);
  window.addEventListener("resize", () => {
    fitHeader();
    size();
    if (still) draw(0);
  });
  if (!still) {
    window.addEventListener("scroll", readProgress, { passive: true });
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

// The new look's cards: a soft pool of light follows the mouse across a card
// (future.css reads --mx and --my). Mouse only, and not for reduced motion.
function initSpotlight() {
  if (window.matchMedia("(prefers-reduced-motion: reduce), (hover: none)").matches) return;
  const CARDS = ".home-card, .showcase-card, .tile, .tool-card, .dash-card, .creation-card, .evidence-card, " +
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
  const marked = (root || document).querySelectorAll("[data-count]");
  if (!marked.length) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still || !("IntersectionObserver" in window)) return;
  const watcher = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      watcher.unobserve(entry.target);
      const node = entry.target;
      const target = Number(node.dataset.count);
      if (!Number.isFinite(target)) continue;
      const begin = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - begin) / 900);
        node.textContent = String(Math.round(target * (1 - (1 - t) ** 3)));
        if (t < 1) requestAnimationFrame(step);
      };
      node.textContent = "0";
      requestAnimationFrame(step);
    }
  }, { threshold: 0.6 });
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
const CORRECTIONS_EMAIL = "zaffutbn@ucmail.uc.edu";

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
