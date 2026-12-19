// The site's one script: the interactive four-mode hero demo, Homebrew copy button, sticky header, download page,
// help search, resend/remind/feedback forms, Paddle's checkout, thank-you page, and cookieless path-only visit ping.
"use strict";

const api = document.body.dataset.api;
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const isMacDesktop =
    /Mac/i.test(navigator.platform || navigator.userAgent) &&
    !/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) &&
    !(navigator.maxTouchPoints > 1);
if (!isMacDesktop) document.documentElement.dataset.platform = "non-mac";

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

// Copy-to-clipboard buttons for Homebrew install commands.
function copyButtons() {
    document.querySelectorAll("[data-copy]").forEach((button) => {
        const original = button.textContent;
        let timer = 0;
        button.addEventListener("click", async () => {
            clearTimeout(timer);
            try {
                await navigator.clipboard.writeText(button.dataset.copy);
                button.textContent = "Copied";
                timer = setTimeout(() => { button.textContent = original; }, 1800);
            } catch {
                button.textContent = "Select to copy";
                timer = setTimeout(() => { button.textContent = original; }, 2200);
            }
        });
    });
}

// Interactive 4-mode hero demo: Snippets (with live suggestions & fuzzy typo rescue), Context Bus, AI Egress Guard, and Caret Shell.
const snippetExamples = [
    { before: "Please send the contract to ", trigger: ";addr", title: "Office address", text: "14 Rue Daguerre, 75014 Paris", after: ". Thanks!", ground: "tangerine" },
    { before: "", trigger: ";mtg", title: "Meeting follow-up", text: "Hi Sam,\n\nThanks for your time today. Here's what we agreed:\n", after: "", ground: "cobalt" },
    { before: "See you then.\n", trigger: ";sig", title: "Email signature", text: "Lan Tran\nSupport lead, Northwind", after: "", ground: "tangerine" },
];

const demoCatalog = [
    ...snippetExamples,
    { before: "", trigger: ";email", title: "Work email", text: "lan.tran@northwind.example", after: "", ground: "cobalt" },
    { before: "", trigger: ";deja", title: "Café déjà vu", text: "Let's meet at Café déjà vu at 3pm.", after: "", ground: "tangerine" },
    { before: "", trigger: ";gpr", title: "GitHub Pull Request", text: "## Summary\n- \n\n## Test plan\n- [ ] ", after: "", ground: "jade" },
    { before: "", trigger: ";wifi", title: "Guest Wi-Fi", text: "Northwind-Guest · pw: cedar-42", after: "", ground: "cobalt" },
];

function foldDiacritics(s) {
    return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function damerauDistance(a, b) {
    const m = a.length, n = b.length;
    if (Math.abs(m - n) > 2) return 3;
    const d = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) d[i][0] = i;
    for (let j = 0; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
            }
        }
    }
    return d[m][n];
}

function subseqIndices(needle, hay) {
    const out = [];
    let ni = 0;
    for (let hi = 0; hi < hay.length && ni < needle.length; hi++) {
        if (hay[hi] === needle[ni]) {
            out.push(hi);
            ni++;
        }
    }
    return ni === needle.length ? out : null;
}

function matchCatalog(token) {
    if (!token.startsWith(";")) return { mode: "none", items: [] };
    const raw = token.slice(1);
    const q = foldDiacritics(raw);
    if (q.length < 2) return { mode: "none", items: [] };
    const direct = [];
    for (const item of demoCatalog) {
        const trig = foldDiacritics(item.trigger);
        const trigBody = trig.slice(1);
        const title = foldDiacritics(item.title);
        if (trigBody.startsWith(q)) {
            const hits = [0, ...Array.from({ length: q.length }, (_, i) => i + 1)];
            direct.push({ score: 100 - trigBody.length, item, triggerHits: hits, titleHits: [] });
            continue;
        }
        const titlePos = title.indexOf(q);
        if (titlePos >= 0) {
            const hits = Array.from({ length: q.length }, (_, i) => titlePos + i);
            direct.push({ score: 70 - titlePos, item, triggerHits: [0], titleHits: hits });
            continue;
        }
        const trigSub = subseqIndices(q, trigBody);
        if (trigSub) {
            direct.push({ score: 50, item, triggerHits: [0, ...trigSub.map((i) => i + 1)], titleHits: [] });
            continue;
        }
        const titleSub = subseqIndices(q, title);
        if (titleSub) {
            direct.push({ score: 40, item, triggerHits: [0], titleHits: titleSub });
        }
    }
    if (direct.length > 0) {
        direct.sort((a, b) => b.score - a.score);
        return { mode: "live", items: direct.slice(0, 4) };
    }
    if (q.length >= 3) {
        const fuzzy = [];
        for (const item of demoCatalog) {
            const trigBody = foldDiacritics(item.trigger.slice(1));
            const maxD = q.length >= 5 ? 2 : 1;
            const d = damerauDistance(q, trigBody);
            if (d <= maxD) fuzzy.push({ dist: d, item, triggerHits: [0], titleHits: [] });
        }
        if (fuzzy.length > 0) {
            fuzzy.sort((a, b) => a.dist - b.dist);
            return { mode: "typo", items: fuzzy.slice(0, 3) };
        }
    }
    return { mode: "none", items: [] };
}

function renderHighlighted(text, indices) {
    const frag = document.createDocumentFragment();
    const set = new Set(indices);
    let buf = "";
    let marked = false;
    const flush = () => {
        if (!buf) return;
        if (marked) {
            const m = document.createElement("mark");
            m.textContent = buf;
            frag.append(m);
        } else {
            frag.append(document.createTextNode(buf));
        }
        buf = "";
    };
    const chars = Array.from(text);
    for (let i = 0; i < chars.length; i++) {
        const hit = set.has(i);
        if (hit !== marked) {
            flush();
            marked = hit;
        }
        buf += chars[i];
    }
    flush();
    return frag;
}

const contextExample = {
    before: "",
    trigger: ";bug",
    ground: "jade",
    text: "### Repro\n- Branch: feat/egress-guard (a91f4c2)\n- Command: swift test (exit 1)\n- Page: https://github.com/org/app/issues/418",
    after: "",
};

const egressExample = {
    trigger: ";handoff",
    ground: "vault",
    blockedMarker: "[BLOCKED by neverAI: click Insert redacted above]",
    raw: "Release handoff: QA token sk_live_94f2a8c1 · sam.rivera@studio.example",
    redacted: "Release handoff: QA token [REDACTED_SECRET] · [REDACTED_EMAIL]",
};

const pipeSample = "err user=sam@studio.example id=402\nerr token=sk_live_94f2a8c1 id=108\nerr user=sam@studio.example id=402\nwarn host=prod-2 id=215";

function splitPipeStages(expression) {
    const stages = [];
    let current = "";
    let inRegex = false;
    let quote = "";
    for (let i = 0; i < expression.length; i++) {
        const ch = expression[i];
        if (ch === "\\" && i + 1 < expression.length) {
            current += ch + expression[i + 1];
            i++;
            continue;
        }
        if (!inRegex && (ch === '"' || ch === "'")) {
            quote = quote === ch ? "" : (quote || ch);
            current += ch;
        } else if (!quote && ch === "/") {
            inRegex = !inRegex;
            current += ch;
        } else if (!inRegex && !quote && ch === "|") {
            stages.push(current.trim());
            current = "";
        } else {
            current += ch;
        }
    }
    if (current.trim()) stages.push(current.trim());
    return stages.filter(Boolean);
}

function runPipe(text, expression) {
    const stages = splitPipeStages(expression);
    if (stages.length === 0) return { error: "Enter at least one pipe stage, e.g. redact | unique | sort." };
    let current = text;
    for (const rawStage of stages) {
        const lower = rawStage.toLowerCase();
        if (lower === "redact") {
            current = current
                .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[REDACTED_EMAIL]")
                .replace(/\bsk_(?:live|test)_[A-Za-z0-9]+\b/g, "[REDACTED_SECRET]");
        } else if (lower.startsWith("extract ")) {
            const m = /^extract\s+\/(.+)\/$/.exec(rawStage);
            if (!m) return { error: `Use extract /pattern/, e.g. extract /id=(\\d+)/.` };
            try {
                const re = new RegExp(m[1], "g");
                const matches = [];
                let hit;
                while ((hit = re.exec(current)) !== null) {
                    matches.push(hit[1] ?? hit[0]);
                    if (hit[0] === "") re.lastIndex++;
                }
                current = matches.join("\n");
            } catch {
                return { error: `Invalid regex in ${rawStage}.` };
            }
        } else if (lower === "unique" || lower === "uniq") {
            const seen = new Set();
            current = current.split("\n").filter((l) => {
                if (seen.has(l)) return false;
                seen.add(l);
                return true;
            }).join("\n");
        } else if (lower === "sort" || lower === "sort -r" || lower === "sort -n" || lower === "sort -nr" || lower === "sort -rn") {
            const lines = current.split("\n");
            const numeric = lower.includes("n");
            const desc = lower.includes("r");
            lines.sort((a, b) => {
                if (numeric) {
                    const na = Number(a.trim()), nb = Number(b.trim());
                    if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
                }
                return a.localeCompare(b);
            });
            if (desc) lines.reverse();
            current = lines.join("\n");
        } else if (lower === "reverse") {
            current = current.split("\n").reverse().join("\n");
        } else if (lower === "upper") {
            current = current.toUpperCase();
        } else if (lower === "lower") {
            current = current.toLowerCase();
        } else if (lower === "trim") {
            current = current.split("\n").map((l) => l.trim()).join("\n");
        } else if (lower === "slug") {
            current = current.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
        } else if (lower === "cleanurl") {
            current = current.replace(/https?:\/\/[^\s]+/g, (u) => {
                try {
                    const parsed = new URL(u);
                    for (const key of Array.from(parsed.searchParams.keys())) {
                        if (/^(utm_|fbclid|gclid|mc_|ref$)/i.test(key)) parsed.searchParams.delete(key);
                    }
                    return parsed.toString();
                } catch {
                    return u;
                }
            });
        } else if (lower === "count") {
            const freq = new Map();
            for (const line of current.split("\n")) {
                if (!line) continue;
                freq.set(line, (freq.get(line) ?? 0) + 1);
            }
            current = Array.from(freq.entries())
                .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
                .map(([line, n]) => `${n}\t${line}`)
                .join("\n");
        } else if (lower === "lines") {
            current = String(current.split("\n").filter(Boolean).length);
        } else if (lower === "sqlin") {
            const items = current.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean).map((s) => `'${s.replace(/'/g, "''")}'`);
            current = `(${items.join(", ")})`;
        } else if (lower === "mdtable") {
            const rows = current.split("\n").filter(Boolean).map((r) => r.split(/\t|,\s*/));
            if (rows.length > 0) {
                const cols = Math.max(...rows.map((r) => r.length));
                const pad = (r) => "| " + Array.from({ length: cols }, (_, i) => r[i] ?? "").join(" | ") + " |";
                const sep = "| " + Array.from({ length: cols }, () => "---").join(" | ") + " |";
                current = [pad(rows[0]), sep, ...rows.slice(1).map(pad)].join("\n");
            }
        } else if (lower === "jsonfmt" || lower === "jsonmin") {
            try {
                current = JSON.stringify(JSON.parse(current), null, lower === "jsonfmt" ? 2 : 0);
            } catch {
                return { error: `Input isn't valid JSON for ${rawStage}.` };
            }
        } else {
            return { error: `Demo doesn't support “${rawStage}”. Try redact, extract /id=(\\d+)/, unique, sort, count, slug, or sqlIn.` };
        }
    }
    return { output: current };
}

function heroDemo(root) {
    const tablist = root.querySelector('[role="tablist"]');
    const tabs = Array.from(root.querySelectorAll("[data-tab]"));
    const panel = root.querySelector("[data-demo-panel]");
    const word = root.querySelector("[data-word]");
    const wheel = root.querySelector("[data-wheel]");
    const pause = root.querySelector("[data-demo-pause]");
    const state = root.querySelector("[data-demo-state]");
    const typed = root.querySelector(".typed");
    const marked = root.querySelector(".marked");
    const egressBanner = root.querySelector("[data-egress-banner]");
    const egressRedact = root.querySelector("[data-egress-redact]");
    const egressReset = root.querySelector("[data-egress-reset]");
    const pipeBar = root.querySelector("[data-pipe-bar]");
    const pipeInput = root.querySelector("[data-pipe-input]");
    const pipeRun = root.querySelector("[data-pipe-run]");
    const label = root.querySelector("[data-try-label]");
    const field = root.querySelector("textarea");
    const status = root.querySelector(".try-status");
    const suggestPop = root.querySelector("[data-suggest-pop]");
    const suggestTitle = root.querySelector("[data-suggest-title]");
    const suggestHint = root.querySelector("[data-suggest-hint]");
    const suggestList = root.querySelector("[data-suggest-list]");

    let activeTab = "snippets";
    let runID = 0;
    let paused = reduceMotion;
    let playing = 0;
    let suggestions = [];
    let suggestIndex = 0;
    let suggestMoved = false;
    let suggestTokenStart = -1;
    let suggestMode = "none";
    let dismissedAt = null;
    let blurTimer = 0;
    const defaultSnippetsStatus = "This box imitates Keyseal. The real app types straight into your Mac apps.";

    if (field && suggestList) {
        if (!suggestList.id) suggestList.id = "hero-suggest-list";
        field.setAttribute("role", "combobox");
        field.setAttribute("aria-autocomplete", "list");
        field.setAttribute("aria-controls", suggestList.id);
        field.setAttribute("aria-expanded", "false");
    }

    function hideSuggestions() {
        clearTimeout(blurTimer);
        blurTimer = 0;
        const wasTypo = suggestMode === "typo";
        suggestions = [];
        suggestIndex = 0;
        suggestMoved = false;
        suggestTokenStart = -1;
        suggestMode = "none";
        if (suggestPop) suggestPop.hidden = true;
        if (suggestList) suggestList.replaceChildren();
        if (field) {
            field.setAttribute("aria-expanded", "false");
            field.removeAttribute("aria-activedescendant");
        }
        if (wasTypo && activeTab === "snippets") status.textContent = defaultSnippetsStatus;
    }

    function applySnippet(hit, start, caret, reason = "exact") {
        if (field.selectionStart !== field.selectionEnd) return;
        const currentCaret = field.selectionStart;
        const head = field.value.slice(0, currentCaret);
        let replaceStart = start;
        let replaceEnd = caret;
        if (
            replaceStart < 0 ||
            replaceEnd !== currentCaret ||
            replaceStart > replaceEnd ||
            !/^;[^\s]*$/.test(field.value.slice(replaceStart, replaceEnd))
        ) {
            const m = /(?:^|\s)(;[^\s]*)$/.exec(head);
            if (!m) {
                hideSuggestions();
                return;
            }
            replaceStart = currentCaret - m[1].length;
            replaceEnd = currentCaret;
        }
        runID += 1;
        setPaused(true);
        const showcaseIdx = snippetExamples.findIndex((e) => e.trigger === hit.trigger);
        if (showcaseIdx >= 0) turn(showcaseIdx);
        stage(hit.trigger, hit.ground);
        show(hit.before + hit.text + hit.after);
        field.value = field.value.slice(0, replaceStart) + hit.text + field.value.slice(replaceEnd);
        field.selectionStart = field.selectionEnd = replaceStart + hit.text.length;
        suggestMode = "none";
        hideSuggestions();
        dismissedAt = null;
        if (reason === "typo") {
            status.textContent = `Typo rescued with ${hit.trigger} — inserted ${hit.text.length} characters without misfiring.`;
        } else if (reason === "suggest") {
            status.textContent = `Picked ${hit.trigger} from live suggestions — no trailing space added.`;
        } else {
            status.textContent = `You typed ${hit.trigger.length} keys. Keyseal typed ${hit.text.length} characters.`;
        }
    }

    function renderSuggestions() {
        if (!suggestPop || !suggestList) return;
        if (suggestions.length === 0) {
            hideSuggestions();
            return;
        }
        suggestTitle.textContent = suggestMode === "typo" ? "Closest matches" : "Live suggestions";
        suggestHint.textContent = suggestMode === "typo"
            ? "Typo rescue · Tab to insert"
            : "Tab to insert · ↑↓ · Esc";
        suggestPop.dataset.mode = suggestMode;
        const activeId = `${suggestList.id}-opt-${suggestIndex}`;
        suggestList.replaceChildren(...suggestions.map((entry, idx) => {
            const li = document.createElement("li");
            li.id = `${suggestList.id}-opt-${idx}`;
            li.className = "suggest-item";
            li.setAttribute("role", "option");
            li.setAttribute("aria-selected", String(idx === suggestIndex));
            const trigSpan = document.createElement("span");
            trigSpan.className = "suggest-trigger";
            trigSpan.append(renderHighlighted(entry.item.trigger, entry.triggerHits));
            const titleSpan = document.createElement("span");
            titleSpan.className = "suggest-name";
            titleSpan.append(renderHighlighted(entry.item.title, entry.titleHits));
            li.append(trigSpan, titleSpan);
            li.addEventListener("mousedown", (e) => {
                e.preventDefault();
                clearTimeout(blurTimer);
            });
            li.addEventListener("click", () => {
                clearTimeout(blurTimer);
                applySnippet(entry.item, suggestTokenStart, field.selectionStart, suggestMode === "typo" ? "typo" : "suggest");
                field.focus();
            });
            return li;
        }));
        suggestPop.hidden = false;
        field.setAttribute("aria-expanded", "true");
        field.setAttribute("aria-activedescendant", activeId);
    }

    function updateSuggestions() {
        clearTimeout(blurTimer);
        if (activeTab !== "snippets" || !suggestPop || field.selectionStart !== field.selectionEnd) {
            hideSuggestions();
            return;
        }
        const caret = field.selectionStart;
        const head = field.value.slice(0, caret);
        const match = /(?:^|\s)(;[^\s]*)$/.exec(head);
        if (!match) {
            dismissedAt = null;
            hideSuggestions();
            return;
        }
        const token = match[1];
        const tokenStart = caret - token.length;
        if (dismissedAt === tokenStart) {
            hideSuggestions();
            return;
        }
        const prevMode = suggestMode;
        const result = matchCatalog(token);
        if (result.items.length === 0) {
            hideSuggestions();
            return;
        }
        suggestions = result.items;
        suggestMode = result.mode;
        suggestTokenStart = tokenStart;
        suggestIndex = 0;
        suggestMoved = false;
        renderSuggestions();
        if (result.mode === "typo") {
            status.textContent = `No exact match for ${token} — showing closest matches so typos never auto-expand.`;
        } else if (prevMode === "typo") {
            status.textContent = defaultSnippetsStatus;
        }
    }

    // The page's top takes the snippet's color, as the app's window does, and the word is set as large as it fits.
    const stage = (name, ground, letters = name, room = Math.max(3.4, name.length)) => {
        document.body.dataset.ground = ground;
        word.style.setProperty("--n", String(room));
        word.textContent = letters;
    };
    const show = (a, m = "") => {
        typed.textContent = a;
        marked.textContent = m;
    };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));

    async function animateExample(e, token) {
        if (reduceMotion) {
            stage(e.trigger, e.ground);
            show(e.before + e.text + e.after);
            return;
        }
        stage(e.trigger, e.ground);
        show("");
        await wait(240);
        if (token !== runID) return;
        for (let n = 0; n <= e.before.length; n++) {
            if (token !== runID) return;
            show(e.before.slice(0, n));
            await wait(24);
        }
        for (let n = 1; n <= e.trigger.length; n++) {
            if (token !== runID) return;
            show(e.before, e.trigger.slice(0, n));
            stage(e.trigger, e.ground, e.trigger.slice(0, n));
            await wait(95);
        }
        await wait(550);
        if (token !== runID) return;
        show(e.before + e.text);
        await wait(120);
        for (let n = 1; n <= e.after.length; n++) {
            if (token !== runID) return;
            show(e.before + e.text + e.after.slice(0, n));
            await wait(50);
        }
    }

    // The other triggers, to watch by choosing one: the wheel of the app's window.
    function turn(index) {
        playing = index;
        wheel.replaceChildren(...[1, 2].map((step) => {
            const other = (index + step) % snippetExamples.length;
            const item = document.createElement("li");
            const button = document.createElement("button");
            button.type = "button";
            button.textContent = snippetExamples[other].trigger;
            button.addEventListener("click", () => {
                const focused = wheel.contains(document.activeElement);
                runID += 1;
                setPaused(true);
                turn(other);
                if (focused) wheel.querySelector("button").focus();
                animateExample(snippetExamples[other], runID);
            });
            item.append(button);
            return item;
        }));
    }

    // Once round by itself, and once more each time it's asked to play.
    async function loopSnippets(token, from = -1) {
        if (from < 0) {
            const first = snippetExamples[0];
            turn(0);
            stage(first.trigger, first.ground);
            show(first.before + first.text + first.after);
            if (paused) return;
            await wait(2400);
            if (token !== runID || paused) return;
        }
        const first = from < 0 ? 1 : from;
        for (let n = 0; n < snippetExamples.length; n++) {
            const i = (first + n) % snippetExamples.length;
            turn(i);
            await animateExample(snippetExamples[i], token);
            if (token !== runID || paused) return;
            await wait(2800);
            if (token !== runID || paused) return;
        }
        setPaused(true);
    }

    async function playContext(token) {
        await animateExample(contextExample, token);
    }

    async function playEgress(token) {
        egressBanner.hidden = true;
        stage(egressExample.trigger, egressExample.ground);
        if (reduceMotion) {
            show("Summarize this release note: ", egressExample.trigger);
            egressBanner.hidden = false;
            return;
        }
        const prefix = "Summarize this release note: ";
        show("");
        for (let n = 0; n <= prefix.length; n++) {
            if (token !== runID) return;
            show(prefix.slice(0, n));
            await wait(22);
        }
        for (let n = 1; n <= egressExample.trigger.length; n++) {
            if (token !== runID) return;
            show(prefix, egressExample.trigger.slice(0, n));
            stage(egressExample.trigger, egressExample.ground, egressExample.trigger.slice(0, n));
            await wait(85);
        }
        await wait(350);
        if (token !== runID) return;
        egressBanner.hidden = false;
    }

    function activateTab(name, focusTab = false) {
        activeTab = name;
        runID += 1;
        const token = runID;
        tabs.forEach((t) => {
            const selected = t.dataset.tab === name;
            t.setAttribute("aria-selected", String(selected));
            t.tabIndex = selected ? 0 : -1;
            if (selected) {
                panel.setAttribute("aria-labelledby", t.id);
                if (focusTab) t.focus();
            }
        });
        egressBanner.hidden = true;
        pipeBar.hidden = true;
        hideSuggestions();
        dismissedAt = null;
        wheel.replaceChildren();
        // Only the snippets go round by themselves, so only they have something to pause.
        pause.hidden = name !== "snippets" || reduceMotion;

        if (name === "snippets") {
            label.innerHTML = 'Your turn. Type <kbd>;addr</kbd>, partial <kbd>;me</kbd>, or typo <kbd>;emial</kbd>.';
            field.value = "";
            field.placeholder = "Try ;addr, ;me, or ;emial";
            status.textContent = defaultSnippetsStatus;
            loopSnippets(token);
        } else if (name === "context") {
            label.innerHTML = 'Your turn. Type <kbd>;bug</kbd>, with simulated context.';
            field.value = "";
            field.placeholder = "Type ;bug here";
            status.textContent = "Reads active git branch, last command, and browser URL from RAM only.";
            playContext(token);
        } else if (name === "egress") {
            label.innerHTML = 'A simulated AI chat. Type <kbd>;handoff</kbd> or <kbd>;acct</kbd> here.';
            field.value = "";
            field.placeholder = "Ask ChatGPT about ;handoff";
            status.textContent = "Snippets marked sensitive or neverAI are stopped before hitting AI surfaces.";
            playEgress(token);
        } else if (name === "pipe") {
            stage("⌃⌥P", "slab", undefined, 5.4);
            pipeBar.hidden = false;
            show(pipeSample);
            label.innerHTML = 'Change the pipe, perhaps to <code>redact | count</code>, and run it.';
            field.value = pipeSample;
            field.placeholder = "";
            status.textContent = "Pure, deterministic transforms at your cursor, with zero shell execution risk.";
        }
    }

    function setPaused(to) {
        paused = to;
        pause.classList.toggle("paused", to);
        state.textContent = to ? "Play" : "Pause";
    }

    // Nothing moves under someone who's using it.
    root.addEventListener("focusin", (e) => {
        if (e.target.closest(".wheel, .try")) setPaused(true);
    });

    pause.addEventListener("click", () => {
        setPaused(!paused);
        if (!paused) {
            runID += 1;
            loopSnippets(runID, (playing + 1) % snippetExamples.length);
        }
    });

    tabs.forEach((t) => {
        t.addEventListener("click", () => activateTab(t.dataset.tab));
    });

    tablist.addEventListener("keydown", (e) => {
        const idx = tabs.findIndex((t) => t.dataset.tab === activeTab);
        if (idx < 0) return;
        let next = -1;
        if (e.key === "ArrowRight") next = (idx + 1) % tabs.length;
        else if (e.key === "ArrowLeft") next = (idx - 1 + tabs.length) % tabs.length;
        else if (e.key === "Home") next = 0;
        else if (e.key === "End") next = tabs.length - 1;
        if (next >= 0) {
            e.preventDefault();
            activateTab(tabs[next].dataset.tab, true);
        }
    });

    egressRedact.addEventListener("click", () => {
        if (activeTab !== "egress") return;
        runID += 1;
        show("Summarize this release note: " + egressExample.redacted);
        egressBanner.hidden = true;
        if (field.value.includes(egressExample.blockedMarker)) {
            field.value = field.value.replaceAll(egressExample.blockedMarker, egressExample.redacted);
        }
        status.textContent = "Inserted redacted copy: secrets and emails were stripped before leaving Keyseal.";
    });

    egressReset.addEventListener("click", () => {
        if (activeTab === "egress") activateTab("egress");
    });

    const executePipe = () => {
        if (activeTab !== "pipe") return;
        const result = runPipe(field.value || pipeSample, pipeInput.value);
        if (result.error) {
            status.textContent = result.error;
            return;
        }
        show(result.output);
        status.textContent = `Ran pipeline: ${pipeInput.value}`;
    };
    pipeRun.addEventListener("click", executePipe);
    pipeInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            executePipe();
        }
    });

    field.addEventListener("keydown", (e) => {
        if (activeTab !== "snippets" || suggestions.length === 0) return;
        if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.key === "ArrowDown") {
            e.preventDefault();
            suggestIndex = (suggestIndex + 1) % suggestions.length;
            suggestMoved = true;
            renderSuggestions();
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            suggestIndex = (suggestIndex - 1 + suggestions.length) % suggestions.length;
            suggestMoved = true;
            renderSuggestions();
        } else if (e.key === "Tab" && !e.shiftKey) {
            e.preventDefault();
            const chosen = suggestions[suggestIndex];
            if (chosen) applySnippet(chosen.item, suggestTokenStart, field.selectionStart, suggestMode === "typo" ? "typo" : "suggest");
        } else if (e.key === "Enter") {
            if (suggestMoved) {
                e.preventDefault();
                const chosen = suggestions[suggestIndex];
                if (chosen) applySnippet(chosen.item, suggestTokenStart, field.selectionStart, suggestMode === "typo" ? "typo" : "suggest");
            } else {
                suggestMode = "none";
                hideSuggestions();
                status.textContent = "Untouched Return stays chat-safe and passes through as a normal newline.";
            }
        } else if (e.key === "Escape") {
            e.preventDefault();
            dismissedAt = suggestTokenStart;
            suggestMode = "none";
            hideSuggestions();
            status.textContent = "Dismissed suggestions for this word — keep typing uninterrupted.";
        }
    });

    field.addEventListener("focus", () => {
        clearTimeout(blurTimer);
    });

    field.addEventListener("blur", () => {
        clearTimeout(blurTimer);
        blurTimer = setTimeout(() => {
            if (document.activeElement !== field) hideSuggestions();
        }, 180);
    });

    field.addEventListener("click", updateSuggestions);
    field.addEventListener("keyup", (e) => {
        if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) updateSuggestions();
    });

    field.addEventListener("input", () => {
        clearTimeout(blurTimer);
        if (field.selectionStart !== field.selectionEnd) {
            hideSuggestions();
            return;
        }
        const caret = field.selectionStart;
        const head = field.value.slice(0, caret);

        if (activeTab === "snippets") {
            const tokMatch = /(?:^|\s)(;[^\s]*)$/.exec(head);
            if (tokMatch) {
                const token = tokMatch[1];
                const hit = demoCatalog.find((e) => e.trigger === token);
                if (hit) {
                    applySnippet(hit, caret - token.length, caret, "exact");
                    return;
                }
            }
            updateSuggestions();
        } else if (activeTab === "context") {
            if (!head.endsWith(contextExample.trigger)) return;
            const start = caret - contextExample.trigger.length;
            field.value = head.slice(0, start) + contextExample.text + field.value.slice(caret);
            field.selectionStart = field.selectionEnd = start + contextExample.text.length;
            status.textContent = "Injected live git branch, last command, and cleaned browser URL from RAM.";
        } else if (activeTab === "egress") {
            const trigger = [";handoff", ";acct"].find((t) => head.endsWith(t));
            if (!trigger) return;
            runID += 1;
            const start = caret - trigger.length;
            const marker = egressExample.blockedMarker;
            field.value = head.slice(0, start) + marker + field.value.slice(caret);
            field.selectionStart = field.selectionEnd = start + marker.length;
            egressBanner.hidden = false;
            status.textContent = `Blocked ${trigger} on chatgpt.com. Use Insert redacted or cancel.`;
        }
    });

    activateTab("snippets");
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

// The feedback page, opened from Keyseal with ?v=<version>&os=<os>: both go with the message, and the page says so.
// Send Report also puts the diagnostics in #diagnostics=<base64url>.
function sentWith(form) {
    const query = new URLSearchParams(location.search);
    const clean = (value) => (/^[0-9A-Za-z.() -]{1,40}$/.test(value ?? "") ? value : "");
    const version = clean(query.get("v"));
    const rawOS = clean(query.get("os"));
    const isBareMacVersion = /^\d/.test(rawOS);
    form.querySelector("[name=version]").value = version;
    const macField = form.querySelector("[name=macOS]");
    const osField = form.querySelector("[name=os]");
    if (isBareMacVersion) {
        if (macField) macField.value = rawOS;
        if (osField) osField.value = "";
    } else {
        if (macField) macField.value = "";
        if (osField) osField.value = rawOS;
    }
    const platformLabel = rawOS ? (isBareMacVersion ? `macOS ${rawOS}` : rawOS) : "";
    const line = form.querySelector(".sent-with");
    const about = [version && `Keyseal ${version}`, platformLabel].filter(Boolean).join(" on ");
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
        const summaryHeading = root.querySelector(".buy-summary h2");
        const summaryList = root.querySelector(".buy-summary .checks");
        if (summaryHeading) summaryHeading.textContent = "What your renewal includes";
        if (summaryList) {
            summaryList.innerHTML =
                "<li><strong>One-time renewal</strong> — no recurring subscription or auto-renewal.</li>" +
                "<li><strong>Emailed replacement license</strong> — keeps your license number and arrives at your purchase email.</li>" +
                "<li><strong>Another year of new features</strong> — keep everything forever after, plus ongoing macOS compatibility fixes.</li>" +
                "<li><strong>30-day refund</strong> — ask anytime within 30 days, no reason needed.</li>";
        }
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
    if (!discountCode && typeof Paddle.PricePreview === "function") {
        const priceId = renew ? root.dataset.renewalPrice : root.dataset.price;
        Paddle.PricePreview({ items: [{ priceId, quantity: 1 }] })
            .then((preview) => {
                const formatted = preview?.data?.details?.lineItems?.[0]?.formattedTotals?.total;
                if (!formatted) return;
                if (renew) {
                    button.textContent = `Renew for ${formatted}`;
                    const what = root.querySelector(".buy-what");
                    if (what && root.dataset.renewalPriceText) {
                        what.textContent = root.dataset.renewText.replace(root.dataset.renewalPriceText, formatted);
                    }
                } else {
                    root.querySelectorAll("[data-pro-price]").forEach((el) => { el.textContent = formatted; });
                }
            })
            .catch(() => { /* Keep default USD price. */ });
    }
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

// Compact sticky header once scrolled past the hero or page head.
function stickyHeader() {
    const header = document.querySelector("header.top");
    const sentinel = document.querySelector(".hero, .page-head");
    if (!header || !sentinel || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
        ([entry]) => {
            header.classList.toggle("is-stuck", !entry.isIntersecting);
        },
        { threshold: 0 },
    );
    observer.observe(sentinel);
}

// Download page: prioritize the visitor's desktop OS (macOS, Windows, or Linux); prioritize email reminder on phones/tablets.
function downloadPage(root) {
    const dmg = root.dataset.dmg;
    const status = root.querySelector("[data-download-status]");
    const direct = root.querySelector("[data-download-direct]");
    const ua = navigator.userAgent || "";
    const isWindowsDesktop = /Windows NT/i.test(ua);
    const isLinuxDesktop = /Linux/i.test(ua) && !/Android/i.test(ua);
    if (isWindowsDesktop) {
        const win = root.querySelector(".download-windows");
        if (win) root.prepend(win);
        return;
    }
    if (isLinuxDesktop) {
        const lin = root.querySelector(".download-linux");
        if (lin) root.prepend(lin);
        return;
    }
    if (!isMacDesktop) {
        const mobile = root.querySelector(".download-mobile");
        if (mobile) root.prepend(mobile);
        if (status) status.textContent = "You're on a mobile device — use the form above to email yourself the link, or pick a desktop installer below.";
        return;
    }
    if (!dmg || dmg === "#" || location.hash === "#email-link") return;
    if (status) status.textContent = "Your download should start automatically. Didn't start? Click the button below.";
    const link = document.createElement("a");
    link.href = dmg;
    link.rel = "noopener";
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
    if (direct) direct.textContent = "Download again";
}

// Client-side search filter for the Help page (sections + keyboard shortcut table rows).
function helpSearch(box) {
    const input = box.querySelector('input[type="search"]');
    const status = box.querySelector(".help-search-status");
    const doc = box.closest(".doc");
    if (!input || !doc) return;

    const sections = [];
    let current = null;
    for (const child of Array.from(doc.children)) {
        if (child === box) continue;
        if (child.tagName === "H2") {
            current = { heading: child, nodes: [child], rows: [] };
            sections.push(current);
        } else if (current) {
            current.nodes.push(child);
            if (child.tagName === "TABLE") {
                current.rows.push(...Array.from(child.querySelectorAll("tbody tr")));
            }
        }
    }

    const filter = () => {
        const q = input.value.trim().toLowerCase();
        if (!q) {
            sections.forEach((s) => {
                s.nodes.forEach((n) => { n.hidden = false; });
                s.rows.forEach((r) => { r.hidden = false; });
            });
            status.textContent = "";
            return;
        }
        const terms = q.split(/\s+/).filter(Boolean);
        const matches = (text) => terms.every((t) => text.includes(t));
        let shownSections = 0;
        let shownRows = 0;
        for (const s of sections) {
            if (s.rows.length > 0) {
                const headingMatches = matches(s.heading.textContent.toLowerCase());
                let matchedRows = 0;
                for (const row of s.rows) {
                    const ok = headingMatches || matches(row.textContent.toLowerCase());
                    row.hidden = !ok;
                    if (ok) matchedRows += 1;
                }
                const otherText = s.nodes
                    .filter((n) => n.tagName !== "TABLE")
                    .map((n) => n.textContent.toLowerCase())
                    .join(" ");
                const show = matchedRows > 0 || matches(otherText);
                s.nodes.forEach((n) => {
                    if (n.tagName === "TABLE") n.hidden = matchedRows === 0;
                    else n.hidden = !show;
                });
                if (show) shownSections += 1;
                shownRows += matchedRows;
            } else {
                const text = s.nodes.map((n) => n.textContent.toLowerCase()).join(" ");
                const show = matches(text);
                s.nodes.forEach((n) => { n.hidden = !show; });
                if (show) shownSections += 1;
            }
        }
        if (shownSections === 0) {
            status.textContent = `No help topics matched “${input.value.trim()}”. Try another term or write to support.`;
        } else {
            const parts = [`${shownSections} ${shownSections === 1 ? "section" : "sections"}`];
            if (shownRows > 0) parts.push(`${shownRows} ${shownRows === 1 ? "shortcut" : "shortcuts"}`);
            status.textContent = `Showing ${parts.join(" · ")}.`;
        }
    };

    input.addEventListener("input", filter);
    if (input.value) filter();

    const revealAnchor = (id) => {
        if (!id || !input.value.trim()) return;
        const target = document.getElementById(id);
        if (target && target.hidden) {
            input.value = "";
            filter();
            target.scrollIntoView();
        }
    };
    document.querySelectorAll('.from a[href^="#"]').forEach((link) => {
        link.addEventListener("click", () => {
            const id = link.getAttribute("href").slice(1);
            revealAnchor(id);
        });
    });
    window.addEventListener("hashchange", () => revealAnchor(location.hash.slice(1)));
}

// Zero-cookie, zero-PII daily page-view ping (honors Do Not Track; skipped on 404s, prerenders, and non-production origins).
function trackVisit() {
    const site = document.body.dataset.site;
    if (!api || api === "#" || !site || site === "#" || location.origin !== site) return;
    if (document.body.classList.contains("page-404")) return;
    if (navigator.doNotTrack === "1" || window.doNotTrack === "1") return;
    let path = location.pathname.replace(/\/index\.html$/i, "/");
    if (!path.startsWith("/")) path = "/" + path;
    if (path !== "/" && !path.endsWith("/")) path += "/";
    const send = () => {
        // text/plain avoids a CORS OPTIONS preflight while still sending the JSON body and Origin header.
        fetch(`${api}/visit`, {
            method: "POST",
            credentials: "omit",
            headers: { "Content-Type": "text/plain" },
            body: JSON.stringify({ path }),
            keepalive: true,
        }).catch(() => {});
    };
    if (document.prerendering) {
        document.addEventListener("prerenderingchange", send, { once: true });
    } else {
        send();
    }
}

// Standalone live trigger suggestions & typo-rescue playground for the fuzzy recall guide.
function suggestDemo(root) {
    const field = root.querySelector("textarea");
    const status = root.querySelector(".try-status");
    const suggestPop = root.querySelector("[data-suggest-pop]");
    const suggestTitle = root.querySelector("[data-suggest-title]");
    const suggestHint = root.querySelector("[data-suggest-hint]");
    const suggestList = root.querySelector("[data-suggest-list]");
    if (!field || !suggestPop || !suggestList) return;

    const defaultStatus = status ? status.textContent : "";
    let suggestions = [];
    let suggestIndex = 0;
    let suggestMoved = false;
    let suggestTokenStart = -1;
    let suggestMode = "none";
    let dismissedAt = null;
    let blurTimer = 0;

    if (!suggestList.id) suggestList.id = "guide-suggest-list";
    field.setAttribute("role", "combobox");
    field.setAttribute("aria-autocomplete", "list");
    field.setAttribute("aria-controls", suggestList.id);
    field.setAttribute("aria-expanded", "false");

    const setStatus = (msg) => { if (status) status.textContent = msg; };

    function hide() {
        clearTimeout(blurTimer);
        blurTimer = 0;
        const wasTypo = suggestMode === "typo";
        suggestions = [];
        suggestIndex = 0;
        suggestMoved = false;
        suggestTokenStart = -1;
        suggestMode = "none";
        suggestPop.hidden = true;
        suggestList.replaceChildren();
        field.setAttribute("aria-expanded", "false");
        field.removeAttribute("aria-activedescendant");
        if (wasTypo) setStatus(defaultStatus);
    }

    function apply(hit, start, caret, reason) {
        if (field.selectionStart !== field.selectionEnd) return;
        const currentCaret = field.selectionStart;
        const head = field.value.slice(0, currentCaret);
        let replaceStart = start;
        let replaceEnd = caret;
        if (
            replaceStart < 0 ||
            replaceEnd !== currentCaret ||
            replaceStart > replaceEnd ||
            !/^;[^\s]*$/.test(field.value.slice(replaceStart, replaceEnd))
        ) {
            const m = /(?:^|\s)(;[^\s]*)$/.exec(head);
            if (!m) { hide(); return; }
            replaceStart = currentCaret - m[1].length;
            replaceEnd = currentCaret;
        }
        field.value = field.value.slice(0, replaceStart) + hit.text + field.value.slice(replaceEnd);
        field.selectionStart = field.selectionEnd = replaceStart + hit.text.length;
        suggestMode = "none";
        hide();
        dismissedAt = null;
        if (reason === "typo") setStatus(`Typo rescued with ${hit.trigger} — inserted without misfiring.`);
        else if (reason === "suggest") setStatus(`Picked ${hit.trigger} from live suggestions — no trailing space added.`);
        else setStatus(`Expanded ${hit.trigger} (${hit.text.length} characters).`);
    }

    function render() {
        if (suggestions.length === 0) { hide(); return; }
        suggestTitle.textContent = suggestMode === "typo" ? "Closest matches" : "Live suggestions";
        suggestHint.textContent = suggestMode === "typo" ? "Typo rescue · Tab to insert" : "Tab to insert · ↑↓ · Esc";
        suggestPop.dataset.mode = suggestMode;
        const activeId = `${suggestList.id}-opt-${suggestIndex}`;
        suggestList.replaceChildren(...suggestions.map((entry, idx) => {
            const li = document.createElement("li");
            li.id = `${suggestList.id}-opt-${idx}`;
            li.className = "suggest-item";
            li.setAttribute("role", "option");
            li.setAttribute("aria-selected", String(idx === suggestIndex));
            const trigSpan = document.createElement("span");
            trigSpan.className = "suggest-trigger";
            trigSpan.append(renderHighlighted(entry.item.trigger, entry.triggerHits));
            const titleSpan = document.createElement("span");
            titleSpan.className = "suggest-name";
            titleSpan.append(renderHighlighted(entry.item.title, entry.titleHits));
            li.append(trigSpan, titleSpan);
            li.addEventListener("mousedown", (e) => { e.preventDefault(); clearTimeout(blurTimer); });
            li.addEventListener("click", () => {
                clearTimeout(blurTimer);
                apply(entry.item, suggestTokenStart, field.selectionStart, suggestMode === "typo" ? "typo" : "suggest");
                field.focus();
            });
            return li;
        }));
        suggestPop.hidden = false;
        field.setAttribute("aria-expanded", "true");
        field.setAttribute("aria-activedescendant", activeId);
    }

    function update() {
        clearTimeout(blurTimer);
        if (field.selectionStart !== field.selectionEnd) { hide(); return; }
        const caret = field.selectionStart;
        const head = field.value.slice(0, caret);
        const match = /(?:^|\s)(;[^\s]*)$/.exec(head);
        if (!match) { dismissedAt = null; hide(); return; }
        const token = match[1];
        const tokenStart = caret - token.length;
        if (dismissedAt === tokenStart) { hide(); return; }
        const prevMode = suggestMode;
        const result = matchCatalog(token);
        if (result.items.length === 0) { hide(); return; }
        suggestions = result.items;
        suggestMode = result.mode;
        suggestTokenStart = tokenStart;
        suggestIndex = 0;
        suggestMoved = false;
        render();
        if (result.mode === "typo") setStatus(`No exact match for ${token} — showing closest matches so typos never auto-expand.`);
        else if (prevMode === "typo") setStatus(defaultStatus);
    }

    field.addEventListener("keydown", (e) => {
        if (suggestions.length === 0) return;
        if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.key === "ArrowDown") { e.preventDefault(); suggestIndex = (suggestIndex + 1) % suggestions.length; suggestMoved = true; render(); }
        else if (e.key === "ArrowUp") { e.preventDefault(); suggestIndex = (suggestIndex - 1 + suggestions.length) % suggestions.length; suggestMoved = true; render(); }
        else if (e.key === "Tab" && !e.shiftKey) {
            e.preventDefault();
            const chosen = suggestions[suggestIndex];
            if (chosen) apply(chosen.item, suggestTokenStart, field.selectionStart, suggestMode === "typo" ? "typo" : "suggest");
        } else if (e.key === "Enter") {
            if (suggestMoved) {
                e.preventDefault();
                const chosen = suggestions[suggestIndex];
                if (chosen) apply(chosen.item, suggestTokenStart, field.selectionStart, suggestMode === "typo" ? "typo" : "suggest");
            } else {
                suggestMode = "none";
                hide();
                setStatus("Untouched Return stays chat-safe and passes through as a normal newline.");
            }
        } else if (e.key === "Escape") {
            e.preventDefault();
            dismissedAt = suggestTokenStart;
            suggestMode = "none";
            hide();
            setStatus("Dismissed suggestions for this word — keep typing uninterrupted.");
        }
    });
    field.addEventListener("focus", () => clearTimeout(blurTimer));
    field.addEventListener("blur", () => {
        clearTimeout(blurTimer);
        blurTimer = setTimeout(() => { if (document.activeElement !== field) hide(); }, 180);
    });
    field.addEventListener("click", update);
    field.addEventListener("keyup", (e) => {
        if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) update();
    });
    field.addEventListener("input", () => {
        clearTimeout(blurTimer);
        if (field.selectionStart !== field.selectionEnd) { hide(); return; }
        const caret = field.selectionStart;
        const head = field.value.slice(0, caret);
        const tokMatch = /(?:^|\s)(;[^\s]*)$/.exec(head);
        if (tokMatch) {
            const token = tokMatch[1];
            const hit = demoCatalog.find((e) => e.trigger === token);
            if (hit) { apply(hit, caret - token.length, caret, "exact"); return; }
        }
        update();
    });
}

if (saleOn) sale();
copyButtons();
stickyHeader();
document.querySelectorAll("[data-demo]").forEach(heroDemo);
document.querySelectorAll("[data-suggest-demo]").forEach(suggestDemo);
document.querySelectorAll("[data-download-page]").forEach(downloadPage);
document.querySelectorAll("[data-help-search]").forEach(helpSearch);
document.querySelectorAll("form.feedback").forEach(sentWith);
document.querySelectorAll("form[data-endpoint]").forEach(postForm);
document.querySelectorAll(".buy").forEach(checkout);
document.querySelectorAll(".license").forEach(license);
trackVisit();
