const KEY = "myHabitsData";
const THEME_KEY = "myHabitsTheme";
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const $ = id => document.getElementById(id);

/* ---------- Data ---------- */
let state = { habits: [], history: {}, tasks: {}, notes: {} };
try {
  Object.assign(state, JSON.parse(localStorage.getItem(KEY)) || {});
} catch (e) {
  alert("Saved data could not be read. A copy was kept in your browser.");
  localStorage.setItem(KEY + "_broken", localStorage.getItem(KEY));
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch (e) { alert("Could not save. Browser storage may be full or blocked."); }
}

/* ---------- Helpers ---------- */
const toKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const toDate = key => new Date(key + "T00:00:00");
const today = () => toKey(new Date());
const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return toKey(d); };
const pretty = key => toDate(key).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function el(tag, className = "", text = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/* ---------- Habit rules ---------- */
const scheduled = (h, key) =>
  h.createdAt <= key &&
  (!h.archivedAt || key < h.archivedAt) &&
  (!h.days || h.days.includes(toDate(key).getDay()));

const dueOn = key => state.habits.filter(h => scheduled(h, key));
const isDone = (id, key) => !!state.history[key]?.[id];

function percent(key) {
  const due = dueOn(key);
  return due.length ? Math.round(due.filter(h => isDone(h.id, key)).length / due.length * 100) : null;
}

function status(key) {
  const p = percent(key);
  if (key > today() || p === null) return "";
  if (p === 100) return "done";
  return key === today() ? "" : "missed";
}

function streak(h) {
  let count = 0;
  const d = new Date();
  while (toKey(d) >= h.createdAt) {
    const key = toKey(d);
    if (isDone(h.id, key)) count++;
    else if (scheduled(h, key) && key !== today()) break;
    d.setDate(d.getDate() - 1);
  }
  return count;
}

/* ---------- Shared row ---------- */
function row(label, done, onToggle, extra) {
  const li = el("li", "item");
  const check = el("button", "check" + (done ? " on" : ""), done ? "✓" : "");
  check.setAttribute("aria-label", label);
  check.setAttribute("aria-pressed", done);
  check.onclick = () => { onToggle(); save(); render(); };
  li.append(check, el("span", "grow" + (done ? " done-text" : ""), label));
  if (extra) li.append(...extra);
  return li;
}

function habitRow(h, key, extra) {
  return row(h.name, isDone(h.id, key), () => {
    state.history[key] ||= {};
    state.history[key][h.id] = !state.history[key][h.id];
  }, extra);
}

/* ---------- Today ---------- */
function renderToday() {
  const key = today();
  const due = dueOn(key);
  const done = due.filter(h => isDone(h.id, key)).length;
  const p = percent(key) || 0;

  $("todayDate").textContent = pretty(key);
  $("ring").style.setProperty("--p", p);
  $("ringText").textContent = p + "%";
  $("heroTitle").textContent = !due.length ? "Nothing due today" : p === 100 ? "All done!" : `${due.length - done} left today`;
  $("heroSub").textContent = due.length ? `${done} of ${due.length} completed` : "Add a habit to get started.";

  const active = state.habits.filter(h => !h.archivedAt);
  $("habitList").replaceChildren(...active.map(h => {
    const edit = el("button", "soft", "Edit");
    edit.onclick = () => openEdit(h);
    if (scheduled(h, key)) return habitRow(h, key, [el("span", "muted", `🔥 ${streak(h)}`), edit]);
    const li = el("li", "item");
    li.append(el("span", "grow muted", h.name + " (not today)"), edit);
    return li;
  }));
}

/* ---------- Edit dialog ---------- */
let editing = null;

function openEdit(h) {
  editing = h;
  $("editName").value = h.name;
  $("editDays").replaceChildren(...DAY_NAMES.map((name, i) => {
    const label = el("label");
    const box = el("input");
    box.type = "checkbox";
    box.value = i;
    box.checked = !h.days || h.days.includes(i);
    label.append(box, name);
    return label;
  }));
  $("editDialog").returnValue = "";
  $("editDialog").showModal();
}

$("editDialog").onclose = () => {
  const action = $("editDialog").returnValue;
  if (action === "save") {
    editing.name = $("editName").value.trim() || editing.name;
    const days = [...$("editDays").querySelectorAll(":checked")].map(b => Number(b.value));
    if (days.length) editing.days = days;
  }
  if (action === "archive") editing.archivedAt = today();
  save();
  render();
};

/* ---------- Calendar ---------- */
let month = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selected = today();
let inMonth = false;

function renderYear() {
  const y = month.getFullYear();
  $("yearTitle").textContent = y;
  $("months").replaceChildren(...[...Array(12).keys()].map(m => {
    const first = new Date(y, m, 1);
    const prefix = toKey(first).slice(0, 8);
    const notes = Object.keys(state.notes).filter(k => k.startsWith(prefix)).length;
    const tasks = Object.entries(state.tasks)
      .filter(([k]) => k.startsWith(prefix))
      .reduce((sum, [, list]) => sum + list.length, 0);
    const info = [notes && `${notes} note${notes > 1 ? "s" : ""}`, tasks && `${tasks} task${tasks > 1 ? "s" : ""}`].filter(Boolean).join(", ");

    const current = today().startsWith(prefix);
    const card = el("button", `month${current ? " current" : ""}${info ? " marked" : ""}`);
    card.append(el("strong", "", first.toLocaleDateString(undefined, { month: "short" })), el("small", "", info));
    card.onclick = () => {
      month = first;
      selected = current ? today() : toKey(first);
      inMonth = true;
      renderCalendar();
    };
    return card;
  }));
}

function renderCalendar() {
  $("yearView").hidden = inMonth;
  $("monthView").hidden = !inMonth;
  renderYear();
  const y = month.getFullYear(), m = month.getMonth();
  $("monthTitle").textContent = month.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  const cells = DAY_NAMES.map(n => el("b", "", n));
  for (let i = 0; i < month.getDay(); i++) cells.push(el("span"));

  for (let d = 1; d <= new Date(y, m + 1, 0).getDate(); d++) {
    const key = toKey(new Date(y, m, d));
    const marked = state.notes[key] || state.tasks[key]?.length;
    const cell = el("button", `day ${status(key)}${marked ? " marked" : ""}${key === selected ? " selected" : ""}`, d);
    cell.setAttribute("aria-label", `${pretty(key)} ${status(key)}`);
    cell.onclick = () => { selected = key; render(); };
    cells.push(cell);
  }
  $("days").replaceChildren(...cells);

  $("dayTitle").textContent = pretty(selected);
  $("dayHabits").replaceChildren(...(selected > today() ? [] : dueOn(selected).map(h => habitRow(h, selected))));
  if (document.activeElement !== $("note")) $("note").value = state.notes[selected] || "";

  $("taskList").replaceChildren(...(state.tasks[selected] || []).map(t => {
    const del = el("button", "soft", "Delete");
    del.onclick = () => {
      state.tasks[selected] = state.tasks[selected].filter(x => x.id !== t.id);
      save();
      render();
    };
    return row(t.text, t.done, () => { t.done = !t.done; }, [del]);
  }));
}

/* ---------- Stats ---------- */
function renderStats() {
  const total = state.habits.reduce((sum, h) =>
    sum + Object.keys(state.history).filter(k => isDone(h.id, k)).length, 0);
  const active = state.habits.filter(h => !h.archivedAt);

  $("cards").replaceChildren(...[
    ["Active habits", active.length],
    ["Today", (percent(today()) || 0) + "%"],
    ["Best current streak", Math.max(0, ...active.map(streak))],
    ["Total check-ins", total]
  ].map(([label, value]) => {
    const card = el("div", "card");
    card.append(el("strong", "", value), el("span", "muted", label));
    return card;
  }));

  $("week").replaceChildren(...[6, 5, 4, 3, 2, 1, 0].map(n => {
    const key = daysAgo(n), p = percent(key);
    const col = el("div");
    const bar = el("i");
    bar.style.height = Math.max(p || 0, 3) + "px";
    col.append(el("span", "", p === null ? "–" : p + "%"), bar, el("span", "muted", DAY_NAMES[toDate(key).getDay()]));
    return col;
  }));

  const last30 = [...Array(30).keys()].map(daysAgo);

  $("bars").replaceChildren(...active.map(h => {
    const due = last30.filter(k => scheduled(h, k));
    const done = due.filter(k => isDone(h.id, k)).length;
    const item = el("div", "card");
    const bar = el("progress");
    bar.max = due.length || 1;
    bar.value = done;
    item.append(el("div", "", `${h.name}: ${done}/${due.length}`), bar);
    return item;
  }));

  const missed = last30.filter(k => status(k) === "missed").map(k => {
    const names = dueOn(k).filter(h => !isDone(h.id, k)).map(h => h.name);
    return el("li", "item", `${pretty(k)}: ${names.join(", ")}`);
  });
  $("missed").replaceChildren(...(missed.length ? missed : [el("li", "muted", "No missed days. Keep it up!")]));
}

function render() {
  renderToday();
  renderCalendar();
  renderStats();
}

/* ---------- Events ---------- */
$("habitForm").onsubmit = e => {
  e.preventDefault();
  const name = $("habitInput").value.trim();
  const exists = state.habits.some(h => !h.archivedAt && h.name.toLowerCase() === name.toLowerCase());
  if (!name) return;
  if (exists) return alert("You already have that habit.");
  state.habits.push({ id: newId(), name, createdAt: today() });
  e.target.reset();
  save();
  render();
};

$("taskForm").onsubmit = e => {
  e.preventDefault();
  const text = $("taskInput").value.trim();
  if (!text) return;
  (state.tasks[selected] ||= []).push({ id: newId(), text, done: false });
  e.target.reset();
  save();
  render();
};

$("note").oninput = e => {
  if (e.target.value.trim()) state.notes[selected] = e.target.value;
  else delete state.notes[selected];
  save();
  document.querySelector(".day.selected")?.classList.toggle(
    "marked", !!(state.notes[selected] || state.tasks[selected]?.length));
};

function moveMonth(step) {
  month = new Date(month.getFullYear(), month.getMonth() + step, 1);
  selected = toKey(month);
  renderCalendar();
}
$("prevMonth").onclick = () => moveMonth(-1);
$("nextMonth").onclick = () => moveMonth(1);

function moveYear(step) {
  month = new Date(month.getFullYear() + step, month.getMonth(), 1);
  renderCalendar();
}
$("prevYear").onclick = () => moveYear(-1);
$("nextYear").onclick = () => moveYear(1);
$("backBtn").onclick = () => { inMonth = false; renderCalendar(); };

document.querySelectorAll("nav button").forEach(button => {
  button.onclick = () => {
    document.querySelectorAll("nav button, .view").forEach(n => n.classList.remove("active"));
    button.classList.add("active");
    $(button.dataset.view).classList.add("active");
    if (button.dataset.view === "calendar") {
      inMonth = false;
      month = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    }
    render();
  };
});

/* ---------- Theme ---------- */
const setTheme = theme => document.documentElement.dataset.theme = theme;
setTheme(localStorage.getItem(THEME_KEY) || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
$("themeBtn").onclick = () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  setTheme(next);
  localStorage.setItem(THEME_KEY, next);
};

/* ---------- Backup ---------- */
$("backupBtn").onclick = () => {
  const a = el("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: "application/json" }));
  a.download = `my-habits-${today()}.json`;
  a.click();
};
$("restoreBtn").onclick = () => $("restoreFile").click();
$("restoreFile").onchange = async e => {
  try {
    const data = JSON.parse(await e.target.files[0].text());
    if (!Array.isArray(data.habits) || !data.habits.every(h => h.id && h.name && h.createdAt)) throw new Error();
    if (!confirm("Replace all current data with this backup?")) return;
    localStorage.setItem(KEY, JSON.stringify(data));
    location.reload();
  } catch (err) {
    alert("That file is not a My Habits backup.");
  } finally {
    e.target.value = "";
  }
};

document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });
render();