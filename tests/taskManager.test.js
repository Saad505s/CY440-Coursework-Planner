const { addTask } = require("../src/taskManager");
const { validateTask } = require("../src/validation");

// Use fixed calendar dates so the tests work on any day.
const today = "2026-11-09";
const task = { title: "Math homework", courseName: "MATH101", dueDate: "2026-11-10" };

// Check the existing validation rules and boundary examples.
test.each([
  ["valid assignment", {}, "saved"],
  ["missing title", { title: "" }, "error"],
  ["spaces-only title", { title: "   " }, "error"],
  ["one-character title", { title: "A" }, "saved"],
  ["100-character title", { title: "A".repeat(100) }, "saved"],
  ["101-character title", { title: "A".repeat(101) }, "error"],
  ["empty course", { courseName: "" }, "error"],
  ["spaces-only course", { courseName: "   " }, "error"],
  ["missing due date", { dueDate: "" }, "error"],
  ["past due date", { dueDate: "2026-11-08" }, "error"],
  ["due today", { dueDate: today }, "saved"],
  ["impossible date", { dueDate: "2027-02-30" }, "error"],
  ["invalid date text", { dueDate: "tomorrow" }, "error"],
  ["wrong date format", { dueDate: "2026-11-9" }, "error"]
])("%s", function(label, changes, expected) {
  const input = { ...task, ...changes };
  const result = addTask([], input, "request", [], true, today);
  expect(result).toEqual(expected === "saved"
    ? { tasks: [input], processedIds: ["request"], result: "saved" }
    : { tasks: [], processedIds: [], result: "error" });
  expect(validateTask(input.title, input.courseName, input.dueDate, today))
    .toBe(expected === "saved" ? "valid" : "error");
});

// Keep an offline request available for a retry.
test("retries the same request after reconnecting", function() {
  const offline = addTask([], task, "request", [], false, today);
  expect(offline).toEqual({ tasks: [], processedIds: [], result: "error" });
  const retry = addTask(offline.tasks, task, "request", offline.processedIds, true, today);
  expect(retry).toEqual({ tasks: [task], processedIds: ["request"], result: "saved" });
});

// Tell a repeated request apart from a separate assignment with the same title.
test("saves each request only once and accepts identical titles", function() {
  const first = addTask([], task, "first", [], true, today);
  const duplicate = addTask(first.tasks, task, "first", first.processedIds, true, today);
  expect(duplicate).toEqual({ tasks: [task], processedIds: ["first"], result: "already saved" });

  const second = addTask(first.tasks, { ...task }, "second", first.processedIds, true, today);
  expect(second).toEqual({ tasks: [task, task], processedIds: ["first", "second"], result: "saved" });
  expect(first.tasks).toEqual([task]);
});
