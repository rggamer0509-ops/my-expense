import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import "./style.css";

const STORAGE_KEY = "my-expense-records";

let expenses = [];

const $ = (id) => document.getElementById(id);

const form = $("expenseForm");
const titleInput = $("title");
const amountInput = $("amount");
const categoryInput = $("category");
const dateInput = $("date");
const recurringInput = $("recurring");
const expenseList = $("expenseList");
const searchInput = $("search");
const monthFilter = $("monthFilter");
const typeFilter = $("typeFilter");
const toastElement = $("toast");

const icons = {
  Food: "🍔",
  Travel: "🚕",
  Shopping: "🛍️",
  Bills: "🧾",
  Education: "📚",
  Health: "💊",
  Entertainment: "🎮",
  Other: "💳"
};

function money(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(value);
}

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function showToast(message) {
  toastElement.textContent = message;
  toastElement.classList.add("show");

  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    toastElement.classList.remove("show");
  }, 2200);
}

async function loadExpenses() {
  try {
    if (Capacitor.isNativePlatform()) {
      const result = await Preferences.get({ key: STORAGE_KEY });
      expenses = result.value ? JSON.parse(result.value) : [];
    } else {
      expenses = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    }

    if (!Array.isArray(expenses)) expenses = [];
  } catch (error) {
    console.error("Could not load expenses:", error);
    expenses = [];
    showToast("Could not load saved data");
  }
}

async function saveExpenses() {
  const data = JSON.stringify(expenses);

  try {
    if (Capacitor.isNativePlatform()) {
      await Preferences.set({
        key: STORAGE_KEY,
        value: data
      });
    } else {
      localStorage.setItem(STORAGE_KEY, data);
    }
  } catch (error) {
    console.error("Could not save expenses:", error);
    showToast("Could not save data");
  }
}

function formatDate(dateString) {
  const date = new Date(`${dateString}T00:00:00`);

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

function getCurrentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function updateSummary() {
  const total = expenses.reduce((sum, item) => sum + item.amount, 0);

  const currentMonth = getCurrentMonth();

  const monthlyTotal = expenses
    .filter((item) => item.date.startsWith(currentMonth))
    .reduce((sum, item) => sum + item.amount, 0);

  const recurringTotal = expenses
    .filter((item) => item.recurring)
    .reduce((sum, item) => sum + item.amount, 0);

  $("totalAmount").textContent = money(total);
  $("monthAmount").textContent = money(monthlyTotal);
  $("recurringAmount").textContent = money(recurringTotal);
  $("expenseCount").textContent =
    `${expenses.length} ${expenses.length === 1 ? "record" : "records"}`;
}

function updateMonthOptions() {
  const previous = monthFilter.value;

  const months = [...new Set(
    expenses.map((item) => item.date.slice(0, 7))
  )].sort().reverse();

  monthFilter.innerHTML = '<option value="all">All months</option>';

  months.forEach((month) => {
    const [year, number] = month.split("-");
    const date = new Date(Number(year), Number(number) - 1, 1);

    const option = document.createElement("option");
    option.value = month;
    option.textContent = date.toLocaleDateString("en-IN", {
      month: "long",
      year: "numeric"
    });

    monthFilter.appendChild(option);
  });

  if ([...monthFilter.options].some((option) => option.value === previous)) {
    monthFilter.value = previous;
  }
}

function createExpenseElement(item) {
  const article = document.createElement("article");
  article.className = "expense-item";

  const icon = document.createElement("div");
  icon.className = "expense-icon";
  icon.textContent = icons[item.category] || icons.Other;

  const info = document.createElement("div");
  info.className = "expense-info";

  const name = document.createElement("strong");
  name.textContent = item.title;

  const meta = document.createElement("span");
  meta.className = "expense-meta";
  meta.textContent =
    `${item.category} · ${formatDate(item.date)}${item.recurring ? " · Monthly" : ""}`;

  info.append(name, meta);

  const right = document.createElement("div");
  right.className = "expense-right";

  const amount = document.createElement("span");
  amount.className = "expense-amount";
  amount.textContent = money(item.amount);

  const deleteButton = document.createElement("button");
  deleteButton.className = "delete-button";
  deleteButton.type = "button";
  deleteButton.textContent = "Delete";
  deleteButton.addEventListener("click", () => deleteExpense(item.id));

  right.append(amount, deleteButton);
  article.append(icon, info, right);

  return article;
}

function renderExpenses() {
  expenseList.replaceChildren();

  const search = searchInput.value.trim().toLowerCase();
  const selectedMonth = monthFilter.value;
  const selectedType = typeFilter.value;

  const filtered = expenses
    .filter((item) => {
      const matchesSearch =
        item.title.toLowerCase().includes(search) ||
        item.category.toLowerCase().includes(search);

      const matchesMonth =
        selectedMonth === "all" || item.date.startsWith(selectedMonth);

      const matchesType =
        selectedType === "all" ||
        (selectedType === "recurring" && item.recurring) ||
        (selectedType === "one-time" && !item.recurring);

      return matchesSearch && matchesMonth && matchesType;
    })
    .sort((a, b) => {
      return b.date.localeCompare(a.date) ||
        b.createdAt - a.createdAt;
    });

  if (filtered.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = expenses.length
      ? "No matching expenses found."
      : "No expenses yet. Add your first expense above.";
    expenseList.appendChild(empty);
    return;
  }

  filtered.forEach((item) => {
    expenseList.appendChild(createExpenseElement(item));
  });
}

async function refresh() {
  updateSummary();
  updateMonthOptions();
  renderExpenses();
}

async function deleteExpense(id) {
  const confirmed = confirm("Delete this expense?");
  if (!confirmed) return;

  expenses = expenses.filter((item) => item.id !== id);

  await saveExpenses();
  await refresh();
  showToast("Expense deleted");
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const title = titleInput.value.trim();
  const amount = Number(amountInput.value);
  const category = categoryInput.value;
  const date = dateInput.value;

  if (!title || !Number.isFinite(amount) || amount <= 0 || !date) {
    showToast("Please enter valid expense details");
    return;
  }

  const expense = {
    id: crypto.randomUUID(),
    title,
    amount,
    category,
    date,
    recurring: recurringInput.checked,
    createdAt: Date.now()
  };

  expenses.push(expense);

  await saveExpenses();
  form.reset();
  dateInput.value = localDateString();

  await refresh();
  showToast("Expense added successfully");
});

searchInput.addEventListener("input", renderExpenses);
monthFilter.addEventListener("change", renderExpenses);
typeFilter.addEventListener("change", renderExpenses);

$("exportBtn").addEventListener("click", () => {
  const backup = {
    app: "My Expense",
    version: 1,
    exportedAt: new Date().toISOString(),
    expenses
  };

  const blob = new Blob(
    [JSON.stringify(backup, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `my-expense-backup-${localDateString()}.json`;
  link.click();

  URL.revokeObjectURL(url);
  showToast("Backup exported");
});

$("importBtn").addEventListener("click", () => {
  $("importFile").click();
});

$("importFile").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;

  try {
    const text = await file.text();
    const backup = JSON.parse(text);

    const imported = Array.isArray(backup)
      ? backup
      : backup.expenses;

    if (!Array.isArray(imported)) {
      throw new Error("Invalid backup format");
    }

    const valid = imported.every((item) =>
      item &&
      typeof item.title === "string" &&
      Number.isFinite(Number(item.amount)) &&
      Number(item.amount) > 0 &&
      typeof item.date === "string" &&
      typeof item.category === "string"
    );

    if (!valid) {
      throw new Error("Backup contains invalid records");
    }

    const confirmed = confirm(
      "Import this backup? It will replace your current expense records."
    );

    if (!confirmed) return;

    expenses = imported.map((item) => ({
      id: typeof item.id === "string" ? item.id : crypto.randomUUID(),
      title: item.title,
      amount: Number(item.amount),
      category: item.category,
      date: item.date,
      recurring: Boolean(item.recurring),
      createdAt: Number(item.createdAt) || Date.now()
    }));

    await saveExpenses();
    await refresh();
    showToast("Backup imported successfully");
  } catch (error) {
    console.error(error);
    showToast("Invalid backup file");
  } finally {
    event.target.value = "";
  }
});

async function startApp() {
  dateInput.value = localDateString();
  await loadExpenses();
  await refresh();
}

startApp();
