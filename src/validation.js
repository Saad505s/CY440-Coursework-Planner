// Require a nonblank title and enforce the 100-character limit.
function validateTitle(title) {
  return typeof title === "string" &&
    title.trim().length > 0 &&
    title.length <= 100;
}

// Compare real calendar dates in the same YYYY-MM-DD format.
function isCalendarDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(value + "T00:00:00Z");
  return !isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validateDueDate(dueDate, today) {
  return isCalendarDate(dueDate) && isCalendarDate(today) && dueDate >= today;
}

// Require a nonblank course name.
function validateCourse(courseName) {
  return typeof courseName === "string" && courseName.trim().length > 0;
}

// Keep the same result values for browser and Node callers.
function validateTask(title, courseName, dueDate, today) {
  if (validateTitle(title) && validateCourse(courseName) && validateDueDate(dueDate, today)) {
    return "valid";
  }
  return "error";
}

// Make the same validation available to Jest.
if (typeof module !== "undefined" && module.exports) {
  module.exports = { validateTitle, validateDueDate, validateCourse, validateTask };
}
