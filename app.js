const loanForm = document.getElementById("loan-form");
const extraForm = document.getElementById("extra-form");
const recurringForm = document.getElementById("recurring-form");
const importForm = document.getElementById("import-form");
const defaultsForm = document.getElementById("defaults-form");
const scenarioForm = document.getElementById("scenario-form");
const saveScenarioButton = document.getElementById("save-scenario");
const targetForm = document.getElementById("target-form");
const applyTargetButton = document.getElementById("apply-target-extra");
const targetResult = document.getElementById("target-result");
const priceInput = document.getElementById("price");
const rateInput = document.getElementById("rate");
const termInput = document.getElementById("term");
const startMonthInput = document.getElementById("start-month");
const targetStartInput = document.getElementById("target-start");
const targetEndInput = document.getElementById("target-end");
const targetPayoffInput = document.getElementById("target-payoff");
const summarySection = document.getElementById("summary");
const amortizationSection = document.getElementById("amortization");
const scheduleBody = document.getElementById("schedule-body");
const extraList = document.getElementById("extra-list");

typeCheckDom();

const summaryFields = {
  monthly: document.getElementById("monthly-payment"),
  totalInterest: document.getElementById("total-interest"),
  months: document.getElementById("months-to-payoff"),
  interestSaved: document.getElementById("interest-saved"),
};

const manualExtras = new Map();
const recurringExtras = [];
const importedExtras = [];
let recurringIdCounter = 0;
let importIdCounter = 0;
let latestPlan = null;
let lastTargetSuggestion = null;
const targetDefaultMessage = "Enter contribution and payoff dates to compute the needed monthly extra payment.";

loanForm.addEventListener("submit", (event) => {
  event.preventDefault();
  calculateAndRender();
});

extraForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const month = Number(document.getElementById("extra-month").value);
  const amount = Number(document.getElementById("extra-amount").value);

  if (!Number.isFinite(month) || month < 0) {
    alert("Please provide a valid payment number (0 or greater).");
    return;
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    alert("Please provide an extra principal amount greater than zero.");
    return;
  }

  const roundedAmount = Math.round(amount * 100) / 100;
  manualExtras.set(month, (manualExtras.get(month) || 0) + roundedAmount);
  resetTargetSuggestion();
  renderExtras();
  extraForm.reset();
  calculateAndRender();
});

document.getElementById("reset").addEventListener("click", () => {
  loanForm.reset();
  manualExtras.clear();
  recurringExtras.length = 0;
  importedExtras.length = 0;
  recurringIdCounter = 0;
  importIdCounter = 0;
  extraList.innerHTML = "";
  summarySection.hidden = true;
  amortizationSection.hidden = true;
  latestPlan = null;
  setDefaultStartMonth();
  resetTargetSuggestion();
  renderExtras();
});

recurringForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const amount = Number(document.getElementById("recurring-amount").value);
  const startValue = document.getElementById("recurring-start").value;
  const endValue = document.getElementById("recurring-end").value;

  if (!Number.isFinite(amount) || amount <= 0) {
    alert("Please provide a recurring amount greater than zero.");
    return;
  }

  const startDate = parseMonthValue(startValue);
  const endDate = parseMonthValue(endValue);

  if (!startDate || !endDate) {
    alert("Please provide both start and end months for the recurring payment.");
    return;
  }

  if (endDate < startDate) {
    alert("Recurring payment end month must be on or after the start month.");
    return;
  }

  recurringIdCounter += 1;
  recurringExtras.push({
    id: recurringIdCounter,
    amount: Math.round(amount * 100) / 100,
    start: startDate,
    end: endDate,
  });

  recurringForm.reset();
  resetTargetSuggestion();
  renderExtras();
  calculateAndRender();
});

importForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const fileInput = document.getElementById("payments-file");
  const file = fileInput.files && fileInput.files[0];

  if (!file) {
    alert("Please select a CSV file to import.");
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    const text = reader.result;
    try {
      const entries = parsePaymentsCsv(text, file.name);
      if (entries.length === 0) {
        alert("No valid rows found in the CSV file.");
        return;
      }

      importIdCounter += 1;
      importedExtras.push({
        id: importIdCounter,
        name: file.name,
        entries,
      });
      resetTargetSuggestion();
      renderExtras();
      calculateAndRender();
    } catch (error) {
      alert(error.message);
    }
    fileInput.value = "";
  };
  reader.readAsText(file);
});

document.getElementById("clear-imports").addEventListener("click", () => {
  if (importedExtras.length === 0) {
    return;
  }
  importedExtras.length = 0;
  resetTargetSuggestion();
  renderExtras();
  calculateAndRender();
});

defaultsForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const fileInput = document.getElementById("defaults-file");
  const file = fileInput.files && fileInput.files[0];

  if (!file) {
    alert("Please select a JSON file containing loan defaults.");
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const json = JSON.parse(reader.result);
      applyLoanDefaults(json);
      fileInput.value = "";
      calculateAndRender();
    } catch (error) {
      alert(`Unable to load defaults: ${error.message}`);
    }
  };
  reader.readAsText(file);
});

scenarioForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const fileInput = document.getElementById("scenario-file");
  const file = fileInput.files && fileInput.files[0];

  if (!file) {
    alert("Please select a JSON file to load a scenario.");
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const json = JSON.parse(reader.result);
      loadScenario(json);
      fileInput.value = "";
      calculateAndRender();
    } catch (error) {
      alert(`Unable to load scenario: ${error.message}`);
    }
  };
  reader.readAsText(file);
});

saveScenarioButton.addEventListener("click", () => {
  try {
    const data = buildScenarioData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const stamp = new Date();
    const filename = `mortgage-scenario-${stamp.getFullYear()}${String(stamp.getMonth() + 1).padStart(2, "0")}${String(stamp.getDate()).padStart(2, "0")}.json`;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    URL.revokeObjectURL(link.href);
  } catch (error) {
    alert(`Unable to save scenario: ${error.message}`);
  }
});

targetForm.addEventListener("submit", (event) => {
  event.preventDefault();

  if (!latestPlan) {
    calculateAndRender();
    if (!latestPlan) {
      alert("Please calculate the loan before running the target payoff calculator.");
      return;
    }
  }

  const startValue = targetStartInput.value;
  const endValue = targetEndInput.value;
  const payoffValue = targetPayoffInput.value;

  const startDate = parseMonthValue(startValue);
  const endDate = parseMonthValue(endValue);
  const payoffDate = parseMonthValue(payoffValue);

  if (!startDate || !endDate || !payoffDate) {
    resetTargetSuggestion("Provide valid YYYY-MM values for contribution and payoff dates.");
    return;
  }

  if (endDate < startDate) {
    resetTargetSuggestion("Contribution end month must be on or after the start month.");
    return;
  }

  if (payoffDate < endDate) {
    resetTargetSuggestion("Target payoff month must be on or after the contribution end month.");
    return;
  }

  const loanStart = latestPlan.startMonth;
  const startDiff = diffInMonths(loanStart, startDate);
  const endDiff = diffInMonths(loanStart, endDate);
  const payoffDiff = diffInMonths(loanStart, payoffDate);

  if (startDiff < 0) {
    resetTargetSuggestion("Contribution window must be on or after the loan start month.");
    return;
  }

  if (payoffDiff < 0) {
    resetTargetSuggestion("Target payoff month must be on or after the loan start month.");
    return;
  }

  const baseExtras = computeCombinedExtras(loanStart);
  const startIndex = startDiff + 1;
  const endIndex = endDiff + 1;
  const targetIndex = payoffDiff + 1;

  if (endIndex < startIndex) {
    resetTargetSuggestion("Contribution window is invalid. Please review your dates.");
    return;
  }

  const requiredAmount = findRequiredContribution(latestPlan, baseExtras, startIndex, endIndex, targetIndex);

  if (requiredAmount == null) {
    resetTargetSuggestion("Target payoff is unattainable within the chosen contribution window.");
    return;
  }

  const formattedStart = formatMonthYear(startDate);
  const formattedEnd = formatMonthYear(endDate);
  const formattedTarget = formatMonthYear(payoffDate);

  if (requiredAmount <= 0) {
    resetTargetSuggestion(`Your current plan already meets the target payoff in ${formattedTarget}.`);
    return;
  }

  lastTargetSuggestion = {
    amount: requiredAmount,
    start: new Date(startDate.getFullYear(), startDate.getMonth(), 1),
    end: new Date(endDate.getFullYear(), endDate.getMonth(), 1),
  };
  applyTargetButton.disabled = false;
  targetResult.textContent = `Add ${formatCurrency(requiredAmount)} each month from ${formattedStart} through ${formattedEnd} to finish by ${formattedTarget}.`;
});

applyTargetButton.addEventListener("click", () => {
  if (!lastTargetSuggestion) {
    return;
  }

  recurringIdCounter += 1;
  recurringExtras.push({
    id: recurringIdCounter,
    amount: Math.round(lastTargetSuggestion.amount * 100) / 100,
    start: new Date(lastTargetSuggestion.start.getFullYear(), lastTargetSuggestion.start.getMonth(), 1),
    end: new Date(lastTargetSuggestion.end.getFullYear(), lastTargetSuggestion.end.getMonth(), 1),
  });

  applyTargetButton.disabled = true;
  targetResult.textContent = `${formatCurrency(lastTargetSuggestion.amount)} added as a recurring extra from ${formatMonthYear(lastTargetSuggestion.start)} to ${formatMonthYear(lastTargetSuggestion.end)}.`;
  lastTargetSuggestion = null;
  renderExtras();
  calculateAndRender();
});

function calculateAndRender() {
  const principal = Number(priceInput.value);
  const rate = Number(rateInput.value);
  const term = Number(termInput.value);
  const startMonthValue = startMonthInput.value;

  if (!Number.isFinite(principal) || principal <= 0) {
    alert("Please provide a loan amount greater than zero.");
    return;
  }

  if (!Number.isFinite(rate) || rate < 0) {
    alert("Please provide a non-negative interest rate.");
    return;
  }

  if (!Number.isFinite(term) || term <= 0) {
    alert("Please provide a loan term greater than zero.");
    return;
  }

  const startMonthDate = parseMonthValue(startMonthValue);

  if (!startMonthDate) {
    alert("Please choose a valid start month.");
    return;
  }

  const planInputs = { principal, rate, termYears: term, startMonth: startMonthDate };
  latestPlan = planInputs;
  const baseSchedule = buildSchedule(planInputs, new Map());
  const customExtras = computeCombinedExtras(planInputs.startMonth);
  const customSchedule = buildSchedule(planInputs, customExtras);

  renderSummary(baseSchedule, customSchedule);
  renderSchedule(customSchedule.schedule);
}

function buildSchedule({ principal, rate, termYears, startMonth }, extrasMap) {
  const monthlyRate = rate > 0 ? rate / 100 / 12 : 0;
  const totalMonths = Math.max(Math.round(termYears * 12), 1);
  const baseMonthlyPayment = monthlyRate === 0
    ? principal / totalMonths
    : (principal * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -totalMonths));

  const schedule = [];
  let balance = principal;
  let month = 1;
  let totalInterest = 0;
  const startMonthDate = new Date(startMonth.getTime());

  const upfrontExtra = Math.min(extrasMap.get(0) || 0, balance);
  if (upfrontExtra > 0) {
    balance = Math.max(balance - upfrontExtra, 0);
    schedule.push({
      month: 0,
      payment: upfrontExtra,
      interest: 0,
      principal: 0,
      extra: upfrontExtra,
      balance,
      date: formatMonthYear(startMonthDate),
      dateLabel: `Before first payment (${formatMonthYear(startMonthDate)})`,
    });
  }

  // Loop until balance clears or we pass a safety cap to avoid infinite loops on malformed data.
  while (balance > 0 && month <= totalMonths + 600) {
    const interest = monthlyRate === 0 ? 0 : balance * monthlyRate;
    let principalPaid = baseMonthlyPayment - interest;

    // Guard for extremely small negative numbers due to floating point.
    if (principalPaid < 0) {
      principalPaid = 0;
    }

    if (principalPaid > balance) {
      principalPaid = balance;
    }

    let extra = extrasMap.get(month) || 0;
    let totalPrincipal = principalPaid + extra;

    if (totalPrincipal > balance) {
      extra = Math.max(0, balance - principalPaid);
      totalPrincipal = principalPaid + extra;
    }

    const actualPayment = totalPrincipal + interest;
    balance = Math.max(balance - totalPrincipal, 0);
    totalInterest += interest;

    schedule.push({
      month,
      payment: actualPayment,
      interest,
      principal: principalPaid,
      extra,
      balance,
      date: formatMonthYear(addMonths(startMonthDate, month - 1)),
      dateLabel: formatMonthYear(addMonths(startMonthDate, month - 1)),
    });

    if (balance <= 0.01) {
      balance = 0;
      break;
    }

    month += 1;
  }

  const monthsToPayoff = schedule.filter((entry) => entry.month > 0).length;
  const totalPaid = schedule.reduce((sum, entry) => sum + entry.payment, 0);

  return {
    schedule,
    monthlyPayment: baseMonthlyPayment,
    totalInterest,
    totalPaid,
    monthsToPayoff,
  };
}

function renderSummary(base, custom) {
  summarySection.hidden = false;
  summaryFields.monthly.textContent = formatCurrency(base.monthlyPayment);
  summaryFields.totalInterest.textContent = formatCurrency(custom.totalInterest);
  summaryFields.months.textContent = custom.monthsToPayoff.toLocaleString();
  const interestSaved = Math.max(base.totalInterest - custom.totalInterest, 0);
  summaryFields.interestSaved.textContent = formatCurrency(interestSaved);
}

function renderSchedule(schedule) {
  amortizationSection.hidden = false;
  scheduleBody.innerHTML = "";
  const fragment = document.createDocumentFragment();

  schedule.forEach((entry) => {
    const monthLabel = entry.month === 0 ? "0 (upfront)" : entry.month;
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${monthLabel}</td>
      <td>${entry.dateLabel || "-"}</td>
      <td>${formatCurrency(entry.payment)}</td>
      <td>${formatCurrency(entry.interest)}</td>
      <td>${formatCurrency(entry.principal)}</td>
      <td>${entry.extra ? formatCurrency(entry.extra) : "-"}</td>
      <td>${formatCurrency(entry.balance)}</td>
    `;
    fragment.appendChild(row);
  });

  scheduleBody.appendChild(fragment);
}

function renderExtras() {
  extraList.innerHTML = "";

  const manualEntries = Array.from(manualExtras.entries()).sort((a, b) => a[0] - b[0]);

  const appendHeading = (label) => {
    const item = document.createElement("li");
    item.classList.add("extra-heading");
    item.textContent = label;
    extraList.appendChild(item);
  };

  if (manualEntries.length > 0) {
    appendHeading("Manual extras");
    manualEntries.forEach(([month, amount]) => {
      const item = document.createElement("li");
      const label = month === 0 ? "Before first payment" : `Payment #${month}`;
      const text = document.createElement("span");
      text.textContent = `${label}: ${formatCurrency(amount)}`;
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Remove";
      button.addEventListener("click", () => {
        manualExtras.delete(month);
        resetTargetSuggestion();
        renderExtras();
        calculateAndRender();
      });
      item.append(text, button);
      extraList.appendChild(item);
    });
  }

  if (recurringExtras.length > 0) {
    appendHeading("Recurring extras");
    recurringExtras.forEach((entry) => {
      const item = document.createElement("li");
      const label = document.createElement("span");
      label.textContent = `${formatCurrency(entry.amount)} each month from ${formatMonthYear(entry.start)} to ${formatMonthYear(entry.end)}`;
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Remove";
      button.addEventListener("click", () => {
        const index = recurringExtras.findIndex((r) => r.id === entry.id);
        if (index !== -1) {
          recurringExtras.splice(index, 1);
          resetTargetSuggestion();
          renderExtras();
          calculateAndRender();
        }
      });
      item.append(label, button);
      extraList.appendChild(item);
    });
  }

  if (importedExtras.length > 0) {
    appendHeading("Imported extras");
    importedExtras.forEach((batch) => {
      const total = batch.entries.reduce((sum, entry) => sum + entry.amount, 0);
      const item = document.createElement("li");
      const label = document.createElement("span");
      label.textContent = `${batch.name} - ${formatCurrency(total)}`;
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Remove";
      button.addEventListener("click", () => {
        const index = importedExtras.findIndex((b) => b.id === batch.id);
        if (index !== -1) {
          importedExtras.splice(index, 1);
          resetTargetSuggestion();
          renderExtras();
          calculateAndRender();
        }
      });
      item.append(label, button);
      extraList.appendChild(item);
    });
  }

  if (extraList.children.length === 0) {
    const empty = document.createElement("li");
    empty.textContent = "No extra payments added yet.";
    empty.style.justifyContent = "center";
    extraList.appendChild(empty);
  }
}

function formatCurrency(value) {
  return Number.isFinite(value)
    ? value.toLocaleString(undefined, { style: "currency", currency: "USD" })
    : "-";
}

function typeCheckDom() {
  const elements = [
    loanForm,
    extraForm,
    priceInput,
    rateInput,
    termInput,
    startMonthInput,
    summarySection,
    amortizationSection,
    scheduleBody,
    extraList,
    document.getElementById("reset"),
    recurringForm,
    importForm,
    defaultsForm,
    scenarioForm,
    saveScenarioButton,
    targetForm,
    applyTargetButton,
    targetResult,
    targetStartInput,
    targetEndInput,
    targetPayoffInput,
    document.getElementById("payments-file"),
    document.getElementById("clear-imports"),
    document.getElementById("defaults-file"),
    document.getElementById("scenario-file"),
  ];

  if (elements.some((el) => el == null)) {
    throw new Error("Mortgage calculator UI is missing expected elements.");
  }
}

setDefaultStartMonth();
resetTargetSuggestion();
renderExtras();

function parseMonthValue(value) {
  if (!value) {
    return null;
  }
  const [year, month] = value.split("-").map(Number);
  if (!Number.isFinite(year) || !Number.isFinite(month)) {
    return null;
  }
  return new Date(year, month - 1, 1);
}

function setDefaultStartMonth() {
  const now = new Date();
  const monthValue = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  startMonthInput.value = startMonthInput.value || monthValue;
  if (targetStartInput) {
    targetStartInput.value = targetStartInput.value || monthValue;
  }
  if (targetEndInput) {
    targetEndInput.value = targetEndInput.value || monthValue;
  }
  if (targetPayoffInput) {
    targetPayoffInput.value = targetPayoffInput.value || monthValue;
  }
}

function formatMonthYear(date) {
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short" });
}

function addMonths(date, count) {
  const result = new Date(date.getTime());
  result.setMonth(result.getMonth() + count);
  return result;
}

function resetTargetSuggestion(message = targetDefaultMessage) {
  lastTargetSuggestion = null;
  applyTargetButton.disabled = true;
  targetResult.textContent = message;
}

function cloneExtrasMap(source) {
  return new Map(source);
}

function findRequiredContribution(planInputs, baseExtras, startIndex, endIndex, targetMonth) {
  const payoffWithout = evaluatePayoff(planInputs, baseExtras);
  if (payoffWithout <= targetMonth) {
    return 0;
  }

  const applyAmount = (amount) => {
    const map = cloneExtrasMap(baseExtras);
    for (let month = startIndex; month <= endIndex; month += 1) {
      const current = map.get(month) || 0;
      map.set(month, Math.round((current + amount) * 100) / 100);
    }
    return {
      payoff: evaluatePayoff(planInputs, map),
    };
  };

  let low = 0;
  let high = Math.max(planInputs.principal, 1000);
  let highEval = applyAmount(high);
  let attempts = 0;

  while (highEval.payoff > targetMonth && attempts < 14) {
    high *= 2;
    if (high > planInputs.principal * 500) {
      break;
    }
    highEval = applyAmount(high);
    attempts += 1;
  }

  if (highEval.payoff > targetMonth) {
    return null;
  }

  let best = high;
  for (let i = 0; i < 40; i += 1) {
    const mid = (low + high) / 2;
    const midEval = applyAmount(mid);
    if (midEval.payoff <= targetMonth) {
      best = mid;
      high = mid;
    } else {
      low = mid;
    }
    if (Math.abs(high - low) < 0.01) {
      break;
    }
  }

  return Math.round(best * 100) / 100;
}

function evaluatePayoff(planInputs, extrasMap) {
  const schedule = buildSchedule(planInputs, extrasMap).schedule;
  if (schedule.length === 0) {
    return 0;
  }
  const lastEntry = schedule[schedule.length - 1];
  return lastEntry.month;
}

function computeCombinedExtras(loanStart) {
  const combined = new Map();

  const add = (month, amount) => {
    if (!Number.isFinite(month) || month < 0) {
      return;
    }
    const previous = combined.get(month) || 0;
    combined.set(month, Math.round((previous + amount) * 100) / 100);
  };

  manualExtras.forEach((amount, month) => add(month, amount));

  const addRange = (startDate, endDate, amount) => {
    if (!loanStart) {
      return;
    }
    const startDiff = diffInMonths(loanStart, startDate);
    const endDiff = diffInMonths(loanStart, endDate);
    if (endDiff < 0) {
      return;
    }
    const firstIndex = Math.max(startDiff + 1, 0);
    const lastIndex = endDiff + 1;
    for (let monthIndex = firstIndex; monthIndex <= lastIndex; monthIndex += 1) {
      add(monthIndex, amount);
    }
  };

  recurringExtras.forEach((entry) => {
    addRange(entry.start, entry.end, entry.amount);
  });

  importedExtras.forEach((batch) => {
    batch.entries.forEach((row) => {
      if (!loanStart) {
        return;
      }
      const diff = diffInMonths(loanStart, row.month);
      if (diff < -1) {
        return;
      }
      const monthIndex = diff < 0 ? 0 : diff + 1;
      add(monthIndex, row.amount);
    });
  });

  return combined;
}

function diffInMonths(from, to) {
  return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
}

function parsePaymentsCsv(text, fileName) {
  if (!latestPlan) {
    throw new Error("Please calculate the loan at least once before importing payments.");
  }

  const rows = String(text)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (rows.length === 0) {
    return [];
  }

  const entries = [];

  rows.forEach((line, index) => {
    if (index === 0 && line.toLowerCase().includes("month")) {
      return;
    }

    const [monthStr, amountStr] = line.split(",").map((value) => value.trim());
    const parsedDate = parseMonthValue(monthStr);
    const amount = Number(amountStr);

    if (!parsedDate || !Number.isFinite(amount) || amount <= 0) {
      throw new Error(`Invalid row in ${fileName}: "${line}".`);
    }

    const diff = diffInMonths(latestPlan.startMonth, parsedDate);
    if (diff < -1) {
      throw new Error(`Row "${line}" falls before the loan start month.`);
    }

    entries.push({ month: parsedDate, amount: Math.round(amount * 100) / 100 });
  });

  return entries;
}

function applyLoanDefaults(source) {
  if (!source || typeof source !== "object") {
    throw new Error("Defaults JSON must be an object.");
  }

  const loan = source.loan && typeof source.loan === "object" ? source.loan : source;

  const principal = requirePositiveNumber(loan.principal, "principal");
  const rate = requireNumber(loan.rate, "rate");
  const termYears = requirePositiveNumber(loan.termYears ?? loan.term, "termYears");
  const monthValue = typeof loan.startMonth === "string" ? loan.startMonth : loan.start;

  const parsedStart = parseMonthValue(monthValue);
  if (!parsedStart) {
    throw new Error("startMonth must be provided as YYYY-MM.");
  }

  priceInput.value = principal.toFixed(2);
  rateInput.value = rate.toString();
  termInput.value = Math.round(termYears).toString();
  startMonthInput.value = toMonthInputValue(parsedStart);
  if (targetStartInput) {
    targetStartInput.value = toMonthInputValue(parsedStart);
  }
  if (targetEndInput) {
    targetEndInput.value = toMonthInputValue(parsedStart);
  }
  if (targetPayoffInput) {
    targetPayoffInput.value = toMonthInputValue(parsedStart);
  }
  resetTargetSuggestion();
}

function loadScenario(data) {
  if (!data || typeof data !== "object") {
    throw new Error("Scenario JSON must be an object.");
  }

  applyLoanDefaults(data.loan ? data.loan : data);

  manualExtras.clear();
  recurringExtras.length = 0;
  importedExtras.length = 0;
  recurringIdCounter = 0;
  importIdCounter = 0;

  if (Array.isArray(data.manualExtras)) {
    data.manualExtras.forEach((entry) => {
      const month = requireNonNegativeInteger(entry.month, "manualExtras.month");
      const amount = requirePositiveNumber(entry.amount, "manualExtras.amount");
      const current = manualExtras.get(month) || 0;
      manualExtras.set(month, Math.round((current + amount) * 100) / 100);
    });
  }

  if (Array.isArray(data.recurringExtras)) {
    data.recurringExtras.forEach((entry) => {
      const amount = requirePositiveNumber(entry.amount, "recurringExtras.amount");
      const start = parseMonthValue(entry.startMonth || entry.start);
      const end = parseMonthValue(entry.endMonth || entry.end);
      if (!start || !end) {
        throw new Error("Recurring extras must include startMonth and endMonth in YYYY-MM format.");
      }
      if (end < start) {
        throw new Error("Recurring extra endMonth must be on or after startMonth.");
      }
      recurringIdCounter += 1;
      recurringExtras.push({
        id: recurringIdCounter,
        amount,
        start,
        end,
      });
    });
  }

  if (Array.isArray(data.importedExtras)) {
    data.importedExtras.forEach((batch) => {
      if (!batch || typeof batch !== "object") {
        throw new Error("Imported extras entries must be objects.");
      }
      const name = typeof batch.name === "string" && batch.name.trim() ? batch.name.trim() : "Imported payments";
      if (!Array.isArray(batch.entries) || batch.entries.length === 0) {
        return;
      }
      const entries = batch.entries.map((entry) => {
        const month = parseMonthValue(entry.month);
        const amount = requirePositiveNumber(entry.amount, "importedExtras.amount");
        if (!month) {
          throw new Error("Imported extras entries must include month in YYYY-MM format.");
        }
        return { month, amount };
      });
      importIdCounter += 1;
      importedExtras.push({ id: importIdCounter, name, entries });
    });
  }

  latestPlan = null;
  renderExtras();
  resetTargetSuggestion("Scenario loaded. Recalculate target contribution if needed.");
}

function buildScenarioData() {
  const principal = requirePositiveNumber(priceInput.value, "principal");
  const rate = requireNumber(rateInput.value, "rate");
  const termYears = requirePositiveNumber(termInput.value, "termYears");
  const startValue = startMonthInput.value;
  const start = parseMonthValue(startValue);

  if (!start) {
    throw new Error("Start month must be selected before saving a scenario.");
  }

  const manual = Array.from(manualExtras.entries()).map(([month, amount]) => ({ month, amount }));
  const recurring = recurringExtras.map((entry) => ({
    amount: entry.amount,
    startMonth: toMonthInputValue(entry.start),
    endMonth: toMonthInputValue(entry.end),
  }));
  const imported = importedExtras.map((batch) => ({
    name: batch.name,
    entries: batch.entries.map((entry) => ({
      month: toMonthInputValue(entry.month),
      amount: entry.amount,
    })),
  })).filter((batch) => batch.entries.length > 0);

  return {
    version: 1,
    loan: {
      principal: Math.round(principal * 100) / 100,
      rate,
      termYears: Math.round(termYears),
      startMonth: toMonthInputValue(start),
    },
    manualExtras: manual,
    recurringExtras: recurring,
    importedExtras: imported,
  };
}

function requireNumber(value, label) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    throw new Error(`${label} must be a number.`);
  }
  return number;
}

function requirePositiveNumber(value, label) {
  const number = requireNumber(value, label);
  if (number <= 0) {
    throw new Error(`${label} must be greater than zero.`);
  }
  return number;
}

function requireNonNegativeInteger(value, label) {
  const number = requireNumber(value, label);
  if (!Number.isInteger(number) || number < 0) {
    throw new Error(`${label} must be a whole number greater than or equal to zero.`);
  }
  return number;
}

function toMonthInputValue(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}
