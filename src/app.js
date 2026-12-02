// Find the account forms, assignment dashboard, and their controls.
const auth = document.getElementById("auth");
const dashboard = document.getElementById("dashboard");
const registerPanel = document.getElementById("registerPanel");
const loginPanel = document.getElementById("loginPanel");
const registerForm = document.getElementById("registerForm");
const loginForm = document.getElementById("loginForm");
const registerEmail = document.getElementById("registerEmail");
const loginEmail = document.getElementById("loginEmail");
const loginPassword = document.getElementById("loginPassword");
const form = document.getElementById("assignmentForm");
const titleInput = document.getElementById("title");
const courseInput = document.getElementById("course");
const dueDateInput = document.getElementById("dueDate");
const submitButton = form.querySelector('button[type="submit"]');
const editorTitle = document.getElementById("editorTitle");
const accountEmail = document.getElementById("accountEmail");
const accountInitial = document.getElementById("accountInitial");
const weekChart = document.getElementById("weekChart");
const completionRing = document.getElementById("completionRing");
const searchInput = document.getElementById("searchInput");
const assignmentList = document.getElementById("assignmentList");
const emptyMessage = document.getElementById("emptyMessage");
const message = document.getElementById("message");
const registerMessage = document.getElementById("registerMessage");
const loginMessage = document.getElementById("loginMessage");

// Keep the signed-in account and its current form state in memory.
let currentUser = null;
let assignments = [];
let editingIndex = null;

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

// Format saved date-only values without shifting their day by time zone.
const dueDateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" });
const weekdayFormat = new Intl.DateTimeFormat(undefined, { weekday: "short" });

function formatDueDate(value) {
    const date = new Date(value + "T00:00:00Z");
    return Number.isNaN(date.getTime()) ? value : dueDateFormat.format(date);
}

// Display feedback the same way on all three forms.
function showMessage(element, text, isError = false) {
    element.textContent = text;
    element.classList.toggle("error", isError);
}

// Use separate storage keys for each account and its assignments.
function accountKey(email) {
    return "studentTaskTrackerDraft:account:" + email;
}

function assignmentKey(email) {
    return "studentTaskTrackerDraft:assignments:" + email;
}

function loadAssignments(email) {
    const tasks = JSON.parse(localStorage.getItem(assignmentKey(email)) || "[]");
    if (!Array.isArray(tasks)) {
        throw new Error("Invalid assignment list");
    }
    return tasks;
}

// Clear the draft after a successful save or when leaving an account.
function resetAssignmentForm() {
    editingIndex = null;
    form.reset();
    dueDateInput.min = today();
    editorTitle.textContent = "New assignment";
    submitButton.textContent = "Add Assignment";
}

// Keep the existing rows when searching so typing stays responsive.
function filterAssignments() {
    const query = searchInput.value.trim().toLowerCase();
    let matches = 0;
    assignments.forEach(function(task, index) {
        const isMatch = task.title.toLowerCase().includes(query) ||
            task.course.toLowerCase().includes(query);
        assignmentList.children[index].hidden = !isMatch;
        if (isMatch) matches++;
    });
    emptyMessage.hidden = matches > 0;
    emptyMessage.textContent = assignments.length === 0
        ? "No assignments yet. Add your first assignment above!"
        : "No assignments match your search.";
}

// Update the dashboard from the current account's full assignment list.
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

// Give each date a bar scaled to the busiest day in the chart.
function renderWeekChart(days, firstDay) {
    weekChart.replaceChildren();
    const maxCount = Math.max(1, ...Array.from(days.values(), day => day.count));

    for (const [date, day] of days) {
        const item = document.createElement("li");
        item.classList.toggle("today", date === firstDay);
        item.setAttribute("aria-label", formatDueDate(date) + ": " + day.count + " due");

        const count = document.createElement("span");
        count.className = "bar-count";
        count.textContent = String(day.count);

        const track = document.createElement("span");
        track.className = "bar-track";
        const fill = document.createElement("span");
        fill.className = "bar-fill";
        fill.style.setProperty("--bar-fill", (day.count / maxCount * 100) + "%");
        track.appendChild(fill);

        const label = document.createElement("span");
        label.className = "day-label";
        label.textContent = day.label;

        item.append(count, track, label);
        weekChart.appendChild(item);
    }
}

// Set the ring boundaries and keep the same totals available as text.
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

// Build the columns with text nodes so student input stays plain text.
function createAssignmentDetails(task) {
    const details = document.createElement("div");
    details.className = "assignment-details";

    const title = document.createElement("span");
    title.className = "assignment-title";
    title.textContent = task.title;

    const course = document.createElement("span");
    course.className = "assignment-course";
    course.textContent = task.course;

    const date = document.createElement("time");
    date.className = "assignment-date";
    date.dateTime = task.dueDate;
    date.textContent = formatDueDate(task.dueDate);

    details.append(title, course, date);
    return details;
}


// Use the same rendering code for login, creation, edits, and completion.
function renderAssignments() {
    assignmentList.replaceChildren();
    const displayedAssignments = assignments;

    assignments.forEach(function(task, index) {
        const item = document.createElement("li");
        const details = createAssignmentDetails(task);
        item.classList.toggle("completed", Boolean(task.completed));

        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.className = "button secondary";
        editButton.textContent = "Edit";
        editButton.addEventListener("click", function() {
            if (!currentUser || assignments !== displayedAssignments) return;

            // Fill the form with the selected assignment.
            editingIndex = index;
            titleInput.value = task.title;
            courseInput.value = task.course;
            dueDateInput.value = task.dueDate;
            dueDateInput.min = today();
            editorTitle.textContent = "Edit assignment";
            submitButton.textContent = "Save Changes";
            showMessage(message, "");
            titleInput.focus();
        });

        const completeButton = document.createElement("button");
        completeButton.type = "button";
        completeButton.className = "button complete-button";
        completeButton.textContent = task.completed ? "Completed" : "Complete";
        completeButton.disabled = Boolean(task.completed);
        completeButton.addEventListener("click", function() {
            if (!currentUser || assignments !== displayedAssignments || task.completed) return;

            // Save a copy so a failed write leaves the visible status unchanged.
            const updated = [...assignments];
            updated[index] = { ...task, completed: true };
            if (saveAssignments(updated)) {
                showMessage(message, "Assignment completed.");
            }
        });

        const actions = document.createElement("div");
        actions.className = "assignment-actions";
        actions.append(editButton, completeButton);
        item.append(details, actions);
        assignmentList.appendChild(item);
    });

    filterAssignments();
    renderOverview();
}

// Update the visible list only after the browser accepts the save.
function saveAssignments(updated) {
    if (navigator.onLine === false) {
        showMessage(message, "You are offline. Reconnect and try saving again.", true);
        return false;
    }

    try {
        localStorage.setItem(assignmentKey(currentUser), JSON.stringify(updated));
    } catch {
        showMessage(message, "Could not save your assignments. Please try again.", true);
        return false;
    }

    assignments = updated;
    renderAssignments();
    return true;
}

// Save the current draft. Resetting it after success prevents a repeated click
// from saving it twice while allowing a new assignment with the same title.
form.addEventListener("submit", function(event) {
    event.preventDefault();
    if (!currentUser) return;

    const title = titleInput.value;
    const course = courseInput.value;
    const dueDate = dueDateInput.value;
    const previous = editingIndex === null ? null : assignments[editingIndex];
    if (validateTask(title, course, dueDate, today()) === "error") {
        showMessage(message, "Please enter a valid title, course, and due date.", true);
        return;
    }

    const updated = [...assignments];
    if (previous) {
        updated[editingIndex] = { ...previous, title, course, dueDate };
    } else {
        updated.push({ title, course, dueDate, completed: false });
    }

    if (saveAssignments(updated)) {
        resetAssignmentForm();
        showMessage(message, previous ? "Assignment updated." : "Assignment added.");
    }
});

searchInput.addEventListener("input", function() {
    assignmentList.scrollTop = 0;
    filterAssignments();
});

// Show one account form at a time and clear feedback from the previous form.
function showAuthForm(showRegistration) {
    registerPanel.hidden = !showRegistration;
    loginPanel.hidden = showRegistration;
    showMessage(registerMessage, "");
    showMessage(loginMessage, "");
}

document.getElementById("showRegisterButton").addEventListener("click", function() {
    loginPassword.value = "";
    showAuthForm(true);
    registerEmail.focus();
});

document.getElementById("showLoginButton").addEventListener("click", function() {
    registerForm.reset();
    showAuthForm(false);
    loginEmail.focus();
});

// Register a demo account in this browser. The stored password is demo-only.
registerForm.addEventListener("submit", function(event) {
    event.preventDefault();
    if (currentUser || registerPanel.hidden) return;

    const email = registerEmail.value.trim().toLowerCase();
    const password = document.getElementById("registerPassword").value;
    if (!email || password.length < 8) {
        showMessage(registerMessage, "Enter an email and a password of at least 8 characters.", true);
        return;
    }

    try {
        if (localStorage.getItem(accountKey(email)) !== null) {
            showMessage(registerMessage, "Email already registered.", true);
            return;
        }
        localStorage.setItem(accountKey(email), password);
    } catch {
        showMessage(registerMessage, "Could not register. Please try again.", true);
        return;
    }

    // Return to login with the new email ready for sign-in.
    registerForm.reset();
    showAuthForm(false);
    loginEmail.value = email;
    showMessage(loginMessage, "Account created. You can now log in.");
    loginPassword.focus();
});

// Open the dashboard only after checking the password and loading this account.
loginForm.addEventListener("submit", function(event) {
    event.preventDefault();
    if (currentUser || loginPanel.hidden) return;

    const email = loginEmail.value.trim().toLowerCase();
    const password = loginPassword.value;
    try {
        if (!email || !password || localStorage.getItem(accountKey(email)) !== password) {
            showMessage(loginMessage, "Invalid email or password.", true);
            return;
        }
        assignments = loadAssignments(email);
    } catch {
        showMessage(loginMessage, "Could not open your account. Check browser storage and try again.", true);
        return;
    }

    currentUser = email;
    accountEmail.textContent = email;
    accountInitial.textContent = email[0].toUpperCase();
    loginForm.reset();
    registerForm.reset();
    showMessage(loginMessage, "");
    showMessage(registerMessage, "");
    resetAssignmentForm();
    renderAssignments();
    auth.hidden = true;
    dashboard.hidden = false;
    document.getElementById("overviewHeading").focus({ preventScroll: true });
});

// Clear the previous account's rows, messages, search, and draft on logout.
document.getElementById("logoutButton").addEventListener("click", function() {
    currentUser = null;
    accountEmail.textContent = "";
    accountInitial.textContent = "";
    assignments = [];
    searchInput.value = "";
    resetAssignmentForm();
    renderAssignments();
    showMessage(message, "");
    dashboard.hidden = true;
    auth.hidden = false;
    showAuthForm(false);
    showMessage(loginMessage, "Logged out.");
    loginEmail.focus();
});

// Refresh the current list if the same account saves in another tab.
window.addEventListener("storage", function(event) {
    if (!currentUser || event.key !== assignmentKey(currentUser)) return;

    try {
        assignments = loadAssignments(currentUser);
        const wasEditing = editingIndex !== null;
        if (wasEditing) resetAssignmentForm();
        renderAssignments();
        if (wasEditing) showMessage(message, "Assignments changed in another tab. Open the assignment again.");
    } catch {
        showMessage(message, "Could not reload assignments from browser storage.", true);
    }
});
