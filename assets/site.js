// The site's one script: the line on the home page that shows a trigger turning into text and the box to try one in,
// the resend and feedback forms, Paddle's checkout, and the thank-you page's license. No analytics, nothing stored.
"use strict";

const api = document.body.dataset.api;
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

// A sale, from site.json: until it ends, its price stands beside the regular one and its code goes to the checkout.
// It ends by the visitor's clock, so the site needs no republish. A code from a mail, or a renewal, takes its place.
const saleOn = (() => {
    const { saleCode, saleEnds } = document.body.dataset;
    const params = new URLSearchParams(location.search);
    return Boolean(saleCode) && Date.now() < Date.parse(saleEnds) && !params.has("code") && !params.has("renew");
})();

function sale() {
    document.querySelectorAll(".sale").forEach((banner) => { banner.hidden = false; });
    document.querySelectorAll("[data-pro-price]").forEach((price) => {
        const regular = document.createElement("s");
        regular.textContent = price.textContent;
        price.replaceChildren(regular, ` ${document.body.dataset.salePrice}`);
    });
}

// The home page's line: what someone types, the trigger shown underlined as Keyseal's keyboard shows it, then the
// text it stands for.
const examples = [
    { before: "Please send the contract to ", trigger: ";addr", text: "14 Rue Daguerre, 75014 Paris", after: ". Thanks!" },
    { before: "Hi Sam, ", trigger: ";late", text: "thanks for your patience. I'm looking into it today and will write by tomorrow morning", after: "." },
    { before: "See you then.\n", trigger: ";sig", text: "Lan Tran\nSupport lead, Northwind", after: "" },
];

function typingLine(root) {
    const typed = root.querySelector(".typed");
    const marked = root.querySelector(".marked");
    const show = (a, m = "") => { typed.textContent = a; marked.textContent = m; };
    // The first example stands finished until the line starts moving, so the page never opens on an empty box.
    show(examples[0].before + examples[0].text + examples[0].after);
    if (reduceMotion) return;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    (async () => {
        await wait(2200);
        for (let i = 1; ; i = (i + 1) % examples.length) {
            const e = examples[i];
            show("");
            await wait(500);
            for (let n = 0; n <= e.before.length; n++) { show(e.before.slice(0, n)); await wait(28); }
            for (let n = 1; n <= e.trigger.length; n++) { show(e.before, e.trigger.slice(0, n)); await wait(110); }
            await wait(700);
            show(e.before + e.text);
            await wait(140);
            for (let n = 1; n <= e.after.length; n++) { show(e.before + e.text + e.after.slice(0, n)); await wait(60); }
            await wait(2600);
        }
    })();
}

// The home page's box: a trigger typed here turns into its text, as Keyseal does it in a real app.
function tryField(root) {
    const field = root.querySelector("textarea");
    const status = root.querySelector(".try-status");
    field.addEventListener("input", () => {
        const caret = field.selectionStart;
        const head = field.value.slice(0, caret);
        const hit = examples.find((e) => head.endsWith(e.trigger));
        if (!hit) return;
        const start = caret - hit.trigger.length;
        field.value = head.slice(0, start) + hit.text + field.value.slice(caret);
        field.selectionStart = field.selectionEnd = start + hit.text.length;
        status.textContent = `You typed ${hit.trigger.length} keys. Keyseal typed ${hit.text.length} characters.`;
    });
}

// The resend and feedback forms: their fields and Cloudflare's check, posted to the license server.
function postForm(form) {
    const status = form.querySelector(".status");
    const button = form.querySelector("button");
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const { "cf-turnstile-response": turnstile = "", ...fields } = Object.fromEntries(new FormData(form));
        button.disabled = true;
        status.className = "status";
        status.textContent = "Sending…";
        try {
            const response = await fetch(`${api}/${form.dataset.endpoint}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...fields, turnstile }),
            });
            const answer = await response.json().catch(() => ({}));
            status.textContent = answer.message ?? answer.error ?? "Something went wrong. Try again in a minute.";
            if (!response.ok) status.className = "status error";
            else form.querySelectorAll("input[type=email], textarea").forEach((field) => { field.value = ""; });
        } catch {
            status.className = "status error";
            status.textContent = "The server couldn't be reached. Check your connection and try again.";
        } finally {
            button.disabled = false;
            window.turnstile?.reset();
        }
    });
}

// The feedback page, opened from Keyseal with ?v=<version>&os=<macOS>: both go with the message, and the page says so.
// Send Report also puts the diagnostics in #diagnostics=<base64url>.
function sentWith(form) {
    const query = new URLSearchParams(location.search);
    const clean = (value) => (/^[0-9A-Za-z.() -]{1,40}$/.test(value ?? "") ? value : "");
    const version = clean(query.get("v"));
    const macOS = clean(query.get("os"));
    form.querySelector("[name=version]").value = version;
    form.querySelector("[name=macOS]").value = macOS;
    const line = form.querySelector(".sent-with");
    const about = [version && `Keyseal ${version}`, macOS && `macOS ${macOS}`].filter(Boolean).join(" on ");
    if (about) {
        line.textContent = `Sent with: ${about}.`;
        line.hidden = false;
    }
    // Send Report puts Keyseal's diagnostics in the fragment, which never reaches the server: shown here to read
    // before sending, then taken out of the address so it isn't kept in the history or a bookmark.
    const fragment = new URLSearchParams(location.hash.slice(1)).get("diagnostics");
    if (fragment) {
        try {
            const bytes = Uint8Array.from(atob(fragment.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
            form.querySelector("[name=diagnostics]").value = new TextDecoder().decode(bytes);
            form.querySelector("details").open = true;
        } catch {
            // Not Keyseal's: the box stays empty.
        }
        history.replaceState(null, "", location.pathname + location.search);
    }
}

// Paddle's checkout, for Pro or for another year of features (?renew=<license id>, which the app links to). A code
// from a mail (?code=, the founder or student price) goes to Paddle, which checks it; never with a renewal.
function checkout(root) {
    const params = new URLSearchParams(location.search);
    const renew = params.get("renew");
    const code = renew ? null : params.get("code") ?? (saleOn ? document.body.dataset.saleCode : null);
    const discountCode = code && /^[A-Za-z0-9]{1,32}$/.test(code) ? code : undefined;
    const button = root.querySelector("button");
    const status = root.querySelector(".status");
    if (discountCode) {
        const note = root.querySelector(".buy-code");
        note.querySelector("strong").textContent = discountCode;
        note.hidden = false;
    }
    if (renew) {
        root.querySelector(".buy-title").textContent = "Renew Keyseal Pro";
        root.querySelector(".buy-what").textContent = root.dataset.renewText;
        button.textContent = root.dataset.renewButton;
        // Only a license this site sold, and not refunded, can be renewed: asked before anyone pays.
        button.disabled = true;
        fetch(`${api}/renewal?license=${encodeURIComponent(renew)}`)
            .then((r) => r.json())
            .then((answer) => {
                if (answer.renewable) button.disabled = !window.Paddle;
                else status.textContent = `License ${renew} can't be renewed here. Write to us with its number and we'll sort it out.`;
            })
            .catch(() => { status.textContent = "The license couldn't be checked. Check your connection and reload the page."; });
    }
    if (!window.Paddle) {
        button.disabled = true;
        status.textContent = "The checkout couldn't load. Check your connection, or turn off a blocker for this page.";
        return;
    }
    if (root.dataset.env === "sandbox") Paddle.Environment.set("sandbox");
    Paddle.Initialize({
        token: root.dataset.token,
        eventCallback: (event) => {
            if (event.name === "checkout.completed" && event.data?.transaction_id) {
                location.href = `../thanks/?txn=${encodeURIComponent(event.data.transaction_id)}`;
            }
        },
    });
    button.addEventListener("click", () => {
        Paddle.Checkout.open({
            items: [{ priceId: renew ? root.dataset.renewalPrice : root.dataset.price, quantity: 1 }],
            customData: renew ? { license_id: renew } : undefined,
            discountCode,
        });
    });
}

// The thank-you page: the redirect can arrive before Paddle tells the license server, so it asks until it's made.
function license(root) {
    const txn = new URLSearchParams(location.search).get("txn") ?? "";
    const status = root.querySelector(".status");
    const ready = root.querySelector(".ready");
    if (!/^txn_[a-z0-9]+$/.test(txn)) {
        status.textContent = "This page needs the link from your checkout. Your license is also in your email.";
        return;
    }
    const started = Date.now();
    const ask = async () => {
        try {
            const response = await fetch(`${api}/license?txn=${encodeURIComponent(txn)}`);
            const answer = await response.json();
            if (answer.status === "expired") {
                status.textContent = "This page shows a license only in the hour after buying. It's in the mail it came with, and Resend my license sends it again.";
                return;
            }
            if (answer.status === "mailed") {
                status.textContent = "The renewed license is on its way by mail, to the address it was bought with.";
                return;
            }
            if (answer.status === "ready") {
                status.textContent = "Your license is ready. It's in your email too.";
                ready.hidden = false;
                ready.querySelector(".open").href = answer.link;
                ready.querySelector("pre").textContent = answer.file;
                ready.querySelector(".copy").addEventListener("click", async (e) => {
                    await navigator.clipboard.writeText(answer.file);
                    e.target.textContent = "Copied";
                });
                const file = URL.createObjectURL(new Blob([answer.file], { type: "text/plain" }));
                ready.querySelector(".download").href = file;
                return;
            }
        } catch {
            // Asked again below.
        }
        if (Date.now() - started > 120_000) {
            status.textContent = "It's taking longer than usual. Your license will reach your email; if it doesn't in an hour, ask for it again on the resend page.";
            return;
        }
        setTimeout(ask, 2000);
    };
    ask();
}

if (saleOn) sale();
document.querySelectorAll(".typing").forEach(typingLine);
document.querySelectorAll(".try").forEach(tryField);
document.querySelectorAll("form.feedback").forEach(sentWith);
document.querySelectorAll("form[data-endpoint]").forEach(postForm);
document.querySelectorAll(".buy").forEach(checkout);
document.querySelectorAll(".license").forEach(license);
