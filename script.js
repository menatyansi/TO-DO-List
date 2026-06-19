const TASKS_KEY = "taskflow.tasks";
const NOTES_KEY = "taskflow.reviewNotes";

const seedTasks = [
  {
    id: createId(),
    title: "Create project task list",
    due: today(),
    priority: "High",
    status: "todo",
    minutes: 30,
    workDone: "Outlined the main tasks and priorities.",
    createdAt: today(),
    completedAt: "",
  },
  {
    id: createId(),
    title: "Track work in progress",
    due: "",
    priority: "Medium",
    status: "progress",
    minutes: 75,
    workDone: "Started tracking current work and next actions.",
    createdAt: today(),
    completedAt: "",
  },
  {
    id: createId(),
    title: "Review completed items",
    due: "",
    priority: "Low",
    status: "done",
    minutes: 45,
    workDone: "Captured finished work for review.",
    createdAt: today(),
    completedAt: today(),
  },
];

let tasks = loadTasks();
let reviewNotes = loadReviewNotes();
let view = "list";
let reviewPeriod = "day";
let activeReviewKey = "";

const form = document.querySelector("#taskForm");
const template = document.querySelector("#taskTemplate");
const listView = document.querySelector("#listView");
const boardView = document.querySelector("#boardView");
const reviewView = document.querySelector("#reviewView");
const statusFilter = document.querySelector("#statusFilter");
const priorityFilter = document.querySelector("#priorityFilter");
const reviewDate = document.querySelector("#reviewDate");
const reviewNotesInput = document.querySelector("#reviewNotes");

reviewDate.value = today();

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(form);
  const title = data.get("title").trim();

  if (!title) return;

  tasks.unshift({
    id: createId(),
    title,
    due: data.get("due"),
    priority: data.get("priority"),
    status: "todo",
    minutes: Number(data.get("minutes")) || 0,
    workDone: data.get("workDone").trim(),
    createdAt: today(),
    completedAt: "",
  });

  form.reset();
  saveTasksAndRender();
});

document.querySelector("#resetFilters").addEventListener("click", () => {
  statusFilter.value = "all";
  priorityFilter.value = "all";
  render();
});

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    view = tab.dataset.view;
    document.querySelectorAll(".tab").forEach((item) => {
      item.classList.toggle("active", item === tab);
    });
    listView.classList.toggle("hidden", view !== "list");
    boardView.classList.toggle("hidden", view !== "board");
    reviewView.classList.toggle("hidden", view !== "review");
    render();
  });
});

document.querySelectorAll(".period-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    setReviewPeriod(tab.dataset.period);
    renderReview();
  });
});

statusFilter.addEventListener("change", render);
priorityFilter.addEventListener("change", render);
reviewDate.addEventListener("change", renderReview);
reviewNotesInput.addEventListener("input", () => {
  const key = getReviewKey();
  reviewNotes[key] = reviewNotesInput.value;
  localStorage.setItem(NOTES_KEY, JSON.stringify(reviewNotes));
  document.querySelector("#notesSaved").textContent = "Saved";
});

render();

function render() {
  updateStats();
  renderList();
  renderBoard();
  renderReview();
}

function renderList() {
  listView.replaceChildren();
  const visibleTasks = getVisibleTasks();

  if (!visibleTasks.length) {
    listView.append(emptyState("No matching tasks yet."));
    return;
  }

  visibleTasks.forEach((task) => listView.append(createTaskCard(task)));
}

function renderBoard() {
  const columns = {
    todo: document.querySelector("#todoColumn"),
    progress: document.querySelector("#progressColumn"),
    done: document.querySelector("#doneColumn"),
  };

  Object.values(columns).forEach((column) => column.replaceChildren());

  getVisibleTasks().forEach((task) => {
    columns[task.status].append(createTaskCard(task));
  });

  Object.entries(columns).forEach(([status, column]) => {
    if (!column.children.length) {
      column.append(emptyState(`No ${statusLabel(status).toLowerCase()} tasks.`));
    }
  });
}

function renderReview() {
  const range = getReviewRange();
  const finishedTasks = tasks.filter((task) => task.status === "done" && isWithinRange(task.completedAt, range));
  const createdTasks = tasks.filter((task) => isWithinRange(task.createdAt, range));
  const minutes = finishedTasks.reduce((total, task) => total + task.minutes, 0);
  const highPriority = finishedTasks.filter((task) => task.priority === "High").length;
  const noteKey = getReviewKey(range);

  document.querySelector("#reviewTitle").textContent = range.title;
  document.querySelector("#reviewRange").textContent = range.label;
  document.querySelector("#reviewCompleted").textContent = finishedTasks.length;
  document.querySelector("#reviewActive").textContent = createdTasks.length;
  document.querySelector("#reviewHours").textContent = formatMinutes(minutes);
  document.querySelector("#reviewHigh").textContent = highPriority;
  document.querySelector("#notesSaved").textContent = "Saved automatically";
  if (noteKey !== activeReviewKey) {
    activeReviewKey = noteKey;
    reviewNotesInput.value = reviewNotes[noteKey] || "";
  }

  renderPeriodDays(range);

  const reviewList = document.querySelector("#reviewList");
  reviewList.replaceChildren();

  if (!finishedTasks.length) {
    reviewList.append(emptyState("Completed tasks for this period will appear here."));
    return;
  }

  finishedTasks.forEach((task) => {
    const item = document.createElement("article");
    item.className = `review-item priority-${task.priority.toLowerCase()}`;
    item.innerHTML = `
      <h3></h3>
      <div class="meta"></div>
      <p></p>
    `;
    item.querySelector("h3").textContent = task.title;
    item.querySelector(".meta").append(
      pill(task.priority),
      pill(formatMinutes(task.minutes)),
      pill(`Done ${formatDate(task.completedAt)}`),
    );
    item.querySelector("p").textContent = task.workDone || "No work note recorded.";
    reviewList.append(item);
  });
}

function renderPeriodDays(range) {
  const panel = document.querySelector("#periodDaysPanel");
  const list = document.querySelector("#periodDays");
  const title = document.querySelector("#periodDaysTitle");
  const selectedValue = reviewDate.value || today();

  panel.classList.toggle("hidden", reviewPeriod === "day");
  list.replaceChildren();

  if (reviewPeriod === "day") return;

  title.textContent = reviewPeriod === "week" ? "Days in this week" : "Days in this month";

  getDatesInRange(range).forEach((date) => {
    const dateValue = toDateValue(date);
    const finishedCount = tasks.filter((task) => task.status === "done" && task.completedAt === dateValue).length;
    const createdCount = tasks.filter((task) => task.createdAt === dateValue).length;
    const minutes = tasks
      .filter((task) => task.status === "done" && task.completedAt === dateValue)
      .reduce((total, task) => total + task.minutes, 0);
    const button = document.createElement("button");

    button.className = "day-card";
    button.type = "button";
    button.classList.toggle("active", dateValue === selectedValue);
    button.classList.toggle("has-work", finishedCount > 0 || createdCount > 0 || minutes > 0);
    button.innerHTML = `
      <strong>${date.getDate()}</strong>
      <span>${weekdayName(date)}</span>
      <small>${shortMonthDate(date)}<br>${finishedCount} done &middot; ${createdCount} made &middot; ${formatMinutes(minutes)}</small>
    `;
    button.addEventListener("click", () => {
      reviewDate.value = dateValue;
      setReviewPeriod("day");
      renderReview();
    });

    list.append(button);
  });
}

function setReviewPeriod(period) {
  reviewPeriod = period;
  document.querySelectorAll(".period-tab").forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.period === period);
  });
}

function createTaskCard(task) {
  const card = template.content.firstElementChild.cloneNode(true);
  const title = card.querySelector("h3");
  const meta = card.querySelector(".meta");
  const status = card.querySelector(".status-select");
  const minutes = card.querySelector(".minutes-input");
  const workDone = card.querySelector(".work-input");
  const checkButton = card.querySelector(".check-btn");
  const deleteButton = card.querySelector(".delete-btn");
  const isDone = task.status === "done";

  card.classList.add(`priority-${task.priority.toLowerCase()}`);
  card.classList.toggle("done", isDone);
  card.classList.toggle("locked", isDone);
  title.textContent = task.title;
  status.value = task.status;
  status.disabled = isDone;
  checkButton.disabled = isDone;
  deleteButton.disabled = isDone;
  if (isDone) {
    checkButton.setAttribute("aria-label", "Completed task locked");
    deleteButton.setAttribute("aria-label", "Completed task cannot be deleted");
  }
  minutes.value = task.minutes || "";
  minutes.placeholder = "0 min";
  workDone.value = task.workDone || "";
  workDone.placeholder = "What got done?";

  meta.append(pill(task.priority));
  meta.append(pill(statusLabel(task.status)));
  meta.append(pill(formatMinutes(task.minutes)));
  meta.append(pill(`Created ${formatDate(task.createdAt)}`));
  if (task.due) meta.append(pill(`Due ${formatDate(task.due)}`));
  if (task.completedAt) meta.append(pill(`Completed ${formatDate(task.completedAt)}`));
  if (isDone) meta.append(pill("Locked"));

  checkButton.addEventListener("click", () => {
    setTaskStatus(task, task.status === "done" ? "todo" : "done");
    saveTasksAndRender();
  });

  status.addEventListener("change", () => {
    setTaskStatus(task, status.value);
    saveTasksAndRender();
  });

  minutes.addEventListener("change", () => {
    task.minutes = Math.max(0, Number(minutes.value) || 0);
    saveTasksAndRender();
  });

  workDone.addEventListener("change", () => {
    task.workDone = workDone.value.trim();
    saveTasksAndRender();
  });

  deleteButton.addEventListener("click", () => {
    if (task.status === "done") return;
    tasks = tasks.filter((item) => item.id !== task.id);
    saveTasksAndRender();
  });

  return card;
}

function setTaskStatus(task, status) {
  const wasDone = task.status === "done";

  if (wasDone && status !== "done") return;

  task.status = status;

  if (status === "done" && !wasDone) {
    task.completedAt = today();
  }

  if (status !== "done") {
    task.completedAt = "";
  }
}

function updateStats() {
  const totalMinutes = tasks.reduce((total, task) => total + task.minutes, 0);
  document.querySelector("#statTotal").textContent = tasks.length;
  document.querySelector("#statOpen").textContent = tasks.filter((task) => task.status !== "done").length;
  document.querySelector("#statDone").textContent = tasks.filter((task) => task.status === "done").length;
  document.querySelector("#statHours").textContent = formatMinutes(totalMinutes);
}

function getVisibleTasks() {
  return tasks.filter((task) => {
    const statusMatches = statusFilter.value === "all" || task.status === statusFilter.value;
    const priorityMatches = priorityFilter.value === "all" || task.priority === priorityFilter.value;
    return statusMatches && priorityMatches;
  });
}

function getReviewRange() {
  const selectedDate = parseLocalDate(reviewDate.value || today());

  if (reviewPeriod === "day") {
    return {
      start: selectedDate,
      end: selectedDate,
      title: formatDate(toDateValue(selectedDate)),
      label: "Daily work review",
    };
  }

  if (reviewPeriod === "week") {
    const start = new Date(selectedDate);
    const day = start.getDay() || 7;
    start.setDate(start.getDate() - day + 1);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);

    return {
      start,
      end,
      title: `${formatDate(toDateValue(start))} to ${formatDate(toDateValue(end))}`,
      label: "Weekly work review",
    };
  }

  const start = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
  const end = new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 0);

  return {
    start,
    end,
    title: new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(start),
    label: "Monthly work review",
  };
}

function getReviewKey(range = getReviewRange()) {
  return `${reviewPeriod}:${toDateValue(range.start)}:${toDateValue(range.end)}`;
}

function isWithinRange(value, range) {
  if (!value) return false;
  const date = parseLocalDate(value);
  return date >= stripTime(range.start) && date <= stripTime(range.end);
}

function getDatesInRange(range) {
  const dates = [];
  const current = stripTime(range.start);
  const end = stripTime(range.end);

  while (current <= end) {
    dates.push(new Date(current));
    current.setDate(current.getDate() + 1);
  }

  return dates;
}

function saveTasksAndRender() {
  localStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
  render();
}

function loadTasks() {
  const storedTasks = localStorage.getItem(TASKS_KEY);
  const parsedTasks = storedTasks ? JSON.parse(storedTasks) : seedTasks;

  return parsedTasks.map((task) => ({
    minutes: 0,
    workDone: "",
    createdAt: today(),
    completedAt: task.status === "done" ? today() : "",
    ...task,
  }));
}

function loadReviewNotes() {
  const storedNotes = localStorage.getItem(NOTES_KEY);
  return storedNotes ? JSON.parse(storedNotes) : {};
}

function emptyState(message) {
  const empty = document.createElement("p");
  empty.className = "empty";
  empty.textContent = message;
  return empty;
}

function pill(text) {
  const element = document.createElement("span");
  element.className = "pill";
  element.textContent = text;
  return element;
}

function statusLabel(status) {
  return {
    todo: "To do",
    progress: "In progress",
    done: "Done",
  }[status];
}

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(parseLocalDate(value));
}

function formatMinutes(value) {
  const minutes = Number(value) || 0;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;

  if (!hours) return `${remainder}m`;
  if (!remainder) return `${hours}h`;
  return `${hours}h ${remainder}m`;
}

function weekdayName(value) {
  return new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(value);
}

function shortMonthDate(value) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(value);
}

function parseLocalDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function stripTime(value) {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

function toDateValue(value) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function today() {
  return toDateValue(new Date());
}

function createId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
