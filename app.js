/* ============================================================
   My Habits — app.js
   localStorage key "myHabitsData":
   {
     habits: [{ id, name, createdAt }],
     history: { "YYYY-MM-DD": { habitId: true/false, ... } },
     tasks: { "YYYY-MM-DD": [{ id, text, done }] },
     notes: { "YYYY-MM-DD": "note text" }
   }
   ============================================================ */

const STORAGE_KEY = "myHabitsData";
const THEME_KEY = "myHabitsTheme";

/* ---------- Helpers ---------- */

function dateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function todayKey() {
  return dateKey(new Date());
}

function prettyDate(key) {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, {
    weekday: "short", year: "numeric", month: "short", day: "numeric"
  });
}

/* ---------- State ---------- */

let state = {
  habits: [],
  history: {},
  tasks: {},
  notes: {}
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      state.habits = Array.isArray(parsed.habits) ? parsed.habits : [];
      state.history = parsed.history && typeof parsed.history === "object" ? parsed.history : {};
      state.tasks = parsed.tasks && typeof parsed.tasks === "object" ? parsed.tasks : {};
      state.notes = parsed.notes && typeof parsed.notes === "object" ? parsed.notes : {};
    }
  } catch (e) {
    console.warn("Failed to load state:", e);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/* ---------- Habits ---------- */

function addHabit(name) {
  const trimmed = name.trim();
  if (!trimmed) return;
  if (state.habits.some(h => h.name.toLowerCase() === trimmed.toLowerCase())) return;

  state.habits.push({
    id: "h_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
    name: trimmed,
    createdAt: todayKey()
  });
  saveState();
  renderToday();
  renderCalendar();
  renderMissed();
  renderStats();
}

function editHabit(id) {
  const habit = state.habits.find(h => h.id === id);
  if (!habit) return;

  const newName = prompt("Rename habit:", habit.name);
  if (newName === null) return;
  const trimmed = newName.trim();
  if (!trimmed) return;
  if (state.habits.some(h => h.id !== id && h.name.toLowerCase() === trimmed.toLowerCase())) {
    alert("A habit with that name already exists.");
    return;
  }

  habit.name = trimmed;
  saveState();
  renderToday();
  renderCalendar();
  renderMissed();
  renderStats();
}

function deleteHabit(id) {
  if (!confirm("Delete this habit? Its history stays in storage but won't be shown.")) return;
  state.habits = state.habits.filter(h => h.id !== id);
  saveState();
  renderToday();
  renderCalendar();
  renderMissed();
  renderStats();
}

function toggleHabitToday(id) {
  const key = todayKey();
  if (!state.history[key]) state.history[key] = {};
  state.history[key][id] = !state.history[key][id];
  saveState();
  renderToday();
  renderCalendar();
  renderMissed();
  renderStats();
}

function isDoneOn(habitId, key) {
  return !!(state.history[key] && state.history[key][habitId]);
}

/* ---------- Streak ---------- */

function getStreak(habitId) {
  const habit = state.habits.find(h => h.id === habitId);
  if (!habit) return 0;

  let streak = 0;
  const d = new Date();
  if (!isDoneOn(habitId, dateKey(d))) {
    d.setDate(d.getDate() - 1);
  }

  while (true) {
    const key = dateKey(d);
    if (key < habit.createdAt) break;
    if (isDoneOn(habitId, key)) {
      streak++;
      d.setDate(d.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

/* ---------- Day summary ---------- */

function dayStatus(key) {
  const today = todayKey();
  if (key > today) return "none";

  const activeHabits = state.habits.filter(h => h.createdAt <= key);
  if (activeHabits.length === 0) return "none";

  const dayData = state.history[key] || {};
  const allDone = activeHabits.every(h => dayData[h.id] === true);
  return allDone ? "done" : "missed";
}

/* ---------- Render: Today ---------- */

function renderToday() {
  const list = document.getElementById("habitList");
  const empty = document.getElementById("emptyHabits");
  const dateEl = document.getElementById("todayDate");

  dateEl.textContent = prettyDate(todayKey());
  list.innerHTML = "";

  if (state.habits.length === 0) {
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");

  const key = todayKey();

  state.habits.forEach(habit => {
    const done = isDoneOn(habit.id, key);
    const streak = getStreak(habit.id);

    const li = document.createElement("li");
    li.className = "habit-item";

    const check = document.createElement("button");
    check.className = "habit-check" + (done ? " done" : "");
    check.textContent = done ? "✓" : "";
    check.title = done ? "Mark as not done" : "Mark as done";
    check.addEventListener("click", () => toggleHabitToday(habit.id));

    const name = document.createElement("span");
    name.className = "habit-name" + (done ? " done" : "");
    name.textContent = habit.name;

    const streakEl = document.createElement("span");
    streakEl.className = "habit-streak";
    streakEl.textContent = streak > 0 ? `🔥 ${streak}` : "—";
    streakEl.title = "Current streak";

    const edit = document.createElement("button");
    edit.className = "habit-delete";
    edit.textContent = "✏️";
    edit.title = "Rename habit";
    edit.addEventListener("click", () => editHabit(habit.id));

    const del = document.createElement("button");
    del.className = "habit-delete";
    del.textContent = "🗑";
    del.title = "Delete habit";
    del.addEventListener("click", () => deleteHabit(habit.id));

    li.append(check, name, streakEl, edit, del);
    list.appendChild(li);
  });
}

/* ---------- Tasks ---------- */

let selectedDayKey = null;

function addTask(text) {
  if (!selectedDayKey) return;
  const trimmed = text.trim();
  if (!trimmed) return;
  if (!state.tasks[selectedDayKey]) state.tasks[selectedDayKey] = [];
  state.tasks[selectedDayKey].push({
    id: "t_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
    text: trimmed,
    done: false
  });
  saveState();
  renderTasks();
  renderMonthDays(selectedDayKey);
  renderCalendar();
}

function deleteTask(taskId) {
  if (!selectedDayKey) return;
  state.tasks[selectedDayKey] = (state.tasks[selectedDayKey] || []).filter(t => t.id !== taskId);
  if (state.tasks[selectedDayKey].length === 0) delete state.tasks[selectedDayKey];
  saveState();
  renderTasks();
  renderMonthDays(selectedDayKey);
  renderCalendar();
}

function toggleTask(taskId) {
  if (!selectedDayKey) return;
  const task = (state.tasks[selectedDayKey] || []).find(t => t.id === taskId);
  if (!task) return;
  task.done = !task.done;
  saveState();
  renderTasks();
}

function renderTasks() {
  const list = document.getElementById("taskList");
  const empty = document.getElementById("emptyTasks");
  list.innerHTML = "";

  const tasks = state.tasks[selectedDayKey] || [];
  if (tasks.length === 0) {
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");

  tasks.forEach(task => {
    const li = document.createElement("li");
    li.className = "task-item";

    const check = document.createElement("button");
    check.className = "task-check" + (task.done ? " done" : "");
    check.textContent = task.done ? "✓" : "";
    check.addEventListener("click", () => toggleTask(task.id));

    const text = document.createElement("span");
    text.className = "task-text" + (task.done ? " done" : "");
    text.textContent = task.text;

    const del = document.createElement("button");
    del.className = "task-delete";
    del.textContent = "🗑";
    del.addEventListener("click", () => deleteTask(task.id));

    li.append(check, text, del);
    list.appendChild(li);
  });
}

/* ---------- Notes ---------- */

function saveNote(text) {
  if (!selectedDayKey) return;
  const trimmed = text.trim();
  if (trimmed) {
    state.notes[selectedDayKey] = trimmed;
  } else {
    delete state.notes[selectedDayKey];
  }
  saveState();
  renderMonthDays(selectedDayKey);
  renderCalendar();
}

function openDayDetail(key) {
  selectedDayKey = key;
  document.getElementById("dayDetail").classList.remove("hidden");
  document.getElementById("dayDetailTitle").textContent = prettyDate(key);
  document.getElementById("taskInput").value = "";
  document.getElementById("dayNoteInput").value = state.notes[key] || "";
  renderTasks();
}

function closeDayDetail() {
  selectedDayKey = null;
  document.getElementById("dayDetail").classList.add("hidden");
}

/* ---------- Render: Calendar ---------- */

let calendarYear = new Date().getFullYear();
let openMonthIndex = null;
let openYearValue = null;

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

function renderCalendar() {
  document.getElementById("currentYear").textContent = calendarYear;

  const grid = document.getElementById("monthsGrid");
  grid.classList.remove("hidden");

  grid.innerHTML = "";
  for (let m = 0; m < 12; m++) {
    const card = document.createElement("div");
    card.className = "month-card";

    const name = document.createElement("div");
    name.className = "m-name";
    name.textContent = MONTH_NAMES[m];

    const stats = document.createElement("div");
    stats.className = "m-stats";
    stats.textContent = monthSummary(calendarYear, m);

    card.append(name, stats);

    if (monthHasTasks(calendarYear, m)) {
      const dot = document.createElement("span");
      dot.className = "m-task-dot";
      dot.title = "Has tasks/reminders";
      card.appendChild(dot);
    }

    card.addEventListener("click", () => openMonth(calendarYear, m));
    grid.appendChild(card);
  }
}

function monthHasTasks(year, month) {
  const prefix = `${year}-${String(month + 1).padStart(2, "0")}-`;
  return Object.keys(state.tasks).some(k => k.startsWith(prefix) && state.tasks[k].length > 0);
}

function monthSummary(year, month) {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  let done = 0, missed = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const key = dateKey(new Date(year, month, d));
    const s = dayStatus(key);
    if (s === "done") done++;
    else if (s === "missed") missed++;
  }
  if (done === 0 && missed === 0) return "—";
  return `✅ ${done}  ❌ ${missed}`;
}

function openMonth(year, month) {
  openYearValue = year;
  openMonthIndex = month;

  document.getElementById("monthsGrid").classList.add("hidden");
  document.getElementById("monthDetail").classList.remove("hidden");
  document.getElementById("monthDetailTitle").textContent =
    `${MONTH_NAMES[month]} ${year}`;

  closeDayDetail();
  renderMonthDays(null);
}

function renderMonthDays(activeDayKey) {
  const grid = document.getElementById("monthDaysGrid");
  grid.innerHTML = "";
  if (openMonthIndex === null || openYearValue === null) return;

  const daysInMonth = new Date(openYearValue, openMonthIndex + 1, 0).getDate();
  const today = todayKey();

  for (let d = 1; d <= daysInMonth; d++) {
    const key = dateKey(new Date(openYearValue, openMonthIndex, d));
    const status = dayStatus(key);

    const cell = document.createElement("div");
    cell.className = "day-cell";
    if (status === "done") cell.classList.add("done");
    else if (status === "missed") cell.classList.add("missed");
    if (key === today) cell.classList.add("today");
    if (state.tasks[key] && state.tasks[key].length > 0) cell.classList.add("has-tasks");
    if (state.notes[key]) cell.classList.add("has-note");

    cell.textContent = d;
    cell.title = `${prettyDate(key)} — ${status === "none" ? "no data" : status}`;
    cell.addEventListener("click", () => openDayDetail(key));
    grid.appendChild(cell);
  }

  if (activeDayKey) openDayDetail(activeDayKey);
}

/* ---------- Render: Stats ---------- */

function renderStats() {
  const empty = document.getElementById("emptyStats");
  const weekChart = document.getElementById("weekChart");
  const habitBars = document.getElementById("habitBars");

  // Summary cards
  document.getElementById("statHabits").textContent = state.habits.length;

  const today = todayKey();
  const doneToday = state.habits.filter(h => isDoneOn(h.id, today)).length;
  document.getElementById("statTodayDone").textContent = `${doneToday}/${state.habits.length}`;

  let bestStreak = 0;
  let totalDone = 0;
  state.habits.forEach(h => {
    const s = getStreak(h.id);
    if (s > bestStreak) bestStreak = s;
  });
  Object.values(state.history).forEach(dayObj => {
    Object.values(dayObj).forEach(v => { if (v) totalDone++; });
  });
  document.getElementById("statStreak").textContent = bestStreak;
  document.getElementById("statTotalDone").textContent = totalDone;

  // Week chart
  weekChart.innerHTML = "";
  const weekDays = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    weekDays.push(dateKey(d));
  }

  weekDays.forEach((key, idx) => {
    const active = state.habits.filter(h => h.createdAt <= key);
    let pct = 0;
    if (active.length > 0) {
      const done = active.filter(h => isDoneOn(h.id, key)).length;
      pct = Math.round((done / active.length) * 100);
    }

    const wrap = document.createElement("div");
    wrap.className = "week-bar-wrap";

    const pctEl = document.createElement("div");
    pctEl.className = "week-day-pct";
    pctEl.textContent = active.length ? `${pct}%` : "—";

    const bar = document.createElement("div");
    bar.className = "week-bar" + (pct === 0 ? " zero" : "");
    bar.style.height = `${Math.max(pct, 4)}%`;

    const label = document.createElement("div");
    label.className = "week-day-label";
    const [y, m, d] = key.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    label.textContent = dt.toLocaleDateString(undefined, { weekday: "short" });

    wrap.append(pctEl, bar, label);
    weekChart.appendChild(wrap);
  });

  // Per-habit 30-day completion
  habitBars.innerHTML = "";
  if (state.habits.length === 0) {
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");

  state.habits.forEach(habit => {
    let activeDays = 0;
    let doneDays = 0;
    for (let i = 29; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = dateKey(d);
      if (key < habit.createdAt) continue;
      if (key > today) continue;
      activeDays++;
      if (isDoneOn(habit.id, key)) doneDays++;
    }
    const pct = activeDays > 0 ? Math.round((doneDays / activeDays) * 100) : 0;

    const row = document.createElement("div");
    row.className = "habit-bar-row";

    const top = document.createElement("div");
    top.className = "habit-bar-top";
    const nameEl = document.createElement("span");
    nameEl.className = "habit-bar-name";
    nameEl.textContent = habit.name;
    const pctEl = document.createElement("span");
    pctEl.className = "habit-bar-pct";
    pctEl.textContent = `${doneDays}/${activeDays} (${pct}%)`;
    top.append(nameEl, pctEl);

    const track = document.createElement("div");
    track.className = "habit-bar-track";
    const fill = document.createElement("div");
    fill.className = "habit-bar-fill";
    fill.style.width = `${pct}%`;
    track.appendChild(fill);

    row.append(top, track);
    habitBars.appendChild(row);
  });
}

/* ---------- Render: Missed ---------- */

function renderMissed() {
  const list = document.getElementById("missedList");
  const empty = document.getElementById("emptyMissed");
  list.innerHTML = "";

  const today = todayKey();
  const missedDays = [];

  const allKeys = new Set([
    ...Object.keys(state.history),
    ...state.habits.map(h => h.createdAt)
  ]);

  if (state.habits.length > 0) {
    const earliest = state.habits.reduce(
      (min, h) => (h.createdAt < min ? h.createdAt : min),
      state.habits[0].createdAt
    );
    const [y, m, d] = earliest.split("-").map(Number);
    const cur = new Date(y, m - 1, d);
    while (dateKey(cur) <= today) {
      allKeys.add(dateKey(cur));
      cur.setDate(cur.getDate() + 1);
    }
  }

  allKeys.forEach(key => {
    if (key > today) return;
    if (dayStatus(key) === "missed") {
      const active = state.habits.filter(h => h.createdAt <= key);
      const dayData = state.history[key] || {};
      const missing = active.filter(h => dayData[h.id] !== true).map(h => h.name);
      missedDays.push({ key, missing });
    }
  });

  missedDays.sort((a, b) => (a.key < b.key ? 1 : -1));

  if (missedDays.length === 0) {
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");

  missedDays.forEach(({ key, missing }) => {
    const li = document.createElement("li");
    li.className = "missed-item";

    const dateEl = document.createElement("div");
    dateEl.className = "missed-date";
    dateEl.textContent = prettyDate(key);

    const habitsEl = document.createElement("div");
    habitsEl.className = "missed-habits";
    habitsEl.textContent = "Missed: " + missing.join(", ");

    li.append(dateEl, habitsEl);
    list.appendChild(li);
  });
}

/* ---------- Theme ---------- */

function applyTheme(theme) {
  if (theme === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
    document.getElementById("themeToggle").textContent = "☀️";
  } else {
    document.documentElement.removeAttribute("data-theme");
    document.getElementById("themeToggle").textContent = "🌙";
  }
  localStorage.setItem(THEME_KEY, theme);
}

function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved) {
    applyTheme(saved);
  } else {
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(prefersDark ? "dark" : "light");
  }
}

/* ---------- Tabs ---------- */

function initTabs() {
  const tabs = document.querySelectorAll(".tab");
  const views = document.querySelectorAll(".view");

  tabs.forEach(tab => {
    tab.addEventListener("click", () => {
      tabs.forEach(t => t.classList.remove("active"));
      views.forEach(v => v.classList.remove("active"));
      tab.classList.add("active");
      document.getElementById("view-" + tab.dataset.view).classList.add("active");

      if (tab.dataset.view === "calendar") {
        document.getElementById("monthDetail").classList.add("hidden");
        document.getElementById("monthsGrid").classList.remove("hidden");
        closeDayDetail();
        renderCalendar();
      } else if (tab.dataset.view === "missed") {
        renderMissed();
      } else if (tab.dataset.view === "stats") {
        renderStats();
      } else {
        renderToday();
      }
    });
  });
}

/* ---------- Init ---------- */

function init() {
  loadState();
  initTheme();
  initTabs();

  document.getElementById("addHabitForm").addEventListener("submit", e => {
    e.preventDefault();
    const input = document.getElementById("habitInput");
    addHabit(input.value);
    input.value = "";
    input.focus();
  });

  document.getElementById("themeToggle").addEventListener("click", () => {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    applyTheme(isDark ? "light" : "dark");
  });

  document.getElementById("prevYear").addEventListener("click", () => {
    calendarYear--;
    document.getElementById("monthDetail").classList.add("hidden");
    document.getElementById("monthsGrid").classList.remove("hidden");
    closeDayDetail();
    renderCalendar();
  });

  document.getElementById("nextYear").addEventListener("click", () => {
    calendarYear++;
    document.getElementById("monthDetail").classList.add("hidden");
    document.getElementById("monthsGrid").classList.remove("hidden");
    closeDayDetail();
    renderCalendar();
  });

  document.getElementById("backToMonths").addEventListener("click", () => {
    document.getElementById("monthDetail").classList.add("hidden");
    document.getElementById("monthsGrid").classList.remove("hidden");
    closeDayDetail();
    renderCalendar();
  });

  document.getElementById("addTaskForm").addEventListener("submit", e => {
    e.preventDefault();
    const input = document.getElementById("taskInput");
    addTask(input.value);
    input.value = "";
    input.focus();
  });

  document.getElementById("closeDayDetail").addEventListener("click", closeDayDetail);

  const noteInput = document.getElementById("dayNoteInput");
  noteInput.addEventListener("input", () => saveNote(noteInput.value));

  renderToday();
  renderCalendar();
  renderMissed();
  renderStats();
}

document.addEventListener("DOMContentLoaded", init);