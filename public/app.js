const KEYS = ["ア", "イ", "ウ", "エ"];
const keysOf = (q) => q.keys || KEYS;
// Display label for a question; ids stay unique across sets (e.g. "9-問題1").
const labelOf = (q) => q.label || q.id;
const OPTION_SLOTS = 4;
const MIX_SIZE = 20;
const LS = { results: "gino2.results", stars: "gino2.stars", prefs: "gino2.prefs", session: "gino2.session" };

const app = document.getElementById("app");
const sheet = document.getElementById("sheet");

const icon = {
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  cross: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="6" height="6" rx="1.2"/><rect x="14" y="4" width="6" height="6" rx="1.2"/><rect x="4" y="14" width="6" height="6" rx="1.2"/><rect x="14" y="14" width="6" height="6" rx="1.2"/></svg>',
  bulb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z"/></svg>',
  shuffle: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
  redo: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
  flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>',
};

/* ---------- storage ---------- */
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };

let results = load(LS.results, {});   // qid -> "ok" | "no"
let stars = load(LS.stars, {});       // qid -> true
let prefs = { furi: true, thai: true, ...load(LS.prefs, {}) };

/* ---------- data ---------- */
let SETS = [];
const Q = new Map(); // qid -> question (with set ref)

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Allow only <ruby>/<rt>/<br> markup from the question bank; everything else is escaped.
const rich = (s) => esc(s).replace(/&lt;(\/?)(ruby|rt)&gt;/g, "<$1$2>").replace(/&lt;br&gt;/g, "<br>");

/* ---------- session ---------- */
let session = null; // { key, title, sub, qids, idx, answers: {qid: optionIndex}, revealed: {qid: true} }

function startSession(key, title, sub, qids, { resume = true } = {}) {
  const stored = load(LS.session, null);
  if (resume && stored && stored.key === key && stored.qids?.length && stored.qids.every((id) => Q.has(id))) {
    session = { ...stored, title, sub };
  } else {
    session = { key, title, sub, qids, idx: 0, answers: {}, revealed: {} };
  }
  persistSession();
}
const persistSession = () => session && save(LS.session, session);

const shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const allIds = () => [...Q.keys()];
const wrongIds = () => allIds().filter((id) => results[id] === "no");
const starIds = () => allIds().filter((id) => stars[id]);

/* ---------- router ---------- */
function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }
window.addEventListener("hashchange", route);

function route() {
  closeSheet();
  const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const [view, arg] = parts;
  window.scrollTo({ top: 0 });

  if (view === "set") {
    const set = SETS.find((s) => s.id === decodeURIComponent(arg || ""));
    if (!set) return go("#/");
    startSession(`set:${set.id}`, `ชุด ${set.id} · ${set.title}`, set.range, set.questions.map((q) => q.id));
    return renderQuiz();
  }
  if (view === "mix") {
    startSession("mix", "สุ่มรวมทุกชุด", `${MIX_SIZE} ข้อ จาก ${Q.size} ข้อ`, shuffle(allIds()).slice(0, MIX_SIZE));
    return renderQuiz();
  }
  if (view === "wrong") {
    const ids = wrongIds();
    if (!ids.length && load(LS.session, null)?.key !== "wrong") return renderEmpty("ยังไม่มีข้อที่ตอบผิด", "ทำข้อสอบชุดใดก็ได้ก่อน ข้อที่ตอบผิดจะถูกรวบรวมไว้ที่นี่ให้ทบทวน");
    startSession("wrong", "ทบทวนข้อที่ตอบผิด", `${ids.length} ข้อ`, ids);
    return renderQuiz();
  }
  if (view === "starred") {
    const ids = starIds();
    if (!ids.length && load(LS.session, null)?.key !== "starred") return renderEmpty("ยังไม่มีข้อที่ติดดาว", "กดรูปดาวที่มุมขวาบนของข้อสอบ เพื่อเก็บข้อที่อยากกลับมาทบทวน");
    startSession("starred", "ข้อที่ติดดาว", `${ids.length} ข้อ`, ids);
    return renderQuiz();
  }
  if (view === "retry" && session?.key === "retry") return renderQuiz();
  if (view === "result" && session) return renderResult();
  session = null;
  renderHome();
}

/* ---------- home ---------- */
function tally(ids) {
  let ok = 0, no = 0;
  for (const id of ids) { if (results[id] === "ok") ok++; else if (results[id] === "no") no++; }
  return { ok, no, total: ids.length };
}

function renderHome() {
  const all = tally(allIds());
  const pct = (n, t) => (t ? (n / t) * 100 : 0);
  const nWrong = wrongIds().length, nStar = starIds().length;

  app.innerHTML = `
    <section class="hero">
      <div class="hero-kanji" aria-hidden="true">生産管理</div>
      <div class="eyebrow">GINO2 · 生産管理 · 4択</div>
      <h1>ฝึกทำข้อสอบ 4 ตัวเลือก</h1>
      <p>เลือกคำตอบ ア イ ウ エ แล้วดูเฉลยทันที พร้อมฟุริงะนะและคำแปลไทยทุกข้อ</p>
      <div class="hero-stats">
        <div class="stat"><b>${all.total}</b><span>ข้อทั้งหมด</span></div>
        <div class="stat ok"><b>${all.ok}</b><span>ตอบถูก</span></div>
        <div class="stat no"><b>${all.no}</b><span>ตอบผิด</span></div>
      </div>
      <div class="meter" role="img" aria-label="ทำไปแล้ว ${all.ok + all.no} จาก ${all.total} ข้อ">
        <i class="m-ok" style="width:${pct(all.ok, all.total)}%"></i><i class="m-no" style="width:${pct(all.no, all.total)}%"></i>
      </div>
    </section>

    <div class="section-head"><h2>โหมดฝึก</h2></div>
    <div class="modes">
      <button class="mode primary" data-go="#/mix">
        <span class="mode-title">${icon.shuffle} สุ่มรวมทุกชุด</span>
        <span class="mode-sub">สุ่มข้อสอบจากทุกบท ได้ลำดับใหม่ทุกครั้ง</span>
        <span class="big">${MIX_SIZE}<small style="font-size:13px"> ข้อ</small></span>
      </button>
      <button class="mode" data-go="#/wrong" ${nWrong ? "" : "disabled"}>
        <span class="mode-title">${icon.redo} ข้อที่ผิด</span>
        <span class="mode-sub">${nWrong ? `${nWrong} ข้อรอทบทวน` : "ยังไม่มีข้อที่ผิด"}</span>
      </button>
      <button class="mode" data-go="#/starred" ${nStar ? "" : "disabled"}>
        <span class="mode-title"><span class="ico" style="color:var(--amber-deep)">${icon.star}</span> ติดดาว</span>
        <span class="mode-sub">${nStar ? `${nStar} ข้อที่บันทึกไว้` : "กดดาวในข้อที่อยากเก็บ"}</span>
      </button>
    </div>

    <div class="section-head"><h2>เลือกทำทีละชุด</h2><span>${SETS.length} ชุด</span></div>
    <div class="sets">
      ${SETS.map((s, i) => {
        const t = tally(s.questions.map((q) => q.id));
        const done = t.ok + t.no;
        return `
        <button class="set" data-go="#/set/${encodeURIComponent(s.id)}" style="animation-delay:${i * 55}ms">
          <div class="set-tag"><div><small>SET</small>${esc(s.id)}</div></div>
          <div class="set-info"><h3>${esc(s.title)}</h3><span>${esc(s.range)} · ${t.total} ข้อ</span></div>
          <div class="set-score ${t.ok === t.total ? "full" : ""}">${done ? `${t.ok}/${t.total}` : "—"}</div>
          <div class="set-bar"><i class="m-ok" style="width:${pct(t.ok, t.total)}%"></i><i class="m-no" style="width:${pct(t.no, t.total)}%"></i></div>
        </button>`;
      }).join("")}
    </div>

    <p class="footer-note">ความคืบหน้าบันทึกไว้ในเครื่องนี้โดยอัตโนมัติ<br>
      ${all.ok + all.no || nStar ? '<button class="link-btn" id="reset-all">ล้างประวัติทั้งหมด</button>' : ""}</p>
  `;

  app.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => go(b.dataset.go)));
  app.querySelector("#reset-all")?.addEventListener("click", () => {
    if (!confirm("ล้างผลการทำข้อสอบและดาวทั้งหมด?")) return;
    results = {}; stars = {};
    save(LS.results, results); save(LS.stars, stars); localStorage.removeItem(LS.session);
    renderHome();
  });
}

function renderEmpty(title, text) {
  session = null;
  app.innerHTML = `
    <div class="topbar"><div class="topbar-row">
      <button class="icon-btn" data-go="#/" aria-label="กลับหน้าหลัก">${icon.back}</button>
      <div class="topbar-title"><b>${esc(title)}</b></div><div style="width:36px"></div>
    </div></div>
    <div class="empty-state">${icon.flag}<h3>${esc(title)}</h3><p>${esc(text)}</p>
      <button class="btn btn-pri" data-go="#/">กลับไปเลือกชุดข้อสอบ</button></div>`;
  app.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => go(b.dataset.go)));
}

/* ---------- quiz ---------- */
function applyPrefs() {
  document.body.classList.toggle("no-furi", !prefs.furi);
  document.body.classList.toggle("no-thai", !prefs.thai);
}

function sessionTally() {
  let c = 0, w = 0;
  for (const id of session.qids) {
    const a = session.answers[id];
    if (a == null) continue;
    if (a === Q.get(id).answer) c++; else w++;
  }
  return { c, w, done: c + w };
}

function renderQuiz() {
  const { qids, idx } = session;
  const q = Q.get(qids[idx]);
  const chosen = session.answers[q.id];
  const answered = chosen != null;
  const showExp = answered || session.revealed[q.id];
  const t = sessionTally();
  const last = idx === qids.length - 1;

  const K = keysOf(q);
  // True/false questions show just their two choices; 3-choice questions keep the 4-slot layout.
  const slotCount = q.options.length <= 2 ? q.options.length : OPTION_SLOTS;
  const slots = Array.from({ length: slotCount }, (_, i) => q.options[i] ?? null);
  const optsHtml = slots.map((o, i) => {
    if (!o) {
      return `<div class="opt empty" aria-hidden="true"><span class="opt-key">${K[i]}</span>
        <div><div class="opt-th">ต้นฉบับข้อนี้มีเพียง ${q.options.length} ตัวเลือก</div></div><span></span></div>`;
    }
    let cls = "";
    if (showExp && i === q.answer) cls = "correct";
    else if (answered && i === chosen) cls = "wrong";
    else if (answered) cls = "dim";
    const mark = cls === "correct" ? icon.check : cls === "wrong" ? icon.cross : "";
    return `<button class="opt ${cls}" data-opt="${i}" ${answered ? "disabled" : ""} aria-label="ตัวเลือก ${K[i]}">
      <span class="opt-key">${K[i]}</span>
      <div><div class="opt-jp">${rich(o.jp)}</div><div class="opt-th th">${rich(o.th)}</div></div>
      <span class="opt-mark">${mark}</span></button>`;
  }).join("");

  const isOk = answered && chosen === q.answer;
  const verdict = answered
    ? `<div class="verdict ${isOk ? "ok" : "no"}">${isOk ? icon.check : icon.cross}${isOk ? "ถูกต้อง!" : `ยังไม่ถูก — คำตอบที่ถูกคือข้อ ${K[q.answer]}`}</div>`
    : "";

  app.innerHTML = `
    <div class="topbar">
      <div class="topbar-row">
        <button class="icon-btn" id="home" aria-label="กลับหน้าหลัก">${icon.back}</button>
        <div class="topbar-title"><b>${esc(session.title)}</b><span>${esc(session.sub)}</span></div>
        <button class="icon-btn" id="open-grid" aria-label="เลือกข้อ">${icon.grid}</button>
      </div>
      <div class="topbar-meta">
        <div class="tally">ข้อ ${idx + 1}/${qids.length} · ถูก <span class="c">${t.c}</span> · ผิด <span class="w">${t.w}</span></div>
        <div class="toggles">
          <button class="chip" id="t-furi" aria-pressed="${prefs.furi}">ふりがな</button>
          <button class="chip" id="t-thai" aria-pressed="${prefs.thai}">แปลไทย</button>
        </div>
      </div>
      <div class="ticks" aria-hidden="true">${qids.map((id, i) => {
        const a = session.answers[id];
        const c = a == null ? (i === idx ? "cur" : "") : a === Q.get(id).answer ? "ok" : "no";
        return `<i class="${c}"></i>`;
      }).join("")}</div>
    </div>

    <article class="q-card">
      <div class="q-head">
        <div class="q-badges">
          <span class="badge">${esc(labelOf(q))}</span>
          ${q.topic ? `<span class="badge topic">${esc(q.topic)}</span>` : ""}
        </div>
        <button class="star" id="star" aria-pressed="${!!stars[q.id]}" aria-label="ติดดาวข้อนี้">${icon.star}</button>
      </div>
      <div class="q-jp">${rich(q.jp)}</div>
      <div class="q-th th">${rich(q.th)}</div>
      ${q.img ? `<figure class="q-fig"><img src="${esc(q.img)}" alt="${esc(q.imgAlt || "รูปประกอบโจทย์")}" loading="lazy" decoding="async"></figure>` : ""}
      <div class="opts ${slotCount === 2 ? "tf" : ""}">${optsHtml}</div>
      ${verdict}
      ${showExp ? `<div class="exp"><h4>คำอธิบาย · 解説</h4><p>${rich(q.explanation)}</p></div>` : ""}
    </article>

    <div class="q-tools">
      <button class="ghost" id="open-grid-2">${icon.grid} ทำแล้ว ${t.done}/${qids.length}</button>
      ${!showExp ? `<button class="ghost" id="reveal">${icon.bulb} ดูเฉลย</button>` : ""}
    </div>
    <p class="kbd-hint">แป้นลัด: 1–4 เลือกคำตอบ · ← → เปลี่ยนข้อ · F ฟุริงะนะ · T แปลไทย · S ติดดาว</p>

    <nav class="bottom"><div class="bottom-inner">
      <button class="btn btn-sec" id="prev" ${idx === 0 ? "disabled" : ""}>${icon.prev} ก่อนหน้า</button>
      <button class="btn btn-pri ${answered ? "go" : ""}" id="next">${last ? (answered ? "ดูผลคะแนน" : "ข้าม · ดูผล") : answered ? "ข้อถัดไป" : "ข้าม"} ${icon.next}</button>
    </div></nav>
  `;

  app.querySelectorAll("[data-opt]").forEach((b) => b.addEventListener("click", () => choose(+b.dataset.opt)));
  app.querySelector("#home").addEventListener("click", () => go("#/"));
  app.querySelector("#open-grid").addEventListener("click", openGrid);
  app.querySelector("#open-grid-2").addEventListener("click", openGrid);
  app.querySelector("#t-furi").addEventListener("click", () => togglePref("furi"));
  app.querySelector("#t-thai").addEventListener("click", () => togglePref("thai"));
  app.querySelector("#star").addEventListener("click", toggleStar);
  app.querySelector("#reveal")?.addEventListener("click", () => { session.revealed[q.id] = true; persistSession(); renderQuiz(); });
  app.querySelector("#prev").addEventListener("click", () => move(-1));
  app.querySelector("#next").addEventListener("click", () => move(1));
}

function choose(i) {
  const q = Q.get(session.qids[session.idx]);
  if (session.answers[q.id] != null || !q.options[i]) return;
  session.answers[q.id] = i;
  results[q.id] = i === q.answer ? "ok" : "no";
  save(LS.results, results);
  persistSession();
  if (navigator.vibrate) navigator.vibrate(i === q.answer ? 15 : [30, 40, 30]);
  renderQuiz();
  app.querySelector(".verdict")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function move(d) {
  const n = session.idx + d;
  if (n < 0) return;
  if (n >= session.qids.length) { persistSession(); return go("#/result"); }
  session.idx = n;
  persistSession();
  renderQuiz();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function jump(i) { session.idx = i; persistSession(); closeSheet(); renderQuiz(); window.scrollTo({ top: 0 }); }

function togglePref(k) { prefs[k] = !prefs[k]; save(LS.prefs, prefs); applyPrefs(); app.querySelector(k === "furi" ? "#t-furi" : "#t-thai")?.setAttribute("aria-pressed", prefs[k]); }

function toggleStar() {
  const id = session.qids[session.idx];
  if (stars[id]) delete stars[id]; else stars[id] = true;
  save(LS.stars, stars);
  app.querySelector("#star")?.setAttribute("aria-pressed", !!stars[id]);
}

function restartSession() {
  if (!confirm("ล้างคำตอบในรอบนี้แล้วเริ่มทำใหม่?")) return;
  const { key } = session;
  const qids = key === "mix" ? shuffle(allIds()).slice(0, MIX_SIZE) : session.qids;
  session = { ...session, qids, idx: 0, answers: {}, revealed: {} };
  persistSession();
  closeSheet();
  renderQuiz();
}

/* ---------- grid sheet ---------- */
function openGrid() {
  const { qids, idx } = session;
  sheet.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="เลือกข้อ">
    <div class="sheet-head"><b>เลือกข้อ</b><div style="display:flex;gap:8px">
      <button class="icon-btn" id="sheet-restart">เริ่มรอบนี้ใหม่</button><button class="icon-btn" id="sheet-close">ปิด</button></div></div>
    <div class="grid">${qids.map((id, i) => {
      const a = session.answers[id];
      const c = a == null ? "" : a === Q.get(id).answer ? "ok" : "no";
      return `<button class="cell ${c} ${i === idx ? "cur" : ""}" data-j="${i}">${esc(labelOf(Q.get(id)).replace(/^問(題)?/, ""))}${stars[id] ? '<span class="dot"></span>' : ""}</button>`;
    }).join("")}</div>
    <div class="legend"><span><i style="background:var(--ok)"></i>ถูก</span><span><i style="background:var(--no)"></i>ผิด</span><span><i style="background:var(--amber-deep);border-radius:50%"></i>ติดดาว</span></div>
  </div>`;
  sheet.hidden = false;
  sheet.querySelectorAll("[data-j]").forEach((b) => b.addEventListener("click", () => jump(+b.dataset.j)));
  sheet.querySelector("#sheet-close").addEventListener("click", closeSheet);
  sheet.querySelector("#sheet-restart").addEventListener("click", restartSession);
  sheet.querySelector(".cell.cur")?.focus();
}
function closeSheet() { sheet.hidden = true; sheet.innerHTML = ""; }
sheet.addEventListener("click", (e) => { if (e.target === sheet) closeSheet(); });

/* ---------- result ---------- */
function renderResult() {
  const t = sessionTally();
  const total = session.qids.length;
  const pct = total ? Math.round((t.c / total) * 100) : 0;
  const wrong = session.qids.filter((id) => session.answers[id] != null && session.answers[id] !== Q.get(id).answer);
  const skipped = total - t.done;
  const msg = pct >= 80 ? "ยอดเยี่ยม! พร้อมสอบแล้ว" : pct >= 60 ? "ผ่านเกณฑ์ ลองทบทวนข้อที่ผิดอีกนิด" : "ลองทบทวนคำอธิบายแล้วทำใหม่อีกรอบ";
  const C = 2 * Math.PI * 40;

  app.innerHTML = `
    <div class="topbar"><div class="topbar-row">
      <button class="icon-btn" id="home" aria-label="กลับหน้าหลัก">${icon.back}</button>
      <div class="topbar-title"><b>${esc(session.title)}</b><span>สรุปผล</span></div><div style="width:36px"></div>
    </div></div>
    <section class="result">
      <div class="score-card">
        <div class="eyebrow">ผลคะแนน · 結果</div>
        <svg class="ring" viewBox="0 0 100 100" aria-hidden="true">
          <circle class="bg" cx="50" cy="50" r="40"/>
          <circle class="fg" cx="50" cy="50" r="40" stroke-dasharray="${C}" stroke-dashoffset="${C}"/>
          <text x="50" y="57" text-anchor="middle">${pct}%</text>
        </svg>
        <div class="score-big"><b>${t.c}</b><span>/ ${total}</span></div>
        <p>${msg}${skipped ? ` · ข้าม ${skipped} ข้อ` : ""}</p>
      </div>
      <div class="actions">
        ${wrong.length ? `<button class="btn btn-pri go" id="retry">${icon.redo.replace('class="ico"', "")} ทำข้อที่ผิดอีกครั้ง (${wrong.length})</button>` : ""}
        <button class="btn btn-pri" id="again">${session.key === "mix" ? "สุ่มชุดใหม่" : "เริ่มทำรอบใหม่"}</button>
        <button class="btn btn-sec" id="back-home">กลับหน้าหลัก</button>
      </div>
      ${wrong.length ? `<div class="section-head"><h2>ข้อที่ตอบผิด</h2><span>แตะเพื่อดูเฉลย</span></div>
        <div class="review-list">${wrong.map((id) => {
          const q = Q.get(id);
          return `<button class="review-item" data-review="${session.qids.indexOf(id)}"><span class="badge">${esc(labelOf(q))}</span>
            <span class="rv-q">${esc(q.th)}</span><span class="rv-a">${keysOf(q)[q.answer]}</span></button>`;
        }).join("")}</div>` : ""}
    </section>`;

  requestAnimationFrame(() => requestAnimationFrame(() => {
    const fg = app.querySelector(".ring .fg");
    if (fg) fg.style.strokeDashoffset = String(C * (1 - pct / 100));
  }));

  app.querySelector("#home").addEventListener("click", () => go("#/"));
  app.querySelector("#back-home").addEventListener("click", () => go("#/"));
  app.querySelector("#again").addEventListener("click", () => {
    const fresh = session.key === "mix" ? shuffle(allIds()).slice(0, MIX_SIZE) : session.qids;
    session = { ...session, qids: fresh, idx: 0, answers: {}, revealed: {} };
    persistSession();
    history.back();
  });
  app.querySelector("#retry")?.addEventListener("click", () => {
    session = { key: "retry", title: "ทำข้อที่ผิดอีกครั้ง", sub: `${wrong.length} ข้อ`, qids: wrong, idx: 0, answers: {}, revealed: {} };
    persistSession();
    history.replaceState(null, "", "#/retry");
    renderQuiz();
  });
  app.querySelectorAll("[data-review]").forEach((b) => b.addEventListener("click", () => {
    session.idx = +b.dataset.review; persistSession(); history.back();
  }));
}

/* ---------- keyboard ---------- */
document.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "Escape") return closeSheet();
  if (!session || !app.querySelector(".q-card") || !sheet.hidden) return;
  const k = e.key.toLowerCase();
  if (["1", "2", "3", "4"].includes(k)) choose(+k - 1);
  else if (["a", "b", "c", "d"].includes(k)) choose(k.charCodeAt(0) - 97);
  else if (e.key === "ArrowRight" || e.key === "Enter") { if (e.target.tagName !== "BUTTON" || e.key === "ArrowRight") { e.preventDefault(); move(1); } }
  else if (e.key === "ArrowLeft") move(-1);
  else if (k === "f") togglePref("furi");
  else if (k === "t") togglePref("thai");
  else if (k === "s") toggleStar();
});

/* ---------- boot ---------- */
async function boot() {
  applyPrefs();
  try {
    const res = await fetch("/questions.json");
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    SETS = data.sets;
    for (const s of SETS) for (const q of s.questions) Q.set(q.id, { keys: s.keys, ...q, set: s.id });
  } catch {
    app.innerHTML = `<div class="error-box"><b>โหลดข้อสอบไม่สำเร็จ</b><br>ตรวจสอบการเชื่อมต่ออินเทอร์เน็ตแล้วลองใหม่อีกครั้ง<br><br>
      <button class="btn btn-pri" onclick="location.reload()">ลองใหม่</button></div>`;
    return;
  }
  // "#/retry" and "#/result" only make sense with a stored session.
  const h = location.hash;
  if (h === "#/retry" || h === "#/result") {
    const stored = load(LS.session, null);
    if (stored?.qids?.every((id) => Q.has(id))) {
      session = stored;
      return h === "#/result" ? renderResult() : renderQuiz();
    }
    history.replaceState(null, "", "#/");
  }
  route();
}
boot();
