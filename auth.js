// === AI Medicine Collective: sign-in, account page, moderation page ===
//
// Loaded only on account.html and moderate.html, after the Supabase library.
// The URL and publishable key below are public by design (every visitor's
// browser uses them). What people can read or change is decided by the
// database's row-level-security rules (supabase/migrations/), not by this file.

const SUPABASE_URL = "https://ahwnarhmuzxgjindreuz.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_3C4xXn0j3GiunX-t6cd0HQ_ze_yTErT";

// Where the session is kept in localStorage. script.js checks for the same
// key (its AUTH_STORAGE_KEY) to relabel the SIGN IN link on pages that don't
// load the Supabase library, so keep the two values identical. The names
// differ because both files load on this page and share one global scope.
const SUPABASE_STORAGE_KEY = "sb-ahwnarhmuzxgjindreuz-auth-token";

// script.js reads this (its MEMBER_ROLE_HINT_KEY) to show the Members area
// links on pages that don't load the Supabase library. Keep the two identical.
const ROLE_HINT_STORAGE_KEY = "amc-member-role";

function rememberRole(role) {
  try {
    if (role) localStorage.setItem(ROLE_HINT_STORAGE_KEY, role);
    else localStorage.removeItem(ROLE_HINT_STORAGE_KEY);
  } catch {
    // localStorage unavailable: the links just won't show
  }
  window.dispatchEvent(new Event("amc-role-changed"));
}

// Number of unread inbox messages, saved the same way so the Members area
// row can show "INBOX (2)" on any page. script.js reads MEMBER_UNREAD_HINT_KEY.
const UNREAD_HINT_STORAGE_KEY = "amc-unread";

function rememberUnread(count) {
  try {
    if (count > 0) localStorage.setItem(UNREAD_HINT_STORAGE_KEY, String(count));
    else localStorage.removeItem(UNREAD_HINT_STORAGE_KEY);
  } catch {
    // localStorage unavailable: the count just won't show
  }
  window.dispatchEvent(new Event("amc-role-changed"));
}

// Blog alerts (migration 026). Whether they're on is saved as a hint so the
// Blog page can say "You'll get new posts by email" without the Supabase
// library; script.js reads BLOG_ALERT_HINT_KEY, so keep the two identical.
// Cosmetic only: who is emailed is decided by the database.
const BLOG_ALERTS_STORAGE_KEY = "amc-blog-alerts";
// Someone who pressed "Email me new blog posts" before they could have them
// (signed out, or awaiting approval). Kept on this device until the account
// page can switch alerts on for them.
const BLOG_ALERTS_WISH_KEY = "amc-want-blog-alerts";

// Longest "About me" (profiles.bio); the database's check (026) matches
const ABOUT_ME_MAX = 1500;

function rememberBlogAlerts(on) {
  try {
    if (on) localStorage.setItem(BLOG_ALERTS_STORAGE_KEY, "on");
    else localStorage.removeItem(BLOG_ALERTS_STORAGE_KEY);
  } catch {
    // localStorage unavailable: the Blog page just shows the button
  }
}

function blogAlertsWanted() {
  try {
    if (new URLSearchParams(window.location.search).get("alerts") === "blog") {
      localStorage.setItem(BLOG_ALERTS_WISH_KEY, "1");
    }
    return localStorage.getItem(BLOG_ALERTS_WISH_KEY) === "1";
  } catch {
    return new URLSearchParams(window.location.search).get("alerts") === "blog";
  }
}

function forgetBlogAlertsWish() {
  try {
    localStorage.removeItem(BLOG_ALERTS_WISH_KEY);
  } catch {
    // nothing to forget
  }
}

// Looked up in the background after the profile loads; never blocks the page.
async function refreshUnread(userId) {
  const { count, error } = await db
    .from("project_messages")
    .select("id", { count: "exact", head: true })
    .eq("recipient_id", userId)
    .is("read_at", null);
  if (!error) rememberUnread(count || 0);
}

// Bot check on the email sign-in forms (Cloudflare Turnstile). This is the
// public "site key"; the matching secret key lives only in Supabase
// (Authentication > Attack Protection). While this is empty there is no
// check and nothing is loaded from Cloudflare.
const TURNSTILE_SITE_KEY = "0x4AAAAAAFQNTJzs-R2ztzr7";
const TURNSTILE_SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=amcTurnstileReady";
window.amcTurnstileReady = () => window.dispatchEvent(new Event("amc-turnstile-ready"));

const CONTACT_EMAIL = "contact@aimedicinecollective.com";
const ROLE_LABELS = {
  pending: "PENDING",
  rejected: "DECLINED",
  member: "MEMBER",
  moderator: "MODERATOR",
  admin: "ADMIN",
};
const APPROVED_ROLES = ["member", "moderator", "admin"];

// "About you" details (table join_details). These lists must match the
// CHECK constraints in supabase/migrations/002_join_details.sql.
const TRAINING_ROLES = [
  "Medical student",
  "Resident / Fellow",
  "Attending / Faculty",
  "Other healthcare professional",
  "Other",
];
const INTERESTS = [
  ["Medical education", "Med ed"],
  ["Patient care", "Patient care"],
  ["Research", "Research"],
  ["Guidelines", "Guidelines"],
  ["Lifestyle", "Lifestyle"],
  ["Learning AI skills", "Learning AI"],
];

// New requests also email the organizers through the same Formspree form the
// old join page used, so nobody has to keep checking the moderation page.
const REQUEST_NOTIFY_URL = "https://formspree.io/f/mqaonqpr";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { storageKey: SUPABASE_STORAGE_KEY, flowType: "pkce" },
});

/* ========= small DOM helpers (text only, never HTML from data) ========= */

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function button(label, className, onClick) {
  const btn = el("button", className, label);
  btn.type = "button";
  btn.addEventListener("click", onClick);
  return btn;
}

function roleTag(role) {
  return el("span", `member-tag role-tag role-${role}`, ROLE_LABELS[role] || role);
}

function formatDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function avatar(profile) {
  const url = profile.avatar_url || "";
  if (url.startsWith("https://")) {
    const img = el("img", "account-avatar");
    img.src = url;
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    return img;
  }
  const initials = (profile.full_name || profile.email || "?")
    .split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
  return el("span", "member-avatar", initials);
}

// The site's public address, for links that get copied out of the site
// (citations). Deploy previews and localhost would otherwise leak into CVs.
const SITE_ORIGIN = "https://www.aimedicinecollective.com";

// One line a member can paste into a CV. `item` needs id, kind, title, created_at.
function citationFor(item, author) {
  const isMaterial = item.kind === "material";
  const year = new Date(item.created_at).getFullYear();
  return `${author || "AI Medicine Collective"}. ${item.title}. AI Medicine Collective ` +
    `${isMaterial ? "Learning Materials" : "Tools"}; ${year}. ` +
    `${SITE_ORIGIN}/${isMaterial ? "learn" : "hub"}.html?project=${item.id}`;
}

// A button that copies text (copyText lives in script.js, loaded on every page)
function copyButton(label, getText) {
  const btn = button(label, "hub-tab copy-btn", async () => {
    try {
      await copyText(getText());
      btn.textContent = "COPIED";
    } catch {
      btn.textContent = "COPY FAILED";
    }
    setTimeout(() => { btn.textContent = label; }, 1500);
  });
  return btn;
}

// Placeholder shown while a page loads. It takes up roughly the room the
// content will, so the page doesn't jump when the content arrives.
function loadingBlock(label) {
  const wrap = el("div", "loading");
  wrap.setAttribute("role", "status");
  wrap.append(el("p", "loading-label", label || "> LOADING..."));
  for (let i = 0; i < 3; i++) {
    const bar = el("div", "loading-bar");
    bar.setAttribute("aria-hidden", "true");
    wrap.append(bar);
  }
  return wrap;
}

// "Nothing here yet", with a next step when there is one
function emptyState(title, text, linkText, href) {
  const wrap = el("div", "empty-state");
  wrap.append(el("p", "empty-state-title", title));
  if (text) wrap.append(el("p", "empty-state-text", text));
  if (linkText && href) {
    const link = el("a", "btn", linkText);
    link.href = href;
    wrap.append(link);
  }
  return wrap;
}

/* ========= REPORTING CONTENT (migration 022) ========= */

// Every member page puts reportButton(kind, id) beside content written by
// someone else: chat messages, comments, tools, requests, private messages
// and profiles. The database copies the reported text for the moderators
// (report_content), so a private message can be judged without opening
// anyone's inbox. Kinds and reasons must match the CHECKs in 022.
const REPORT_REASONS = [
  ["patient_information", "Patient information"],
  ["harassment", "Harassment or abuse"],
  ["misinformation", "Misleading or unsafe clinical content"],
  ["spam", "Spam or advertising"],
  ["impersonation", "Pretending to be someone else"],
  ["other", "Something else"],
];
const REPORT_KIND_LABELS = {
  chat: "Chat message", comment: "Comment", project: "Tool or material",
  request: "Problem board post", message: "Private message", profile: "Profile",
};

function reportButton(kind, targetId, label = "Report") {
  const wrap = el("div", "report-wrap");
  const open = el("button", "report-link", label);
  open.type = "button";
  open.setAttribute("aria-expanded", "false");
  wrap.append(open);
  let form = null;

  open.addEventListener("click", () => {
    if (form) {
      form.remove();
      form = null;
      open.setAttribute("aria-expanded", "false");
      return;
    }
    const id = `report-${kind}-${targetId}`;
    form = el("form", "report-form");
    const reasonLabel = el("label", "join-label", "Why are you reporting this?");
    reasonLabel.htmlFor = `${id}-reason`;
    const reason = el("select", "join-input");
    reason.id = `${id}-reason`;
    REPORT_REASONS.forEach(([value, text]) => reason.add(new Option(text, value)));
    const detailsLabel = el("label", "join-label", "Anything a moderator should know (optional). Don't repeat patient details.");
    detailsLabel.htmlFor = `${id}-details`;
    const details = el("textarea", "join-input");
    details.id = `${id}-details`;
    details.rows = 2;
    details.maxLength = 500;
    const send = el("button", "join-submit", "> Send report");
    send.type = "submit";
    const cancel = button("Cancel", "report-cancel", () => open.click());
    cancel.type = "button";
    const status = el("p", "join-status");
    status.setAttribute("role", "status");
    const actions = el("div", "report-actions");
    actions.append(send, cancel);
    form.append(
      el("p", "note", "// Reports go to the moderators only. The person you report is not told who reported them."),
      reasonLabel, reason, detailsLabel, details, actions, status);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      send.disabled = true;
      status.classList.remove("is-error");
      status.textContent = "> SENDING...";
      const { error } = await db.rpc("report_content", {
        p_kind: kind, p_target: targetId, p_reason: reason.value, p_details: details.value.trim() || null,
      });
      if (error) {
        console.error(error);
        send.disabled = false;
        status.classList.add("is-error");
        status.textContent = error.code === "54000" || error.code === "P0002"
          ? `> ${error.message}`
          : error.code === "PGRST202"
            ? "> Reporting isn't switched on yet. Please tell a moderator directly."
            : "> COULD NOT SEND THE REPORT. Please try again.";
        return;
      }
      const done = el("p", "note report-done", "// Reported. A moderator will review it. Thank you.");
      done.setAttribute("role", "status");
      wrap.replaceChildren(done);
    });
    wrap.append(form);
    open.setAttribute("aria-expanded", "true");
    reason.focus();
  });
  return wrap;
}

async function getSessionAndProfile() {
  const { data: { session } } = await db.auth.getSession();
  if (!session) {
    rememberRole(null);
    rememberUnread(0);
    rememberBlogAlerts(false);
    return { session: null, profile: null };
  }

  const { data: profile, error } = await db
    .from("profiles")
    .select("id, full_name, avatar_url, role, created_at")
    .eq("id", session.user.id)
    .maybeSingle();

  if (error) throw error;
  // The profiles table doesn't hand out email addresses (migration 006);
  // a person's own email comes from their sign-in session.
  if (profile) profile.email = session.user.email;
  rememberRole(profile ? profile.role : null);
  if (profile && APPROVED_ROLES.includes(profile.role)) refreshUnread(profile.id).catch(() => {});

  // details: the row, null if not filled in yet, or undefined if it couldn't
  // be read (then the form is simply not offered).
  let details;
  if (profile) {
    const result = await db
      .from("join_details")
      .select("training_role, program, interests, message")
      .eq("user_id", session.user.id)
      .maybeSingle();
    details = result.error ? undefined : result.data;
  }
  return { session, profile, details };
}

// Signing in ends on the home page for approved members. Sign-in always
// passes through the account page (Google sends people back there), so each
// way of signing in leaves this mark, and the account page moves approved
// members on when it finds it. Visiting the account page later, to edit it,
// leaves no mark and so stays put.
const SIGNING_IN_KEY = "amc-signing-in";

function markSigningIn() {
  try {
    sessionStorage.setItem(SIGNING_IN_KEY, "1");
  } catch {
    // no redirect; the account page still works
  }
}

function takeSigningInMark() {
  try {
    const marked = sessionStorage.getItem(SIGNING_IN_KEY) === "1";
    sessionStorage.removeItem(SIGNING_IN_KEY);
    return marked;
  } catch {
    return false;
  }
}

function signInWithGoogle() {
  markSigningIn();
  // Come back to the account page on whatever site we're on
  // (live site, a deploy preview, or localhost).
  const redirectTo = new URL("account.html", window.location.href).href;
  return db.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
}

/* ========= ACCOUNT PAGE ========= */

function initAccountPage() {
  const app = document.getElementById("account-app");
  if (!app) return;

  const show = (...nodes) => app.replaceChildren(...nodes);

  // What the person has changed but not saved, by field id. The page redraws
  // itself (the library repeats "SIGNED_IN" when someone comes back to the
  // tab, and sending one form redraws the other), and must not lose it.
  // Passwords are never copied here; a typed one only holds off the redraw.
  const unsaved = new Map();
  let shownUserId = null;
  let drawing = 0;   // only the newest redraw may reach the page
  let asked = 0;     // redraws in progress that someone did ask for
  const valueOf = (field) => (field.type === "checkbox" ? field.checked : field.value);

  app.addEventListener("input", (e) => {
    if (shownUserId && e.target.id && e.target.type !== "password") unsaved.set(e.target.id, valueOf(e.target));
  });

  const passwordTyped = () => [...app.querySelectorAll('input[type="password"]')].some((field) => field.value);
  const hasUnsaved = () => unsaved.size > 0 || passwordTyped();

  // Remembers what a form held when it was sent; call the result once saved.
  // Anything typed while it was saving stays marked as unsaved.
  function markSaved(form) {
    const sent = [...form.querySelectorAll("[id]")].filter((f) => "value" in f).map((f) => [f.id, valueOf(f)]);
    return () => sent.forEach(([id, value]) => {
      if (unsaved.get(id) === value) unsaved.delete(id);
    });
  }

  function openFolds(field) {
    for (let fold = field.closest("details"); fold; fold = fold.parentElement.closest("details")) fold.open = true;
  }
  // A folded-away field that isn't valid couldn't say so: open it first
  app.addEventListener("invalid", (e) => openFolds(e.target), true);

  function restoreUnsaved() {
    for (const [id, value] of [...unsaved]) {
      const field = document.getElementById(id);
      if (!field || !app.contains(field)) continue;
      if (field.type === "checkbox") field.checked = value;
      else field.value = value;
      openFolds(field);
      field.dispatchEvent(new Event("input", { bubbles: true }));   // the character count
    }
  }

  // Joining is three short moments; this says which one the person is in
  function joinSteps(at) {
    const list = el("ol", "join-progress");
    list.setAttribute("aria-label", "Joining, step by step");
    ["Sign in", "About you", "Approval"].forEach((label, i) => {
      const li = el("li", i < at ? "is-done" : i === at ? "is-now" : null);
      if (i === at) li.setAttribute("aria-current", "step");
      const mark = el("span", "join-progress-mark", i < at ? "\u2713" : String(i + 1));
      mark.setAttribute("aria-hidden", "true");
      li.append(mark, el("span", null, label));
      list.append(li);
    });
    return list;
  }

  // The line under the page heading is for people who haven't signed in
  const pageNote = document.querySelector(".section > .note");
  // Came from a "Join" button (or wants blog alerts): start on "create account"
  let joining = new URLSearchParams(window.location.search).has("join") || blogAlertsWanted();

  function renderSignedOut(message) {
    drawing += 1;
    shownUserId = null;
    unsaved.clear();
    if (pageNote) pageNote.hidden = joining;
    const panel = el("div", "account-panel");
    if (joining) panel.append(joinSteps(0));
    if (message) panel.append(el("p", "account-status is-error", message));
    if (blogAlertsWanted()) {
      const wish = el("div", "blog-alerts-wish");
      wish.append(
        el("p", "account-status", "> EMAIL ME NEW BLOG POSTS"),
        el("p", null, "Blog alerts are for members, and joining is free. Sign in, or create an account and ask to join below; once a moderator approves you, come back to this page and the alerts switch on.")
      );
      panel.append(wish);
    }
    panel.append(
      el("h3", "account-heading", joining ? "Join the Collective" : "Sign in"),
      el("p", null, joining
        ? "Free, and about a minute. Start with Google, or use your email."
        : "Use Google, or your email and a password."),
      button(joining ? "> CONTINUE WITH GOOGLE" : "> SIGN IN WITH GOOGLE", "signin-btn", async (e) => {
        e.currentTarget.disabled = true;
        const { error } = await signInWithGoogle();
        if (error) renderSignedOut("> SIGN-IN FAILED. Please try again.");
      }),
      el("p", "signin-or", "// or"),
      emailSignIn()
    );
    const note = el("p", "note");
    note.append(
      "// First time here? After you sign in, a short form sends your request to our moderators. " +
      "With Google we receive only your name, email and profile picture; with a password, only your email. See the "
    );
    const link = el("a", null, "privacy policy");
    link.href = "privacy.html";
    const terms = el("a", null, "terms of use");
    terms.href = "terms.html";
    note.append(link, " and ", terms, ". By joining you agree to the terms, including never posting patient information.");
    panel.append(note);
    show(panel);
  }

  // Sign in without Google: email and password. The person's email is their
  // username. New accounts confirm the address with a one-time code we email;
  // the same kind of code is the way back in after a forgotten password
  // (no link in the email: mail scanners open links and use them up).
  const PASSWORD_MIN = 10;

  function emailSignIn() {
    const wrap = el("div", "signin-email");
    const status = el("p", "join-status");
    status.setAttribute("role", "status");
    const say = (text, isError) => {
      status.textContent = text;
      status.classList.toggle("is-error", !!isError);
    };
    const row = (labelText, input) => {
      const label = el("label", "join-label", labelText);
      label.htmlFor = input.id;
      const line = el("div", "signin-row");
      line.append(label, input);
      return line;
    };

    let mode = "signin"; // or "create"
    let address = "";

    /* ---- bot check: each sign-in request carries a one-use pass ---- */
    const captchaBox = el("div", "signin-captcha");
    let captchaToken = null;
    let captchaWidget = null;
    function mountCaptcha() {
      if (!TURNSTILE_SITE_KEY || !window.turnstile || captchaWidget !== null) return;
      captchaWidget = window.turnstile.render(captchaBox, {
        sitekey: TURNSTILE_SITE_KEY,
        // match the look the person is using (siteTheme lives in script.js)
        theme: typeof siteTheme === "function" && siteTheme() === "modern" ? "light" : "dark",
        // The standard box is 300px wide, more than a narrow phone's form has
        size: window.innerWidth < 400 ? "compact" : "normal",
        callback: (token) => { captchaToken = token; },
        "expired-callback": () => { captchaToken = null; },
        "error-callback": () => { captchaToken = null; },
      });
    }
    // A pass works once: ask for a fresh one after every attempt
    function resetCaptcha() {
      captchaToken = null;
      if (captchaWidget !== null && window.turnstile) window.turnstile.reset(captchaWidget);
    }
    // False (with a message) while the check hasn't finished
    function captchaReady() {
      if (!TURNSTILE_SITE_KEY || captchaToken) return true;
      say("> ONE MOMENT: the check below hasn't finished. Try again when it shows a tick.", true);
      return false;
    }
    if (TURNSTILE_SITE_KEY) {
      window.addEventListener("amc-turnstile-ready", mountCaptcha);
      if (!document.querySelector("script[data-turnstile]")) {
        const loader = document.createElement("script");
        loader.src = TURNSTILE_SCRIPT;
        loader.async = true;
        loader.dataset.turnstile = "";
        document.head.append(loader);
      }
      mountCaptcha(); // already loaded (the form was drawn again)
    }

    /* ---- email + password ---- */
    const passForm = el("form", "signin-pass-form");
    const email = el("input", "join-input");
    email.id = "signin-email";
    email.type = "email";
    email.required = true;
    email.maxLength = 254;
    email.autocomplete = "username";
    email.placeholder = "you@example.com";
    const password = el("input", "join-input");
    password.id = "signin-password";
    password.type = "password";
    password.required = true;
    password.maxLength = 72;
    password.autocomplete = "current-password";
    const hint = el("p", "join-hint signin-hint");
    const submit = el("button", "join-submit");
    submit.type = "submit";
    const swapMode = button("", "hub-tab", () => {
      // Redraw the panel: its heading and steps change with the choice
      const typed = email.value;
      joining = mode === "signin";
      renderSignedOut();
      const again = document.getElementById("signin-email");
      again.value = typed;
      again.focus();
    });
    const forgot = button("Forgot password? Email me a code", "hub-tab", () => sendCode());
    const choices = el("div", "signin-choices");
    choices.append(swapMode, forgot);
    passForm.append(row("Email", email), row("Password", password), hint, captchaBox, submit, choices);

    function setMode(next) {
      mode = next;
      const creating = mode === "create";
      submit.textContent = creating ? "> Create account" : "> Sign in";
      swapMode.textContent = creating ? "I already have an account" : "New here? Create an account";
      password.autocomplete = creating ? "new-password" : "current-password";
      password.minLength = creating ? PASSWORD_MIN : 0;
      hint.textContent = creating
        ? `// At least ${PASSWORD_MIN} characters. We'll email a code to confirm the address.`
        : "";
      hint.hidden = !creating;
      forgot.hidden = creating;
      say("");
    }

    /* ---- the emailed code ---- */
    const codeForm = el("form", "signin-email-form");
    codeForm.hidden = true;
    const code = el("input", "join-input signin-code");
    code.id = "signin-code";
    code.type = "text";
    code.inputMode = "numeric";
    code.autocomplete = "one-time-code";
    code.required = true;
    code.maxLength = 16; // room for spaces when pasted
    code.placeholder = "code from the email";
    const codeLabel = el("label", "join-label", "Code");
    codeLabel.htmlFor = code.id;
    const verify = el("button", "join-submit", "> Continue");
    verify.type = "submit";
    const restart = button("Start over", "hub-tab", () => {
      codeForm.hidden = true;
      passForm.hidden = false;
      say("");
      email.focus();
    });
    codeForm.append(codeLabel, code, verify, restart);

    const showCodeForm = (message) => {
      passForm.hidden = true;
      codeForm.hidden = false;
      code.value = "";
      say(message);
      code.focus();
    };

    // "Forgot password": a code signs them in; they then set a new password
    // on the account page.
    async function sendCode() {
      address = email.value.trim();
      if (!address) {
        say("> TYPE YOUR EMAIL FIRST, then ask for a code.", true);
        email.focus();
        return;
      }
      if (!captchaReady()) return;
      forgot.disabled = true;
      say("> SENDING...");
      // shouldCreateUser: false — "Forgot password" must never create an
      // account (otherwise anyone could make the site email any address)
      const { error } = await db.auth.signInWithOtp({
        email: address,
        options: { emailRedirectTo: new URL("account.html", window.location.href).href, captchaToken, shouldCreateUser: false },
      });
      forgot.disabled = false;
      resetCaptcha();
      // An address with no account gets the same answer as a real one, so the
      // form never reveals who is a member
      const noAccount = error && (error.code === "otp_disabled" || /signups? not allowed/i.test(error.message || ""));
      if (error && !noAccount) {
        console.error(error);
        return say(error.status === 429
          ? "> TOO MANY TRIES. Please wait a minute and try again."
          : "> COULD NOT SEND THE CODE. Check the address, or use Google sign-in.", true);
      }
      showCodeForm(`> CODE SENT to ${address}. It can take a minute, and may land in junk or spam. Type it here; then set a new password under "Password" on your account page.`);
    }

    passForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      address = email.value.trim();
      if (!address || !password.value) return;
      if (!captchaReady()) return;
      submit.disabled = true;

      if (mode === "signin") {
        say("> SIGNING IN...");
        markSigningIn();
        const { error } = await db.auth.signInWithPassword({
          email: address,
          password: password.value,
          options: { captchaToken },
        });
        submit.disabled = false;
        resetCaptcha();
        if (error) {
          console.error(error);
          return say(/not confirmed/i.test(error.message || "")
            ? "> THAT EMAIL ISN'T CONFIRMED YET. Use \"Forgot password? Email me a code\" to finish."
            : error.status === 429
              ? "> TOO MANY TRIES. Please wait a minute and try again."
              : "> WRONG EMAIL OR PASSWORD. If you joined with Google or a code, use that, or ask for a code below.", true);
        }
        password.value = "";
        return refresh();
      }

      if (password.value.length < PASSWORD_MIN) {
        submit.disabled = false;
        return say(`> PASSWORD TOO SHORT. Use at least ${PASSWORD_MIN} characters.`, true);
      }
      say("> CREATING YOUR ACCOUNT...");
      const { data, error } = await db.auth.signUp({
        email: address,
        password: password.value,
        options: { emailRedirectTo: new URL("account.html", window.location.href).href, captchaToken },
      });
      submit.disabled = false;
      resetCaptcha();
      password.value = "";
      if (error) {
        console.error(error);
        return say(error.status === 429
          ? "> TOO MANY TRIES. Please wait a minute and try again."
          : `> COULD NOT CREATE THE ACCOUNT. ${error.message || "Please try again."}`, true);
      }
      if (data.session) return refresh(); // confirmation switched off: already signed in
      // Same message whether or not the address already had an account, so
      // this form can't be used to find out who is a member.
      showCodeForm(`> CHECK ${address} for a code and type it here to finish. Look in junk or spam too. Still nothing? You may already have an account: start over and sign in, or use "Forgot password".`);
    });

    codeForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const token = code.value.replace(/\D/g, "");
      if (token.length < 6) return say("> ENTER THE CODE FROM THE EMAIL (digits only).", true);
      verify.disabled = true;
      say("> CHECKING...");
      // The server names the code by how it was sent; try each in turn
      let error;
      markSigningIn();
      for (const type of ["email", "signup", "magiclink"]) {
        ({ error } = await db.auth.verifyOtp({ email: address, token, type }));
        if (!error) break;
      }
      verify.disabled = false;
      if (error) {
        console.error(error);
        return say("> THAT CODE DIDN'T WORK. It may have expired; start over and ask for a new one.", true);
      }
      await refresh();
    });

    setMode(joining ? "create" : "signin");
    wrap.append(passForm, codeForm, status);
    return wrap;
  }

  // Set or change the password, for anyone signed in (including people who
  // joined with Google or a code and want a password as well).
  function passwordForm() {
    const wrap = el("details", "account-details");
    wrap.id = "password";
    wrap.append(el("summary", "account-details-summary", "// Password"));

    const form = el("form", "account-details-form");
    const input = el("input", "join-input");
    input.id = "account-new-password";
    input.type = "password";
    input.required = true;
    input.minLength = PASSWORD_MIN;
    input.maxLength = 72;
    input.autocomplete = "new-password";
    const label = el("label", "join-label", "New");
    label.htmlFor = input.id;
    const line = el("div", "join-row");
    line.append(label, input);
    const save = el("button", "join-submit", "> Set password");
    save.type = "submit";
    const status = el("p", "join-status");
    status.setAttribute("role", "status");
    form.append(line, save, status, el("p", "join-hint",
      `// At least ${PASSWORD_MIN} characters. After this you can sign in with your email and this password. Google sign-in keeps working too.`));

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (input.value.length < PASSWORD_MIN) return;
      save.disabled = true;
      status.classList.remove("is-error");
      status.textContent = "> SAVING...";
      const { error } = await db.auth.updateUser({ password: input.value });
      save.disabled = false;
      input.value = "";
      if (error) {
        console.error(error);
        status.textContent = `> COULD NOT SET THE PASSWORD. ${error.message || "Please try again."}`;
        status.classList.add("is-error");
        return;
      }
      status.textContent = "> PASSWORD SET.";
    });

    wrap.append(form);
    return wrap;
  }

  async function renderSignedIn(session, profile, details, current) {
    const panel = el("div", "account-panel");

    if (!profile) {
      panel.append(
        el("p", "account-status is-error", "> ACCOUNT NOT SET UP"),
        el("p", null, `You're signed in as ${session.user.email}, but your member record is missing. Please email ${CONTACT_EMAIL}.`)
      );
    } else {
      const head = el("div", "account-head");
      const who = el("div", "account-who");
      who.append(
        el("span", "account-name", profile.full_name || profile.email),
        el("span", "account-email", profile.email)
      );
      head.append(avatar(profile), who, roleTag(profile.role));
      panel.append(head);

      if (profile.role === "pending" && details === null) {
        panel.prepend(joinSteps(1));
        panel.append(
          el("h3", "account-heading", "Tell us about you"),
          el("p", null, "This is all a moderator needs. You can fill in a profile later, if you like.")
        );
      } else if (profile.role === "pending") {
        panel.prepend(joinSteps(2));
        const heading = el("h3", "account-heading", "Request sent");
        heading.id = "request-sent";
        heading.tabIndex = -1;
        const next = el("p", "request-next");
        const tryIt = el("a", "btn btn--primary", "> Try JungleCards");
        tryIt.href = "https://junglecards.aimedicinecollective.com";
        tryIt.target = "_blank";
        tryIt.rel = "noopener noreferrer";
        next.append(tryIt);
        panel.append(
          heading,
          el("p", null, "Thank you. A moderator will look at it, usually within about two days. " +
            "Come back to this page to check; member features open here once you're approved."),
          el("p", null, "While you wait, try something a member built:"),
          next
        );
      } else if (profile.role === "rejected") {
        panel.append(
          el("p", "account-status is-error", "> REQUEST DECLINED"),
          el("p", null, `Your membership request was not approved. If you think this is a mistake, email ${CONTACT_EMAIL}.`)
        );
      } else {
        panel.classList.add("account-panel--wide");
        const firstName = (profile.full_name || "").trim().split(/\s+/)[0];
        panel.append(
          el("p", "account-status", firstName ? `> WELCOME, ${firstName.toUpperCase()}` : "> WELCOME"),
          gettingStarted(profile),
          dashboard(profile)
        );
      }

      if (profile.role === "pending" && details === null) {
        // One form, one button: the profile waits until the request is in
        panel.append(detailsForm(profile, details));
      } else if (profile.role !== "rejected") {
        panel.append(await profileForm(profile));
        if (details !== undefined) panel.append(detailsForm(profile, details));
        panel.append(await settingsForm(profile));
      }
    }

    panel.append(
      passwordForm(),
      button("SIGN OUT", "account-signout", async () => {
        await db.auth.signOut();
        rememberRole(null);
        rememberUnread(0);
        rememberBlogAlerts(false);
        renderSignedOut();
      })
    );
    if (!current()) return;   // a newer redraw started, or someone began typing
    if (shownUserId !== session.user.id) unsaved.clear();
    if (pageNote) pageNote.hidden = true;
    show(panel);
    shownUserId = session.user.id;
    restoreUnsaved();
    // Arriving from "EDIT MY PROFILE": the form didn't exist when the page loaded
    if (window.location.hash === "#profile" || window.location.hash === "#blog-alerts") {
      const target = document.getElementById(window.location.hash.slice(1)) || document.getElementById("settings");
      if (target) {
        openFolds(target);
        target.scrollIntoView({ block: target.id === "profile" ? "start" : "center" });
      }
    }
  }

  // "Getting started": three small first steps. Shown until they're all done
  // or the member hides it (remembered on this device only).
  function gettingStarted(profile) {
    const HIDE_KEY = "amc-onboarding-hidden";
    const TOOL_USED_KEY = "amc-tool-used"; // set by the Tools page (script.js)
    const read = (key) => {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    };

    const wrap = el("section", "onboard");
    wrap.hidden = true;
    if (read(HIDE_KEY)) return wrap;

    const has = async (query) => {
      const { count: n, error } = await query;
      return !error && n > 0;
    };
    const steps = [
      ["Add one line about yourself", "#profile", async () => {
        const { data } = await db.from("profiles").select("bio, focus_areas").eq("id", profile.id).maybeSingle();
        return !!data && !!(data.bio || data.focus_areas);
      }],
      ["Try a creation", "hub.html", async () => !!read(TOOL_USED_KEY)],
      ["Say hello in chat", "chat.html", () => has(
        db.from("chat_messages").select("id", { count: "exact", head: true }).eq("author_id", profile.id))],
    ];

    (async () => {
      const done = await Promise.all(steps.map(([, , check]) => check().catch(() => false)));
      const finished = done.filter(Boolean).length;
      if (finished === steps.length) return; // nothing left to do: stay hidden

      const list = el("ul", "onboard-list");
      steps.forEach(([label, href], i) => {
        const li = el("li", done[i] ? "is-done" : null);
        const link = el("a", null, label);
        link.href = href;
        if (href === "#profile") {
          link.addEventListener("click", () => {
            const target = document.getElementById("profile-focus") || document.getElementById("account-name-input");
            if (!target) return;
            openFolds(target);
            setTimeout(() => target.focus(), 0);
          });
        }
        li.append(el("span", "onboard-box", done[i] ? "[x]" : "[ ]"), link);
        list.append(li);
      });

      wrap.append(
        el("h3", "subsection-title", `// Three good first steps (${finished} of ${steps.length})`),
        list,
        button("Hide this", "hub-tab onboard-hide", () => {
          try {
            localStorage.setItem(HIDE_KEY, "1");
          } catch {
            // it will simply come back next time
          }
          wrap.hidden = true;
        })
      );
      wrap.hidden = false;
    })();
    return wrap;
  }

  // Member home: one card per area, each filled in the background with a
  // live number. A card that can't load its number still works as a link.
  function dashboard(profile) {
    const wrap = el("div", "dash");
    const grid = el("div", "dash-grid");
    const isMod = profile.role === "moderator" || profile.role === "admin";

    // Line icons for the cards, shown by the light design only ("m-only").
    // The drawings are fixed text written here, never anything a person typed.
    const DASH_ICONS = {
      inbox: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
      mine: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M12 18v-6"/><path d="m9 15 3-3 3 3"/>',
      chat: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
      people: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
      requests: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
      hub: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
      learn: '<path d="M2 10l10-5 10 5-10 5z"/><path d="M22 10v6"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>',
      mod: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    };

    const card = (title, href, hint, icon) => {
      const link = el("a", "dash-card");
      link.href = href;
      const value = el("span", "dash-value", "…");
      const note = el("span", "dash-note", hint);
      if (DASH_ICONS[icon]) {
        const mark = el("span", "dash-icon m-only");
        mark.setAttribute("aria-hidden", "true");
        mark.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
          `stroke-linecap="round" stroke-linejoin="round">${DASH_ICONS[icon]}</svg>`;
        link.append(mark);
      }
      link.append(el("span", "dash-title", title), value, note);
      grid.append(link);
      return { link, value, note };
    };
    const count = (query) => query.then(({ count: n, error }) => (error ? null : n || 0));
    const fill = async (target, work) => {
      try {
        await work();
      } catch (err) {
        console.error(err);
        target.value.textContent = "—";
      }
    };

    const inbox = card("// Inbox", "inbox.html", "private messages", "inbox");
    const mine = card("// My submissions", "hub.html?view=mine", "projects and materials", "mine");
    const chat = card("// Chat", "chat.html", "latest message", "chat");
    const people = card("// Directory", "directory.html", "members", "people");
    const requests = card("// Problem board", "requests.html", "open problems", "requests");
    const hub = card("// Tools", "hub.html", "published tools", "hub");
    const learn = card("// Learning", "learn.html", "published materials", "learn");
    const mod = isMod ? card("// Moderation", "moderate.html", "waiting for review", "mod") : null;

    fill(inbox, async () => {
      const n = await count(db.from("project_messages").select("id", { count: "exact", head: true })
        .eq("recipient_id", profile.id).is("read_at", null));
      inbox.value.textContent = n === null ? "—" : String(n);
      inbox.note.textContent = n === 1 ? "unread message" : "unread messages";
      if (n > 0) inbox.link.classList.add("dash-card--alert");
    });

    const attention = el("div", "dash-attention");
    fill(mine, async () => {
      const { data, error } = await db.from("projects")
        .select("id, kind, title, status, created_at")
        .eq("author_id", profile.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const by = (status) => data.filter((p) => p.status === status).length;
      mine.value.textContent = String(data.length);
      mine.note.textContent = data.length
        ? `${by("published")} published · ${by("pending")} in review · ${by("rejected")} not approved`
        : "nothing submitted yet";

      // Anything still waiting, or sent back, is listed under the cards
      const open = data.filter((p) => p.status !== "published").slice(0, 5);
      if (open.length) {
        attention.append(el("h3", "subsection-title", "// Your items in progress"));
        const list = el("ul", "dash-list");
        for (const item of open) {
          const li = el("li");
          const link = el("a", null, item.title);
          link.href = `${item.kind === "material" ? "learn.html" : "hub.html"}?project=${encodeURIComponent(item.id)}`;
          li.append(link, el("span", `member-tag status-${item.status}`,
            item.status === "pending" ? "IN REVIEW" : "NOT APPROVED"));
          list.append(li);
        }
        attention.append(list);
      }
    });

    fill(chat, async () => {
      const { data, error } = await db.from("chat_messages")
        .select("body, created_at, topic_id, author:profiles!chat_messages_author_id_fkey(full_name)")
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      const last = data[0];
      if (!last) {
        chat.value.textContent = "0";
        chat.note.textContent = "no messages yet. Start one.";
        return;
      }
      chat.link.href = `chat.html?topic=${encodeURIComponent(last.topic_id)}`;
      chat.value.textContent = formatDate(last.created_at);
      chat.value.classList.add("dash-value--small");
      const text = last.body.length > 70 ? `${last.body.slice(0, 70).trimEnd()}…` : last.body;
      chat.note.textContent = `${(last.author && last.author.full_name) || "Member"}: ${text}`;
    });

    fill(people, async () => {
      const n = await count(db.from("profiles").select("id", { count: "exact", head: true })
        .in("role", APPROVED_ROLES));
      people.value.textContent = n === null ? "—" : String(n);
      people.note.textContent = n === 1 ? "member" : "members";
    });

    const published = (kind) => count(db.from("projects").select("id", { count: "exact", head: true })
      .eq("kind", kind).eq("status", "published"));
    fill(hub, async () => {
      const n = await published("project");
      hub.value.textContent = n === null ? "—" : String(n);
    });
    fill(learn, async () => {
      const n = await published("material");
      learn.value.textContent = n === null ? "—" : String(n);
    });
    fill(requests, async () => {
      const n = await count(db.from("tool_requests").select("id", { count: "exact", head: true }).eq("status", "open"));
      requests.value.textContent = n === null ? "—" : String(n);
    });

    if (mod) {
      fill(mod, async () => {
        const [requests, items] = await Promise.all([
          count(db.from("profiles").select("id", { count: "exact", head: true }).eq("role", "pending")),
          count(db.from("projects").select("id", { count: "exact", head: true }).eq("status", "pending")),
        ]);
        const total = (requests || 0) + (items || 0);
        mod.value.textContent = requests === null || items === null ? "—" : String(total);
        mod.note.textContent = `${requests || 0} requests · ${items || 0} submissions waiting`;
        if (total > 0) mod.link.classList.add("dash-card--alert");
      });
    }

    wrap.append(grid, attention);
    return wrap;
  }

  // "About you": role, program, interests, message. Folded away once filled in.
  function detailsForm(profile, details) {
    const isNew = details === null;
    const isRequest = isNew && profile.role === "pending";
    const wrap = el(isRequest ? "div" : "details", isRequest ? "account-request" : "account-details");
    if (!isRequest) wrap.append(el("summary", "account-details-summary", "// Your request (you and moderators only)"));

    const form = el("form", "account-details-form");
    const field = (labelText, control, stacked) => {
      const row = el("div", stacked ? "join-row join-row--stacked" : "join-row");
      const label = el("label", "join-label", labelText);
      label.htmlFor = control.id;
      row.append(label, control);
      return row;
    };

    // Email sign-ups arrive without a name; moderators need one
    let name = null;
    if (isRequest) {
      name = el("input", "join-input");
      name.id = "details-name";
      name.type = "text";
      name.required = true;
      name.maxLength = 80;
      name.autocomplete = "name";
      name.value = profile.full_name || "";
    }

    const role = el("select", "join-input");
    role.id = "details-role";
    role.required = true;
    const blank = el("option", null, "Select one");
    blank.value = "";
    blank.disabled = true;
    blank.selected = isNew;
    role.append(blank);
    for (const value of TRAINING_ROLES) {
      const option = el("option", null, value);
      option.selected = !isNew && details.training_role === value;
      role.append(option);
    }

    const program = el("input", "join-input");
    program.id = "details-program";
    program.type = "text";
    program.maxLength = 120;
    program.placeholder = "optional, only moderators see it";
    program.value = (details && details.program) || "";

    const interests = el("fieldset", "join-interests");
    interests.append(el("legend", "join-label", "Interests (pick any)"));
    const boxes = INTERESTS.map(([value, label]) => {
      const chip = el("label", "interest-chip");
      const box = el("input");
      box.type = "checkbox";
      box.id = `details-interest-${value.toLowerCase().replace(/\W+/g, "-")}`;
      box.value = value;
      box.checked = !!details && (details.interests || []).includes(value);
      chip.append(box, ` ${label}`);
      interests.append(chip);
      return box;
    });

    const message = el("textarea", "join-input");
    message.id = "details-message";
    message.rows = 3;
    message.maxLength = 1000;
    message.placeholder = "optional";
    message.value = (details && details.message) || "";

    // Offered once, unticked, with the request; afterwards the switch lives
    // under Settings. The column starts as true (013), so the answer is always
    // written, and before the request, so nobody is signed up by a failed save.
    let digestBox = null;
    let digestChip = null;
    if (isRequest) {
      digestChip = el("label", "interest-chip profile-alerts");
      digestBox = el("input");
      digestBox.id = "details-digest";
      digestBox.type = "checkbox";
      digestChip.append(digestBox, " Email me the weekly digest once I'm a member");
    }

    const save = el("button", "join-submit", isRequest ? "> Send request" : "> Save");
    save.type = "submit";
    const status = el("p", "join-status");
    status.setAttribute("role", "status");

    form.append(
      ...(name ? [field("Name", name)] : []),
      field("Role", role),
      field("Program", program),
      interests,
      field("What would you like to build or learn?", message, true),
      ...(digestChip ? [digestChip] : []),
      save,
      status,
      el("p", "join-hint", isRequest
        ? "// Members see your name once you join; the rest is only for you and our moderators. No patient information, please."
        : "// Visible only to you and our moderators. Please don't include any patient information.")
    );

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const row = {
        training_role: role.value,
        program: program.value.trim() || null,
        interests: boxes.filter((box) => box.checked).map((box) => box.value),
        message: message.value.trim() || null,
      };

      save.disabled = true;
      status.textContent = "> SAVING...";
      status.classList.remove("is-error");
      const saved = markSaved(form);

      if (isRequest) {
        const fullName = name.value.trim();
        const { error: nameError } = fullName
          ? await db.from("profiles").update({ full_name: fullName, email_digest: digestBox.checked }).eq("id", profile.id)
          : { error: { code: "empty" } };
        if (nameError) {
          console.error(nameError);
          save.disabled = false;
          status.textContent = nameError.code === "empty" ? "> PLEASE ADD YOUR NAME."
            : nameError.code === "23514" && /Display names/.test(nameError.message || "") ? `> ${nameError.message}`
              : "> COULD NOT SAVE. Please try again.";
          status.classList.add("is-error");
          return;
        }
        profile.full_name = fullName;
      }

      const { error } = isNew
        ? await db.from("join_details").insert({ user_id: profile.id, ...row })
        : await db.from("join_details").update(row).eq("user_id", profile.id);

      if (error) {
        console.error(error);
        save.disabled = false;
        status.textContent = "> COULD NOT SAVE. Please try again.";
        status.classList.add("is-error");
        return;
      }

      saved();
      if (isRequest) notifyOrganizers(profile, row);
      await refresh();
      const sent = document.getElementById("request-sent");
      if (isRequest && sent) {
        sent.focus({ preventScroll: true });
        sent.scrollIntoView({ block: "center" });
      }
    });

    wrap.append(form);
    return wrap;
  }

  // Best-effort email to the organizers about a new request. The request is
  // already saved; a failure here is not shown to the person.
  function notifyOrganizers(profile, row) {
    const data = new FormData();
    data.append("_subject", "New membership request – AI Medicine Collective");
    data.append("source", "AI Medicine Collective – account page");
    data.append("name", profile.full_name || "");
    data.append("email", profile.email);
    data.append("role", row.training_role);
    data.append("program", row.program || "");
    data.append("interests", row.interests.join(", "));
    data.append("message", row.message || "");
    data.append("review", new URL("moderate.html", window.location.href).href);
    fetch(REQUEST_NOTIFY_URL, { method: "POST", body: data, headers: { Accept: "application/json" } })
      .catch(() => {});
  }

  // One account form inside a fold. Both save parts of the same profile row.
  function foldForm(id, title) {
    const wrap = el("details", "account-details");
    wrap.id = id;
    wrap.append(el("summary", "account-details-summary", title));
    const form = el("form", "account-details-form");
    wrap.append(form);
    return { wrap, form };
  }

  const formField = (labelText, control, stacked) => {
    const row = el("div", stacked ? "join-row join-row--stacked" : "join-row");
    const label = el("label", "join-label", labelText);
    label.htmlFor = control.id;
    row.append(label, control);
    return row;
  };

  function saveRow(label) {
    const save = el("button", "join-submit", label);
    save.type = "submit";
    const status = el("p", "join-status");
    status.setAttribute("role", "status");
    const say = (text, isError) => {
      status.textContent = text;
      status.classList.toggle("is-error", !!isError);
    };
    return { save, status, say };
  }

  // "Your profile": what other members see in the directory. Two things up
  // front (name and one line), a live preview, and the rest under "Add more".
  // The extra fields come from migration 008; if they can't be read yet, only
  // the display name is offered.
  async function profileForm(profile) {
    const { data: extra, error: extraError } = await db
      .from("profiles")
      .select("program, training_level, focus_areas, bio, contact_email, link_url")
      .eq("id", profile.id)
      .maybeSingle();
    const full = !extraError && !!extra;
    const current = extra || {};
    const approved = APPROVED_ROLES.includes(profile.role);

    const { wrap, form } = foldForm("profile", approved
      ? "// Your profile (visible to members)"
      : "// Get a head start on your profile (optional)");
    wrap.open = !profile.full_name || window.location.hash === "#profile";

    const textInput = (id, value, max, placeholder, type) => {
      const input = el("input", "join-input");
      input.id = id;
      input.type = type || "text";
      input.maxLength = max;
      input.value = value || "";
      if (placeholder) input.placeholder = placeholder;
      return input;
    };

    const name = textInput("account-name-input", profile.full_name, 80);
    name.required = true;
    form.append(formField("Name", name));

    // Institution (migration 012), asked for on its own so the form still
    // works before that column exists.
    const { data: place, error: placeError } = await db
      .from("profiles").select("institution").eq("id", profile.id).maybeSingle();
    const institution = !placeError && place
      ? textInput("profile-institution", place.institution, 120, "your hospital or school")
      : null;

    let program, level, focus, bio, contact, link;
    if (full) {
      focus = textInput("profile-focus", current.focus_areas, 300, "e.g. resident building triage tools");
      // Never filled in from the membership request: that program is private
      // to the person and the moderators, and this one is shown to members.
      program = textInput("profile-program", current.program, 120, "e.g. Internal Medicine residency");
      level = textInput("profile-level", current.training_level, 40, "e.g. PGY-2, MS3, Faculty");
      // "About me": a few short paragraphs, shown on the member's profile page.
      // The column is still called bio; 026 raised its limit to 1500.
      bio = el("textarea", "join-input about-me-input");
      bio.id = "profile-bio";
      bio.rows = 7;
      bio.maxLength = ABOUT_ME_MAX;
      bio.value = current.bio || "";
      bio.placeholder = "Who you are, what you're building or learning, and what you'd like to work on with others. A few short paragraphs is plenty.";
      bio.setAttribute("aria-describedby", "profile-bio-count profile-bio-rule");
      const counter = el("p", "join-hint about-me-count");
      counter.id = "profile-bio-count";
      counter.setAttribute("aria-live", "polite");
      const count = () => {
        const left = ABOUT_ME_MAX - bio.value.length;
        counter.textContent = `${bio.value.length} / ${ABOUT_ME_MAX} characters${left <= 100 ? ` (${left} left)` : ""}`;
      };
      bio.addEventListener("input", count);
      count();
      const rule = el("p", "join-hint", "// No patient information, ever: no names, dates, places or case details that could identify anyone.");
      rule.id = "profile-bio-rule";
      const aboutRow = formField("About me", bio, true);
      aboutRow.classList.add("about-me-row");
      aboutRow.append(counter, rule);
      contact = textInput("profile-contact", current.contact_email, 120, "optional: an email to show other members", "email");
      link = textInput("profile-link", current.link_url, 300, "optional: https://…", "url");
      link.pattern = "https://.+";

      const more = el("details", "profile-more");
      more.append(
        el("summary", "profile-more-summary", "+ Add more"),
        formField("Program", program),
        formField("Level", level),
        ...(institution ? [formField("Institution", institution)] : []),
        aboutRow,
        formField("Contact", contact),
        formField("Link", link)
      );
      form.append(formField("One line", focus), more);
    } else if (institution) {
      form.append(formField("Institution", institution));
    }

    // The same card as the member directory (profiles.js), filled in as they
    // type. It is a picture of the card, so screen readers skip it.
    const preview = el("div", "profile-preview");
    preview.setAttribute("aria-hidden", "true");
    const card = el("div", "roster-card");
    preview.append(el("p", "join-label", "How members will see you"), card);
    const draw = () => {
      const value = (field) => (field ? field.value.trim() : "");
      const text = el("span", "roster-text");
      text.append(el("span", "roster-name", value(name) || "Your name"));
      const about = [value(program), value(level)].filter(Boolean).join(" · ");
      if (about) text.append(el("span", "roster-meta", about));
      if (value(institution)) text.append(el("span", "roster-meta", value(institution)));
      const line = value(focus);
      if (full) {
        text.append(el("span", "roster-focus",
          `// ${line ? (line.length > 70 ? `${line.slice(0, 70).trimEnd()}…` : line) : "One line about you goes here"}`));
      }
      const teaser = value(bio).replace(/\s*\n\s*/g, " ").slice(0, 240);
      if (teaser) text.append(el("span", "roster-about member-profile-text", teaser));
      card.replaceChildren(avatar({ ...profile, full_name: value(name) }), text);
    };
    form.addEventListener("input", draw);
    draw();

    const { save, status, say } = saveRow("> Save profile");
    form.append(preview, save, status);
    if (full) {
      form.append(el("p", "join-hint",
        "// Shown to approved members. Your sign-in email stays private unless you add a contact address. No patient information."));
    }

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const changes = { full_name: name.value.trim() };
      if (!changes.full_name) return;
      if (full) {
        Object.assign(changes, {
          program: program.value.trim() || null,
          training_level: level.value.trim() || null,
          focus_areas: focus.value.trim() || null,
          bio: bio.value.trim() || null,
          contact_email: contact.value.trim() || null,
          link_url: link.value.trim() || null,
        });
      }
      if (institution) changes.institution = institution.value.trim() || null;
      save.disabled = true;
      say("> SAVING...");
      const saved = markSaved(form);
      const { error } = await db.from("profiles").update(changes).eq("id", profile.id);
      save.disabled = false;
      if (error) {
        console.error(error);
        // The database explains a refused display name (migration 021)
        return say(error.code === "23514" && /Display names/.test(error.message || "")
          ? `> ${error.message}`
          : error.code === "23514" && /bio/.test(error.message || "")
            ? "> COULD NOT SAVE. About me is too long; please shorten it."
            : "> COULD NOT SAVE. Check the contact email and link, then try again.", true);
      }
      saved();
      say("> SAVED");
      const shown = document.querySelector(".account-name");
      if (shown) shown.textContent = changes.full_name;
    });

    if (full && approved) {
      const view = el("p");
      const viewLink = el("a", "account-mod-link", "> VIEW MY PROFILE");
      viewLink.href = `profile.html?id=${encodeURIComponent(profile.id)}`;
      view.append(viewLink);
      wrap.append(view);
    }
    return wrap;
  }

  // "Settings": email and privacy, apart from the profile. Each switch is
  // asked for on its own, so the others work before its column exists.
  async function settingsForm(profile) {
    const approved = APPROVED_ROLES.includes(profile.role);
    const { wrap, form } = foldForm("settings", "// Email and privacy settings");
    wrap.open = window.location.hash === "#blog-alerts" || blogAlertsWanted();

    const switches = new Map(); // column -> checkbox
    const addSwitch = async (column, id, label) => {
      const { data, error } = await db.from("profiles").select(column).eq("id", profile.id).maybeSingle();
      if (error || !data || typeof data[column] !== "boolean") return null;
      const chip = el("label", "interest-chip profile-alerts");
      const box = el("input");
      box.id = id;
      box.type = "checkbox";
      box.checked = data[column];
      chip.append(box, ` ${label}`);
      form.append(chip);
      switches.set(column, box);
      return box;
    };

    await addSwitch("directory_listing", "profile-listing", "Show me in the member list (members only)"); // 014
    await addSwitch("email_alerts", "profile-message-alerts", "Email me when I get a private message");   // 011
    await addSwitch("email_digest", "profile-digest", "Email me the weekly digest");                      // 013

    // New blog posts by email (migration 026). Approved members only; the
    // database sends only to them, whatever the column says.
    const wantsBlogAlerts = blogAlertsWanted();
    let blogAlertsDone = null;
    const blogAlerts = approved
      ? await addSwitch("blog_alerts", "profile-blog-alerts", "Email me new blog posts")
      : null;
    if (blogAlerts) {
      blogAlerts.closest("label").id = "blog-alerts";
      rememberBlogAlerts(blogAlerts.checked);
      // Arrived from "Email me new blog posts": switch it on now and say so
      if (wantsBlogAlerts) {
        forgetBlogAlertsWish();
        let ok = blogAlerts.checked;
        if (!ok) {
          const { error } = await db.from("profiles").update({ blog_alerts: true }).eq("id", profile.id);
          ok = !error;
          if (error) console.error(error);
        }
        blogAlertsDone = el("p", ok ? "account-status blog-alerts-done" : "account-status is-error",
          ok ? "> DONE: you'll get an email when a new blog post goes up. Untick the box below to stop."
             : "> COULD NOT SWITCH ON BLOG ALERTS. Tick the box below and save.");
        blogAlertsDone.setAttribute("role", "status");
        if (ok) {
          blogAlerts.checked = true;
          rememberBlogAlerts(true);
        }
        form.prepend(blogAlertsDone);
      }
    } else if (wantsBlogAlerts && profile.role === "pending") {
      const wait = el("p", "account-status blog-alerts-wish",
        "> BLOG ALERTS: these switch on once a moderator approves you. Come back to this page after that.");
      wait.id = "blog-alerts";
      form.append(wait);
    }
    if (!switches.size) {
      wrap.hidden = !wantsBlogAlerts;
      return wrap;
    }

    const { save, status, say } = saveRow("> Save settings");
    form.append(save, status);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const changes = {};
      switches.forEach((box, column) => { changes[column] = box.checked; });
      save.disabled = true;
      say("> SAVING...");
      const saved = markSaved(form);
      const { error } = await db.from("profiles").update(changes).eq("id", profile.id);
      save.disabled = false;
      if (error) {
        console.error(error);
        return say("> COULD NOT SAVE. Please try again.", true);
      }
      saved();
      if (blogAlerts) rememberBlogAlerts(changes.blog_alerts);
      if (blogAlertsDone) blogAlertsDone.remove();
      say("> SAVED");
    });
    return wrap;
  }

  // The first time a newly approved member signs in on this device, they stay
  // here for their first steps; after that, signing in goes to the home page.
  async function needsWelcome(profile) {
    const key = `amc-welcomed-${profile.id}`;
    try {
      if (localStorage.getItem(key)) return false;
      const { data, error } = await db.from("profiles").select("bio, focus_areas").eq("id", profile.id).maybeSingle();
      localStorage.setItem(key, "1");
      return !error && !!data && !data.bio && !data.focus_areas;
    } catch {
      return false;
    }
  }

  // quiet: a redraw nobody asked for, so it gives way to unsaved typing
  async function refresh({ quiet = false } = {}) {
    if (quiet && asked) return;   // a newer picture is already on its way
    const run = ++drawing;
    if (!quiet) asked += 1;
    const current = () => run === drawing && !(quiet && hasUnsaved());
    try {
      const { session, profile, details } = await getSessionAndProfile();
      if (run !== drawing) return;
      if (session) {
        // Just signed in, and already a member: on to the home page.
        // (People still waiting for approval stay here to see their status.)
        // (Except someone who came to switch on blog alerts: they stay to see it done.)
        if (takeSigningInMark() && profile && APPROVED_ROLES.includes(profile.role) && !blogAlertsWanted()
          && !(await needsWelcome(profile))) {
          window.location.replace("index.html");
          return;
        }
        await renderSignedIn(session, profile, details, current);
      } else {
        renderSignedOut();
      }
    } catch (err) {
      console.error(err);
      if (!current()) return;
      show(el("p", "account-status is-error", "> COULD NOT LOAD YOUR ACCOUNT. Please refresh the page."));
    } finally {
      if (!quiet) asked -= 1;
    }
  }

  // Google, or an emailed sign-in link, sends people back with error details
  // (in the address after "?" or after "#") if they cancel or something fails
  const params = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  if (params.get("error") || hashParams.get("error")) {
    const code = params.get("error_code") || hashParams.get("error_code");
    // Emailed links work once. Some mail systems open links to scan them,
    // which uses the link up before the person clicks it.
    renderSignedOut(code === "otp_expired"
      ? "> THAT LINK HAS EXPIRED OR WAS ALREADY USED. Ask for a code below and type it in instead."
      : "> SIGN-IN WAS CANCELLED OR FAILED. Please try again.");
    history.replaceState(null, "", window.location.pathname);
    return;
  }

  show(loadingBlock("> CHECKING SESSION..."));
  refresh();

  // Re-render when sign-in completes or the session ends in another tab
  // (SIGNED_IN also repeats when someone comes back to this tab.)
  db.auth.onAuthStateChange((event, session) => {
    if (event !== "SIGNED_IN" && event !== "SIGNED_OUT") return;
    setTimeout(() => {
      const samePerson = event === "SIGNED_IN" && !!shownUserId && !!session && session.user.id === shownUserId;
      if (samePerson && hasUnsaved()) return;
      refresh({ quiet: samePerson });
    }, 0);
  });
}

/* ========= MODERATION PAGE ========= */

function initModerationPage() {
  const app = document.getElementById("moderate-app");
  if (!app) return;

  const show = (...nodes) => app.replaceChildren(...nodes);
  let me = null;
  let detailsById = new Map();
  let canHide = false; // true once the database has migration 019

  function gate(text, linkText, href) {
    const p = el("p", "account-status is-error", text);
    const nodes = [p];
    if (linkText) {
      const link = el("a", null, linkText);
      link.href = href;
      const wrap = el("p");
      wrap.append(link);
      nodes.push(wrap);
    }
    show(...nodes);
  }

  async function act(statusNode, label, rpcName, args) {
    statusNode.textContent = `> ${label}...`;
    statusNode.classList.remove("is-error");
    const { error } = await db.rpc(rpcName, args);
    if (error) {
      statusNode.textContent = `> FAILED: ${error.message}`;
      statusNode.classList.add("is-error");
      return;
    }
    await load(`> DONE: ${label.toLowerCase()}`);
  }

  function personRow(person, status) {
    const row = el("li", "mod-row");
    const who = el("div", "account-who");
    who.append(
      el("span", "account-name", person.full_name || "(no name)"),
      el("span", "account-email", person.email),
      el("span", "note", `// signed up ${formatDate(person.created_at)}`)
    );
    const info = detailsById.get(person.id);
    if (info) {
      const facts = [info.training_role, info.program].filter(Boolean).join(" · ");
      who.append(el("span", "mod-detail", facts));
      if (info.interests && info.interests.length) {
        who.append(el("span", "mod-detail", `Interests: ${info.interests.join(", ")}`));
      }
      if (info.message) who.append(el("span", "mod-detail mod-message", `"${info.message}"`));
    } else if (person.role === "pending") {
      who.append(el("span", "note", "// hasn't filled in their details yet"));
    }
    if (person.hidden_by_moderator) who.append(el("span", "mod-hidden-tag", "Hidden from the member list"));
    const actions = el("div", "mod-actions");
    row.append(avatar(person), who, roleTag(person.role), actions);

    if (person.role === "pending" || person.role === "rejected") {
      actions.append(
        button("APPROVE", "mod-approve", () =>
          act(status, `Approving ${person.email}`, "approve_member", { target: person.id }))
      );
    }
    if (person.role === "pending") {
      actions.append(
        button("DECLINE", "mod-decline", () => {
          if (window.confirm(`Decline the request from ${person.email}?`)) {
            act(status, `Declining ${person.email}`, "reject_member", { target: person.id });
          }
        })
      );
    }

    // Admins can set any role, except their own
    if (me.role === "admin" && person.id !== me.id) {
      const select = el("select", "join-input mod-role-select");
      select.setAttribute("aria-label", `Role for ${person.email}`);
      for (const role of Object.keys(ROLE_LABELS)) {
        const option = el("option", null, ROLE_LABELS[role]);
        option.value = role;
        option.selected = role === person.role;
        select.append(option);
      }
      actions.append(
        select,
        button("SET ROLE", null, () => {
          if (select.value === person.role) return;
          if (window.confirm(`Change ${person.email} to ${ROLE_LABELS[select.value]}?`)) {
            act(status, `Setting ${person.email} to ${ROLE_LABELS[select.value]}`,
              "set_member_role", { target: person.id, new_role: select.value });
          }
        })
      );
    }

    // The next two need migration 019; before it has run they are left out.
    if (canHide && APPROVED_ROLES.includes(person.role)) {
      const hidden = person.hidden_by_moderator;
      actions.append(
        button(hidden ? "SHOW ON LIST" : "HIDE FROM LIST", null, () =>
          act(status, `${hidden ? "Showing" : "Hiding"} ${person.email} ${hidden ? "on" : "from"} the member list`,
            "set_member_hidden", { target: person.id, hidden: !hidden }))
      );
    }
    // Deleting is for duplicate sign-ups. The database refuses if the account
    // has posted anything, and for moderators and admins.
    if (canHide && me.role === "admin" && person.id !== me.id && !["moderator", "admin"].includes(person.role)) {
      actions.append(
        button("DELETE", "mod-delete", () => {
          if (window.confirm(`Permanently delete the sign-up for ${person.email}?\n\n` +
            "Use this for a duplicate account. The person will have to sign up again to come back. This cannot be undone.")) {
            act(status, `Deleting the sign-up for ${person.email}`, "delete_account", { target: person.id });
          }
        })
      );
    }
    return row;
  }

  // Long lists (members, declined) are folds: closed until asked for, and
  // they stay as they were left while the page redraws after a change.
  const openFolds = new Set();

  // Reports from members (migration 022), patient information first
  const REASON_LABELS = Object.fromEntries(REPORT_REASONS);
  function reportLink(report) {
    const target = {
      chat: "chat.html",
      comment: report.project_id && `hub.html?project=${encodeURIComponent(report.project_id)}`,
      project: `hub.html?project=${encodeURIComponent(report.target_id)}`,
      request: "requests.html",
      profile: `profile.html?id=${encodeURIComponent(report.target_id)}`,
    }[report.kind];
    if (!target) return null;
    const link = el("a", "account-mod-link", "> Open where it was posted");
    link.href = target;
    return link;
  }

  function reportRow(report, status) {
    const row = el("li", "mod-row report-row");
    if (report.reason === "patient_information") row.classList.add("report-row--phi");
    const who = el("div", "account-who");
    who.append(
      el("span", "account-name", `${REPORT_KIND_LABELS[report.kind] || report.kind} · ${REASON_LABELS[report.reason] || report.reason}`),
      el("span", "note", `// Reported by ${report.reporter_name || "a member"} on ${formatDate(report.created_at)}`
        + (report.reports_on_item > 1 ? ` · ${report.reports_on_item} reports on this item` : "")),
      el("span", "note", `// Written by ${report.author_name || "a member"}`)
    );
    if (report.snapshot) who.append(el("blockquote", "report-snapshot", report.snapshot));
    if (report.details) who.append(el("span", "report-details", `Reporter's note: ${report.details}`));
    const link = reportLink(report);
    if (link) who.append(link);

    const actions = el("div", "mod-actions");
    const removeLabel = report.kind === "profile" ? "CLEAR PROFILE" : "REMOVE IT";
    actions.append(
      button(removeLabel, "mod-decline", async () => {
        const what = report.kind === "profile"
          ? "Clear this person's profile text and leave them off the member list?"
          : "Remove this content for everyone? This can't be undone.";
        if (!window.confirm(what)) return;
        status.textContent = "> REMOVING...";
        const { data: filePath, error } = await db.rpc("resolve_report", { p_report: report.id, p_action: "remove" });
        if (error) {
          status.textContent = `> FAILED: ${error.message}`;
          status.classList.add("is-error");
          return;
        }
        if (filePath) await db.storage.from("project-files").remove([filePath]);
        await load("> DONE: removed");
      }),
      button("DISMISS", "mod-approve", () =>
        act(status, "DISMISSING THE REPORT", "resolve_report", { p_report: report.id, p_action: "dismiss" }))
    );
    row.append(who, actions);
    return row;
  }

  function reportsSection(reports, status) {
    const wrap = el("section", "mod-section mod-reports");
    wrap.append(el("h3", "subsection-title", `// Reports (${reports.length})`));
    if (!reports.length) {
      wrap.append(el("p", "note", "// Nothing reported. Members can report any post, message or profile."));
      return wrap;
    }
    if (reports.some((r) => r.reason === "patient_information")) {
      wrap.append(el("p", "account-status is-error",
        "> Patient information has been reported. Remove it first, today (see the guide below)."));
    }
    const list = el("ul", "mod-list");
    reports.forEach((report) => list.append(reportRow(report, status)));
    wrap.append(list);
    return wrap;
  }

  // The written guide: who to approve, and what to do about patient
  // information. The full version is docs/moderation.md.
  function guideFold() {
    const fold = el("details", "resource-group mod-section mod-fold mod-guide");
    fold.open = openFolds.has("guide");
    fold.addEventListener("toggle", () => (fold.open ? openFolds.add("guide") : openFolds.delete("guide")));
    const body = el("div", "resource-body");
    const list = (items) => {
      const ul = el("ul", "mod-guide-list");
      items.forEach((text) => ul.append(el("li", null, text)));
      return ul;
    };
    body.append(
      el("h4", "subsection-title", "// Approving a request"),
      list([
        "Approve people who work or train in health care or a related field (students, residents, fellows, faculty, clinicians, researchers, staff), and anyone a current member vouches for.",
        "Check the request: a real name, a role and a program or institution. A work or school email address is the strongest sign.",
        "Decline empty or one-word requests, sales or recruiting accounts, and anyone who has broken the community rules before. Ask by email when unsure; don't approve to clear the queue.",
        "Two moderators should agree before anyone is made a moderator.",
      ]),
      el("h4", "subsection-title", "// If patient information is posted"),
      list([
        "Remove it at once: REMOVE IT on the report, or the delete button where it was posted. Aim for within 24 hours of seeing it, and sooner for names, dates of birth, record numbers or photos.",
        "Don't copy, forward or screenshot it. The report keeps a copy only until the report is closed.",
        "Tell the person who posted it, privately and without blame, what was removed and why.",
        "Tell the owner the same day, with the date, where it was posted and how long it was up. Keep that note; don't keep the information itself.",
        "If it came from a hospital's records, the person who posted it may need to report it to their own institution's privacy office. Point them there.",
      ])
    );
    fold.append(el("summary", "resource-summary", "// Moderator guide: approvals and patient information"), body);
    return fold;
  }

  function section(title, people, status, emptyText, folded) {
    const list = el("ul", "mod-list");
    people.forEach((person) => list.append(personRow(person, status)));
    const content = people.length ? list : el("p", "note", emptyText);

    if (folded) {
      const fold = el("details", "resource-group mod-section mod-fold");
      fold.open = openFolds.has(title);
      fold.addEventListener("toggle", () => {
        if (fold.open) openFolds.add(title);
        else openFolds.delete(title);
      });
      const body = el("div", "resource-body");
      body.append(content);
      fold.append(el("summary", "resource-summary", `// ${title} (${people.length})`), body);
      return fold;
    }
    const wrap = el("section", "mod-section");
    wrap.append(el("h3", "subsection-title", `// ${title} (${people.length})`), content);
    return wrap;
  }

  async function load(message) {
    // hidden_by_moderator arrives with migration 019; before that, ask
    // without it and leave the hide and delete buttons out
    let { data: people, error } = await db
      .from("profiles")
      .select("id, full_name, avatar_url, role, created_at, hidden_by_moderator")
      .order("created_at", { ascending: false });
    canHide = !error;
    if (error) {
      ({ data: people, error } = await db
        .from("profiles")
        .select("id, full_name, avatar_url, role, created_at")
        .order("created_at", { ascending: false }));
    }

    if (error) {
      console.error(error);
      gate("> COULD NOT LOAD MEMBERS. Please refresh the page.");
      return;
    }

    // Email addresses are available to moderators only, through a database
    // function that checks the caller's role. Without it, names still show.
    const emails = await db.rpc("member_emails");
    const emailById = new Map((emails.data || []).map((row) => [row.id, row.email]));
    people.forEach((person) => { person.email = emailById.get(person.id) || "(email hidden)"; });

    // "About you" details, readable by moderators. If this fails, the lists
    // still show, just without the details.
    const details = await db
      .from("join_details")
      .select("user_id, training_role, program, interests, message");
    detailsById = new Map((details.data || []).map((row) => [row.user_id, row]));

    const status = el("p", "account-status mod-status", message || "");
    status.setAttribute("role", "status");
    const by = (roles) => people.filter((p) => roles.includes(p.role));

    // Reports arrive with migration 022; before that, the queue is left out
    const reports = await db.rpc("moderation_reports");

    show(
      el("p", "note", `// Signed in as ${me.email} (${ROLE_LABELS[me.role]})`),
      status,
      ...(reports.error ? [] : [reportsSection(reports.data || [], status)]),
      guideFold(),
      section("Pending requests", by(["pending"]), status, "No requests waiting."),
      section("Members", by(APPROVED_ROLES), status, "No approved members yet.", true),
      section("Declined", by(["rejected"]), status, "None.", true)
    );
  }

  (async () => {
    show(loadingBlock("> CHECKING ACCESS..."));
    try {
      const { session, profile } = await getSessionAndProfile();
      if (!session) return gate("> SIGN IN REQUIRED", "> Go to sign in", "account.html");
      if (!profile || !["moderator", "admin"].includes(profile.role)) {
        return gate("> ACCESS DENIED. This page is for moderators.", "< Back to your account", "account.html");
      }
      me = profile;
      await load();
    } catch (err) {
      console.error(err);
      gate("> COULD NOT CHECK ACCESS. Please refresh the page.");
    }
  })();
}

/* ========= MODERATION PAGE: send the weekly digest (admins) ========= */

// The Friday workflow writes the digest and it is reviewed as a pull request.
// Once that is merged, an admin sends it from here. This page reads the
// published files, adds the parts only a signed-in member can know (a note
// from the sender, the meeting, the most-wanted tool request, new members),
// shows a preview, and hands the result to send_digest() (migrations 013 and
// 017), which emails approved members who haven't opted out. One send per week.

// Markers written by scripts/blog_agent/newsletter.py. Keep them identical.
const DIGEST_MARKS = {
  note: "<!--AMC:NOTE-->",
  collective: "<!--AMC:COLLECTIVE-->",
  ask: /<!--AMC:ASK-->[\s\S]*?<!--\/AMC:ASK-->/,
  textNote: "[[AMC:NOTE]]",
  textCollective: "[[AMC:COLLECTIVE]]",
  textAsk: /\[\[AMC:ASK\]\][\s\S]*?\[\[\/AMC:ASK\]\]/,
};
// Inline styles matching the digest's own (email clients ignore stylesheets)
const DIGEST_P = "margin:0 0 14px;font-family:Georgia,'Times New Roman',Times,serif;font-size:17px;line-height:1.7;color:#333b36;";
const DIGEST_LINK = "color:#0b5d45;text-decoration:underline;";

function initDigestSender() {
  const app = document.getElementById("moderate-digest");
  if (!app) return;

  const escapeHtml = (text) => String(text).replace(/[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const site = (page) => `${SITE_ORIGIN}/${page}`;
  const eastern = (iso, options) => new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", ...options });
  const plainDate = (date, options) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", ...options });

  // The most recent Friday (the day the digest is dated), as YYYY-MM-DD
  const lastFriday = () => {
    const day = new Date();
    day.setDate(day.getDate() - ((day.getDay() + 2) % 7));
    return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
  };

  // Members-only news, gathered with the admin's own access. Every part is
  // optional: whatever can't be read is simply left out.
  async function memberNews() {
    const lines = []; // { text, linkText, href }
    let ask = null;

    try {
      const { data: poll } = await db.rpc("meeting_poll");
      const next = poll && poll.meetings && poll.meetings[0];
      if (next) {
        lines.push({
          text: `Next meeting: ${eastern(next.starts_at, { weekday: "long", month: "long", day: "numeric" })} at `
            + `${eastern(next.starts_at, { hour: "numeric", minute: "2-digit" })} Eastern${next.place ? `, ${next.place}` : ""}.`,
          linkText: "Add it to your calendar", href: site("schedule.html"),
        });
      } else if (poll && poll.open) {
        const month = plainDate(poll.month, { month: "long" });
        lines.push({
          text: `Voting is open for the ${month} meeting time, until ${plainDate(poll.closes_on, { weekday: "long", month: "long", day: "numeric" })}.`,
          linkText: "Vote", href: site("schedule.html"),
        });
        ask = { text: `Tick the times you could make for the ${month} meeting. It takes a minute.`, linkText: "Vote now", href: site("schedule.html") };
      }
    } catch (err) {
      console.error(err);
    }

    try {
      const [requests, votes] = await Promise.all([
        db.from("tool_requests").select("id, title, status").eq("status", "open"),
        db.from("tool_request_votes").select("request_id"),
      ]);
      if (!requests.error && !votes.error && requests.data.length) {
        const counts = new Map();
        votes.data.forEach((v) => counts.set(v.request_id, (counts.get(v.request_id) || 0) + 1));
        const top = requests.data.slice().sort((x, y) => (counts.get(y.id) || 0) - (counts.get(x.id) || 0))[0];
        const n = counts.get(top.id) || 0;
        lines.push({
          text: `Most-wanted fix: "${top.title}"${n ? ` (${n} vote${n === 1 ? "" : "s"})` : ""}. Nobody has claimed it yet.`,
          linkText: "Vote or build it", href: site("requests.html"),
        });
        if (!ask) ask = { text: "Upvote the problem you'd most like fixed, or claim one and build it.", linkText: "Open the problem board", href: site("requests.html") };
      }
    } catch (err) {
      console.error(err);
    }

    try {
      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const { count: joined, error } = await db.from("profiles").select("id", { count: "exact", head: true })
        .in("role", APPROVED_ROLES).gte("approved_at", weekAgo);
      if (!error && joined > 0) {
        lines.push({ text: `${joined} new member${joined === 1 ? "" : "s"} joined this week. Welcome.`, linkText: "Say hello in chat", href: site("chat.html") });
      }
    } catch (err) {
      console.error(err);
    }
    return { lines, ask };
  }

  (async () => {
    const { profile } = await getSessionAndProfile();
    if (!profile || profile.role !== "admin") return;

    // queued (migration 024): how many copies were due; recipients is how
    // many have gone so far, a day's allowance at a time
    const sends = (columns) => db.from("digest_sends").select(columns)
      .order("issue_date", { ascending: false }).limit(5);
    let { data: sent, error: sentError } = await sends("issue_date, sent_at, recipients, queued");
    if (sentError) ({ data: sent, error: sentError } = await sends("issue_date, sent_at, recipients"));
    if (sentError) return; // before migration 013: no panel
    const sendLine = (entry, when) => {
      const due = entry.queued || 0;
      const count = due > entry.recipients ? `${entry.recipients} of ${due} members so far` : `${entry.recipients} members`;
      return `${entry.issue_date} · ${count} · ${when}`;
    };

    const firstName = (profile.full_name || "").trim().split(/\s+/)[0] || "";
    const section = el("section", "mod-section digest-panel");
    section.append(el("h3", "subsection-title", "// Weekly digest"),
      el("p", "note", "// Each Friday's digest is published to the site automatically; nobody is emailed until you send it here. Load it, add a note in your own words, preview and edit, send yourself a test, then send it to members. Each week can be sent once."));

    const status = el("p", "account-status hub-status");
    status.setAttribute("role", "status");
    const say = (text, isError) => {
      status.textContent = text;
      status.classList.toggle("is-error", !!isError);
    };

    const field = (labelText, control) => {
      const label = el("label", "join-label", labelText);
      label.htmlFor = control.id;
      const row = el("div", "join-row join-row--stacked");
      row.append(label, control);
      return row;
    };

    const date = el("input", "join-input");
    date.id = "digest-date";
    date.type = "date";
    date.value = lastFriday();
    const dateLabel = el("label", "join-label", "Week ending");
    dateLabel.htmlFor = date.id;

    const subject = el("input", "join-input");
    subject.id = "digest-subject";
    subject.type = "text";
    subject.maxLength = 200;
    const replyTo = el("input", "join-input");
    replyTo.id = "digest-reply";
    replyTo.type = "email";
    replyTo.maxLength = 254;
    replyTo.value = profile.email || "";
    replyTo.placeholder = "where replies should go";
    const note = el("textarea", "join-input");
    note.id = "digest-note";
    note.rows = 4;
    note.maxLength = 1200;
    note.placeholder = "Two or three sentences in your own voice: what you noticed, built, or want people to try. Optional, but it's what people read first.";

    // Which item the issue leads with. The Friday job builds the issue once
    // per item (newsletter/<date>.leads.json); choosing one swaps in that build.
    const lead = el("select", "join-input");
    lead.id = "digest-lead";
    let leads = null; // { default, options: [{ url, label, html, plain }] }

    const preview = el("iframe", "digest-preview");
    preview.title = "Digest preview";
    // Scripts never run in here; "allow-same-origin" only lets this page turn
    // the email's text editable and read the result back.
    preview.setAttribute("sandbox", "allow-same-origin");
    preview.hidden = true;
    const previewHint = el("p", "note", "// Click any text in the preview to change it. What you see here is exactly what gets sent.");
    previewHint.hidden = true;

    const compose = el("div", "digest-compose");
    compose.hidden = true;

    let loaded = null; // { issue, html, plain, news }
    // The preview is the working copy once it has been opened:
    let previewOpen = false;  // showing the current issue
    let previewEdited = false; // someone typed in it
    let noteChanged = false;   // the note box changed after the preview was built

    function showPreview() {
      preview.addEventListener("load", () => {
        const doc = preview.contentDocument;
        if (!doc || !doc.body) return;
        doc.body.contentEditable = "true";
        doc.addEventListener("input", () => { previewEdited = true; });
      }, { once: true });
      preview.srcdoc = assemble().html;
      preview.hidden = false;
      previewHint.hidden = false;
      previewOpen = true;
      previewEdited = false;
      noteChanged = false;
    }

    // The edited preview as an email: the page itself, and a plain-text
    // version read off it (links written out, since plain text has none).
    function fromPreview() {
      const doc = preview.contentDocument;
      doc.body.removeAttribute("contenteditable");
      const html = `<!DOCTYPE html>\n${doc.documentElement.outerHTML}\n`;
      const copy = doc.body.cloneNode(true);
      copy.querySelectorAll("a[href]").forEach((link) => {
        const href = link.getAttribute("href");
        if (href && !link.textContent.includes(href.replace(/^https?:\/\//, ""))) link.append(` (${href})`);
      });
      copy.querySelectorAll('[style*="display:none"]').forEach((hidden) => hidden.remove());
      // Off-screen but laid out, so line breaks between blocks survive
      copy.style.cssText = "position:absolute;left:-9999px;top:0;width:600px;";
      doc.documentElement.append(copy);
      const plain = `${copy.innerText.replace(/\n{3,}/g, "\n\n").trim()}\n`;
      copy.remove();
      doc.body.contentEditable = "true";
      return { html, plain };
    }

    // The digest with the note, the members-only news and the ask filled in
    function assemble() {
      const paragraphs = note.value.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
      const noteHtml = paragraphs.length
        ? `<div style="margin:0 0 34px;padding:2px 0 2px 20px;border-left:3px solid #0b5d45;font-style:italic;">`
          + paragraphs.map((p) => `<p style="${DIGEST_P}">${escapeHtml(p).replace(/\n/g, "<br>")}</p>`).join("")
          + (firstName ? `<p style="${DIGEST_P}margin-bottom:0;color:#7b766a;">&mdash; ${escapeHtml(firstName)}</p>` : "")
          + "</div>"
        : "";
      const noteText = paragraphs.length ? `${paragraphs.join("\n\n")}${firstName ? `\n${firstName}` : ""}\n` : "";

      const { lines, ask } = loaded.news;
      const newsHtml = lines.map((line) =>
        `<p style="${DIGEST_P}">${escapeHtml(line.text)} <a href="${escapeHtml(line.href)}" style="${DIGEST_LINK}">${escapeHtml(line.linkText)}</a></p>`).join("\n");
      const newsText = lines.map((line) => `${line.text} ${line.href}`).join("\n");

      let html = loaded.html.replace(DIGEST_MARKS.note, () => noteHtml).replace(DIGEST_MARKS.collective, () => newsHtml);
      let plain = loaded.plain.replace(DIGEST_MARKS.textNote, () => noteText).replace(DIGEST_MARKS.textCollective, () => newsText);
      if (ask) {
        html = html.replace(DIGEST_MARKS.ask, () =>
          `<p style="${DIGEST_P}">${escapeHtml(ask.text)} <a href="${escapeHtml(ask.href)}" style="${DIGEST_LINK}">${escapeHtml(ask.linkText)}</a></p>`);
        plain = plain.replace(DIGEST_MARKS.textAsk, () => `${ask.text} ${ask.href}`);
      }
      // Whatever markers are left (the default ask) are just removed
      plain = plain.replace(/\[\[\/?AMC:[A-Z]+\]\]/g, "");
      return { html, plain };
    }

    async function loadIssue() {
      const issue = date.value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(issue)) return say("> PICK A DATE FIRST.", true);
      say("> LOADING THE DIGEST...");
      compose.hidden = true;
      preview.hidden = true;
      previewHint.hidden = true;
      previewOpen = false;
      previewEdited = false;
      let html, plain;
      try {
        const [page, text] = await Promise.all([fetch(`newsletter/${issue}.html`), fetch(`newsletter/${issue}.txt`)]);
        if (!page.ok || !text.ok) throw new Error("missing");
        [html, plain] = await Promise.all([page.text(), text.text()]);
      } catch {
        return say(`> NO DIGEST FOUND FOR ${issue}. The Friday job may not have run yet.`, true);
      }
      let suggested = `AI Medicine Collective: week ending ${issue}`;
      try {
        const meta = await (await fetch(`newsletter/${issue}.json`)).json();
        if (meta && typeof meta.subject === "string" && meta.subject.trim()) suggested = meta.subject.trim();
      } catch {
        // older issues have no subject file
      }
      subject.value = suggested;
      // The lead-story choices (issues from before this existed have none)
      leads = null;
      lead.replaceChildren();
      try {
        const found = await (await fetch(`newsletter/${issue}.leads.json`, { cache: "no-cache" })).json();
        if (found && Array.isArray(found.options) && found.options.length > 1) leads = found;
      } catch {
        // no choice offered
      }
      if (leads) {
        leads.options.forEach((option, i) => {
          const choice = el("option", null, option.label);
          choice.value = String(i);
          choice.selected = option.url === leads.default;
          lead.append(choice);
        });
      }
      lead.closest(".join-row").hidden = !leads;
      loaded = { issue, html, plain, news: await memberNews() };
      compose.hidden = false;
      say(`> LOADED ${issue}. ${loaded.news.lines.length} members-only line(s) will be added. Preview it before sending.`);
    }

    async function send(testOnly) {
      if (!loaded) return say("> LOAD A DIGEST FIRST.", true);
      const title = subject.value.trim();
      if (title.length < 5) return say("> GIVE IT A SUBJECT LINE FIRST.", true);
      if (!testOnly && !window.confirm(`Email the ${loaded.issue} digest to all members who receive it? This can't be undone.`)) return;

      if (previewEdited && noteChanged) {
        return say("> YOU CHANGED THE NOTE AFTER EDITING THE PREVIEW. Click Preview to rebuild it (your edits in the preview will be replaced), then send.", true);
      }
      say("> SENDING...");
      const { html, plain } = previewOpen && previewEdited ? fromPreview() : assemble();
      const args = { issue: loaded.issue, subject: title, html, plain, test_only: testOnly };
      const reply = replyTo.value.trim();
      let { data, error } = await db.rpc("send_digest", reply ? { ...args, reply_to: reply } : args);
      // Before migration 017 the function has no reply address: send without it
      if (error && reply && (error.code === "PGRST202" || /reply_to|Could not find the function/i.test(error.message || ""))) {
        ({ data, error } = await db.rpc("send_digest", args));
      }
      if (error) {
        console.error(error);
        return say(`> NOT SENT: ${error.message}`, true);
      }
      if (testOnly) return say(`> TEST SENT to ${profile.email}. Check your inbox (and junk).`);
      // After migration 024 a large digest goes out over a few days, so the
      // daily email allowance always leaves room for sign-in codes
      const { data: row } = await db.from("digest_sends").select("issue_date, recipients, queued")
        .eq("issue_date", loaded.issue).maybeSingle();
      if (row && row.queued > row.recipients) {
        say(`> SENT to ${row.recipients} of ${row.queued} members now. The rest go out automatically over the next ` +
          `${Math.ceil((row.queued - row.recipients) / Math.max(row.recipients, 1))} day(s), so sign-in emails keep working.`);
      } else {
        say(`> SENT to ${data} member${data === 1 ? "" : "s"}.`);
      }
      history.append(el("li", null, sendLine(row || { issue_date: loaded.issue, recipients: data }, "just now")));
    }

    const top = el("div", "digest-row");
    top.append(dateLabel, date, button("Load", "hub-tab", loadIssue));

    // Start on the newest published issue (the Friday job can run late, so
    // its date isn't always a Friday)
    fetch("newsletter/latest.json", { cache: "no-cache" })
      .then((response) => (response.ok ? response.json() : null))
      .then((latest) => {
        if (latest && /^\d{4}-\d{2}-\d{2}$/.test(latest.date)) date.value = latest.date;
      })
      .catch(() => {});

    const actions = el("div", "digest-row");
    actions.append(
      button("Preview and edit", "hub-tab", () => {
        if (!loaded) return;
        if (previewEdited && !window.confirm("Rebuild the preview? The changes you typed into it will be replaced.")) return;
        showPreview();
      }),
      button("Send test to me", "hub-tab", () => send(true)),
      button("> Send to members", "hub-tab hub-tab--submit", () => send(false))
    );
    lead.addEventListener("change", () => {
      if (!loaded || !leads) return;
      const option = leads.options[Number(lead.value)];
      if (!option) return;
      if (previewEdited && !window.confirm("Change the lead story? The changes you typed into the preview will be replaced.")) {
        lead.value = String(leads.options.findIndex((o) => o.html === loaded.html));
        return;
      }
      loaded.html = option.html;
      loaded.plain = option.plain;
      if (previewOpen) showPreview();
      say(`> LEAD STORY: ${option.label}`);
    });
    note.addEventListener("input", () => {
      if (!previewOpen) return;
      if (previewEdited) noteChanged = true; // can't merge the two: ask before sending
      else showPreview();                    // nothing typed in the preview yet: just keep it current
    });
    const leadRow = field("Lead story", lead);
    leadRow.hidden = true;
    compose.append(field("Subject line", subject), leadRow, field("A note from you", note), field("Replies go to", replyTo), actions, previewHint, preview);

    const history = el("ul", "dash-list digest-history");
    for (const entry of sent) {
      history.append(el("li", null, sendLine(entry, `sent ${formatDate(entry.sent_at)}`)));
    }

    section.append(top, status, compose);
    if (sent.length) section.append(el("p", "note", "// Already sent:"));
    section.append(history);
    app.replaceChildren(section);
  })().catch((err) => console.error(err));
}

document.addEventListener("DOMContentLoaded", initDigestSender);
document.addEventListener("DOMContentLoaded", initAccountPage);
document.addEventListener("DOMContentLoaded", initModerationPage);

// Bearcat Pinball's public high-score board (migration 020): moderators see
// every entry and can remove one, such as an offensive nickname or an obviously
// fake score. Shows nothing for anyone else, or before 020 has run.
function initPinballModeration() {
  const app = document.getElementById("moderate-pinball");
  if (!app) return;

  async function load(message) {
    const { data, error } = await db.rpc("pinball_scores_for_moderators");
    if (error || !Array.isArray(data)) {
      app.replaceChildren();
      return;
    }
    const fold = el("details", "resource-group mod-section mod-fold");
    fold.open = Boolean(message);
    const body = el("div", "resource-body");
    const status = el("p", "account-status", message || "");
    body.append(
      el("p", "note", "// The public board on the Bearcat Pinball page. Remove a nickname that is offensive or a score that is clearly fake."),
      status
    );
    if (!data.length) {
      body.append(el("p", "note", "No scores yet."));
    } else {
      const list = el("ul", "mod-list");
      data.forEach((row, i) => {
        const item = el("li", "mod-row");
        const who = el("div", "account-who");
        who.append(
          el("span", "account-name", `${i + 1}. ${row.name}`),
          el("span", "note", `// ${Number(row.score).toLocaleString()} points · ${formatDate(row.updated_at)}`)
        );
        const actions = el("div", "mod-actions");
        actions.append(
          button("REMOVE", "mod-decline", async () => {
            if (!window.confirm(`Remove ${row.name} (${Number(row.score).toLocaleString()} points) from the board?`)) return;
            status.textContent = "> Removing...";
            status.classList.remove("is-error");
            const { error: removeError } = await db.rpc("remove_pinball_score", { p_id: row.id });
            if (removeError) {
              status.textContent = `> FAILED: ${removeError.message}`;
              status.classList.add("is-error");
              return;
            }
            await load(`> DONE: removed ${row.name}`);
          })
        );
        item.append(who, actions);
        list.append(item);
      });
      body.append(list);
    }
    fold.append(el("summary", "resource-summary", `// Pinball high scores (${data.length})`), body);
    app.replaceChildren(fold);
  }

  load();
}

document.addEventListener("DOMContentLoaded", initPinballModeration);
