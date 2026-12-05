// validation.js
function validateTitle(title) {
    return title.length > 0;
}

function validateCourse(course) {
    return course.length > 0;
}

function isCalendarDate(dateString) {
    return !isNaN(Date.parse(dateString));
}

// This is what app.js is looking for!
function validateTask(title, course, dueDate, todayStr) {
    if (!title || !course || !dueDate) return "error";
    
    // Check if the new due date is in the past compared to today
    if (dueDate < todayStr) {
        return "error";
    }
    
    return "valid";
}
// Attach to window so app.js (which is a module) can access it
window.validateTask = validateTask;
window.validateTitle = validateTitle;
window.validateCourse = validateCourse;
window.isCalendarDate = isCalendarDate;