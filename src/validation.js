// validation.js
function validateTitle(title) {
    const trimmed = title.trim();
    return trimmed.length > 0 && trimmed.length <= 100;
}

function validateCourse(course) {
    return course.trim().length > 0;
}

// True only for a real date written as YYYY-MM-DD
function isCalendarDate(dateString) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString)) return false;
    const date = new Date(dateString + "T00:00:00Z");
    return !isNaN(date.getTime()) && date.toISOString().startsWith(dateString);
}

function validateDueDate(dueDate, todayStr) {
    return isCalendarDate(dueDate) && dueDate >= todayStr;
}

function validateTask(title, course, dueDate, todayStr) {
    const ok = validateTitle(title) &&
        validateCourse(course) &&
        validateDueDate(dueDate, todayStr);
    return ok ? "valid" : "error";
}

// Browser: attach to window so app.js can use these
if (typeof window !== "undefined") {
    window.validateTask = validateTask;
    window.validateTitle = validateTitle;
    window.validateCourse = validateCourse;
    window.isCalendarDate = isCalendarDate;
}

// Tests (Node): export the functions
if (typeof module !== "undefined") {
    module.exports = { validateTitle, validateCourse, isCalendarDate, validateDueDate, validateTask };
}