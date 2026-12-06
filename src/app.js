// src/app.js
import { registerUser, loginUser, logoutUser, setupAuthListener, resetPassword } from './auth.js';
import { db } from './firebase.js';
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  getDocs,
  query,
  where
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// Views
const auth = document.getElementById("auth");
const dashboard = document.getElementById("dashboard");
const assignmentsPage = document.getElementById("assignmentsPage");

// Account forms
const registerPanel = document.getElementById("registerPanel");
const loginPanel = document.getElementById("loginPanel");
const registerForm = document.getElementById("registerForm");
const loginForm = document.getElementById("loginForm");
const registerEmail = document.getElementById("registerEmail");
const registerPassword = document.getElementById("registerPassword");
const loginEmail = document.getElementById("loginEmail");
const loginPassword = document.getElementById("loginPassword");
const registerMessage = document.getElementById("registerMessage");
const loginMessage = document.getElementById("loginMessage");

// Assignment editor (on the dashboard)
const form = document.getElementById("assignmentForm");
const titleInput = document.getElementById("title");
const courseInput = document.getElementById("course");
const dueDateInput = document.getElementById("dueDate");
const priorityInput = document.getElementById("priority");
const submitButton = form.querySelector('button[type="submit"]');
const editorTitle = document.getElementById("editorTitle");
const message = document.getElementById("message");

// Account header
const accountEmail = document.getElementById("accountEmail");
const accountInitial = document.getElementById("accountInitial");

// Dashboard widgets
const weekChart = document.getElementById("weekChart");
const completionRing = document.getElementById("completionRing");

// Dashboard quick view ("My Assignments" panel)
const quickSearchInput = document.getElementById("searchInput");
const quickList = document.getElementById("assignmentList");
const quickEmptyMessage = document.getElementById("emptyMessage");

// Assignments page
const pageSearchInput = document.getElementById("pageSearch");
const pageAssignmentList = document.getElementById("pageAssignmentList");
const pageEmptyMessage = document.getElementById("pageEmpty");
const filterButton = document.getElementById("filterBtn");
const filterMenu = document.getElementById("filterMenu");

// In-memory state
let currentUser = null;
let assignments = [];
let editingId = null;     // Firestore document ID of the assignment being edited
let priorityFilter = "All";

// ---------- Helpers ----------
// Format local calendar dates for validation and the rolling seven-day chart.
function dateKey(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

function today() {
  return dateKey(new Date());
}

const dueDateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" });
const weekdayFormat = new Intl.DateTimeFormat(undefined, { weekday: "short" });

function formatDueDate(value) {
  const date = new Date(value + "T00:00:00Z");
  return Number.isNaN(date.getTime()) ? value : dueDateFormat.format(date);
}

// Escape user-entered text before it goes into innerHTML.
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[ch]);
}

// Display feedback the same way on all forms.
function showMessage(element, text, isError = false) {
  element.textContent = text;
  element.classList.toggle("error", isError);
}

// Turn Firebase error codes into readable text.
const AUTH_ERRORS = {
  "auth/email-already-in-use": "An account with that email already exists.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/weak-password": "Password must be at least 6 characters.",
  "auth/invalid-credential": "Invalid email or password.",
  "auth/wrong-password": "Invalid email or password.",
  "auth/user-not-found": "Invalid email or password.",
  "auth/too-many-requests": "Too many attempts. Try again later.",
  "auth/network-request-failed": "Network error. Check your connection.",
  "auth/operation-not-allowed": "Email sign-in is not enabled for this project."
};

function friendlyAuthError(error, fallback = "Something went wrong. Please try again.") {
  return AUTH_ERRORS[error.code] || fallback;
}

// Shared search rule for the dashboard list and the assignments page.
function matchesSearch(task, searchTerm) {
  return task.title.toLowerCase().includes(searchTerm) ||
    task.course.toLowerCase().includes(searchTerm);
}

// ---------- Views ----------

// One place decides which view is visible. Called on login, logout, and hash changes.
function route() {
  const loggedIn = currentUser !== null;
  const onAssignments = location.hash === "#all-assignments";
  auth.hidden = loggedIn;
  dashboard.hidden = !loggedIn || onAssignments;
  if (assignmentsPage) {
  assignmentsPage.hidden = !loggedIn || !onAssignments;
}
}
window.addEventListener("hashchange", route);

// Show one account form at a time and clear feedback from the previous form.
function showAuthForm(showRegistration) {
  registerPanel.hidden = !showRegistration;
  loginPanel.hidden = showRegistration;
  showMessage(registerMessage, "");
  showMessage(loginMessage, "");
}

// ---------- Data ----------

// Fetch assignments from Firestore for the logged-in user.
async function fetchAssignments() {
  if (!currentUser) return;
  try {
    const q = query(collection(db, "assignments"), where("userId", "==", currentUser.uid));
    const snapshot = await getDocs(q);
    if (!currentUser) return; // Signed out while the request was running
    assignments = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
    renderAll();
  } catch (error) {
    console.error("Error fetching assignments:", error);
    showMessage(message, "Could not load assignments from the cloud.", true);
  }
}

// Run a Firestore write, show the result, and reload the list.
async function runWrite(write, successText) {
  try {
    await write();
    showMessage(message, successText);
    await fetchAssignments();
  } catch (error) {
    console.error("Error updating assignment:", error);
    showMessage(message, "Could not save to the cloud.", true);
  }
}

// ---------- Editor ----------

// Clear the draft after a save or when leaving an account.
function resetAssignmentForm() {
  editingId = null;
  form.reset(); // Also resets the priority dropdown to "No priority"
  dueDateInput.min = today();
  editorTitle.textContent = "New assignment";
  submitButton.textContent = "Add Assignment";
}

// Load an existing assignment into the editor form.
function startEditing(task) {
  editingId = task.id;
  titleInput.value = task.title;
  courseInput.value = task.course;
  dueDateInput.value = task.dueDate;
  priorityInput.value = task.priority || "";
  dueDateInput.min = ""; // Allow editing an overdue assignment
  editorTitle.textContent = "Edit assignment";
  submitButton.textContent = "Save Changes";
  showMessage(message, "");
  location.hash = "#assignmentEditor";
  route();
  titleInput.focus();
}

// ---------- Rendering ----------

// Redraw everything that depends on the assignment list.
function renderAll() {
  const sections = [renderOverview, renderQuickList, renderAssignments];
  for (const render of sections) {
    try {
      render();
    } catch (error) {
      console.error(`${render.name} failed:`, error);
    }
  }
}
// Update the dashboard stats from the current account's full assignment list.
function renderOverview() {
  const start = new Date();
  const days = new Map();
  for (let offset = 0; offset < 7; offset++) {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + offset);
    days.set(dateKey(date), { label: weekdayFormat.format(date), count: 0 });
  }

  let completed = 0;
  let overdue = 0;
  let upcoming = 0;
  let dueThisWeek = 0;
  let nextTask = null;
  const firstDay = dateKey(start);

  for (const task of assignments) {
    if (task.completed) {
      completed++;
    } else if (task.dueDate < firstDay) {
      overdue++;
    } else {
      upcoming++;
      if (!nextTask || task.dueDate < nextTask.dueDate) nextTask = task;

      const day = days.get(task.dueDate);
      if (day) {
        day.count++;
        dueThisWeek++;
      }
    }
  }

  document.getElementById("weekTotal").textContent = String(dueThisWeek);
  renderWeekChart(days, firstDay);
  renderCompletion(completed, upcoming, overdue);

  document.getElementById("nextTitle").textContent = nextTask ? nextTask.title : "Nothing upcoming";
  document.getElementById("nextDetails").textContent = nextTask
    ? nextTask.course + " · " + formatDueDate(nextTask.dueDate)
    : "Upcoming assignments will appear here.";
}

function renderWeekChart(days, firstDay) {
  weekChart.replaceChildren();
    const maxCount = Math.max(4, ...Array.from(days.values(), (day) => day.count));

  for (const [date, day] of days) {
    const item = document.createElement("li");
    item.classList.toggle("today", date === firstDay);
    item.setAttribute("aria-label", formatDueDate(date) + ": " + day.count + " due");

    const count = document.createElement("span");
    count.className = "bar-count";
    count.textContent = String(day.count);

    const track = document.createElement("span");
    track.className = "bar-track";
    if (day.count > 0) {
      const fill = document.createElement("span");
      fill.className = "bar-fill";
      fill.style.setProperty("--bar-fill", (day.count / maxCount * 100) + "%");
      track.appendChild(fill);
    }
    const label = document.createElement("span");
    label.className = "day-label";
    label.textContent = day.label;

    item.append(count, track, label);
    weekChart.appendChild(item);
  }
}

function renderCompletion(completed, upcoming, overdue) {
  const total = completed + upcoming + overdue;
  const completedPercent = total ? completed / total * 100 : 0;
  const upcomingEnd = total ? (completed + upcoming) / total * 100 : 0;

  completionRing.style.setProperty("--completed-end", completedPercent + "%");
  completionRing.style.setProperty("--upcoming-end", upcomingEnd + "%");
  completionRing.style.setProperty("--ring-end", total ? "100%" : "0%");
  document.getElementById("completionPercent").textContent = Math.round(completedPercent) + "%";
  document.getElementById("completedCount").textContent = String(completed);
  document.getElementById("upcomingCount").textContent = String(upcoming);
  document.getElementById("overdueCount").textContent = String(overdue);
}

// Apply or remove the strikethrough for a completed assignment's title.
function styleTitle(element, completed) {
  element.style.textDecoration = completed ? "line-through" : "";
  element.style.opacity = completed ? "0.6" : "";
}

// Dashboard quick view: one row per assignment, with a checkbox, sorted by due date.
function renderQuickList() {
  const searchTerm = quickSearchInput.value.trim().toLowerCase();

  const visible = assignments
    .filter((task) => matchesSearch(task, searchTerm))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  quickList.replaceChildren();
  for (const task of visible) {
    quickList.appendChild(createQuickRow(task));
  }

  quickEmptyMessage.hidden = visible.length > 0;
  quickEmptyMessage.textContent = assignments.length === 0
    ? "No assignments yet. Add your first assignment above!"
    : "No assignments match your search.";
}

function createQuickRow(task) {
  const li = document.createElement("li");
  li.className = "assignment-item";

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = Boolean(task.completed);
  checkbox.setAttribute("aria-label", "Mark " + task.title + " complete");
  checkbox.addEventListener("change", () => {
    const ref = doc(db, "assignments", task.id);
    runWrite(
      () => updateDoc(ref, { completed: checkbox.checked }),
      checkbox.checked ? "Marked complete." : "Marked incomplete."
    );
  });

  const details = document.createElement("div");
  details.className = "assignment-details";

  const title = document.createElement("span");
  title.className = "assignment-title";
  title.textContent = task.title;
  styleTitle(title, task.completed);

  const course = document.createElement("span");
  course.className = "assignment-course";
  course.textContent = task.course;

  const date = document.createElement("time");
  date.className = "assignment-date";
  date.dateTime = task.dueDate;
  date.textContent = formatDueDate(task.dueDate);

  const priority = document.createElement("span");
  priority.className = "pill " + (task.priority ? task.priority.toLowerCase() : "unset");
  priority.textContent = task.priority || "No priority";

  details.append(title, course, date, priority);
  li.append(checkbox, details);
  return li;
}

// Build one table row for the assignments page, with its menus and handlers.
function createAssignmentRow(task) {
  const tr = document.createElement("tr");

  const priority = task.priority || "";
  const priorityClass = priority ? priority.toLowerCase() : "unset";
  const priorityText = priority || "Set priority";
  const completeText = task.completed ? "Mark incomplete" : "Mark complete";

  tr.innerHTML = `
    <td class="task-title" style="font-weight: 500;">${escapeHtml(task.title)}</td>
    <td><span class="pill">${escapeHtml(task.course)}</span></td>
    <td>
      <div class="dropdown">
        <span class="pill ${priorityClass} priority-trigger">${escapeHtml(priorityText)}</span>
        <div class="dropdown-content priority-menu">
          <button type="button" data-val="High">High</button>
          <button type="button" data-val="Medium">Medium</button>
          <button type="button" data-val="Low">Low</button>
        </div>
      </div>
    </td>
    <td style="color: #666;">${escapeHtml(formatDueDate(task.dueDate))}</td>
    <td>
      <div class="dropdown">
        <button class="dots-btn" type="button" aria-label="Assignment actions">⋮</button>
        <div class="dropdown-content action-menu">
          <button class="complete-btn" type="button">${completeText}</button>
          <button class="edit-btn" type="button">Edit</button>
          <button class="delete-btn" type="button" style="color: red;">Delete</button>
        </div>
      </div>
    </td>
  `;

  styleTitle(tr.querySelector(".task-title"), task.completed);

  // Priority menu
  const priorityMenu = tr.querySelector(".priority-menu");
  tr.querySelector(".priority-trigger").addEventListener("click", (e) => {
    e.stopPropagation();
    priorityMenu.classList.toggle("show");
  });
  priorityMenu.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ref = doc(db, "assignments", task.id);
      runWrite(() => updateDoc(ref, { priority: btn.dataset.val }), "Priority updated.");
    });
  });

  // Actions menu
  const actionMenu = tr.querySelector(".action-menu");
  tr.querySelector(".dots-btn").addEventListener("click", (e) => {
    e.stopPropagation();
    actionMenu.classList.toggle("show");
  });

  tr.querySelector(".complete-btn").addEventListener("click", () => {
    const ref = doc(db, "assignments", task.id);
    runWrite(
      () => updateDoc(ref, { completed: !task.completed }),
      task.completed ? "Marked incomplete." : "Marked complete."
    );
  });

  tr.querySelector(".edit-btn").addEventListener("click", () => {
    actionMenu.classList.remove("show");
    startEditing(task);
  });

  tr.querySelector(".delete-btn").addEventListener("click", () => {
    if (!confirm("Delete this assignment?")) return;
    runWrite(() => deleteDoc(doc(db, "assignments", task.id)), "Assignment deleted.");
  });

  return tr;
}

// Render the assignments page table from the current search and priority filter.
function renderAssignments() {
  if (!pageAssignmentList || !pageEmptyMessage) return;

  const searchTerm = pageSearchInput ? pageSearchInput.value.trim().toLowerCase() : "";

  const visible = assignments.filter((task) => {
     const matchesPriority = priorityFilter === "All" ||
      (priorityFilter === "Overdue"
        ? !task.completed && task.dueDate < today()
        : task.priority === priorityFilter);
    return matchesSearch(task, searchTerm) && matchesPriority;
  });

  pageAssignmentList.replaceChildren();
  for (const task of visible) {
    pageAssignmentList.appendChild(createAssignmentRow(task));
  }

  pageEmptyMessage.hidden = visible.length > 0;
  pageEmptyMessage.textContent = assignments.length === 0
    ? "No assignments yet. Add one from the overview."
    : "No assignments match your search or filter.";

  if (filterButton) {
    filterButton.textContent = priorityFilter === "All"
      ? "Filter ▾"
      : "Filter: " + priorityFilter + " ▾";
  }
}

// ---------- Event listeners ----------

// Close open dropdowns when clicking anywhere else.
window.addEventListener("click", () => {
  document.querySelectorAll(".dropdown-content.show").forEach((menu) => {
    menu.classList.remove("show");
  });
});

// Filter menu
if (filterButton && filterMenu) {
  filterButton.addEventListener("click", (e) => {
    e.stopPropagation();
    filterMenu.classList.toggle("show");
  });

  filterMenu.querySelectorAll("button[data-priority]").forEach((btn) => {
    btn.addEventListener("click", () => {
      priorityFilter = btn.dataset.priority;
      filterMenu.classList.remove("show");
      renderAssignments();
    });
  });
}

// Search on the dashboard and on the assignments page
if (quickSearchInput) {
  quickSearchInput.addEventListener("input", renderQuickList);
}
if (pageSearchInput) {
  pageSearchInput.addEventListener("input", renderAssignments);
}

// Save assignment (add or edit)
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentUser) return;

  const title = titleInput.value.trim();
  const course = courseInput.value.trim();
  const dueDate = dueDateInput.value;
  const priority = priorityInput ? priorityInput.value : ""; // "" means no priority

  // validation.js loads before app.js, so its functions are available here.
  let isValid;
  if (editingId) {
      isValid = window.validateTitle(title) && window.validateCourse(course) && window.isCalendarDate(dueDate);
  } else {
      isValid = window.validateTask(title, course, dueDate, today()) === "valid";
  } 

  if (!isValid) {
    showMessage(message, "Please enter a valid title, course, and due date. New due dates can't be in the past.", true);
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "Saving...";

  try {
    if (editingId) {
      await updateDoc(doc(db, "assignments", editingId), { title, course, dueDate, priority });
      showMessage(message, "Assignment updated.");
    } else {
      await addDoc(collection(db, "assignments"), {
        title,
        course,
        dueDate,
        priority,
        completed: false,
        userId: currentUser.uid
      });
      showMessage(message, "Assignment added.");
    }

    resetAssignmentForm();
    await fetchAssignments();
  } catch (error) {
    console.error("Error saving assignment:", error);
    showMessage(message, "Could not save to the cloud.", true);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = editingId ? "Save Changes" : "Add Assignment";
  }
}); 

// Switch between login and register
document.getElementById("showRegisterButton").addEventListener("click", () => {
  loginPassword.value = "";
  showAuthForm(true);
  registerEmail.focus();
});

document.getElementById("showLoginButton").addEventListener("click", () => {
  registerForm.reset();
  showAuthForm(false);
  loginEmail.focus();
});

// FORGOT PASSWORD
document.getElementById("forgotPasswordButton").addEventListener("click", async () => {
  const email = loginEmail.value.trim().toLowerCase();

  if (!email) {
    showMessage(loginMessage, "Enter your email address first.", true);
    loginEmail.focus();
    return;
  }

  try {
    await resetPassword(email);
    showMessage(loginMessage, "If an account exists for that email, a reset link has been sent.");
  } catch (error) {
    showMessage(loginMessage, friendlyAuthError(error), true);
  }
});

// REGISTER
registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (currentUser || registerPanel.hidden) return;

  const email = registerEmail.value.trim().toLowerCase();
  const password = registerPassword.value;

  if (!email || password.length < 8) {
    showMessage(registerMessage, "Enter an email and a password of at least 8 characters.", true);
    return;
  }

  try {
    const username = email.split("@")[0];
    // Firebase signs the new user in, so the auth listener switches to the dashboard.
    await registerUser(email, password, username);
    registerForm.reset();
  } catch (error) {
    showMessage(registerMessage, friendlyAuthError(error), true);
  }
});

// LOGIN
loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (currentUser || loginPanel.hidden) return;

  const email = loginEmail.value.trim().toLowerCase();
  const password = loginPassword.value;

  try {
    // The auth listener handles the view change.
    await loginUser(email, password);
    loginForm.reset();
    registerForm.reset();
  } catch (error) {
    showMessage(loginMessage, friendlyAuthError(error, "Invalid email or password."), true);
  }
});

// LOGOUT
document.getElementById("logoutButton").addEventListener("click", () => {
  logoutUser();
});

// AUTH STATE: decides the initial view and reacts to login and logout.
setupAuthListener(
  (user) => {
    currentUser = user;
    accountEmail.textContent = user.email;
    accountInitial.textContent = user.email.charAt(0).toUpperCase();

    resetAssignmentForm();
    showMessage(message, "");
    route();
    fetchAssignments();

    if (!dashboard.hidden) {
      document.getElementById("overviewHeading").focus({ preventScroll: true });
    }
  },
  () => {
    currentUser = null;
    assignments = [];
    editingId = null;
    priorityFilter = "All";
    accountEmail.textContent = "";
    accountInitial.textContent = "";
    if (quickSearchInput) {
  quickSearchInput.value = "";
}
if (pageSearchInput) {
  pageSearchInput.value = "";
}

    resetAssignmentForm();
    renderAll();
    showMessage(message, "");

    route();
    showAuthForm(false);
    loginEmail.focus();
  }
);
