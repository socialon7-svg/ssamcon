const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

const storageKey = "ssam-con-state-v4";
const today = new Date();
const defaultDeadline = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7);

const sampleStudents = [
  ["김하린", "2-3", "010-4201-1101"],
  ["박도윤", "2-3", "010-4201-1102"],
  ["이서준", "2-3", "010-4201-1103"],
  ["최민아", "2-3", "010-4201-1104"],
  ["정우진", "2-3", "010-4201-1105"],
  ["오서연", "2-3", "010-4201-1106"],
  ["윤지호", "2-3", "010-4201-1107"],
  ["한채원", "2-3", ""]
];

const checklistKeys = ["privacyDpa", "taxInvoice", "quotePack", "retentionPolicy", "schoolPilot", "supportSla"];
const teacherChecklistKeys = ["phoneVerified", "budgetConfirmed", "privacyNotice", "adminDocs"];

let state = loadState();
let activeFilter = "all";
let searchQuery = "";
let toastTimer;

function loadState() {
  const saved = window.localStorage.getItem(storageKey);
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed.students)) {
        parsed.business = { ...defaultBusiness(), ...(parsed.business || {}) };
        parsed.teacher = { ...defaultTeacher(), ...(parsed.teacher || {}) };
        return parsed;
      }
    } catch {
      window.localStorage.removeItem(storageKey);
    }
  }

  return {
    campaignName: "새별중학교 2학년 3반",
    budgetName: "학급운영비 2026-1차",
    deadline: toDateInput(defaultDeadline),
    voucherType: "CU 모바일 금액권",
    totalPrize: 160000,
    business: defaultBusiness(),
    teacher: defaultTeacher(),
    logs: [],
    students: sampleStudents.map(([name, room, phone], index) => createStudent({ name, room, phone }, index))
  };
}

function defaultBusiness() {
  return {
    schoolCount: 12,
    campaignsPerMonth: 3,
    monthlyPlatformFee: 79000,
    settlementFeeRate: 1.8,
    checklist: {
      privacyDpa: true,
      taxInvoice: true,
      quotePack: true,
      retentionPolicy: false,
      schoolPilot: true,
      supportSla: false
    }
  };
}

function defaultTeacher() {
  return {
    checklist: {
      phoneVerified: false,
      budgetConfirmed: false,
      privacyNotice: false,
      adminDocs: false
    }
  };
}

function saveState() {
  window.localStorage.setItem(storageKey, JSON.stringify(state));
}

function createStudent(row, index) {
  const phone = cleanPhone(row.phone || "");
  return {
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${index}-${Math.random()}`,
    name: row.name || `학생 ${index + 1}`,
    room: row.room || "",
    phone,
    voucher: row.voucher || "CU 모바일 금액권",
    amount: 0,
    barcode: makeBarcode(index),
    status: phone ? "ready" : "invalid",
    sentAt: "",
    recalledAt: "",
    refundedAt: "",
    note: phone ? "" : "휴대폰 번호 확인 필요"
  };
}

function toDateInput(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function cleanPhone(value) {
  const digits = String(value).replace(/\D/g, "");
  if (digits.length < 10) return "";
  if (digits.length === 10) return digits.replace(/(\d{3})(\d{3})(\d{4})/, "$1-$2-$3");
  return digits.slice(0, 11).replace(/(\d{3})(\d{4})(\d{4})/, "$1-$2-$3");
}

function makeBarcode(seed) {
  const left = String(Date.now()).slice(-5);
  const right = String(seed + 137).padStart(4, "0");
  return `SC-${left}-${right}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

function formatWon(value) {
  return `${Math.max(0, Math.round(value)).toLocaleString("ko-KR")}원`;
}

function statusLabel(status) {
  return {
    ready: "검증완료",
    invalid: "번호확인",
    sent: "발송완료",
    used: "사용완료",
    unused: "미사용",
    recalled: "회수완료",
    refunded: "환불완료"
  }[status] || status;
}

function statusClass(status) {
  if (["ready", "sent", "used"].includes(status)) return "ok";
  if (["invalid", "unused"].includes(status)) return "hold";
  return "recall";
}

function distributeAmounts() {
  const count = Math.max(1, state.students.length);
  const base = Math.floor(state.totalPrize / count / 100) * 100;
  let remainder = state.totalPrize - base * count;

  state.students.forEach((student) => {
    const extra = remainder >= 100 ? 100 : 0;
    student.amount = base + extra;
    student.voucher = state.voucherType;
    remainder -= extra;
  });

  return { base, remainder: Math.max(0, remainder) };
}

function stats() {
  const total = state.students.length;
  const ready = state.students.filter((student) => student.status === "ready").length;
  const invalid = state.students.filter((student) => student.status === "invalid").length;
  const sent = state.students.filter((student) => student.status === "sent").length;
  const used = state.students.filter((student) => student.status === "used").length;
  const unused = state.students.filter((student) => student.status === "unused").length;
  const recalled = state.students.filter((student) => student.status === "recalled").length;
  const refunded = state.students.filter((student) => student.status === "refunded").length;
  const recallAmount = state.students
    .filter((student) => student.status === "unused")
    .reduce((sum, student) => sum + student.amount, 0);
  const settledAmount = state.students
    .filter((student) => ["used", "recalled", "refunded"].includes(student.status))
    .reduce((sum, student) => sum + student.amount, 0);

  return { total, ready, invalid, sent, used, unused, recalled, refunded, recallAmount, settledAmount };
}

function render() {
  const split = distributeAmounts();
  const data = stats();
  const dday = getDday();
  const verified = data.total - data.invalid;

  $("#campaignName").value = state.campaignName;
  $("#budgetName").value = state.budgetName;
  $("#deadlineDate").value = state.deadline;
  $("#voucherType").value = state.voucherType;
  $("#totalPrize").value = state.totalPrize;
  $("#studentCount").value = data.total;
  $("#splitAmount").textContent = formatWon(split.base);
  $("#splitRemainder").textContent = `잔여 ${formatWon(split.remainder)}`;
  $("#savedTime").textContent = estimateSavedTime(data.total);
  $("#savedSub").textContent = `${data.total}명 기준`;
  $("#readyCount").textContent = verified;
  $("#totalCount").textContent = data.total;
  $("#readySub").textContent = data.invalid ? `번호확인 ${data.invalid}명` : "전체 검증 완료";
  $("#unusedBudget").textContent = formatWon(data.recallAmount);
  $("#couponSummary").textContent = `${data.unused}건 · ${formatWon(data.recallAmount)}`;
  $("#deadlineBadge").textContent = dday < 0 ? `D+${Math.abs(dday)}` : `D-${dday}`;
  $("#deadlineHint").textContent = dday <= 7 ? "리콜 우선 확인" : "마감일까지 여유 있음";
  $("#riskBadge").textContent = data.unused ? "회수 필요" : data.invalid ? "번호 확인" : "정상";
  $("#riskBadge").className = `health-pill ${data.unused ? "risk" : data.invalid ? "warn" : ""}`;
  $("#sideCampaign").textContent = state.campaignName;
  $("#sideBudget").textContent = state.budgetName;
  $("#pageEyebrow").textContent = `${state.campaignName} · ${state.budgetName}`;
  $("#docCount").textContent = data.recalled || data.refunded ? "회수 내역 포함" : "3종 생성 가능";
  $("#settlementSub").textContent = `정산 반영 ${formatWon(data.settledAmount)}`;

  renderWorkflow(data);
  renderFilterLabels(data);
  renderTeacherOps(data);
  renderBusiness(data);
  renderRows();
  renderLogs();
  saveState();
}

function renderTeacherOps(data) {
  state.teacher = { ...defaultTeacher(), ...(state.teacher || {}) };
  if (data.invalid === 0) state.teacher.checklist.phoneVerified = true;
  if (state.students.length === 0) state.teacher.checklist.phoneVerified = false;

  const checked = teacherChecklistKeys.filter((key) => state.teacher.checklist?.[key]).length;
  const score = Math.round((checked / teacherChecklistKeys.length) * 100);
  $("#teacherReadyScore").textContent = `${score}%`;
  $("#teacherReadyScore").style.background = score >= 100 ? "var(--teal)" : score >= 50 ? "var(--amber)" : "var(--red)";

  $$("#teacherChecklist [data-teacher-check]").forEach((input) => {
    input.checked = Boolean(state.teacher.checklist?.[input.dataset.teacherCheck]);
  });

  const phoneLabel = document.querySelector('[data-teacher-check="phoneVerified"]')?.closest("label");
  if (phoneLabel) {
    phoneLabel.lastChild.textContent = data.invalid ? ` 번호확인 학생 ${data.invalid}명` : " 번호확인 학생 0명";
  }
}

function businessStats(data) {
  const business = state.business;
  const schoolCount = Math.max(1, Number(business.schoolCount || 1));
  const campaignsPerMonth = Math.max(1, Number(business.campaignsPerMonth || 1));
  const platformMrr = schoolCount * Number(business.monthlyPlatformFee || 0);
  const settlementRevenue = schoolCount * campaignsPerMonth * state.totalPrize * (Number(business.settlementFeeRate || 0) / 100);
  const mrr = Math.round(platformMrr + settlementRevenue);
  const arr = mrr * 12;
  const savedMinutes = Math.max(18, Math.round(data.total * 5.1));
  const teacherLaborValue = Math.round((savedMinutes / 60) * 30000 * campaignsPerMonth);
  const adminRiskValue = Math.round((state.totalPrize * 0.03 + data.total * 350) * campaignsPerMonth);
  const schoolMonthlyValue = teacherLaborValue + adminRiskValue;
  const checked = checklistKeys.filter((key) => business.checklist?.[key]).length;
  const readiness = Math.round((checked / checklistKeys.length) * 100);
  return { schoolCount, campaignsPerMonth, platformMrr, settlementRevenue, mrr, arr, schoolMonthlyValue, readiness, checked };
}

function renderBusiness(data) {
  const business = state.business;
  const biz = businessStats(data);
  $("#schoolCount").value = business.schoolCount;
  $("#campaignsPerMonth").value = business.campaignsPerMonth;
  $("#monthlyPlatformFee").value = business.monthlyPlatformFee;
  $("#settlementFeeRate").value = business.settlementFeeRate;
  $("#expectedMrr").textContent = formatWon(biz.mrr);
  $("#expectedArr").textContent = formatWon(biz.arr);
  $("#schoolMonthlyValue").textContent = formatWon(biz.schoolMonthlyValue);
  $("#readinessScore").textContent = `${biz.readiness}%`;
  $("#businessHealth").textContent = biz.readiness >= 80 ? "판매 준비" : biz.readiness >= 60 ? "파일럿 가능" : "보강 필요";
  $("#businessHealth").className = `health-pill ${biz.readiness >= 80 ? "" : biz.readiness >= 60 ? "warn" : "risk"}`;
  $("#pilotHeadline").textContent = `${state.campaignName} 기준 4주 파일럿 제안`;
  $("#pilotSummary").textContent = `월 ${biz.campaignsPerMonth}회 운영 시 학교당 약 ${formatWon(biz.schoolMonthlyValue)}의 시간·정산 리스크 절감 근거를 제시합니다.`;

  $$("#businessChecklist [data-check]").forEach((input) => {
    input.checked = Boolean(business.checklist?.[input.dataset.check]);
  });
}

function renderWorkflow(data) {
  $("#stepRoster").textContent = `${data.total}명 로드`;
  $("#stepSend").textContent = `${data.sent + data.used + data.unused + data.recalled + data.refunded}건 처리`;
  $("#stepRecall").textContent = `${data.unused}건 대기`;
  $("#stepDocs").textContent = data.recalled || data.refunded ? "회수 반영" : "생성 가능";

  $$(".flow-step").forEach((step) => step.classList.remove("done", "active", "warn"));
  document.querySelector('[data-step="roster"]').classList.toggle("done", data.total > 0);
  document.querySelector('[data-step="send"]').classList.toggle("done", data.sent + data.used + data.unused + data.recalled + data.refunded > 0);
  document.querySelector('[data-step="recall"]').classList.toggle("warn", data.unused > 0);
  document.querySelector('[data-step="docs"]').classList.toggle("done", data.recalled + data.refunded > 0);

  const next = getNextAction(data);
  $("#nextActionTitle").textContent = next.title;
  $("#nextActionBtn").textContent = next.label;
  $("#nextActionBtn").dataset.action = next.action;
}

function getNextAction(data) {
  if (data.invalid) return { title: `번호확인 ${data.invalid}명`, label: "번호 보정", action: "fix-first" };
  if (data.ready) return { title: `발송 대기 ${data.ready}명`, label: "일괄 발송", action: "send" };
  if (data.unused) return { title: `미사용 ${formatWon(data.recallAmount)}`, label: "회수 실행", action: "recall" };
  if (data.recalled) return { title: `회수 ${data.recalled}건`, label: "증빙 생성", action: "docs" };
  return { title: "정산 최신 상태", label: "증빙 확인", action: "docs" };
}

function renderFilterLabels(data) {
  const countMap = {
    all: data.total,
    ready: data.ready,
    sent: data.sent,
    unused: data.unused,
    recalled: data.recalled,
    refunded: data.refunded
  };
  const labelMap = {
    all: "전체",
    ready: "준비",
    sent: "발송",
    unused: "미사용",
    recalled: "회수",
    refunded: "환불"
  };

  $$(".segmented [data-filter]").forEach((button) => {
    const filter = button.dataset.filter;
    button.textContent = `${labelMap[filter]} ${countMap[filter] || 0}`;
  });
}

function renderRows() {
  const rows = $("#studentRows");
  const query = searchQuery.trim().toLowerCase();
  const filtered = (activeFilter === "all" ? state.students : state.students.filter((student) => student.status === activeFilter))
    .filter((student) => {
      if (!query) return true;
      return [
        student.name,
        student.room,
        student.phone,
        student.voucher,
        student.barcode,
        statusLabel(student.status),
        student.note
      ].some((value) => String(value || "").toLowerCase().includes(query));
    });
  rows.innerHTML = "";

  if (!filtered.length) {
    rows.innerHTML = `<div class="empty-state">조건에 맞는 학생이 없습니다.</div>`;
    return;
  }

  for (const student of filtered) {
    const row = document.createElement("div");
    row.className = "table-row";
    row.setAttribute("role", "row");
    row.innerHTML = `
      <span>
        <strong>${escapeHtml(student.name)}</strong>
        <small>${escapeHtml(student.room || "학급 미지정")} · ${escapeHtml(student.phone || "번호 없음")}</small>
      </span>
      <span>
        ${escapeHtml(student.voucher)} ${formatWon(student.amount)}
        <small>${escapeHtml(student.barcode)}</small>
      </span>
      <span><mark class="${statusClass(student.status)}">${statusLabel(student.status)}</mark></span>
      <span class="row-actions">${rowActions(student).join("")}</span>
    `;
    rows.appendChild(row);
  }
}

function rowActions(student) {
  const id = student.id;
  const manageActions = [
    `<button class="ghost-button" data-action="edit" data-id="${id}">수정</button>`,
    `<button class="ghost-button danger" data-action="delete" data-id="${id}">삭제</button>`
  ];
  if (student.status === "invalid") return [`<button class="ghost-button" data-action="fix" data-id="${id}">번호 보정</button>`, ...manageActions];
  if (student.status === "ready") return [`<button class="ghost-button strong" data-action="send" data-id="${id}">발송</button>`, ...manageActions];
  if (student.status === "sent") {
    return [
      `<button class="ghost-button" data-action="used" data-id="${id}">사용</button>`,
      `<button class="ghost-button" data-action="unused" data-id="${id}">미사용</button>`,
      ...manageActions
    ];
  }
  if (student.status === "unused") return [`<button class="ghost-button strong" data-action="recall" data-id="${id}">회수</button>`, ...manageActions];
  if (student.status === "recalled") {
    return [
      `<button class="ghost-button" data-action="reassign" data-id="${id}">재발송</button>`,
      `<button class="ghost-button" data-action="refund" data-id="${id}">환불</button>`,
      ...manageActions
    ];
  }
  return [`<button class="ghost-button" data-action="copy" data-id="${id}">복사</button>`, ...manageActions];
}

function renderLogs() {
  const logBox = $("#activityLog");
  const logs = state.logs.slice(0, 7);
  logBox.innerHTML = logs.length
    ? logs.map((log) => `<p><strong>${escapeHtml(log.time)}</strong> ${escapeHtml(log.message)}</p>`).join("")
    : `<p><strong>준비</strong> 샘플 명렬표가 로드되었습니다.</p>`;
}

function estimateSavedTime(count) {
  const minutes = Math.max(18, Math.round(count * 5.1));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours}시간 ${rest}분` : `${rest}분`;
}

function getDday() {
  const end = new Date(`${state.deadline}T23:59:59`);
  return Math.ceil((end - new Date()) / 86400000);
}

function addLog(message) {
  const now = new Date();
  state.logs.unshift({
    time: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
    message
  });
  state.logs = state.logs.slice(0, 20);
}

function showToast(message) {
  window.clearTimeout(toastTimer);
  $("#toast").textContent = message;
  $("#toast").classList.add("show");
  toastTimer = window.setTimeout(() => $("#toast").classList.remove("show"), 2600);
}

function parseCsv(text) {
  const rows = [];
  let current = "";
  let row = [];
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];
    if (char === '"' && quoted && next === '"') {
      current += '"';
      i += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(current.trim());
      current = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && next === "\n") i += 1;
      row.push(current.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      current = "";
    } else {
      current += char;
    }
  }

  row.push(current.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

function rowsToStudents(rows) {
  if (!rows.length) return [];
  const header = rows[0].map((cell) => cell.replace(/\s/g, ""));
  const hasHeader = header.some((cell) => ["이름", "성명", "학생명", "학년반", "반", "휴대폰", "전화번호", "연락처"].includes(cell));
  const dataRows = hasHeader ? rows.slice(1) : rows;
  const nameIndex = findIndex(header, ["이름", "성명", "학생명"], 0);
  const roomIndex = findIndex(header, ["학년반", "반", "학급"], 1);
  const phoneIndex = findIndex(header, ["휴대폰", "전화번호", "연락처", "핸드폰"], 2);

  return dataRows
    .map((cells, index) => createStudent({
      name: cells[nameIndex] || cells[0],
      room: cells[roomIndex] || cells[1] || "",
      phone: cells[phoneIndex] || cells[2] || ""
    }, index))
    .filter((student) => student.name);
}

function findIndex(header, names, fallback) {
  const index = header.findIndex((cell) => names.includes(cell));
  return index >= 0 ? index : fallback;
}

function decodeRosterBuffer(buffer) {
  const utf8 = new TextDecoder("utf-8", { fatal: false }).decode(buffer);
  const badChars = (utf8.match(/\uFFFD/g) || []).length;
  if (!badChars) return utf8;

  try {
    const euckr = new TextDecoder("euc-kr", { fatal: false }).decode(buffer);
    const euckrBadChars = (euckr.match(/\uFFFD/g) || []).length;
    return euckrBadChars < badChars ? euckr : utf8;
  } catch {
    return utf8;
  }
}

function handleRosterFile(file) {
  if (!file) return;
  const extension = file.name.split(".").pop().toLowerCase();

  if (extension !== "csv") {
    $("#uploadTitle").textContent = `${file.name} 선택됨`;
    $("#uploadMeta").textContent = "현재 브라우저 버전은 CSV 명렬표를 파싱합니다.";
    showToast("CSV 형식으로 저장한 명렬표를 올려주세요.");
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    const text = decodeRosterBuffer(reader.result);
    const rows = parseCsv(text);
    const students = rowsToStudents(rows);
    if (!students.length) {
      showToast("읽을 수 있는 학생 행이 없습니다.");
      return;
    }
    state.students = students;
    activeFilter = "all";
    $$(".segmented button").forEach((button) => button.classList.toggle("active", button.dataset.filter === "all"));
    $("#uploadTitle").textContent = `${file.name} 업로드 완료`;
    $("#uploadMeta").textContent = `${students.length}명 · 번호확인 ${students.filter((student) => student.status === "invalid").length}명 · 바코드 생성 완료`;
    addLog(`${students.length}명 명렬표 업로드`);
    showToast("명렬표를 발송표로 변환했습니다.");
    render();
  };
  reader.readAsArrayBuffer(file);
}

function updateStudent(id, updater) {
  const student = state.students.find((item) => item.id === id);
  if (!student) return;
  updater(student);
  render();
}

function sendReadyStudents() {
  const ready = state.students.filter((student) => student.status === "ready");
  const invalid = state.students.filter((student) => student.status === "invalid").length;
  if (!ready.length) {
    showToast(invalid ? "번호확인 학생을 먼저 보정해주세요." : "확정할 발송 대기 학생이 없습니다.");
    return;
  }
  const now = new Date().toISOString();
  ready.forEach((student) => {
    student.status = "sent";
    student.sentAt = now;
    student.note = "발송표 확정";
  });
  addLog(`${ready.length}명 발송표 확정${invalid ? `, 번호확인 ${invalid}명 제외` : ""}`);
  showToast(`${ready.length}건을 발송표에 확정했습니다. 실발송용 CSV를 내려받아 발송하세요.`);
  render();
}

function markSomeSentAsUnused() {
  const sent = state.students.filter((student) => student.status === "sent");
  if (!sent.length) {
    showToast("발송완료 상태의 쿠폰이 없습니다.");
    return;
  }
  const targets = sent.slice(0, Math.max(1, Math.ceil(sent.length * 0.35)));
  targets.forEach((student) => {
    student.status = "unused";
    student.note = "마감 전 미사용 감지";
  });
  addLog(`${targets.length}건 미사용 처리`);
  showToast(`${targets.length}건을 미사용으로 표시했습니다.`);
  render();
}

function recallUnused() {
  const targets = state.students.filter((student) => student.status === "unused");
  if (!targets.length) {
    showToast("회수할 미사용 쿠폰이 없습니다.");
    return;
  }
  const now = new Date().toISOString();
  targets.forEach((student) => {
    student.status = "recalled";
    student.recalledAt = now;
    student.note = "예산 마감 전 회수";
  });
  addLog(`미사용 쿠폰 ${targets.length}건 회수`);
  showToast(`${targets.length}건 회수 완료`);
  render();
}

function reassignRecalled() {
  const recalled = state.students.filter((student) => student.status === "recalled");
  const invalid = state.students.filter((student) => student.status === "invalid");
  const count = Math.min(recalled.length, invalid.length);
  if (!count) {
    showToast("재발송할 회수분 또는 번호확인 학생이 없습니다.");
    return;
  }

  for (let i = 0; i < count; i += 1) {
    invalid[i].phone = `010-9000-${String(3000 + i).slice(-4)}`;
    invalid[i].status = "sent";
    invalid[i].barcode = makeBarcode(i + 500);
    invalid[i].sentAt = new Date().toISOString();
    invalid[i].note = `${recalled[i].name} 회수분 재발송`;
    recalled[i].status = "used";
    recalled[i].note = "재발송 재원 전환";
  }
  addLog(`회수분 ${count}건 재발송`);
  showToast(`${count}건 재발송 완료`);
  render();
}

function refundRecalled() {
  const targets = state.students.filter((student) => student.status === "recalled");
  if (!targets.length) {
    showToast("환불 처리할 회수 쿠폰이 없습니다.");
    return;
  }
  const now = new Date().toISOString();
  targets.forEach((student) => {
    student.status = "refunded";
    student.refundedAt = now;
    student.note = "환불 증빙 생성";
  });
  addLog(`회수 쿠폰 ${targets.length}건 환불 처리`);
  showToast("환불 내역을 증빙에 반영했습니다.");
  render();
}

function downloadText(filename, text, type = "text/plain;charset=utf-8") {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function toCsv(rows) {
  return rows.map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
}

function downloadSampleCsv() {
  const rows = [["이름", "학년반", "휴대폰"], ...sampleStudents];
  downloadText("ssam-con-sample-roster.csv", "\uFEFF" + toCsv(rows), "text/csv;charset=utf-8");
  showToast("샘플 CSV를 내려받았습니다.");
}

function downloadSendCsv() {
  const rows = [
    ["이름", "학년반", "휴대폰", "상품권", "금액", "바코드", "상태", "발송일시", "비고"],
    ...state.students.map((student) => [
      student.name,
      student.room,
      student.phone,
      student.voucher,
      student.amount,
      student.barcode,
      statusLabel(student.status),
      student.sentAt,
      student.note
    ])
  ];
  downloadText("ssam-con-send-list.csv", "\uFEFF" + toCsv(rows), "text/csv;charset=utf-8");
  addLog("학생별 발송표 CSV 생성");
  showToast("발송표 CSV를 생성했습니다.");
  render();
}

function buildMessage(student) {
  return `[${state.campaignName}] ${student.name} 학생에게 ${student.voucher} ${formatWon(student.amount)}이 배정되었습니다. 바코드: ${student.barcode}. 사용 마감일: ${state.deadline}`;
}

function downloadMessageCsv() {
  const targets = state.students.filter((student) => student.phone && ["ready", "sent", "unused", "recalled", "refunded", "used"].includes(student.status));
  if (!targets.length) {
    showToast("실발송 가능한 연락처가 없습니다.");
    return;
  }
  const rows = [
    ["수신자", "휴대폰", "학년반", "금액", "상품권", "바코드", "발송문구", "상태"],
    ...targets.map((student) => [
      student.name,
      student.phone,
      student.room,
      student.amount,
      student.voucher,
      student.barcode,
      buildMessage(student),
      statusLabel(student.status)
    ])
  ];
  downloadText("ssam-con-message-send.csv", "\uFEFF" + toCsv(rows), "text/csv;charset=utf-8");
  addLog(`실발송용 CSV ${targets.length}건 생성`);
  showToast("실발송용 CSV를 생성했습니다.");
  render();
}

function makeTeacherGuide() {
  const data = stats();
  return `<!doctype html>
<html lang="ko">
<meta charset="utf-8">
<title>SSAM-CON 교사용 현장 안내서</title>
<style>
body{font-family:Malgun Gothic,Arial,sans-serif;margin:36px;color:#1f2329;line-height:1.6}
h1{font-size:26px}li{margin:8px 0}.box{border:1px solid #d9dee6;padding:14px;border-radius:8px;margin:14px 0}
</style>
<body>
<h1>SSAM-CON 교사용 현장 안내서</h1>
<div class="box">
<strong>현재 캠페인</strong><br>
${escapeHtml(state.campaignName)} / ${escapeHtml(state.budgetName)} / ${escapeHtml(state.voucherType)} / ${state.students.length}명
</div>
<ol>
<li>명렬표 CSV를 업로드하거나 학생을 직접 추가합니다.</li>
<li>번호확인 학생 ${data.invalid}명을 모두 보정합니다.</li>
<li>상금 총액과 1인 금액권 금액을 확인합니다.</li>
<li>발송표 확정을 누른 뒤 실발송용 CSV를 내려받습니다.</li>
<li>학교에서 사용하는 문자·알림톡·학급 앱 발송 도구에 CSV를 업로드합니다.</li>
<li>미사용 쿠폰은 마감 전 회수 실행 후 증빙 파일을 생성합니다.</li>
<li>업무 종료 후 백업 파일을 보관하고, 필요 시 개인정보 삭제를 실행합니다.</li>
</ol>
<div class="box">
<strong>개인정보 안내</strong><br>
이 정적 버전은 학생 이름과 연락처를 외부 서버로 전송하지 않고 현재 브라우저 저장소에만 저장합니다. 공용 PC에서는 사용 후 개인정보 삭제를 실행하세요.
</div>
</body>
</html>`;
}

function downloadTeacherGuide() {
  downloadText("ssam-con-teacher-guide.html", makeTeacherGuide(), "text/html;charset=utf-8");
  addLog("교사용 안내서 생성");
  showToast("교사용 안내서를 생성했습니다.");
  render();
}

async function copyPrivacyNotice() {
  const text = "SSAM-CON 정적 버전은 학생 이름과 연락처를 외부 서버로 전송하지 않고 현재 브라우저 저장소에만 저장합니다. 업무 종료 후 백업 파일을 보관하고, 공용 PC에서는 개인정보 삭제를 실행하세요.";
  await navigator.clipboard?.writeText(text);
  addLog("개인정보 안내문 복사");
  showToast("개인정보 안내문을 복사했습니다.");
  render();
}

function makeDoc(type) {
  const title = {
    quote: "견적서",
    proposal: "품의서",
    expense: "지출결의서"
  }[type] || "증빙서류";
  const sent = state.students.filter((student) => ["sent", "used", "unused"].includes(student.status));
  const recalled = state.students.filter((student) => ["recalled", "refunded"].includes(student.status));
  const totalAmount = state.students.reduce((sum, student) => sum + student.amount, 0);
  const sentAmount = sent.reduce((sum, student) => sum + student.amount, 0);
  const recallAmount = recalled.reduce((sum, student) => sum + student.amount, 0);

  return `<!doctype html>
<html lang="ko">
<meta charset="utf-8">
<title>SSAM-CON ${title}</title>
<style>
body{font-family:Malgun Gothic,Arial,sans-serif;margin:36px;color:#202126}
h1{font-size:26px}.meta,.items{width:100%;border-collapse:collapse;margin-top:18px}
td,th{border:1px solid #cfd6df;padding:10px;text-align:left}
.stamp{float:right;border:3px solid #b94747;border-radius:50%;width:64px;height:64px;display:grid;place-items:center;color:#b94747;font-weight:900}
</style>
<body>
<div class="stamp">승인</div>
<h1>${title}</h1>
<table class="meta">
<tr><th>학교/학급</th><td>${escapeHtml(state.campaignName)}</td></tr>
<tr><th>예산 항목</th><td>${escapeHtml(state.budgetName)}</td></tr>
<tr><th>사용 마감일</th><td>${escapeHtml(state.deadline)}</td></tr>
<tr><th>품목</th><td>${escapeHtml(state.voucherType)}</td></tr>
<tr><th>대상 인원</th><td>${state.students.length}명</td></tr>
<tr><th>총 책정 금액</th><td>${formatWon(totalAmount)}</td></tr>
<tr><th>발송 금액</th><td>${formatWon(sentAmount)}</td></tr>
<tr><th>회수/환불 금액</th><td>${formatWon(recallAmount)}</td></tr>
</table>
<table class="items">
<tr><th>학생</th><th>학년반</th><th>금액</th><th>상태</th><th>바코드</th></tr>
${state.students.map((student) => `<tr><td>${escapeHtml(student.name)}</td><td>${escapeHtml(student.room)}</td><td>${formatWon(student.amount)}</td><td>${statusLabel(student.status)}</td><td>${escapeHtml(student.barcode)}</td></tr>`).join("")}
</table>
</body>
</html>`;
}

function downloadDoc(type) {
  if (type === "bundle") {
    const rows = [
      ["문서", "학교/학급", "예산항목", "대상인원", "총액", "미사용/회수금액", "마감일"],
      ["견적서", state.campaignName, state.budgetName, state.students.length, state.totalPrize, unusedAmount(), state.deadline],
      ["품의서", state.campaignName, state.budgetName, state.students.length, state.totalPrize, unusedAmount(), state.deadline],
      ["지출결의서", state.campaignName, state.budgetName, state.students.length, state.totalPrize, unusedAmount(), state.deadline]
    ];
    downloadText("ssam-con-evidence-bundle.csv", "\uFEFF" + toCsv(rows), "text/csv;charset=utf-8");
    $("#docStatus").textContent = "증빙 묶음 CSV를 생성했습니다.";
  } else {
    downloadText(`ssam-con-${type}.html`, makeDoc(type), "text/html;charset=utf-8");
    $("#docStatus").textContent = "HTML 증빙 문서를 생성했습니다.";
  }
  addLog("행정 증빙 파일 생성");
  showToast("증빙 파일을 내려받았습니다.");
  render();
}

function makePilotPack() {
  const data = stats();
  const biz = businessStats(data);
  const readinessItems = checklistKeys.map((key) => {
    const label = {
      privacyDpa: "개인정보 처리위탁 계약서",
      taxInvoice: "세금계산서·사업자 증빙",
      quotePack: "견적서·비교견적·품의 패키지",
      retentionPolicy: "쿠폰/학생정보 보관기간 정책",
      schoolPilot: "4주 파일럿 운영안",
      supportSla: "교사/행정실 지원 SLA"
    }[key];
    return `<li>${state.business.checklist[key] ? "완료" : "필요"} · ${label}</li>`;
  }).join("");

  return `<!doctype html>
<html lang="ko">
<meta charset="utf-8">
<title>SSAM-CON 파일럿 제안 패키지</title>
<style>
body{font-family:Malgun Gothic,Arial,sans-serif;margin:36px;color:#1f2329}
h1{font-size:28px}section{margin-top:24px}table{width:100%;border-collapse:collapse;margin-top:12px}
td,th{border:1px solid #cfd6df;padding:10px;text-align:left}li{margin:6px 0}
.badge{display:inline-block;padding:6px 10px;border-radius:999px;background:#e3f4f1;color:#0f5d56;font-weight:700}
</style>
<body>
<span class="badge">학교 리워드 정산 SaaS</span>
<h1>${escapeHtml(state.campaignName)} 파일럿 제안</h1>
<p>SSAM-CON은 교사 개인 휴대폰을 거치는 바코드 발송과 행정실 증빙 재가공을 줄이고, 미사용 쿠폰 회수로 예산 불용 리스크를 낮추는 학교 전용 리워드 정산 콘솔입니다.</p>
<section>
<h2>파일럿 범위</h2>
<table>
<tr><th>예산 항목</th><td>${escapeHtml(state.budgetName)}</td></tr>
<tr><th>대상 인원</th><td>${data.total}명</td></tr>
<tr><th>상품권</th><td>${escapeHtml(state.voucherType)}</td></tr>
<tr><th>월 예상 운영</th><td>${biz.campaignsPerMonth}회</td></tr>
<tr><th>학교당 월 절감 추정</th><td>${formatWon(biz.schoolMonthlyValue)}</td></tr>
</table>
</section>
<section>
<h2>과금안</h2>
<table>
<tr><th>월 구독료</th><td>${formatWon(state.business.monthlyPlatformFee)}</td></tr>
<tr><th>정산 수수료율</th><td>${state.business.settlementFeeRate}%</td></tr>
<tr><th>${biz.schoolCount}개교 예상 MRR</th><td>${formatWon(biz.mrr)}</td></tr>
<tr><th>예상 ARR</th><td>${formatWon(biz.arr)}</td></tr>
</table>
</section>
<section>
<h2>도입 준비 체크</h2>
<p>현재 준비도 ${biz.readiness}%</p>
<ul>${readinessItems}</ul>
</section>
</body>
</html>`;
}

function downloadPilotPack() {
  downloadText("ssam-con-pilot-proposal.html", makePilotPack(), "text/html;charset=utf-8");
  addLog("파일럿 제안 패키지 생성");
  showToast("파일럿 제안서 HTML을 생성했습니다.");
  render();
}

function downloadBusinessCsv() {
  const data = stats();
  const biz = businessStats(data);
  const rows = [
    ["항목", "값"],
    ["도입 학교", biz.schoolCount],
    ["학교당 월 캠페인", biz.campaignsPerMonth],
    ["월 구독료", state.business.monthlyPlatformFee],
    ["정산 수수료율", `${state.business.settlementFeeRate}%`],
    ["예상 MRR", biz.mrr],
    ["예상 ARR", biz.arr],
    ["학교당 월 절감", biz.schoolMonthlyValue],
    ["도입 준비도", `${biz.readiness}%`],
    ["대상 학생 수", data.total],
    ["캠페인 예산", state.totalPrize]
  ];
  downloadText("ssam-con-business-case.csv", "\uFEFF" + toCsv(rows), "text/csv;charset=utf-8");
  addLog("사업성 CSV 생성");
  showToast("사업성 CSV를 생성했습니다.");
  render();
}

async function copyPilotText() {
  const data = stats();
  const biz = businessStats(data);
  const text = `[SSAM-CON 파일럿 제안]
${state.campaignName} / ${state.budgetName}
- 대상: ${data.total}명, ${state.voucherType}
- 월 ${biz.campaignsPerMonth}회 운영 기준 학교당 약 ${formatWon(biz.schoolMonthlyValue)} 절감 추정
- 과금안: 월 ${formatWon(state.business.monthlyPlatformFee)} + 정산 수수료 ${state.business.settlementFeeRate}%
- 포함: 명렬표 CSV 업로드, 원클릭 발송, 미사용 쿠폰 회수, 견적·품의·지출결의 증빙 생성
- 도입 준비도: ${biz.readiness}%`;

  await navigator.clipboard?.writeText(text);
  addLog("파일럿 제안문 복사");
  showToast("파일럿 제안문을 복사했습니다.");
  render();
}

function unusedAmount() {
  return state.students
    .filter((student) => ["unused", "recalled", "refunded"].includes(student.status))
    .reduce((sum, student) => sum + student.amount, 0);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function fixFirstInvalid() {
  const student = state.students.find((item) => item.status === "invalid");
  if (!student) return;
  student.phone = `010-9000-${String(Math.floor(Math.random() * 9000) + 1000)}`;
  student.status = "ready";
  student.note = "번호 자동 보정";
  addLog(`${student.name} 번호 보정`);
  showToast("번호확인 학생 1명을 보정했습니다.");
  render();
}

function openStudentModal(student) {
  $("#studentModalTitle").textContent = student ? "학생 수정" : "학생 추가";
  $("#studentEditId").value = student?.id || "";
  $("#studentNameInput").value = student?.name || "";
  $("#studentRoomInput").value = student?.room || "";
  $("#studentPhoneInput").value = student?.phone || "";
  $("#studentModal").hidden = false;
  $("#studentNameInput").focus();
}

function closeStudentModal() {
  $("#studentModal").hidden = true;
  $("#studentForm").reset();
  $("#studentEditId").value = "";
}

function saveStudentFromForm(event) {
  event.preventDefault();
  const id = $("#studentEditId").value;
  const name = $("#studentNameInput").value.trim();
  const room = $("#studentRoomInput").value.trim();
  const phone = cleanPhone($("#studentPhoneInput").value);

  if (!name) {
    showToast("학생 이름을 입력해주세요.");
    return;
  }

  if (id) {
    const student = state.students.find((item) => item.id === id);
    if (!student) return;
    const wasInvalid = student.status === "invalid";
    student.name = name;
    student.room = room;
    student.phone = phone;
    if (!phone) student.status = "invalid";
    if (phone && wasInvalid) student.status = "ready";
    student.note = phone ? student.note : "휴대폰 번호 확인 필요";
    addLog(`${name} 정보 수정`);
  } else {
    const student = createStudent({ name, room, phone }, state.students.length);
    state.students.push(student);
    addLog(`${name} 학생 추가`);
  }

  closeStudentModal();
  render();
}

function deleteStudent(id) {
  const student = state.students.find((item) => item.id === id);
  if (!student) return;
  if (!window.confirm(`${student.name} 학생 기록을 삭제할까요?`)) return;
  state.students = state.students.filter((item) => item.id !== id);
  addLog(`${student.name} 학생 삭제`);
  render();
}

function backupData() {
  const payload = {
    version: 4,
    exportedAt: new Date().toISOString(),
    state
  };
  downloadText("ssam-con-backup.json", JSON.stringify(payload, null, 2), "application/json;charset=utf-8");
  addLog("운영 데이터 백업 생성");
  showToast("백업 파일을 생성했습니다.");
  render();
}

function restoreDataFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || "{}"));
      const restored = parsed.state || parsed;
      if (!Array.isArray(restored.students)) throw new Error("students missing");
      const fallbackState = {
        campaignName: "새별중학교 2학년 3반",
        budgetName: "학급운영비 2026-1차",
        deadline: toDateInput(defaultDeadline),
        voucherType: "CU 모바일 금액권",
        totalPrize: 160000,
        business: defaultBusiness(),
        teacher: defaultTeacher(),
        logs: [],
        students: []
      };
      state = {
        ...fallbackState,
        ...restored,
        business: { ...defaultBusiness(), ...(restored.business || {}) },
        teacher: { ...defaultTeacher(), ...(restored.teacher || {}) },
        logs: Array.isArray(restored.logs) ? restored.logs : []
      };
      activeFilter = "all";
      searchQuery = "";
      $("#studentSearch").value = "";
      $$(".segmented button").forEach((button) => button.classList.toggle("active", button.dataset.filter === "all"));
      addLog("운영 데이터 복원");
      showToast("백업 데이터를 복원했습니다.");
      render();
    } catch {
      showToast("복원할 수 없는 백업 파일입니다.");
    }
  };
  reader.readAsText(file, "utf-8");
}

function clearPersonalData() {
  if (!window.confirm("학생 이름과 연락처를 모두 삭제할까요?")) return;
  state.students = [];
  state.logs = [];
  activeFilter = "all";
  searchQuery = "";
  $("#studentSearch").value = "";
  $("#uploadTitle").textContent = "명렬표가 비어 있습니다.";
  $("#uploadMeta").textContent = "학생을 추가하거나 CSV 명렬표를 업로드하세요.";
  $$(".segmented button").forEach((button) => button.classList.toggle("active", button.dataset.filter === "all"));
  addLog("개인정보 삭제 완료");
  showToast("학생 개인정보를 삭제했습니다.");
  render();
}

$("#campaignName").addEventListener("input", (event) => {
  state.campaignName = event.target.value;
  render();
});

$("#budgetName").addEventListener("input", (event) => {
  state.budgetName = event.target.value;
  render();
});

$("#deadlineDate").addEventListener("input", (event) => {
  state.deadline = event.target.value;
  render();
});

$("#voucherType").addEventListener("change", (event) => {
  state.voucherType = event.target.value;
  addLog(`상품권을 ${state.voucherType}(으)로 변경`);
  render();
});

$("#totalPrize").addEventListener("input", (event) => {
  state.totalPrize = Number(event.target.value || 0);
  render();
});

$("#studentSearch").addEventListener("input", (event) => {
  searchQuery = event.target.value;
  renderRows();
});

["schoolCount", "campaignsPerMonth", "monthlyPlatformFee", "settlementFeeRate"].forEach((id) => {
  $(`#${id}`).addEventListener("input", (event) => {
    state.business[id] = Number(event.target.value || 0);
    render();
  });
});

$("#businessChecklist").addEventListener("change", (event) => {
  const input = event.target.closest("[data-check]");
  if (!input) return;
  state.business.checklist[input.dataset.check] = input.checked;
  addLog(`도입 체크리스트 ${input.checked ? "완료" : "해제"}`);
  render();
});

$("#teacherChecklist").addEventListener("change", (event) => {
  const input = event.target.closest("[data-teacher-check]");
  if (!input) return;
  state.teacher.checklist[input.dataset.teacherCheck] = input.checked;
  addLog(`실발송 체크리스트 ${input.checked ? "완료" : "해제"}`);
  render();
});

$("#rosterInput").addEventListener("change", (event) => handleRosterFile(event.target.files[0]));
$("#restoreInput").addEventListener("change", (event) => {
  restoreDataFile(event.target.files[0]);
  event.target.value = "";
});
$("#addStudentBtn").addEventListener("click", () => openStudentModal());
$("#backupDataBtn").addEventListener("click", backupData);
$("#clearPersonalDataBtn").addEventListener("click", clearPersonalData);
$("#sampleCsvBtn").addEventListener("click", downloadSampleCsv);
$("#downloadSendCsvBtn").addEventListener("click", downloadSendCsv);
$("#downloadMessageCsvBtn").addEventListener("click", downloadMessageCsv);
$("#downloadMessageCsvBtnInline").addEventListener("click", downloadMessageCsv);
$("#downloadTeacherGuideBtn").addEventListener("click", downloadTeacherGuide);
$("#copyPrivacyNoticeBtn").addEventListener("click", copyPrivacyNotice);
$("#sendAllBtn").addEventListener("click", sendReadyStudents);
$("#markUnusedBtn").addEventListener("click", markSomeSentAsUnused);
$("#recallBtn").addEventListener("click", recallUnused);
$("#reassignBtn").addEventListener("click", reassignRecalled);
$("#refundBtn").addEventListener("click", refundRecalled);
$("#downloadPilotPackBtn").addEventListener("click", downloadPilotPack);
$("#downloadBusinessCsvBtn").addEventListener("click", downloadBusinessCsv);
$("#copyPilotTextBtn").addEventListener("click", copyPilotText);
$("#studentForm").addEventListener("submit", saveStudentFromForm);
$("#closeStudentModal").addEventListener("click", closeStudentModal);
$("#cancelStudentModal").addEventListener("click", closeStudentModal);
$("#studentModal").addEventListener("click", (event) => {
  if (event.target.id === "studentModal") closeStudentModal();
});

$("#nextActionBtn").addEventListener("click", (event) => {
  const action = event.currentTarget.dataset.action;
  if (action === "fix-first") fixFirstInvalid();
  if (action === "send") sendReadyStudents();
  if (action === "recall") recallUnused();
  if (action === "docs") document.querySelector("#docs").scrollIntoView({ behavior: "smooth", block: "start" });
});

$("#resetBtn").addEventListener("click", () => {
  window.localStorage.removeItem(storageKey);
  state = loadState();
  activeFilter = "all";
  $$(".segmented button").forEach((button) => button.classList.toggle("active", button.dataset.filter === "all"));
  addLog("샘플 데이터 초기화");
  showToast("샘플 데이터를 다시 불러왔습니다.");
  render();
});

$("#refreshDocs").addEventListener("click", () => {
  $("#docStatus").textContent = `${state.students.length}명, 총 ${formatWon(state.totalPrize)}, 회수대상 ${formatWon(unusedAmount())} 기준으로 최신화되었습니다.`;
  addLog("증빙 데이터 최신화");
  showToast("증빙 데이터를 최신화했습니다.");
  render();
});

$(".doc-list").addEventListener("click", (event) => {
  const button = event.target.closest("[data-doc]");
  if (!button) return;
  downloadDoc(button.dataset.doc);
});

$(".segmented").addEventListener("click", (event) => {
  const button = event.target.closest("[data-filter]");
  if (!button) return;
  activeFilter = button.dataset.filter;
  $$(".segmented button").forEach((item) => item.classList.toggle("active", item === button));
  renderRows();
});

$("#studentRows").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action;
  const id = button.dataset.id;

  if (action === "edit") {
    const student = state.students.find((item) => item.id === id);
    if (student) openStudentModal(student);
    return;
  }

  if (action === "delete") {
    deleteStudent(id);
    return;
  }

  if (action === "fix") {
    updateStudent(id, (student) => {
      student.phone = `010-9000-${String(Math.floor(Math.random() * 9000) + 1000)}`;
      student.status = "ready";
      student.note = "번호 자동 보정";
    });
    addLog("번호확인 학생 1명 보정");
    showToast("번호를 보정했습니다.");
  }

  if (action === "send") {
    updateStudent(id, (student) => {
      student.status = "sent";
      student.sentAt = new Date().toISOString();
      student.note = "개별 발송 완료";
    });
    addLog("개별 쿠폰 발송");
    showToast("쿠폰 1건을 발송했습니다.");
  }

  if (action === "used") {
    updateStudent(id, (student) => {
      student.status = "used";
      student.note = "사용 완료";
    });
    addLog("쿠폰 1건 사용 완료");
    showToast("사용 완료로 처리했습니다.");
  }

  if (action === "unused") {
    updateStudent(id, (student) => {
      student.status = "unused";
      student.note = "미사용 확인";
    });
    addLog("쿠폰 1건 미사용 처리");
    showToast("미사용으로 표시했습니다.");
  }

  if (action === "recall") {
    updateStudent(id, (student) => {
      student.status = "recalled";
      student.recalledAt = new Date().toISOString();
      student.note = "개별 회수";
    });
    addLog("쿠폰 1건 회수");
    showToast("쿠폰 1건을 회수했습니다.");
  }

  if (action === "reassign") {
    updateStudent(id, (student) => {
      student.status = "sent";
      student.barcode = makeBarcode(700);
      student.sentAt = new Date().toISOString();
      student.note = "회수 후 재발송";
    });
    addLog("회수 쿠폰 1건 재발송");
    showToast("회수분을 재발송했습니다.");
  }

  if (action === "refund") {
    updateStudent(id, (student) => {
      student.status = "refunded";
      student.refundedAt = new Date().toISOString();
      student.note = "개별 환불";
    });
    addLog("쿠폰 1건 환불 처리");
    showToast("환불 증빙에 반영했습니다.");
  }

  if (action === "copy") {
    const student = state.students.find((item) => item.id === id);
    if (student) {
      await navigator.clipboard?.writeText(`${student.name},${student.barcode},${student.amount}`);
      showToast("학생 쿠폰 정보를 복사했습니다.");
    }
  }
});

const uploadZone = $("#uploadZone");
uploadZone.addEventListener("dragover", (event) => {
  event.preventDefault();
  uploadZone.classList.add("dragging");
});
uploadZone.addEventListener("dragleave", () => uploadZone.classList.remove("dragging"));
uploadZone.addEventListener("drop", (event) => {
  event.preventDefault();
  uploadZone.classList.remove("dragging");
  handleRosterFile(event.dataTransfer.files[0]);
});

const menuToggle = $("#menuToggle");
const sidebar = $(".sidebar");
menuToggle?.addEventListener("click", () => {
  const isOpen = sidebar?.classList.toggle("open") || false;
  menuToggle.setAttribute("aria-expanded", String(isOpen));
});

$$(".nav-list a").forEach((link) => {
  link.addEventListener("click", () => {
    sidebar?.classList.remove("open");
    menuToggle?.setAttribute("aria-expanded", "false");
  });
});

render();
