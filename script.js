"use strict";

const STORAGE_KEY = "classroll-attendance-v1";
const studentForm = document.getElementById("studentForm");
const studentTableBody = document.getElementById("studentTableBody");
const emptyStudents = document.getElementById("emptyStudents");
const attendanceDate = document.getElementById("attendanceDate");
const toast = document.getElementById("toast");

let state = loadState();
let toastTimer;

function todayAsInputValue() {
  const now = new Date();
  const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 10);
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return { students: [], attendance: {} };

    const parsed = JSON.parse(saved);
    if (!parsed || !Array.isArray(parsed.students) || !parsed.attendance || typeof parsed.attendance !== "object" || Array.isArray(parsed.attendance)) {
      throw new Error("Saved attendance data has an invalid format.");
    }

    return { students: parsed.students, attendance: parsed.attendance };
  } catch (error) {
    window.alert(`Could not load saved attendance data. ${error.message}`);
    return { students: [], attendance: {} };
  }
}

function persist(nextState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
    return true;
  } catch (error) {
    showToast(`Could not save your changes: ${error.message}`, true);
    return false;
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function getStudentStats(student) {
  let present = 0;
  let absent = 0;

  Object.values(state.attendance).forEach((classRecord) => {
    const status = classRecord && classRecord[student.id];
    if (status === "present") present += 1;
    if (status === "absent") absent += 1;
  });

  const total = present + absent;
  return { present, absent, total, percentage: total ? Math.round((present / total) * 100) : 0 };
}

function formatDate(dateString) {
  if (!dateString) return "Selected date";
  return new Date(`${dateString}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

function showToast(message, isError) {
  window.clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.toggle("error", Boolean(isError));
  toast.classList.add("visible");
  toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 3000);
}

function render() {
  const selectedDate = attendanceDate.value;
  const todaysAttendance = state.attendance[selectedDate] || {};
  const initials = (name) => name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase();

  studentTableBody.innerHTML = state.students.map((student, index) => {
    const stats = getStudentStats(student);
    const status = todaysAttendance[student.id] || "";
    const statusClass = status ? `status-${status}` : "";
    const avatarColor = `color-${index % 4}`;

    return `
      <tr>
        <td><div class="student-cell"><span class="student-avatar ${avatarColor}">${escapeHtml(initials(student.name))}</span><span>${escapeHtml(student.name)}</span></div></td>
        <td>${escapeHtml(student.registerNumber)}</td>
        <td>${escapeHtml(student.department)}</td>
        <td>Year ${escapeHtml(student.year)}</td>
        <td class="attendance-cell"><div class="percentage"><span class="percentage-track"><span class="percentage-fill" style="width:${stats.percentage}%"></span></span><span class="percentage-value">${stats.percentage}% <span aria-label="attendance">(${stats.present}/${stats.total})</span></span></div></td>
        <td>
          <label class="visually-hidden" for="status-${escapeHtml(student.id)}">Attendance for ${escapeHtml(student.name)}</label>
          <select class="status-select ${statusClass}" id="status-${escapeHtml(student.id)}" data-student-id="${escapeHtml(student.id)}">
            <option value="" ${status ? "" : "selected"} disabled>Choose status</option>
            <option value="present" ${status === "present" ? "selected" : ""}>Present</option>
            <option value="absent" ${status === "absent" ? "selected" : ""}>Absent</option>
          </select>
        </td>
        <td><button class="delete-button" type="button" data-delete-id="${escapeHtml(student.id)}" aria-label="Remove ${escapeHtml(student.name)}" title="Remove student">×</button></td>
      </tr>`;
  }).join("");

  emptyStudents.classList.toggle("visible", state.students.length === 0);
  studentTableBody.closest("table").style.display = state.students.length ? "table" : "none";
  document.getElementById("studentCount").textContent = state.students.length;
  document.getElementById("registerDateLabel").textContent = `${formatDate(selectedDate)} register`;

  const presentToday = state.students.filter((student) => todaysAttendance[student.id] === "present").length;
  const absentToday = state.students.filter((student) => todaysAttendance[student.id] === "absent").length;
  document.getElementById("presentCount").textContent = presentToday;
  document.getElementById("absentCount").textContent = absentToday;

  const classDates = Object.keys(state.attendance);
  const totalPresent = state.students.reduce((sum, student) => sum + getStudentStats(student).present, 0);
  const totalAbsent = state.students.reduce((sum, student) => sum + getStudentStats(student).absent, 0);
  const totalEntries = totalPresent + totalAbsent;

  document.getElementById("classCount").textContent = classDates.length;
  document.getElementById("reportClassCount").textContent = classDates.length;
  document.getElementById("reportPresentCount").textContent = totalPresent;
  document.getElementById("reportAbsentCount").textContent = totalAbsent;
  document.getElementById("overallPercentage").textContent = totalEntries ? `${Math.round((totalPresent / totalEntries) * 100)}%` : "—";
}

studentForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(studentForm);
  const student = {
    id: window.crypto && typeof window.crypto.randomUUID === "function"
      ? window.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    name: String(formData.get("name")).trim(),
    registerNumber: String(formData.get("registerNumber")).trim(),
    department: String(formData.get("department")).trim(),
    year: String(formData.get("year"))
  };

  const missingField = [
    ["name", student.name],
    ["registerNumber", student.registerNumber],
    ["department", student.department]
  ].find(([, value]) => !value);
  if (missingField) {
    showToast("Please enter a value for each student detail.", true);
    document.getElementById(missingField[0] === "name" ? "studentName" : missingField[0]).focus();
    return;
  }

  const duplicateRegisterNumber = state.students.some((existing) =>
    existing.registerNumber.toLocaleLowerCase() === student.registerNumber.toLocaleLowerCase()
  );
  if (duplicateRegisterNumber) {
    showToast("That register number is already in the class roster.", true);
    document.getElementById("registerNumber").focus();
    return;
  }

  const nextState = { ...state, students: [...state.students, student] };
  if (!persist(nextState)) return;
  state = nextState;
  studentForm.reset();
  render();
  showToast(`${student.name} was added to the class.`);
});

document.getElementById("saveAttendance").addEventListener("click", () => {
  if (!state.students.length) {
    showToast("Add a student before saving attendance.", true);
    return;
  }

  const selectedDate = attendanceDate.value;
  if (!selectedDate) {
    showToast("Choose a date for this attendance register.", true);
    attendanceDate.focus();
    return;
  }

  const classRecord = {};
  for (const student of state.students) {
    const selectedStatus = document.getElementById(`status-${student.id}`);
    if (!selectedStatus || !selectedStatus.value) {
      showToast(`Choose Present or Absent for ${student.name} before saving.`, true);
      if (selectedStatus) selectedStatus.focus();
      return;
    }
    classRecord[student.id] = selectedStatus.value;
  }

  const nextState = { ...state, attendance: { ...state.attendance, [selectedDate]: classRecord } };
  if (!persist(nextState)) return;
  state = nextState;
  render();
  showToast(`Attendance saved for ${formatDate(selectedDate)}.`);
});

function setAllStatuses(status) {
  studentTableBody.querySelectorAll(".status-select").forEach((select) => {
    select.value = status;
    select.classList.toggle("status-present", status === "present");
    select.classList.toggle("status-absent", status === "absent");
  });
}

document.getElementById("markAllPresent").addEventListener("click", () => setAllStatuses("present"));
document.getElementById("markAllAbsent").addEventListener("click", () => setAllStatuses("absent"));

studentTableBody.addEventListener("change", (event) => {
  if (!event.target.matches(".status-select")) return;
  event.target.classList.toggle("status-present", event.target.value === "present");
  event.target.classList.toggle("status-absent", event.target.value === "absent");
});

studentTableBody.addEventListener("click", (event) => {
  const deleteButton = event.target.closest("[data-delete-id]");
  if (!deleteButton) return;

  const student = state.students.find((item) => item.id === deleteButton.dataset.deleteId);
  if (!student || !window.confirm(`Remove ${student.name} and their attendance records?`)) return;

  const students = state.students.filter((item) => item.id !== student.id);
  const attendance = Object.fromEntries(Object.entries(state.attendance).map(([date, record]) => {
    const updatedRecord = { ...record };
    delete updatedRecord[student.id];
    return [date, updatedRecord];
  }));
  const nextState = { students, attendance };
  if (!persist(nextState)) return;
  state = nextState;
  render();
  showToast(`${student.name} was removed from the class.`);
});

attendanceDate.addEventListener("change", render);

document.querySelectorAll(".nav-link").forEach((link) => {
  link.addEventListener("click", () => {
    document.querySelectorAll(".nav-link").forEach((item) => item.classList.remove("active"));
    link.classList.add("active");
  });
});

attendanceDate.value = todayAsInputValue();
document.getElementById("todayLabel").textContent = new Date().toLocaleDateString(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric"
});
render();