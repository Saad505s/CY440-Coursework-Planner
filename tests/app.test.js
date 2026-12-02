const fs = require("node:fs");
const path = require("node:path");

// Provide just the browser controls the app uses so Jest needs no DOM dependency.
function element() {
  const listeners = {};
  return {
    value: "",
    textContent: "",
    hidden: false,
    children: [],
    classList: { toggle: jest.fn() },
    style: { setProperty: jest.fn() },
    setAttribute: jest.fn(),
    addEventListener(type, listener) { listeners[type] = listener; },
    fire(type, data = {}) { listeners[type]({ preventDefault() {}, ...data }); },
    append(...children) { this.children.push(...children); },
    appendChild(child) { this.append(child); },
    replaceChildren() { this.children = []; },
    focus: jest.fn()
  };
}

// Connect the app to controls named in the real HTML and a fresh browser store.
function openApp(storage = new Map()) {
  const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
  const controls = {};
  for (const tag of html.match(/<[^>]+ id="[^"]+"[^>]*>/g)) {
    const id = tag.match(/ id="([^"]+)"/)[1];
    controls[id] = element();
    controls[id].hidden = /\shidden(?=[\s>])/.test(tag);
  }
  const submit = element();
  controls.assignmentForm.querySelector = () => submit;
  const formFields = {
    assignmentForm: ["title", "course", "dueDate"],
    registerForm: ["registerEmail", "registerPassword"],
    loginForm: ["loginEmail", "loginPassword"]
  };
  for (const [form, fields] of Object.entries(formFields)) {
    controls[form].reset = () => fields.forEach(id => { controls[id].value = ""; });
  }

  global.document = { getElementById: id => controls[id], createElement: element };
  global.window = element();
  Object.defineProperty(global, "navigator", {
    configurable: true,
    value: { onLine: true }
  });
  global.localStorage = {
    getItem: jest.fn(key => storage.has(key) ? storage.get(key) : null),
    setItem: jest.fn((key, value) => storage.set(key, value))
  };
  global.validateTask = require("../src/validation").validateTask;
  jest.resetModules();
  require("../src/app");
  return { ...controls, submit, storage };
}

// Fill and submit the same forms students use.
function credentials(app, action, email, password) {
  if (action === "register" && app.registerPanel.hidden) {
    app.showRegisterButton.fire("click");
  } else if (action === "login" && app.loginPanel.hidden) {
    app.showLoginButton.fire("click");
  }
  app[action + "Email"].value = email;
  app[action + "Password"].value = password;
  app[action + "Form"].fire("submit");
}

function draft(app, title = "Homework", course = "CS111") {
  app.title.value = title;
  app.course.value = course;
  app.dueDate.value = app.dueDate.min;
}

function signIn(app, email = "student@example.com") {
  credentials(app, "register", email, "password123");
  credentials(app, "login", email, "password123");
}

// Start with login and return to it after cancelling or creating an account.
test("opens registration only on request and returns to login after signup", function() {
  const app = openApp();
  expect(app.loginPanel.hidden).toBe(false);
  expect(app.registerPanel.hidden).toBe(true);

  app.showRegisterButton.fire("click");
  expect(app.loginPanel.hidden).toBe(true);
  expect(app.registerPanel.hidden).toBe(false);
  expect(app.registerEmail.focus).toHaveBeenCalled();
  app.registerPassword.value = "abandoned draft";
  app.showLoginButton.fire("click");
  expect(app.loginPanel.hidden).toBe(false);
  expect(app.registerPanel.hidden).toBe(true);
  expect(app.registerPassword.value).toBe("");

  credentials(app, "register", "Student@Example.com", "1234567");
  expect(app.registerPanel.hidden).toBe(false);
  expect(app.registerMessage.textContent).toMatch(/at least 8/);
  credentials(app, "register", "Student@Example.com", "password123");
  expect(app.loginPanel.hidden).toBe(false);
  expect(app.registerPanel.hidden).toBe(true);
  expect(app.loginEmail.value).toBe("student@example.com");
  expect(app.loginPassword.focus).toHaveBeenCalled();
  expect(app.loginMessage.textContent).toMatch(/account created/i);
  expect(app.dashboard.hidden).toBe(true);
});

// Exercise account switching, including controls held from a previous session.
test("shows only the signed-in account's assignments", function() {
  const legacy = JSON.stringify([{ title: "Unowned", course: "CS111" }]);
  const app = openApp(new Map([["assignments", legacy]]));
  expect(app.dashboard.hidden).toBe(true);
  draft(app);
  app.assignmentForm.fire("submit");
  expect(localStorage.setItem).not.toHaveBeenCalled();

  credentials(app, "register", "student@example.com", "");
  expect(app.registerMessage.textContent).toMatch(/at least 8/);
  credentials(app, "register", "student@example.com", "1234567");
  expect(app.registerMessage.textContent).toMatch(/at least 8/);
  credentials(app, "login", "student@example.com", "bad");
  expect(app.dashboard.hidden).toBe(true);
  expect(app.loginMessage.textContent).toMatch(/invalid/i);
  signIn(app, "Student@Example.com");
  expect(app.dashboard.hidden).toBe(false);
  expect(app.auth.hidden).toBe(true);
  expect(app.assignmentList.children).toHaveLength(0);

  draft(app);
  app.assignmentForm.fire("submit");
  const firstRow = app.assignmentList.children[0];
  firstRow.children[1].children[0].fire("click");
  app.searchInput.value = "math";
  app.logoutButton.fire("click");
  expect(app.dashboard.hidden).toBe(true);
  expect(app.auth.hidden).toBe(false);
  expect(app.assignmentList.children).toHaveLength(0);
  expect(app.searchInput.value).toBe("");
  expect(app.title.value).toBe("");
  expect(app.submit.textContent).toBe("Add Assignment");

  credentials(app, "register", "student@example.com", "different");
  expect(app.registerMessage.textContent).toMatch(/already registered/);
  signIn(app, "second@example.com");
  expect(app.assignmentList.children).toHaveLength(0);
  firstRow.children[1].children[0].fire("click");
  firstRow.children[1].children[1].fire("click");
  expect(app.title.value).toBe("");
  draft(app, "Second account");
  app.assignmentForm.fire("submit");

  const reloaded = openApp(app.storage);
  expect(reloaded.dashboard.hidden).toBe(true);
  credentials(reloaded, "login", "student@example.com", "password123");
  expect(reloaded.assignmentList.children).toHaveLength(1);
  expect(reloaded.assignmentList.children[0].children[0].children[0].textContent).toBe("Homework");
  expect(reloaded.assignmentList.children[0].children[1].children[1].disabled).toBe(false);
  expect(reloaded.storage.get("assignments")).toBe(legacy);
});

// Check validation, retries, duplicate clicks, completion, and search together.
test("saves and edits the visible assignment without losing completion", function() {
  const app = openApp();
  signIn(app);
  draft(app, "   ");
  app.assignmentForm.fire("submit");
  expect(app.assignmentList.children).toHaveLength(0);

  draft(app);
  navigator.onLine = false;
  app.assignmentForm.fire("submit");
  expect(app.message.textContent).toMatch(/offline/);
  expect(app.title.value).toBe("Homework");
  navigator.onLine = true;
  localStorage.setItem.mockImplementationOnce(() => { throw new Error("Storage is full"); });
  app.assignmentForm.fire("submit");
  expect(app.message.textContent).toMatch(/could not save/i);
  expect(app.assignmentList.children).toHaveLength(0);

  app.assignmentForm.fire("submit");
  app.assignmentForm.fire("submit");
  expect(app.assignmentList.children).toHaveLength(1);
  draft(app, "Homework", "MATH101");
  app.assignmentForm.fire("submit");
  expect(app.assignmentList.children).toHaveLength(2);

  app.searchInput.value = " math ";
  app.searchInput.fire("input");
  expect(app.assignmentList.children.map(row => row.hidden)).toEqual([true, false]);
  app.assignmentList.children[1].children[1].children[1].fire("click");
  app.assignmentList.children[1].children[1].children[0].fire("click");
  draft(app, "Algebra", "MATH101");
  app.assignmentForm.fire("submit");
  expect(app.assignmentList.children.map(row => row.hidden)).toEqual([true, false]);
  expect(app.assignmentList.children[1].children[1].children[1].textContent).toBe("Completed");
  expect(app.assignmentList.children[1].children[1].children[1].disabled).toBe(true);

  app.searchInput.value = "missing";
  app.searchInput.fire("input");
  expect(app.emptyMessage.hidden).toBe(false);
  expect(app.emptyMessage.textContent).toMatch(/no assignments match/i);
  app.searchInput.value = "ALGEBRA";
  app.searchInput.fire("input");
  expect(app.assignmentList.children.map(row => row.hidden)).toEqual([true, false]);

  app.logoutButton.fire("click");
  credentials(app, "login", "student@example.com", "password123");
  expect(app.assignmentList.children[1].children[1].children[1].disabled).toBe(true);
});

// Verify a change from another tab is applied only to the current account.
test("refreshes an edited list when another tab saves to the same account", function() {
  const app = openApp();
  signIn(app);
  draft(app);
  app.assignmentForm.fire("submit");
  app.assignmentList.children[0].children[1].children[0].fire("click");

  window.fire("storage", { key: "studentTaskTrackerDraft:assignments:other@example.com" });
  expect(app.submit.textContent).toBe("Save Changes");
  const key = "studentTaskTrackerDraft:assignments:student@example.com";
  app.storage.set(key, "[]");
  window.fire("storage", { key });
  expect(app.submit.textContent).toBe("Add Assignment");
  expect(app.assignmentList.children).toHaveLength(0);

  app.storage.set(key, "invalid JSON");
  window.fire("storage", { key });
  expect(app.message.textContent).toMatch(/could not reload/i);
  app.logoutButton.fire("click");
  credentials(app, "login", "student@example.com", "password123");
  expect(app.dashboard.hidden).toBe(true);
  expect(app.loginMessage.textContent).toMatch(/could not open/i);
});

// Derive the charts and next deadline from this account, then clear them at logout.
test("updates the dashboard metrics when the account's assignments change", function() {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 10, 30, 12));

  try {
    const key = "studentTaskTrackerDraft:assignments:student@example.com";
    const tasks = [
      { title: "Past work", course: "CS111", dueDate: "2026-11-28" },
      { title: "Today's work", course: "MATH101", dueDate: "2026-11-30" },
      { title: "This week's work", course: "CS111", dueDate: "2026-12-06" },
      { title: "Future work", course: "CS111", dueDate: "2026-12-07" },
      { title: "Finished work", course: "CS111", dueDate: "2026-12-01", completed: true }
    ];
    const app = openApp(new Map([[key, JSON.stringify(tasks)]]));
    signIn(app);
    expect(app.accountEmail.textContent).toBe("student@example.com");
    expect(app.weekTotal.textContent).toBe("2");
    expect(app.weekChart.children.map(day => day.children[0].textContent))
      .toEqual(["1", "0", "0", "0", "0", "0", "1"]);
    expect(app.completionPercent.textContent).toBe("20%");
    expect(app.upcomingCount.textContent).toBe("3");
    expect(app.overdueCount.textContent).toBe("1");
    expect(app.nextTitle.textContent).toBe("Today's work");

    app.assignmentList.children[1].children[1].children[1].fire("click");
    expect(app.weekTotal.textContent).toBe("1");
    expect(app.completedCount.textContent).toBe("2");
    expect(app.completionPercent.textContent).toBe("40%");
    expect(app.nextTitle.textContent).toBe("This week's work");

    app.logoutButton.fire("click");
    expect(app.accountEmail.textContent).toBe("");
    expect(app.weekTotal.textContent).toBe("0");
    expect(app.completionPercent.textContent).toBe("0%");
    expect(app.nextTitle.textContent).toBe("Nothing upcoming");
  } finally {
    jest.useRealTimers();
  }
});
