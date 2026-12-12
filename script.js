/* ============================================================
   Cybersertex — interactions
   ============================================================ */

// Google Apps Script Web App URL (see google-apps-script/Code.gs).
// It appends every service request to a Google Sheet and refreshes a CSV copy.
// Leave empty to keep the local demo flow, which stores requests in this browser.
const FORM_ENDPOINT = "";

const $ = (selector, context = document) => context.querySelector(selector);
const $$ = (selector, context = document) => [...context.querySelectorAll(selector)];

const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ------------------------------------------------------------
   Year
   ------------------------------------------------------------ */

const yearEl = $("#year");
if (yearEl) yearEl.textContent = "2027";

/* ------------------------------------------------------------
   Header, mobile navigation and scrollspy
   ------------------------------------------------------------ */

const header = $("#siteHeader");
const menuToggle = $(".menu-toggle");
const mobileMenu = $("#mobileMenu");

const onHeaderScroll = () => {
  header?.classList.toggle("is-scrolled", window.scrollY > 18);
};

onHeaderScroll();
window.addEventListener("scroll", onHeaderScroll, { passive: true });

const scrollProgress = $(".scroll-progress");
let progressTicking = false;

const updateScrollProgress = () => {
  const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
  const progress = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
  document.documentElement.style.setProperty("--scroll-progress", progress.toFixed(4));
  progressTicking = false;
};

const requestScrollProgress = () => {
  if (progressTicking) return;
  progressTicking = true;
  window.requestAnimationFrame(updateScrollProgress);
};

if (scrollProgress) {
  window.addEventListener("scroll", requestScrollProgress, { passive: true });
  window.addEventListener("resize", requestScrollProgress);
  window.addEventListener("load", requestScrollProgress);
  updateScrollProgress();
}

function setMenu(open) {
  if (!menuToggle || !mobileMenu) return;
  menuToggle.setAttribute("aria-expanded", String(open));
  menuToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  mobileMenu.classList.toggle("is-open", open);
}

menuToggle?.addEventListener("click", () => {
  const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
  setMenu(!isOpen);
});

$$("a", mobileMenu).forEach((link) => link.addEventListener("click", () => setMenu(false)));

document.addEventListener("pointerdown", (event) => {
  if (!header || !mobileMenu?.classList.contains("is-open")) return;
  if (!header.contains(event.target)) setMenu(false);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") setMenu(false);
});

window.addEventListener("resize", () => {
  if (window.innerWidth > 980) setMenu(false);
});

const navLinks = $$(".desktop-nav a");
const navSections = navLinks
  .map((link) => {
    const id = link.getAttribute("href");
    const section = id ? $(id) : null;
    return section ? { link, section } : null;
  })
  .filter(Boolean);

if ("IntersectionObserver" in window && navSections.length) {
  const navObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const match = navSections.find(({ section }) => section === entry.target);
        if (!match) return;
        navLinks.forEach((link) => link.classList.remove("is-active"));
        match.link.classList.add("is-active");
      });
    },
    { rootMargin: "-38% 0px -52% 0px", threshold: 0 }
  );

  navSections.forEach(({ section }) => navObserver.observe(section));
}

/* ------------------------------------------------------------
   Scroll reveals
   ------------------------------------------------------------ */

const revealItems = $$("[data-reveal]");

if (prefersReducedMotion || !("IntersectionObserver" in window)) {
  revealItems.forEach((item) => item.classList.add("is-visible"));
} else {
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        revealObserver.unobserve(entry.target);
      });
    },
    { threshold: 0.09, rootMargin: "0px 0px -30px 0px" }
  );

  revealItems.forEach((item) => revealObserver.observe(item));
}

/* ------------------------------------------------------------
   Scroll-linked hero parallax
   ------------------------------------------------------------ */

const parallaxItems = $$("[data-parallax]");
const parallaxAllowed =
  !prefersReducedMotion &&
  window.matchMedia("(min-width: 981px) and (hover: hover) and (pointer: fine)").matches;

if (parallaxAllowed && parallaxItems.length) {
  let parallaxTicking = false;

  const updateParallax = () => {
    const travel = Math.min(window.scrollY, window.innerHeight * 1.15);
    parallaxItems.forEach((item) => {
      const speed = Number(item.dataset.parallax) || 0;
      item.style.setProperty("--parallax-y", `${(travel * speed).toFixed(2)}px`);
    });
    parallaxTicking = false;
  };

  const requestParallax = () => {
    if (parallaxTicking) return;
    parallaxTicking = true;
    window.requestAnimationFrame(updateParallax);
  };

  window.addEventListener("scroll", requestParallax, { passive: true });
  window.addEventListener("resize", requestParallax);
  updateParallax();
}

/* ------------------------------------------------------------
   Cursor spotlight on service cards
   ------------------------------------------------------------ */

if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
  $$(".spotlight").forEach((card) => {
    card.addEventListener("pointermove", (event) => {
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${event.clientX - rect.left}px`);
      card.style.setProperty("--my", `${event.clientY - rect.top}px`);
    });
  });
}

/* ------------------------------------------------------------
   Service filters
   ------------------------------------------------------------ */

const filterButtons = $$(".filter-btn");
const serviceCards = $$(".service-card");
const filterCount = $("#filterCount");

filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const filter = button.dataset.filter || "all";

    filterButtons.forEach((item) => {
      const selected = item === button;
      item.classList.toggle("is-active", selected);
      item.setAttribute("aria-pressed", String(selected));
    });

    let visible = 0;
    serviceCards.forEach((card) => {
      const categories = (card.dataset.categories || "").split(" ");
      const show = filter === "all" || categories.includes(filter);
      card.classList.toggle("is-filtered", !show);
      if (show) visible += 1;
    });

    if (filterCount) {
      filterCount.textContent = `${visible} service${visible === 1 ? "" : "s"}`;
    }
  });
});

/* ------------------------------------------------------------
   Preselect service from any CTA
   ------------------------------------------------------------ */

const serviceSelect = $("#service");

document.addEventListener("click", (event) => {
  const link = event.target.closest("[data-service-link]");
  if (!link || !serviceSelect) return;

  const service = link.dataset.serviceLink;
  const option = [...serviceSelect.options].find((item) => item.value === service);
  if (option) serviceSelect.value = service;
});

/* ------------------------------------------------------------
   Build profiles
   ------------------------------------------------------------ */

const buildProfiles = {
  everyday: {
    code: "CS / BUILD 01",
    name: "Everyday Essential",
    description:
      "A quiet, responsive machine for work, study, browsing and streaming. Clean inside, quick to boot and easy to upgrade when your needs change.",
    best: "Office · Study · Streaming",
    cta: "New PC Build",
    specs: [
      ["Processor", "6–8 core CPU", "Efficient everyday performance"],
      ["Memory", "16 GB DDR4/DDR5", "Smooth multitasking"],
      ["Storage", "1 TB NVMe SSD", "Fast boots, ample space"],
      ["Graphics", "Integrated graphics", "Upgrade-ready platform"],
      ["Power", "550–650W Bronze/Gold", "Quiet, reliable headroom"],
    ],
  },
  creator: {
    code: "CS / BUILD 02",
    name: "Creator Studio",
    description:
      "A content machine for editing, design and 3D work. Built around fast storage, plenty of memory and cooling that stays quiet under sustained load.",
    best: "Editing · Design · 3D",
    cta: "Custom PC Build",
    specs: [
      ["Processor", "8–12 core CPU", "Multi-core creative workload"],
      ["Memory", "32 GB DDR5", "Timelines, layers, renders"],
      ["Storage", "1 TB NVMe + 2 TB HDD", "Fast cache, deep archive"],
      ["Graphics", "RTX-class GPU", "GPU-accelerated workflows"],
      ["Power", "750W Gold", "Stable under long renders"],
    ],
  },
  gaming: {
    code: "CS / BUILD 03",
    name: "Gaming Performance",
    description:
      "A high-refresh machine built for modern titles, smooth streaming and room to grow. Balanced for 1440p play without paying for parts you will never use.",
    best: "1440p · High refresh · Streaming",
    cta: "Gaming PC Build",
    specs: [
      ["Processor", "8-core performance CPU", "High-clock gaming focus"],
      ["Memory", "32 GB DDR5", "Game + stream headroom"],
      ["Storage", "1 TB NVMe SSD", "Fast loads, quick installs"],
      ["Graphics", "RTX-class GPU", "1440p high refresh"],
      ["Power", "850W Gold", "Clean power, upgrade room"],
    ],
  },
  workstation: {
    code: "CS / BUILD 04",
    name: "Workstation Pro",
    description:
      "A no-compromise system for CAD, AI, simulation and heavy production. Every component is selected for sustained performance, not benchmark spikes.",
    best: "CAD · AI · Heavy production",
    cta: "Custom PC Build",
    specs: [
      ["Processor", "16+ core CPU", "Heavy parallel workloads"],
      ["Memory", "64 GB DDR5", "Large projects, many apps"],
      ["Storage", "2 TB NVMe SSD", "Fast project and cache drives"],
      ["Graphics", "Pro / RTX-class GPU", "Certified creative performance"],
      ["Power", "1000W Platinum", "Efficient, stable, quiet"],
    ],
  },
};

const buildTabs = $$(".build-tab");
const specList = $("#specList");
const buildCode = $("#buildCode");
const buildName = $("#buildName");
const buildDescription = $("#buildDescription");
const buildBest = $("#buildBest");
const buildCta = $("#buildCta");

function renderBuild(profileKey, animate = true) {
  const profile = buildProfiles[profileKey];
  if (!profile) return;

  buildTabs.forEach((tab) => {
    const selected = tab.dataset.build === profileKey;
    tab.classList.toggle("is-active", selected);
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
  });

  if (buildCode) buildCode.textContent = profile.code;
  if (buildName) buildName.textContent = profile.name;
  if (buildDescription) buildDescription.textContent = profile.description;
  if (buildBest) buildBest.textContent = profile.best;
  if (buildCta) {
    buildCta.dataset.serviceLink = profile.cta;
  }

  if (specList) {
    const rows = $$(".spec-row", specList);
    rows.forEach((row, index) => {
      const spec = profile.specs[index];
      if (!spec) return;
      const strong = $("strong", row);
      const detail = $("span", row);
      if (strong) strong.textContent = spec[1];
      if (detail) detail.textContent = spec[2];
    });

    if (!prefersReducedMotion && animate) {
      specList.classList.remove("is-updating");
      void specList.offsetWidth;
      specList.classList.add("is-updating");
      window.setTimeout(() => specList.classList.remove("is-updating"), 520);
    }
  }
}

renderBuild("gaming", false);

buildTabs.forEach((tab) => {
  tab.addEventListener("click", () => renderBuild(tab.dataset.build));

  tab.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const current = buildTabs.indexOf(tab);
    const direction = event.key === "ArrowRight" ? 1 : -1;
    const next = (current + direction + buildTabs.length) % buildTabs.length;
    buildTabs[next].focus();
    buildTabs[next].click();
  });
});

/* ------------------------------------------------------------
   Security self-check
   ------------------------------------------------------------ */

const riskInputs = $$("[data-risk]");
const riskDial = $("#riskDial");
const riskScore = $("#riskScore");
const riskLabel = $("#riskLabel");
const riskAdvice = $("#riskAdvice");

let riskFrame = 0;
let displayedRisk = 0;

function animateRiskScore(target) {
  if (!riskScore) return;

  if (prefersReducedMotion) {
    riskScore.textContent = String(target);
    displayedRisk = target;
    return;
  }

  window.cancelAnimationFrame(riskFrame);
  const start = displayedRisk;
  const started = performance.now();
  const duration = 480;

  const step = (now) => {
    const elapsed = Math.min(1, (now - started) / duration);
    const eased = 1 - Math.pow(1 - elapsed, 3);
    const value = Math.round(start + (target - start) * eased);
    displayedRisk = value;
    riskScore.textContent = String(value);

    if (elapsed < 1) {
      riskFrame = window.requestAnimationFrame(step);
    } else {
      displayedRisk = target;
    }
  };

  riskFrame = window.requestAnimationFrame(step);
}

const riskLevels = [
  {
    max: 0,
    label: "No flags selected",
    advice: "Tick what applies and we'll point you to the first thing to fix.",
    color: "#b9e1ff",
  },
  {
    max: 25,
    label: "Low exposure",
    advice: "A little exposure. Put unique passwords and two-factor authentication on your email first.",
    color: "#b9e1ff",
  },
  {
    max: 50,
    label: "Worth a cleanup",
    advice: "Start with your email account, install updates and review which apps can access your social profiles.",
    color: "#ffd75e",
  },
  {
    max: 75,
    label: "Needs attention",
    advice: "Prioritise account recovery, password cleanup and device updates. A guided checkup will close the gaps faster.",
    color: "#ffad5c",
  },
  {
    max: 100,
    label: "High exposure",
    advice: "Act on your email, banking and social accounts now. Secure email first — it is usually the recovery key for everything else.",
    color: "#ff715b",
  },
];

function updateRisk() {
  const score = riskInputs.reduce((total, input) => (input.checked ? total + Number(input.dataset.risk) : total), 0);
  const level = riskLevels.find((item) => score <= item.max) || riskLevels[riskLevels.length - 1];

  animateRiskScore(score);
  if (riskLabel) riskLabel.textContent = level.label;
  if (riskAdvice) riskAdvice.textContent = level.advice;
  if (riskDial) {
    riskDial.style.setProperty("--risk", String(score));
    riskDial.style.setProperty("--risk-color", level.color);
    riskDial.setAttribute("aria-label", `${score}% exposure — ${level.label}`);
  }
}

riskInputs.forEach((input) => input.addEventListener("change", updateRisk));
updateRisk();

/* ------------------------------------------------------------
   FAQ — keep one answer open at a time
   ------------------------------------------------------------ */

const faqItems = $$(".faq-item");

faqItems.forEach((item) => {
  item.addEventListener("toggle", () => {
    if (!item.open) return;
    faqItems.forEach((other) => {
      if (other !== item) other.open = false;
    });
  });
});

/* ------------------------------------------------------------
   Service request form
   ------------------------------------------------------------ */

const form = $("#contactForm");
const formStatus = $("#formStatus");
const submitBtn = $("#submitBtn");
const formSuccess = $("#formSuccess");
const successKicker = $("#successKicker");
const successTitle = $("#successTitle");
const successText = $("#successText");
const successRef = $("#successRef");
const downloadCsv = $("#downloadCsv");
const resetFormBtn = $("#resetForm");
const emailDirect = $("#emailDirect");
const whatsappRequest = $("#whatsappRequest");

const ENQUIRY_STORAGE_KEY = "cybersertex_enquiries";
const WHATSAPP_NUMBER = "917076501101";
const WHATSAPP_DISPLAY = "+91 70765 01101";

const CSV_HEADERS = [
  "Request ID",
  "Submitted At",
  "Name",
  "Email",
  "Phone",
  "Service",
  "Device / Platform",
  "Urgency",
  "Message",
  "Consent",
  "Status",
  "Source",
];

function setFormStatus(message = "") {
  if (formStatus) formStatus.textContent = message;
}

function createRequestId() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return `CS-${window.crypto.randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase()}`;
  }
  return `CS-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

function csvCell(value) {
  const text = value == null ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function buildRequestCsv(payload) {
  const row = [
    payload.requestId,
    payload.submittedAt,
    payload.name,
    payload.email,
    payload.phone,
    payload.service,
    payload.device,
    payload.urgency,
    payload.message,
    payload.consent,
    "New",
    payload.source,
  ];
  const lines = [CSV_HEADERS, row].map((cells) => cells.map(csvCell).join(","));
  return `\ufeff${lines.join("\r\n")}`;
}

function prepareCsvDownload(payload) {
  if (!downloadCsv) return;

  if (downloadCsv.dataset.objectUrl) {
    URL.revokeObjectURL(downloadCsv.dataset.objectUrl);
  }

  const blob = new Blob([buildRequestCsv(payload)], { type: "text/csv;charset=utf-8" });
  const objectUrl = URL.createObjectURL(blob);

  downloadCsv.href = objectUrl;
  downloadCsv.download = `${payload.requestId}-cybersertex-service-request.csv`;
  downloadCsv.dataset.objectUrl = objectUrl;
  downloadCsv.hidden = false;
}

function clearCsvDownload() {
  if (!downloadCsv) return;
  if (downloadCsv.dataset.objectUrl) {
    URL.revokeObjectURL(downloadCsv.dataset.objectUrl);
    delete downloadCsv.dataset.objectUrl;
  }
  downloadCsv.removeAttribute("href");
  downloadCsv.hidden = true;
}

function saveLocalEnquiry(payload) {
  try {
    const existing = JSON.parse(localStorage.getItem(ENQUIRY_STORAGE_KEY) || "[]");
    existing.push(payload);
    localStorage.setItem(ENQUIRY_STORAGE_KEY, JSON.stringify(existing.slice(-20)));
  } catch {
    // Local storage can be unavailable in private browsing. The UI still works.
  }
}

function buildWhatsAppMessage(payload) {
  const lines = [
    "New Cybersertex service request",
    `Reference: ${payload.requestId}`,
    `Name: ${payload.name}`,
  ];

  if (payload.phone) lines.push(`Phone: ${payload.phone}`);
  if (payload.email) lines.push(`Email: ${payload.email}`);
  if (payload.service) lines.push(`Service: ${payload.service}`);
  if (payload.device) lines.push(`Device: ${payload.device}`);
  if (payload.urgency) lines.push(`Urgency: ${payload.urgency}`);

  if (payload.message) {
    // Keep the wa.me URL within practical browser limits. The full text is in
    // the CSV and the workshop sheet.
    const limit = 900;
    const details =
      payload.message.length > limit ? `${payload.message.slice(0, limit).trimEnd()}…` : payload.message;
    lines.push("", "Details:", details);
  }

  lines.push("", `CSV file: ${payload.requestId}-cybersertex-service-request.csv`);
  if (payload.source) lines.push(`Source: ${payload.source}`);

  return lines.join("\n");
}

function buildWhatsAppUrl(payload) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(buildWhatsAppMessage(payload))}`;
}

function triggerCsvDownload() {
  if (!downloadCsv || !downloadCsv.dataset.objectUrl) return;

  // A detached link is not enough in every browser, so click a temporary one.
  const link = document.createElement("a");
  link.href = downloadCsv.dataset.objectUrl;
  link.download = downloadCsv.download;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function showSuccess(firstName, email, payload, connected) {
  if (!form || !formSuccess) return;

  form.hidden = true;
  formSuccess.hidden = false;

  const safeName = firstName ? `, ${firstName}` : "";
  if (successKicker) {
    successKicker.textContent = connected ? "REQUEST LOGGED" : "REQUEST SAVED";
  }
  if (successTitle) successTitle.textContent = `Thanks${safeName} — we've got it.`;
  if (successText) {
    successText.textContent = email
      ? `We will reply to ${email} within one business day. Tap WhatsApp to send the same request to the workshop instantly.`
      : "We will get back to you within one business day. Tap WhatsApp to send the same request to the workshop instantly.";
  }
  if (successRef) {
    successRef.textContent = connected
      ? `Reference ${payload.requestId} · added to the workshop sheet and CSV log.`
      : `Reference ${payload.requestId} · saved on this device.`;
    successRef.hidden = false;
  }

  if (emailDirect) {
    emailDirect.setAttribute(
      "href",
      `mailto:cybersertex@outlook.com?subject=${encodeURIComponent(
        `Cybersertex service request ${payload.requestId}`
      )}`
    );
  }

  if (whatsappRequest) {
    whatsappRequest.href = buildWhatsAppUrl(payload);
    whatsappRequest.setAttribute(
      "aria-label",
      `Send request ${payload.requestId} to Cybersertex on WhatsApp at ${WHATSAPP_DISPLAY}`
    );
    whatsappRequest.hidden = false;
  }

  prepareCsvDownload(payload);

  formSuccess.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "center" });
}

whatsappRequest?.addEventListener("click", () => {
  // The chat opens with the request details pre-filled. Downloading the CSV
  // here means the same file is ready to attach in the WhatsApp chat.
  triggerCsvDownload();
});

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  setFormStatus("");

  if (!form.checkValidity()) {
    form.reportValidity();
    setFormStatus("Please complete the highlighted fields.");
    return;
  }

  const data = new FormData(form);
  const read = (name) => String(data.get(name) || "").trim();
  const firstName = read("name").split(/\s+/)[0] || "";
  const email = read("email");

  const payload = {
    requestId: createRequestId(),
    name: read("name"),
    phone: read("phone"),
    email,
    service: read("service"),
    device: read("device"),
    urgency: read("urgency") || "Standard",
    message: read("message"),
    consent: data.get("consent") ? "Yes" : "No",
    website: read("website"),
    submittedAt: new Date().toISOString(),
    source: window.location.href,
    userAgent: navigator.userAgent,
  };

  if (submitBtn) {
    submitBtn.disabled = true;
    const label = $("span", submitBtn);
    if (label) label.textContent = "Sending request…";
  }

  try {
    if (FORM_ENDPOINT) {
      // text/plain keeps this a "simple" request so Apps Script avoids CORS preflight.
      const response = await fetch(FORM_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "text/plain;charset=utf-8",
          Accept: "application/json",
        },
        body: JSON.stringify(payload),
        redirect: "follow",
      });

      const text = await response.text();
      let result = null;
      try {
        result = text ? JSON.parse(text) : null;
      } catch {
        result = null;
      }

      if (!response.ok) {
        throw new Error((result && result.error) || `The request endpoint returned ${response.status}.`);
      }
      if (!result) {
        throw new Error("The request endpoint returned an unexpected response.");
      }
      if (result.ok === false || result.success === false) {
        throw new Error(result.error || "The request endpoint rejected the submission.");
      }
      if (result && result.requestId) {
        payload.requestId = String(result.requestId);
      }
    } else {
      // Static-site demo: retain the enquiry in this browser so nothing is lost.
      saveLocalEnquiry(payload);
      await new Promise((resolve) => window.setTimeout(resolve, 600));
    }

    showSuccess(firstName, email, payload, Boolean(FORM_ENDPOINT));
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    setFormStatus(
      message && message !== "Failed to fetch"
        ? `${message} Please email cybersertex@outlook.com if this keeps happening.`
        : "Something went wrong sending the request. Please email cybersertex@outlook.com instead."
    );
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      const label = $("span", submitBtn);
      if (label) label.textContent = "Send service request";
    }
  }
});

resetFormBtn?.addEventListener("click", () => {
  if (!form || !formSuccess) return;
  form.reset();
  form.hidden = false;
  formSuccess.hidden = true;
  setFormStatus("");
  clearCsvDownload();
  if (whatsappRequest) {
    whatsappRequest.hidden = true;
    whatsappRequest.removeAttribute("href");
    whatsappRequest.removeAttribute("aria-label");
  }
  if (successRef) {
    successRef.hidden = true;
    successRef.textContent = "";
  }
  const nameField = $("#name");
  if (nameField) nameField.focus();
});

/* ------------------------------------------------------------
   PC health check — local browser scan
   ------------------------------------------------------------ */

const deviceChips = $("#deviceChips");
const runHealthScanBtn = $("#runHealthScan");
const healthProgress = $("#healthProgress");
const healthProgressBar = $("#healthProgressBar");
const healthProgressLabel = $("#healthProgressLabel");
const healthResult = $("#healthResult");
const healthDial = $("#healthDial");
const healthScore = $("#healthScore");
const healthVerdict = $("#healthVerdict");
const healthSummary = $("#healthSummary");
const healthChecks = $("#healthChecks");
const downloadHealthCsvBtn = $("#downloadHealthCsv");

const healthState = {
  running: false,
  scannedAt: null,
  score: null,
  verdict: "",
  results: [],
};

const HEALTH_STATUS = {
  pass: { tag: "PASS", icon: "i-check" },
  warn: { tag: "WARN", icon: "i-alert" },
  fail: { tag: "FAIL", icon: "i-alert" },
  unknown: { tag: "N/A", icon: "i-pulse" },
};

let healthFrame = 0;
let healthWatchdog = 0;
let displayedHealth = 0;

const healthDelay = (ms) =>
  new Promise((resolve) => window.setTimeout(resolve, prefersReducedMotion ? Math.min(ms, 80) : ms));

function detectPlatform() {
  const ua = navigator.userAgent;
  const platform = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "";
  const source = `${platform} ${ua}`;

  const isIPadDesktopMode =
    /Mac/i.test(source) && typeof navigator.maxTouchPoints === "number" && navigator.maxTouchPoints > 1;

  if (/Windows/i.test(source)) return "Windows";
  if (/Android/i.test(ua)) return "Android";
  if (/iPhone|iPad|iPod/i.test(ua) || isIPadDesktopMode) return "iOS";
  if (/Mac/i.test(source)) return "macOS";
  if (/Linux/i.test(source)) return "Linux";
  return "Unknown OS";
}

function detectBrowser() {
  const ua = navigator.userAgent;
  if (/Edg\//.test(ua)) return "Edge";
  if (/OPR\//.test(ua)) return "Opera";
  if (/Firefox\//.test(ua)) return "Firefox";
  if (/Chrome\//.test(ua) && !/Chromium\//.test(ua)) return "Chrome";
  if (/Safari\//.test(ua) && /Version\//.test(ua)) return "Safari";
  return "Browser";
}

function healthDeviceSummary() {
  const threads = navigator.hardwareConcurrency;
  const memory = navigator.deviceMemory;
  return [
    detectPlatform(),
    detectBrowser(),
    threads ? `${threads} threads` : "CPU not exposed",
    memory ? `${memory} GB RAM` : "RAM not exposed",
  ];
}

function renderDeviceChips() {
  if (!deviceChips) return;

  const chips = [...healthDeviceSummary(), "Local only"];
  const nodes = chips.map((text) => {
    const chip = document.createElement("span");
    chip.className = "device-chip";
    chip.textContent = text;
    return chip;
  });

  deviceChips.replaceChildren(...nodes);
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, index);
  return `${value.toFixed(index > 2 ? 1 : 0)} ${units[index]}`;
}

function shorten(text, maxLength = 70) {
  const value = String(text || "").trim();
  return value.length > maxLength ? `${value.slice(0, maxLength - 1)}…` : value;
}

function detectGpuRenderer() {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
    if (!gl) return null;

    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = info
      ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
      : gl.getParameter(gl.RENDERER);

    return renderer ? String(renderer).trim() : null;
  } catch {
    return null;
  }
}

function sampleFrameRate(duration = 650) {
  return new Promise((resolve) => {
    if (typeof window.requestAnimationFrame !== "function") {
      resolve(null);
      return;
    }

    const intervals = [];
    let frames = 0;
    let last = performance.now();
    const started = last;
    let finished = false;
    let watchdog = 0;

    const finish = (value) => {
      if (finished) return;
      finished = true;
      window.clearTimeout(watchdog);
      resolve(value);
    };

    // A hidden or occluded tab can pause requestAnimationFrame entirely.
    // Resolve as unknown instead of leaving the scan stuck.
    watchdog = window.setTimeout(() => finish(null), duration + 1400);

    const step = (now) => {
      if (finished) return;

      const delta = now - last;
      last = now;
      if (frames > 0 && delta > 0) intervals.push(delta);
      frames += 1;

      if (now - started < duration) {
        window.requestAnimationFrame(step);
        return;
      }

      if (intervals.length < 3) {
        finish(null);
        return;
      }

      intervals.sort((a, b) => a - b);
      const keep = Math.max(1, Math.ceil(intervals.length * 0.9));
      const trimmed = intervals.slice(0, keep);
      const average = trimmed.reduce((total, value) => total + value, 0) / trimmed.length;
      finish({
        fps: Math.round(1000 / average),
        worst: Math.round(intervals[intervals.length - 1]),
      });
    };

    window.requestAnimationFrame(step);
  });
}

function makeHealthCheck(status, points, value, detail, fix) {
  return { status, points, value, detail, fix };
}

function checkProcessor() {
  const cores = navigator.hardwareConcurrency;

  if (!cores) {
    return makeHealthCheck(
      "unknown",
      null,
      "Not exposed",
      "This browser does not share the processor thread count.",
      "Run the platform deep scan below for exact CPU details."
    );
  }

  const label = `${cores} thread${cores === 1 ? "" : "s"}`;

  if (cores >= 8) {
    return makeHealthCheck(
      "pass",
      100,
      label,
      "Plenty of headroom for browsing, office work and multitasking.",
      "No action needed."
    );
  }

  if (cores >= 4) {
    return makeHealthCheck(
      "pass",
      84,
      label,
      "Enough for everyday work. Heavy editing or gaming will want more cores.",
      "Close heavy apps while working and keep the cooling system clean."
    );
  }

  if (cores >= 2) {
    return makeHealthCheck(
      "warn",
      55,
      label,
      "Limited headroom. Background apps can make the system feel sluggish.",
      "Close unused background apps and review startup programs."
    );
  }

  return makeHealthCheck(
    "fail",
    30,
    label,
    "Modern apps will be slow on this processor.",
    "A hardware upgrade is the real fix. Book a diagnostic to confirm."
  );
}

function checkMemory() {
  const memory = navigator.deviceMemory;

  if (!memory) {
    return makeHealthCheck(
      "unknown",
      null,
      "Not exposed",
      "This browser does not share a memory estimate.",
      "Run the platform deep scan below for installed and available RAM."
    );
  }

  if (memory >= 8) {
    return makeHealthCheck(
      "pass",
      92,
      `${memory} GB (browser estimate)`,
      "Healthy for daily work. The browser caps this value at 8 GB, so the real figure may be higher.",
      "No action needed."
    );
  }

  if (memory >= 4) {
    return makeHealthCheck(
      "warn",
      62,
      `${memory} GB (browser estimate)`,
      "Fine for light browsing, tight with many tabs or creative apps.",
      "Keep fewer tabs open, or add more RAM if the machine slows down."
    );
  }

  return makeHealthCheck(
    "fail",
    35,
    `${memory} GB (browser estimate)`,
    "Memory is very limited for modern software.",
    "Close heavy apps and plan a RAM upgrade."
  );
}

function checkGraphics() {
  const renderer = detectGpuRenderer();

  if (!renderer) {
    return makeHealthCheck(
      "warn",
      45,
      "Not available",
      "WebGL is unavailable, so hardware acceleration may be off or blocked.",
      "Enable hardware acceleration in the browser and update the graphics driver."
    );
  }

  if (/swiftshader|llvmpipe|software|microsoft basic render|mesa offscreen/i.test(renderer)) {
    return makeHealthCheck(
      "warn",
      55,
      shorten(renderer, 64),
      "Software rendering is active, which pushes graphics work onto the CPU.",
      "Turn on hardware acceleration and install the latest GPU driver."
    );
  }

  return makeHealthCheck(
    "pass",
    100,
    shorten(renderer, 64),
    "Hardware acceleration is available to the browser.",
    "Keep the graphics driver current."
  );
}

async function checkResponsiveness() {
  if (document.hidden) {
    return makeHealthCheck(
      "unknown",
      null,
      "Skipped",
      "The tab was in the background, so frame timing is not reliable.",
      "Keep this tab visible and run the check again."
    );
  }

  const sample = await sampleFrameRate();

  if (!sample) {
    return makeHealthCheck(
      "unknown",
      null,
      "Not measured",
      "The browser did not provide enough frame timing data.",
      "Try the check again in a visible tab."
    );
  }

  if (sample.fps >= 50) {
    return makeHealthCheck(
      "pass",
      100,
      `${sample.fps} fps`,
      `Frame pacing stayed smooth (worst gap ${sample.worst} ms).`,
      "No action needed."
    );
  }

  if (sample.fps >= 30) {
    return makeHealthCheck(
      "warn",
      62,
      `${sample.fps} fps`,
      `Frame pacing stuttered (worst gap ${sample.worst} ms). Background load or thermal throttling can cause this.`,
      "Close background apps and check that the vents and fan are clean."
    );
  }

  return makeHealthCheck(
    "fail",
    28,
    `${sample.fps} fps`,
    `Severe frame drops were measured (worst gap ${sample.worst} ms).`,
    "Check CPU load, temperatures and malware. Book a diagnostic if it persists."
  );
}

function checkNetwork() {
  const connection =
    navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;

  if (!navigator.onLine) {
    return makeHealthCheck(
      "fail",
      15,
      "Offline",
      "This device reports no network connection.",
      "Reconnect Wi-Fi or Ethernet before relying on cloud services."
    );
  }

  const type = connection && connection.effectiveType ? String(connection.effectiveType) : "";
  const downlink = connection && connection.downlink ? Number(connection.downlink) : 0;
  const measured = type
    ? `${type.toUpperCase()}${downlink > 0 ? ` · ~${downlink} Mbps` : ""}`
    : "Online";

  if (type === "slow-2g" || type === "2g") {
    return makeHealthCheck(
      "fail",
      30,
      measured,
      "The connection is very slow for updates and cloud backups.",
      "Move closer to the router or use a wired connection."
    );
  }

  if (type === "3g") {
    return makeHealthCheck(
      "warn",
      60,
      measured,
      "The connection is usable but slow for large downloads.",
      "Prefer a 5 GHz Wi-Fi band or wired Ethernet for big transfers."
    );
  }

  return makeHealthCheck(
    "pass",
    type === "4g" ? 95 : 85,
    measured,
    "The device is online. Connection type is a browser estimate, not a speed test.",
    "No action needed."
  );
}

async function checkBattery() {
  if (typeof navigator.getBattery !== "function") {
    return makeHealthCheck(
      "unknown",
      null,
      "Not exposed",
      "This browser does not share battery information.",
      "Run the platform deep scan below for battery health and wear."
    );
  }

  let battery = null;
  try {
    battery = await navigator.getBattery();
  } catch {
    battery = null;
  }

  if (!battery || typeof battery.level !== "number") {
    return makeHealthCheck(
      "unknown",
      null,
      "Not available",
      "The battery status could not be read.",
      "Run the platform deep scan below for battery health and wear."
    );
  }

  const percent = Math.round(battery.level * 100);

  if (battery.charging) {
    return makeHealthCheck(
      "pass",
      100,
      `${percent}% · charging`,
      "The battery is on charge and the adapter is supplying power.",
      "No action needed."
    );
  }

  if (percent >= 50) {
    return makeHealthCheck(
      "pass",
      92,
      `${percent}%`,
      "Battery level is healthy for portable use.",
      "No action needed."
    );
  }

  if (percent >= 20) {
    return makeHealthCheck(
      "warn",
      58,
      `${percent}%`,
      "The battery is getting low.",
      "Keep the charger connected during heavy work."
    );
  }

  return makeHealthCheck(
    "fail",
    25,
    `${percent}%`,
    "Battery level is critically low and the device may shut down.",
    "Connect the charger now. If it drains quickly when full, the battery may need replacement."
  );
}

async function checkStorage() {
  if (!navigator.storage || typeof navigator.storage.estimate !== "function") {
    return makeHealthCheck(
      "unknown",
      null,
      "Not exposed",
      "This browser does not share a storage estimate.",
      "Run the platform deep scan below to check real disk space and drive health."
    );
  }

  let estimate = null;
  try {
    estimate = await navigator.storage.estimate();
  } catch {
    estimate = null;
  }

  if (!estimate || !estimate.quota) {
    return makeHealthCheck(
      "unknown",
      null,
      "Not available",
      "The browser storage quota could not be read.",
      "Run the platform deep scan below to check real disk space and drive health."
    );
  }

  const available = Math.max(0, estimate.quota - (estimate.usage || 0));

  if (available >= 1024 * 1024 * 1024) {
    return makeHealthCheck(
      "pass",
      95,
      `${formatBytes(available)} available`,
      "Browser storage quota is healthy. This is not the same as free disk space.",
      "No action needed."
    );
  }

  if (available >= 200 * 1024 * 1024) {
    return makeHealthCheck(
      "warn",
      62,
      `${formatBytes(available)} available`,
      "Browser storage quota is limited. This is not the same as free disk space.",
      "Clear cached site data and check free space on the system drive."
    );
  }

  return makeHealthCheck(
    "fail",
    35,
    `${formatBytes(available)} available`,
    "Browser storage quota is very low. Sites may fail to cache data.",
    "Clear site data and check free space on the system drive."
  );
}

const HEALTH_CHECKS = [
  {
    id: "cpu",
    label: "Processor",
    weight: 1.2,
    progress: "Reading processor and memory…",
    run: checkProcessor,
  },
  {
    id: "memory",
    label: "Memory",
    weight: 1.2,
    progress: "Reading processor and memory…",
    run: checkMemory,
  },
  {
    id: "graphics",
    label: "Graphics",
    weight: 0.9,
    progress: "Checking graphics acceleration…",
    run: checkGraphics,
  },
  {
    id: "responsiveness",
    label: "Responsiveness",
    weight: 1.2,
    progress: "Measuring frame pacing…",
    run: checkResponsiveness,
  },
  {
    id: "network",
    label: "Network",
    weight: 0.7,
    progress: "Checking the connection…",
    run: checkNetwork,
  },
  {
    id: "battery",
    label: "Battery",
    weight: 0.6,
    progress: "Checking battery and storage…",
    run: checkBattery,
  },
  {
    id: "storage",
    label: "Storage quota",
    weight: 0.8,
    progress: "Checking battery and storage…",
    run: checkStorage,
  },
];

function healthVerdictFor(score) {
  if (score == null) return { verdict: "Scan incomplete", color: "#718198" };
  if (score >= 85) return { verdict: "Excellent condition", color: "#8fdcff" };
  if (score >= 70) return { verdict: "Running well", color: "#b9e1ff" };
  if (score >= 50) return { verdict: "Needs attention", color: "#ffd75e" };
  return { verdict: "At risk", color: "#ff715b" };
}

function animateHealthScore(target, color) {
  if (!healthScore || !healthDial) return;

  if (prefersReducedMotion) {
    displayedHealth = target;
    healthScore.textContent = String(target);
    healthDial.style.setProperty("--health", String(target));
    healthDial.style.setProperty("--health-color", color);
    return;
  }

  window.cancelAnimationFrame(healthFrame);
  window.clearTimeout(healthWatchdog);
  const start = displayedHealth;
  const started = performance.now();
  const duration = 620;
  let settled = false;

  const complete = () => {
    if (settled) return;
    settled = true;
    window.clearTimeout(healthWatchdog);
    displayedHealth = target;
    healthScore.textContent = String(target);
    healthDial.style.setProperty("--health", String(target));
  };

  // If the tab is hidden, requestAnimationFrame can pause. Make sure the
  // final figure still appears instead of leaving the dial on "--".
  healthWatchdog = window.setTimeout(complete, duration + 400);

  const step = (now) => {
    if (settled) return;

    const elapsed = Math.min(1, (now - started) / duration);
    const eased = 1 - Math.pow(1 - elapsed, 3);
    const value = Math.round(start + (target - start) * eased);
    displayedHealth = value;
    healthScore.textContent = String(value);
    healthDial.style.setProperty("--health", String(value));

    if (elapsed < 1) {
      healthFrame = window.requestAnimationFrame(step);
    } else {
      complete();
    }
  };

  healthDial.style.setProperty("--health-color", color);
  healthFrame = window.requestAnimationFrame(step);
}

function setHealthProgress(percent, label) {
  if (healthProgressBar) healthProgressBar.style.width = `${percent}%`;
  if (healthProgressLabel && label) healthProgressLabel.textContent = label;
}

function renderHealthRow(check) {
  if (!healthChecks) return;

  const status = HEALTH_STATUS[check.status] || HEALTH_STATUS.unknown;
  const row = document.createElement("li");
  row.className = `health-check is-${check.status}`;

  const iconWrap = document.createElement("span");
  iconWrap.className = "health-check-icon";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#${status.icon}`);
  svg.appendChild(use);
  iconWrap.appendChild(svg);

  const body = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = check.label;
  const detail = document.createElement("p");
  detail.textContent = check.detail;
  body.append(title, detail);

  const tag = document.createElement("span");
  tag.className = "health-check-tag";
  tag.textContent = status.tag;

  row.append(iconWrap, body, tag);
  healthChecks.appendChild(row);
}

function clearHealthDownload() {
  if (!downloadHealthCsvBtn) return;
  if (downloadHealthCsvBtn.dataset.objectUrl) {
    URL.revokeObjectURL(downloadHealthCsvBtn.dataset.objectUrl);
    delete downloadHealthCsvBtn.dataset.objectUrl;
  }
  downloadHealthCsvBtn.removeAttribute("href");
  downloadHealthCsvBtn.hidden = true;
}

function buildHealthCsv() {
  const when = (healthState.scannedAt || new Date()).toISOString();
  const score = healthState.score == null ? "Incomplete" : `${healthState.score}/100`;
  const rows = [
    ["Cybersertex PC health check"],
    ["Generated", when],
    ["Device", healthDeviceSummary().join(" · ")],
    ["Score", score],
    ["Verdict", healthState.verdict],
    [],
    ["Check", "Result", "Measured", "Detail", "Recommendation"],
    ...healthState.results.map((check) => [
      check.label,
      (HEALTH_STATUS[check.status] || HEALTH_STATUS.unknown).tag,
      check.value || "",
      check.detail || "",
      check.fix || "",
    ]),
    [],
    ["Note", "Browser scan only. Run the platform deep scan below for disk, drive health, temperature and driver checks."],
  ];

  return `\ufeff${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
}

function prepareHealthDownload() {
  if (!downloadHealthCsvBtn) return;

  clearHealthDownload();

  const blob = new Blob([buildHealthCsv()], { type: "text/csv;charset=utf-8" });
  const objectUrl = URL.createObjectURL(blob);
  const scanned = healthState.scannedAt || new Date();
  const date = `${scanned.getFullYear()}-${String(scanned.getMonth() + 1).padStart(2, "0")}-${String(
    scanned.getDate()
  ).padStart(2, "0")}`;

  downloadHealthCsvBtn.href = objectUrl;
  downloadHealthCsvBtn.download = `cybersertex-health-${date}.csv`;
  downloadHealthCsvBtn.dataset.objectUrl = objectUrl;
  downloadHealthCsvBtn.hidden = false;
}

function resetHealthDisplay() {
  if (healthChecks) healthChecks.replaceChildren();
  if (healthVerdict) healthVerdict.textContent = "Scanning…";
  if (healthSummary) {
    healthSummary.textContent = "Reading local hardware signals. Nothing leaves this device.";
  }
  if (healthScore) healthScore.textContent = "--";
  if (healthDial) {
    healthDial.style.setProperty("--health", "0");
    healthDial.style.setProperty("--health-color", "#b9e1ff");
    healthDial.setAttribute("aria-label", "Scan in progress");
  }
  displayedHealth = 0;
  clearHealthDownload();
}

function finishHealthScan() {
  const scored = healthState.results.filter((check) => check.points != null);
  const totalWeight = scored.reduce((total, check) => total + check.weight, 0);
  let score = null;

  if (totalWeight > 0) {
    score = Math.round(
      scored.reduce((total, check) => total + check.points * check.weight, 0) / totalWeight
    );
  }

  healthState.score = score;
  healthState.scannedAt = new Date();

  const verdict = healthVerdictFor(score);
  healthState.verdict = verdict.verdict;

  if (healthVerdict) healthVerdict.textContent = verdict.verdict;

  const issues = healthState.results.filter(
    (check) => check.status === "warn" || check.status === "fail"
  );
  const hidden = healthState.results.filter((check) => check.status === "unknown");

  if (healthSummary) {
    if (score == null) {
      healthSummary.textContent =
        "This browser hid too many hardware signals. Run the platform deep scan below for a full report.";
    } else if (issues.length) {
      const lead = issues[0];
      healthSummary.textContent = `${issues.length} item${
        issues.length === 1 ? "" : "s"
      } worth checking. Start with ${lead.label.toLowerCase()}: ${lead.fix}`;
    } else if (hidden.length) {
      healthSummary.textContent = `No warnings in the checks this browser exposed. ${hidden.length} signal${
        hidden.length === 1 ? " was" : "s were"
      } hidden — run the platform deep scan below for the full picture.`;
    } else {
      healthSummary.textContent =
        "No obvious bottlenecks. Run the platform deep scan below for temperatures, drive health and driver details.";
    }
  }

  if (score == null) {
    displayedHealth = 0;
    if (healthScore) healthScore.textContent = "--";
    if (healthDial) {
      healthDial.style.setProperty("--health", "0");
      healthDial.style.setProperty("--health-color", "#718198");
      healthDial.setAttribute("aria-label", "Scan incomplete");
    }
  } else {
    animateHealthScore(score, verdict.color);
    if (healthDial) {
      healthDial.setAttribute("aria-label", `${score} out of 100 — ${verdict.verdict}`);
    }
  }

  prepareHealthDownload();
}

async function runHealthChecks() {
  if (healthState.running) return;

  healthState.running = true;
  healthState.results = [];
  healthState.score = null;
  healthState.verdict = "";
  healthState.scannedAt = null;

  resetHealthDisplay();

  if (runHealthScanBtn) {
    runHealthScanBtn.disabled = true;
    const label = $("span", runHealthScanBtn);
    if (label) label.textContent = "Scanning…";
  }
  if (healthProgress) healthProgress.hidden = false;
  if (healthResult) {
    healthResult.classList.add("is-scanning");
    healthResult.setAttribute("aria-busy", "true");
  }

  setHealthProgress(4, "Starting local scan…");

  try {
    for (let index = 0; index < HEALTH_CHECKS.length; index += 1) {
      const step = HEALTH_CHECKS[index];
      setHealthProgress(Math.round((index / HEALTH_CHECKS.length) * 100), step.progress);
      await healthDelay(260);

      let result;
      try {
        result = await step.run();
      } catch {
        result = makeHealthCheck(
          "unknown",
          null,
          "Unavailable",
          "This check could not run in this browser.",
          "Run the platform deep scan below for this information."
        );
      }

      const record = { id: step.id, label: step.label, weight: step.weight, ...result };
      healthState.results.push(record);
      renderHealthRow(record);
      setHealthProgress(
        Math.round(((index + 1) / HEALTH_CHECKS.length) * 100),
        step.progress
      );
    }

    setHealthProgress(100, "Compiling your report…");
    await healthDelay(380);
    finishHealthScan();
  } finally {
    healthState.running = false;
    if (healthProgress) healthProgress.hidden = true;
    if (healthResult) {
      healthResult.classList.remove("is-scanning");
      healthResult.setAttribute("aria-busy", "false");
    }
    if (runHealthScanBtn) {
      runHealthScanBtn.disabled = false;
      const label = $("span", runHealthScanBtn);
      if (label) label.textContent = "Run again";
    }
  }
}

runHealthScanBtn?.addEventListener("click", runHealthChecks);
renderDeviceChips();

/* ------------------------------------------------------------
   Security scan — real-time browser exposure
   ------------------------------------------------------------ */

const loopholeChips = $("#loopholeChips");
const runLoopholeScanBtn = $("#runLoopholeScan");
const loopholeProgress = $("#loopholeProgress");
const loopholeProgressBar = $("#loopholeProgressBar");
const loopholeProgressLabel = $("#loopholeProgressLabel");
const loopholeResult = $("#loopholeResult");
const loopholeDial = $("#loopholeDial");
const loopholeScore = $("#loopholeScore");
const loopholeVerdict = $("#loopholeVerdict");
const loopholeSummary = $("#loopholeSummary");
const loopholeChecks = $("#loopholeChecks");
const downloadLoopholeCsvBtn = $("#downloadLoopholeCsv");

const loopholeState = {
  running: false,
  scannedAt: null,
  score: null,
  verdict: "",
  results: [],
};

// Exposure tags: lower is better. OK means no exposure in this check.
const LOOPHOLE_STATUS = {
  ok: { tag: "OK", icon: "i-check", className: "is-pass" },
  low: { tag: "LOW", icon: "i-check", className: "is-low" },
  med: { tag: "MED", icon: "i-alert", className: "is-med" },
  high: { tag: "HIGH", icon: "i-alert", className: "is-fail" },
  unknown: { tag: "N/A", icon: "i-pulse", className: "is-idle" },
};

let loopholeFrame = 0;
let loopholeWatchdog = 0;
let displayedLoophole = 0;

const loopholeDelay = (ms) =>
  new Promise((resolve) => window.setTimeout(resolve, prefersReducedMotion ? Math.min(ms, 80) : ms));

function makeLoophole(status, points, value, detail, fix) {
  return { status, points, value, detail, fix };
}

function isLocalHost() {
  const host = location.hostname;
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "[::1]" ||
    host.endsWith(".local")
  );
}

function renderLoopholeChips() {
  if (!loopholeChips) return;

  const chips = [detectPlatform(), detectBrowser(), "Read only", "Real time"];
  const nodes = chips.map((text) => {
    const chip = document.createElement("span");
    chip.className = "device-chip";
    chip.textContent = text;
    return chip;
  });

  loopholeChips.replaceChildren(...nodes);
}

function loopholeCheckSecureContext() {
  const protocol = (location.protocol || "").replace(":", "") || "unknown";

  if (window.isSecureContext) {
    return makeLoophole(
      "ok",
      0,
      "Secure context",
      "This page is served over HTTPS (or localhost), so traffic and browser APIs are protected in transit.",
      "No action needed."
    );
  }

  return makeLoophole(
    "high",
    90,
    `${protocol} connection`,
    "This page is not in a secure context. Passwords, cookies and form data can be read or changed in transit.",
    "Only enter details on an HTTPS address, and ask the site owner to redirect all traffic to HTTPS."
  );
}

function loopholeCheckMixedContent() {
  let insecure = [];

  try {
    insecure = performance
      .getEntriesByType("resource")
      .map((entry) => entry.name)
      .filter((name) => /^http:\/\//i.test(name));
  } catch {
    insecure = [];
  }

  if (location.protocol === "https:" && insecure.length) {
    const hosts = [...new Set(insecure.map((url) => {
      try {
        return new URL(url).host;
      } catch {
        return url;
      }
    }))];

    return makeLoophole(
      "med",
      55,
      `${insecure.length} insecure resource${insecure.length === 1 ? "" : "s"}`,
      `An HTTPS page is loading plain-HTTP content from ${hosts.slice(0, 3).join(", ")}. That content can be tampered with.`,
      "Serve every script, style and image over HTTPS and add a Content-Security-Policy."
    );
  }

  if (location.protocol === "http:" && !isLocalHost()) {
    return makeLoophole(
      "high",
      85,
      "Plain HTTP page",
      "The page itself is served over plain HTTP, so nothing on it is protected in transit.",
      "Move the site to HTTPS and redirect HTTP visitors automatically."
    );
  }

  return makeLoophole(
    "ok",
    0,
    "All resources secure",
    "No plain-HTTP resources were loaded by this page.",
    "No action needed."
  );
}

function loopholeCheckWebRtc() {
  return new Promise((resolve) => {
    if (typeof window.RTCPeerConnection !== "function") {
      resolve(
        makeLoophole(
          "unknown",
          null,
          "Not available",
          "This browser does not expose WebRTC, so there is no local-IP leak path here.",
          "No action needed."
        )
      );
      return;
    }

    let pc = null;
    let settled = false;
    const localIps = new Set();
    const mdnsHosts = new Set();

    const finish = (result) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(watchdog);
      try {
        if (pc) pc.close();
      } catch {
        // Closing a failed peer connection is safe to ignore.
      }
      resolve(result);
    };

    const evaluate = () => {
      const ips = [...localIps];
      const hosts = [...mdnsHosts];

      if (ips.length) {
        finish(
          makeLoophole(
            "med",
            50,
            `${ips.length} local address${ips.length === 1 ? "" : "es"}`,
            `WebRTC exposed ${ips.slice(0, 3).join(", ")}. A page can use this to learn your local network address.`,
            "Block non-proxied UDP in the browser or use an extension that disables WebRTC. A VPN alone may not hide it."
          )
        );
        return;
      }

      if (hosts.length) {
        finish(
          makeLoophole(
            "low",
            15,
            "mDNS hidden",
            "WebRTC is present, but this browser hides local addresses behind mDNS (.local) names.",
            "No action needed. This is the modern, privacy-preserving behaviour."
          )
        );
        return;
      }

      finish(
        makeLoophole(
          "ok",
          0,
          "No host candidates",
          "WebRTC did not reveal a local IP address during this scan.",
          "No action needed."
        )
      );
    };

    const watchdog = window.setTimeout(evaluate, 1600);

    try {
      pc = new RTCPeerConnection({ iceServers: [] });
    } catch {
      finish(
        makeLoophole(
          "unknown",
          null,
          "Blocked",
          "WebRTC could not start in this browser.",
          "No action needed."
        )
      );
      return;
    }

    pc.onicecandidate = (event) => {
      const candidate = event.candidate && event.candidate.candidate;

      if (!candidate) {
        if (event.candidate === null) evaluate();
        return;
      }

      if (!/ typ host/.test(candidate)) return;

      // candidate:<id> <component> <protocol> <priority> <address> <port> typ host ...
      const parts = candidate.trim().split(/\s+/);
      const address = parts[4];
      if (!address) return;

      if (/\.local$/i.test(address)) {
        mdnsHosts.add(address);
      } else if (/^(\d{1,3}\.){3}\d{1,3}$/.test(address) || /^[0-9a-f:.]+$/i.test(address)) {
        localIps.add(address);
      }
    };

    try {
      pc.createDataChannel("cybersertex-probe");
      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .catch(() => {
          // Gathering can continue from the offer even if setLocalDescription
          // is refused; the watchdog will finish the check either way.
        });
    } catch {
      finish(
        makeLoophole(
          "unknown",
          null,
          "Blocked",
          "WebRTC could not start in this browser.",
          "No action needed."
        )
      );
    }
  });
}

function loopholeCheckThirdParty() {
  const origin = location.origin;
  const nodes = [
    ...document.querySelectorAll(
      "script[src], link[rel='stylesheet'][href], link[rel='preload'][href], iframe[src]"
    ),
  ];
  const external = [];

  for (const node of nodes) {
    const url = node.src || node.href;
    if (!url || url.startsWith("data:") || url.startsWith("blob:")) continue;

    try {
      const parsed = new URL(url, location.href);
      if (parsed.origin !== origin) external.push(parsed.host);
    } catch {
      // Ignore malformed URLs.
    }
  }

  const hosts = [...new Set(external)];

  if (hosts.length) {
    return makeLoophole(
      "low",
      25,
      `${hosts.length} external host${hosts.length === 1 ? "" : "s"}`,
      `Scripts, styles or frames load from ${hosts.slice(0, 3).join(", ")}. Every external host is supply-chain surface.`,
      "Remove unused embeds, self-host what you can, and pin versions for the third parties you keep."
    );
  }

  return makeLoophole(
    "ok",
    0,
    "Self-hosted",
    "All scripts and styles load from this origin.",
    "No action needed."
  );
}

function loopholeCheckFrames() {
  const frames = [...document.querySelectorAll("iframe[src]")];
  const crossOrigin = [];

  for (const frame of frames) {
    try {
      const parsed = new URL(frame.src, location.href);
      if (parsed.origin !== location.origin) crossOrigin.push(parsed.host);
    } catch {
      // Ignore malformed frame URLs.
    }
  }

  const hosts = [...new Set(crossOrigin)];

  if (hosts.length) {
    return makeLoophole(
      "med",
      45,
      `${hosts.length} cross-origin frame${hosts.length === 1 ? "" : "s"}`,
      `The page embeds content from ${hosts.slice(0, 3).join(", ")}. Embedded third-party pages can request permissions or run their own scripts.`,
      "Keep only trusted embeds, add a sandbox attribute where possible, and review them regularly."
    );
  }

  if (frames.length) {
    return makeLoophole(
      "low",
      10,
      `${frames.length} frame${frames.length === 1 ? "" : "s"}`,
      "The page embeds same-origin frames but no cross-origin content.",
      "No action needed."
    );
  }

  return makeLoophole(
    "ok",
    0,
    "No frames",
    "The page does not embed any iframes.",
    "No action needed."
  );
}

function loopholeCheckCookies() {
  const raw = document.cookie || "";
  const count = raw ? raw.split(";").filter((part) => part.trim()).length : 0;

  if (count === 0) {
    return makeLoophole(
      "ok",
      0,
      "None readable",
      "No cookies are readable by JavaScript on this page.",
      "No action needed."
    );
  }

  return makeLoophole(
    "low",
    22,
    `${count} readable cookie${count === 1 ? "" : "s"}`,
    `JavaScript can read ${count} cookie${count === 1 ? "" : "s"} on this page. Session cookies should be hidden from scripts.`,
    "Mark session cookies HttpOnly, Secure and SameSite, and avoid storing personal data in readable cookies."
  );
}

function loopholeCheckPrivacySignals() {
  const gpc = navigator.globalPrivacyControl === true;
  const dnt =
    navigator.doNotTrack === "1" ||
    window.doNotTrack === "1" ||
    navigator.msDoNotTrack === "1";

  if (gpc) {
    return makeLoophole(
      "ok",
      0,
      "Global Privacy Control on",
      "The browser is sending a Global Privacy Control opt-out signal.",
      "No action needed."
    );
  }

  if (dnt) {
    return makeLoophole(
      "ok",
      0,
      "Do Not Track on",
      "The browser is sending a Do Not Track signal, though many sites ignore it.",
      "No action needed, but Global Privacy Control is the stronger signal."
    );
  }

  return makeLoophole(
    "low",
    12,
    "No opt-out signal",
    "No Global Privacy Control or Do Not Track signal is set, so sites receive no privacy preference from this browser.",
    "Turn on Global Privacy Control in the browser privacy settings and use a tracker blocker."
  );
}

function browserVersionInfo() {
  const ua = navigator.userAgent;
  const name = detectBrowser();
  const patterns = {
    Edge: /Edg\/(\d+)/,
    Opera: /OPR\/(\d+)/,
    Firefox: /Firefox\/(\d+)/,
    Chrome: /Chrome\/(\d+)/,
    Safari: /Version\/(\d+)/,
  };
  const match = patterns[name] ? ua.match(patterns[name]) : null;

  return { name, version: match ? Number(match[1]) : 0 };
}

function loopholeCheckFreshness() {
  const { name, version } = browserVersionInfo();
  const minimums = { Edge: 120, Opera: 106, Firefox: 120, Chrome: 120, Safari: 16 };
  const minimum = minimums[name] || 0;
  const outdatedOs =
    /Windows NT 6\.1|Windows NT 6\.2|Windows NT 6\.3|Android [0-7]\.|iPhone OS [0-9]_|Mac OS X 10_(\d+)/.test(
      navigator.userAgent
    );

  if (!version) {
    return makeLoophole(
      "unknown",
      null,
      "Version hidden",
      "The browser did not expose a usable version number.",
      "Check the browser menu for updates and install the latest version."
    );
  }

  const label = `${name} ${version}`;

  if (outdatedOs) {
    return makeLoophole(
      "med",
      45,
      `${label} on an old OS`,
      `${label} is running on an operating system that may no longer receive security updates.`,
      "Move to a supported operating system version, or keep this device off untrusted networks."
    );
  }

  if (minimum && version < minimum) {
    return makeLoophole(
      "med",
      40,
      label,
      `${label} is older than the current security baseline. Old browsers miss patches for known flaws.`,
      "Install the latest browser update and restart it, then check again."
    );
  }

  return makeLoophole(
    "ok",
    0,
    label,
    `${label} is within the current security baseline for this site.`,
    "Keep automatic updates on."
  );
}

function fingerprintCanvas() {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 180;
    canvas.height = 40;
    const context = canvas.getContext("2d");
    if (!context) return "";

    context.textBaseline = "top";
    context.font = "14px Arial";
    context.fillStyle = "#b9e1ff";
    context.fillRect(0, 0, 120, 30);
    context.fillStyle = "#041019";
    context.fillText("Cybersertex fingerprint", 4, 6);

    return canvas.toDataURL().slice(-64);
  } catch {
    return "";
  }
}

function loopholeCheckFingerprint() {
  const signals = [];

  if (fingerprintCanvas()) signals.push("canvas");
  if (detectGpuRenderer()) signals.push("WebGL");
  if (navigator.plugins && navigator.plugins.length) signals.push("plugins");
  if (navigator.languages && navigator.languages.length) signals.push("languages");
  if (typeof screen !== "undefined" && screen.width) signals.push("screen");
  if (typeof Intl !== "undefined" && Intl.DateTimeFormat) signals.push("timezone");

  const unique = [...new Set(signals)];
  const strong = signals.includes("canvas") && signals.includes("WebGL");

  if (strong && unique.length >= 5) {
    return makeLoophole(
      "low",
      18,
      `${unique.length} signals exposed`,
      `This browser exposes a rich fingerprint surface: ${unique.join(", ")}. That is normal, but it helps trackers recognise the device.`,
      "Use a privacy-focused browser or anti-fingerprinting mode if tracking is a concern."
    );
  }

  if (unique.length >= 4) {
    return makeLoophole(
      "low",
      10,
      `${unique.length} signals exposed`,
      `The browser exposes ${unique.join(", ")}. This is a typical fingerprint surface.`,
      "No action needed for most users. A tracker blocker reduces reuse of these signals."
    );
  }

  return makeLoophole(
    "ok",
    0,
    "Minimal surface",
    "Few fingerprinting signals were exposed by this browser.",
    "No action needed."
  );
}

async function loopholeCheckServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    return makeLoophole(
      "ok",
      0,
      "Not supported",
      "This browser does not use service workers, so there is no cached-script interception path here.",
      "No action needed."
    );
  }

  let registrations = [];
  try {
    registrations = await navigator.serviceWorker.getRegistrations();
  } catch {
    registrations = [];
  }

  if (registrations.length) {
    return makeLoophole(
      "low",
      20,
      `${registrations.length} registered`,
      `${registrations.length} service worker${registrations.length === 1 ? "" : "s"} can intercept requests for this origin. Stale workers can serve old or modified files.`,
      "Review registered workers in the browser developer tools and unregister ones you no longer need."
    );
  }

  if (navigator.serviceWorker.controller) {
    return makeLoophole(
      "low",
      12,
      "Page controlled",
      "A service worker is controlling this page and can intercept network requests.",
      "Confirm the worker belongs to this site and remove old registrations."
    );
  }

  return makeLoophole(
    "ok",
    0,
    "None registered",
    "No service worker is registered for this page.",
    "No action needed."
  );
}

const LOOPHOLE_CHECKS = [
  {
    id: "transport",
    label: "Secure transport",
    weight: 1.5,
    progress: "Checking the connection security…",
    run: loopholeCheckSecureContext,
  },
  {
    id: "mixed",
    label: "Mixed content",
    weight: 1.3,
    progress: "Looking for insecure resources…",
    run: loopholeCheckMixedContent,
  },
  {
    id: "webrtc",
    label: "WebRTC leak",
    weight: 1.3,
    progress: "Probing WebRTC for local addresses…",
    run: loopholeCheckWebRtc,
  },
  {
    id: "third-party",
    label: "Third-party code",
    weight: 0.8,
    progress: "Tracing external scripts and styles…",
    run: loopholeCheckThirdParty,
  },
  {
    id: "frames",
    label: "Embedded frames",
    weight: 1,
    progress: "Auditing embedded frames…",
    run: loopholeCheckFrames,
  },
  {
    id: "cookies",
    label: "Readable cookies",
    weight: 0.8,
    progress: "Checking script-readable cookies…",
    run: loopholeCheckCookies,
  },
  {
    id: "privacy",
    label: "Privacy signals",
    weight: 0.4,
    progress: "Reading privacy preferences…",
    run: loopholeCheckPrivacySignals,
  },
  {
    id: "freshness",
    label: "Browser freshness",
    weight: 1.1,
    progress: "Checking browser and OS age…",
    run: loopholeCheckFreshness,
  },
  {
    id: "fingerprint",
    label: "Fingerprint surface",
    weight: 0.5,
    progress: "Measuring the fingerprint surface…",
    run: loopholeCheckFingerprint,
  },
  {
    id: "service-worker",
    label: "Service worker",
    weight: 0.7,
    progress: "Checking service worker control…",
    run: loopholeCheckServiceWorker,
  },
];

function loopholeVerdictFor(score) {
  if (score == null) return { verdict: "Scan incomplete", color: "#718198" };
  if (score <= 15) return { verdict: "Hardened", color: "#8fdcff" };
  if (score <= 35) return { verdict: "Low exposure", color: "#b9e1ff" };
  if (score <= 60) return { verdict: "Needs review", color: "#ffd75e" };
  return { verdict: "High exposure", color: "#ff715b" };
}

function animateLoopholeScore(target, color) {
  if (!loopholeScore || !loopholeDial) return;

  if (prefersReducedMotion) {
    displayedLoophole = target;
    loopholeScore.textContent = String(target);
    loopholeDial.style.setProperty("--health", String(target));
    loopholeDial.style.setProperty("--health-color", color);
    return;
  }

  window.cancelAnimationFrame(loopholeFrame);
  window.clearTimeout(loopholeWatchdog);
  const start = displayedLoophole;
  const started = performance.now();
  const duration = 620;
  let settled = false;

  const complete = () => {
    if (settled) return;
    settled = true;
    window.clearTimeout(loopholeWatchdog);
    displayedLoophole = target;
    loopholeScore.textContent = String(target);
    loopholeDial.style.setProperty("--health", String(target));
  };

  // A hidden tab can pause requestAnimationFrame. Show the final figure anyway.
  loopholeWatchdog = window.setTimeout(complete, duration + 400);

  const step = (now) => {
    if (settled) return;

    const elapsed = Math.min(1, (now - started) / duration);
    const eased = 1 - Math.pow(1 - elapsed, 3);
    const value = Math.round(start + (target - start) * eased);
    displayedLoophole = value;
    loopholeScore.textContent = String(value);
    loopholeDial.style.setProperty("--health", String(value));

    if (elapsed < 1) {
      loopholeFrame = window.requestAnimationFrame(step);
    } else {
      complete();
    }
  };

  loopholeDial.style.setProperty("--health-color", color);
  loopholeFrame = window.requestAnimationFrame(step);
}

function setLoopholeProgress(percent, label) {
  if (loopholeProgressBar) loopholeProgressBar.style.width = `${percent}%`;
  if (loopholeProgressLabel && label) loopholeProgressLabel.textContent = label;
}

function renderLoopholeRow(check) {
  if (!loopholeChecks) return;

  const status = LOOPHOLE_STATUS[check.status] || LOOPHOLE_STATUS.unknown;
  const row = document.createElement("li");
  row.className = `health-check ${status.className}`;

  const iconWrap = document.createElement("span");
  iconWrap.className = "health-check-icon";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#${status.icon}`);
  svg.appendChild(use);
  iconWrap.appendChild(svg);

  const body = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = check.label;
  const detail = document.createElement("p");
  detail.textContent = check.detail;
  body.append(title, detail);

  const tag = document.createElement("span");
  tag.className = "health-check-tag";
  tag.textContent = status.tag;

  row.append(iconWrap, body, tag);
  loopholeChecks.appendChild(row);
}

function clearLoopholeDownload() {
  if (!downloadLoopholeCsvBtn) return;
  if (downloadLoopholeCsvBtn.dataset.objectUrl) {
    URL.revokeObjectURL(downloadLoopholeCsvBtn.dataset.objectUrl);
    delete downloadLoopholeCsvBtn.dataset.objectUrl;
  }
  downloadLoopholeCsvBtn.removeAttribute("href");
  downloadLoopholeCsvBtn.hidden = true;
}

function buildLoopholeCsv() {
  const when = (loopholeState.scannedAt || new Date()).toISOString();
  const score = loopholeState.score == null ? "Incomplete" : `${loopholeState.score}/100`;
  const rows = [
    ["Cybersertex security scan"],
    ["Generated", when],
    ["Device", [detectPlatform(), detectBrowser()].join(" · ")],
    ["Exposure score", score],
    ["Verdict", loopholeState.verdict],
    ["Note", "Lower exposure is better. Browser scan only; run the platform security audit below for system-level checks."],
    [],
    ["Check", "Result", "Measured", "Detail", "Recommendation"],
    ...loopholeState.results.map((check) => [
      check.label,
      (LOOPHOLE_STATUS[check.status] || LOOPHOLE_STATUS.unknown).tag,
      check.value || "",
      check.detail || "",
      check.fix || "",
    ]),
  ];

  return `\ufeff${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
}

function prepareLoopholeDownload() {
  if (!downloadLoopholeCsvBtn) return;

  clearLoopholeDownload();

  const blob = new Blob([buildLoopholeCsv()], { type: "text/csv;charset=utf-8" });
  const objectUrl = URL.createObjectURL(blob);
  const scanned = loopholeState.scannedAt || new Date();
  const date = `${scanned.getFullYear()}-${String(scanned.getMonth() + 1).padStart(2, "0")}-${String(
    scanned.getDate()
  ).padStart(2, "0")}`;

  downloadLoopholeCsvBtn.href = objectUrl;
  downloadLoopholeCsvBtn.download = `cybersertex-security-scan-${date}.csv`;
  downloadLoopholeCsvBtn.dataset.objectUrl = objectUrl;
  downloadLoopholeCsvBtn.hidden = false;
}

function resetLoopholeDisplay() {
  if (loopholeChecks) loopholeChecks.replaceChildren();
  if (loopholeVerdict) loopholeVerdict.textContent = "Scanning…";
  if (loopholeSummary) {
    loopholeSummary.textContent = "Reading the exposure signals this browser shares. Nothing leaves this device.";
  }
  if (loopholeScore) loopholeScore.textContent = "--";
  if (loopholeDial) {
    loopholeDial.style.setProperty("--health", "0");
    loopholeDial.style.setProperty("--health-color", "#b9e1ff");
    loopholeDial.setAttribute("aria-label", "Scan in progress");
  }
  displayedLoophole = 0;
  clearLoopholeDownload();
}

function finishLoopholeScan() {
  const scored = loopholeState.results.filter((check) => check.points != null);
  let score = null;

  if (scored.length) {
    const weights = scored.reduce((total, check) => total + check.weight, 0);
    const average =
      scored.reduce((total, check) => total + check.points * check.weight, 0) / weights;
    const worst = Math.max(...scored.map((check) => check.points));

    // A single high exposure should move the score, not disappear into the
    // average, so blend the worst finding with the weighted average.
    score = Math.round(worst * 0.55 + average * 0.45);
  }

  loopholeState.score = score;
  loopholeState.scannedAt = new Date();

  const verdict = loopholeVerdictFor(score);
  loopholeState.verdict = verdict.verdict;

  if (loopholeVerdict) loopholeVerdict.textContent = verdict.verdict;

  const issues = loopholeState.results.filter(
    (check) => check.status === "med" || check.status === "high"
  );
  const notes = loopholeState.results.filter((check) => check.status === "low");
  const hidden = loopholeState.results.filter((check) => check.status === "unknown");

  if (loopholeSummary) {
    if (score == null) {
      loopholeSummary.textContent =
        "This browser hid too many signals. Run the platform security audit below for the system-level picture.";
    } else if (issues.length) {
      const lead = issues[0];
      loopholeSummary.textContent = `${issues.length} exposure${
        issues.length === 1 ? "" : "s"
      } found. Start with ${lead.label.toLowerCase()}: ${lead.fix}`;
    } else if (notes.length) {
      loopholeSummary.textContent = `No high-risk gaps. ${notes.length} low-level note${
        notes.length === 1 ? "" : "s"
      } worth reviewing — export the CSV for the details.`;
    } else if (hidden.length) {
      loopholeSummary.textContent = `No browser-observable security gaps. ${hidden.length} signal${
        hidden.length === 1 ? " was" : "s were"
      } hidden — run the platform security audit below for the full system view.`;
    } else {
      loopholeSummary.textContent =
        "No browser-observable security gaps found. Run the platform security audit below for firewall, ports, accounts and encryption.";
    }
  }

  if (score == null) {
    displayedLoophole = 0;
    if (loopholeScore) loopholeScore.textContent = "--";
    if (loopholeDial) {
      loopholeDial.style.setProperty("--health", "0");
      loopholeDial.style.setProperty("--health-color", "#718198");
      loopholeDial.setAttribute("aria-label", "Scan incomplete");
    }
  } else {
    animateLoopholeScore(score, verdict.color);
    if (loopholeDial) {
      loopholeDial.setAttribute("aria-label", `${score} out of 100 exposure — ${verdict.verdict}`);
    }
  }

  prepareLoopholeDownload();
}

async function runLoopholeChecks() {
  if (loopholeState.running) return;

  loopholeState.running = true;
  loopholeState.results = [];
  loopholeState.score = null;
  loopholeState.verdict = "";
  loopholeState.scannedAt = null;

  resetLoopholeDisplay();

  if (runLoopholeScanBtn) {
    runLoopholeScanBtn.disabled = true;
    const label = $("span", runLoopholeScanBtn);
    if (label) label.textContent = "Scanning…";
  }
  if (loopholeProgress) loopholeProgress.hidden = false;
  if (loopholeResult) {
    loopholeResult.classList.add("is-scanning");
    loopholeResult.setAttribute("aria-busy", "true");
  }

  setLoopholeProgress(4, "Starting exposure scan…");

  try {
    for (let index = 0; index < LOOPHOLE_CHECKS.length; index += 1) {
      const step = LOOPHOLE_CHECKS[index];
      setLoopholeProgress(Math.round((index / LOOPHOLE_CHECKS.length) * 100), step.progress);
      await loopholeDelay(220);

      let result;
      try {
        result = await step.run();
      } catch {
        result = makeLoophole(
          "unknown",
          null,
          "Unavailable",
          "This check could not run in this browser.",
          "Run the platform security audit below for this information."
        );
      }

      const record = { id: step.id, label: step.label, weight: step.weight, ...result };
      loopholeState.results.push(record);
      renderLoopholeRow(record);
      setLoopholeProgress(
        Math.round(((index + 1) / LOOPHOLE_CHECKS.length) * 100),
        step.progress
      );
    }

    setLoopholeProgress(100, "Compiling your exposure report…");
    await loopholeDelay(380);
    finishLoopholeScan();
  } finally {
    loopholeState.running = false;
    if (loopholeProgress) loopholeProgress.hidden = true;
    if (loopholeResult) {
      loopholeResult.classList.remove("is-scanning");
      loopholeResult.setAttribute("aria-busy", "false");
    }
    if (runLoopholeScanBtn) {
      runLoopholeScanBtn.disabled = false;
      const label = $("span", runLoopholeScanBtn);
      if (label) label.textContent = "Run again";
    }
  }
}

runLoopholeScanBtn?.addEventListener("click", runLoopholeChecks);
renderLoopholeChips();

/* ------------------------------------------------------------
   Internet speed meter — Cloudflare public speed endpoints
   ------------------------------------------------------------ */

const runSpeedTestBtn = $("#runSpeedTest");
const speedStatus = $("#speedStatus");
const speedProgress = $("#speedProgress");
const speedProgressBar = $("#speedProgressBar");
const speedProgressLabel = $("#speedProgressLabel");
const speedDownloadValue = $("#speedDownload");
const speedUploadValue = $("#speedUpload");
const speedDownloadBar = $("#speedDownloadBar");
const speedUploadBar = $("#speedUploadBar");
const speedDownloadTrack = $("#speedDownloadTrack");
const speedUploadTrack = $("#speedUploadTrack");
const speedDownloadNote = $("#speedDownloadNote");
const speedUploadNote = $("#speedUploadNote");
const speedLatencyValue = $("#speedLatency");
const speedJitterValue = $("#speedJitter");
const speedDataValue = $("#speedData");
const speedVerdictCard = $("#speedVerdictCard");
const speedGrade = $("#speedGrade");
const speedVerdict = $("#speedVerdict");
const speedVerdictText = $("#speedVerdictText");
const speedUses = $("#speedUses");
const speedAnnounce = $("#speedAnnounce");
const speedMethod = $("#speedMethod");
const speedNetworkLine = $("#speedNetworkLine");
const speedNetworkType = $("#speedNetworkType");
const speedNetworkDetail = $("#speedNetworkDetail");
const downloadSpeedCsvBtn = $("#downloadSpeedCsv");
const visitorCard = $("#visitorCard");
const visitorStatus = $("#visitorStatus");
const visitorIpV4 = $("#visitorIpV4");
const visitorIpV6 = $("#visitorIpV6");
const visitorIpType = $("#visitorIpType");
const visitorLocation = $("#visitorLocation");
const visitorRegion = $("#visitorRegion");
const visitorProvider = $("#visitorProvider");
const visitorOrg = $("#visitorOrg");
const visitorVpn = $("#visitorVpn");
const visitorVpnBadge = $("#visitorVpnBadge");
const visitorVpnTitle = $("#visitorVpnTitle");
const visitorVpnDetail = $("#visitorVpnDetail");
const visitorVpnScore = $("#visitorVpnScore");
const visitorRetry = $("#visitorRetry");

const SPEED_DOWN_ENDPOINT = "https://speed.cloudflare.com/__down?bytes=";
const SPEED_UP_ENDPOINT = "https://speed.cloudflare.com/__up";
const SPEED_STREAMS = 4;
const SPEED_STREAM_STEP = 64 * 1024;
const SPEED_DOWNLOAD_WARMUP = 2 * 1024 * 1024;
const SPEED_DOWNLOAD_MIN = 2 * 1024 * 1024;
const SPEED_DOWNLOAD_MAX = 64 * 1024 * 1024;
const SPEED_UPLOAD_WARMUP = 1 * 1024 * 1024;
const SPEED_UPLOAD_MIN = 1 * 1024 * 1024;
const SPEED_UPLOAD_MAX = 24 * 1024 * 1024;
const SPEED_TARGET_SECONDS = 6;
const SPEED_WINDOW_MIN_SECONDS = 0.6;
const SPEED_TIMEOUT_MS = 45000;

const speedState = {
  running: false,
  testedAt: null,
  download: null,
  upload: null,
  latency: null,
  jitter: null,
  dataUsed: 0,
  downloadSeconds: null,
  downloadWindowSeconds: null,
  uploadSeconds: null,
  streams: SPEED_STREAMS,
  downloadStreams: SPEED_STREAMS,
  uploadStreams: SPEED_STREAMS,
  verdict: "",
  grade: "",
};

if (speedMethod) {
  speedMethod.textContent = `${SPEED_STREAMS}×`;
  speedMethod.setAttribute("title", `${SPEED_STREAMS} parallel connections used for this test`);
}

let speedAbort = null;

const speedDelay = (ms) =>
  new Promise((resolve) => window.setTimeout(resolve, prefersReducedMotion ? Math.min(ms, 80) : ms));

function setSpeedStatus(text, modifier = "") {
  if (!speedStatus) return;
  speedStatus.textContent = text;
  speedStatus.className = `speed-status${modifier ? ` ${modifier}` : ""}`;
}

function setSpeedProgress(percent, label) {
  if (speedProgressBar) speedProgressBar.style.width = `${Math.min(100, Math.max(0, percent))}%`;
  if (speedProgressLabel) speedProgressLabel.textContent = label;
}

function formatSpeed(mbps) {
  if (!Number.isFinite(mbps) || mbps <= 0) return "0.0";
  if (mbps >= 100) return mbps.toFixed(0);
  if (mbps >= 10) return mbps.toFixed(1);
  return mbps.toFixed(2);
}

function speedBarPercent(mbps) {
  if (!Number.isFinite(mbps) || mbps <= 0) return 0;
  return Math.min(100, Math.max(3, (Math.log10(mbps + 1) / Math.log10(101)) * 100));
}

function setSpeedReadout(valueEl, barEl, trackEl, mbps) {
  if (valueEl) valueEl.textContent = formatSpeed(mbps);
  if (barEl) barEl.style.width = `${speedBarPercent(mbps)}%`;
  if (trackEl) {
    trackEl.setAttribute("aria-valuenow", String(Math.round(speedBarPercent(mbps))));
    trackEl.setAttribute("aria-valuetext", `${formatSpeed(mbps)} Mbps`);
  }
}

function addSpeedData(bytes) {
  speedState.dataUsed += Math.max(0, Number(bytes) || 0);
  if (speedDataValue) speedDataValue.textContent = (speedState.dataUsed / 1024 / 1024).toFixed(1);
}

function clearSpeedDownload() {
  if (!downloadSpeedCsvBtn) return;
  if (downloadSpeedCsvBtn.dataset.objectUrl) {
    URL.revokeObjectURL(downloadSpeedCsvBtn.dataset.objectUrl);
    delete downloadSpeedCsvBtn.dataset.objectUrl;
  }
  downloadSpeedCsvBtn.removeAttribute("href");
  downloadSpeedCsvBtn.hidden = true;
}

function resetSpeedUses() {
  if (!speedUses) return;
  $$("li", speedUses).forEach((item) => {
    item.className = "";
    const note = $("small", item);
    const tag = $(".speed-use-tag", item);
    if (note) note.textContent = "Waiting for a result";
    if (tag) tag.textContent = "--";
  });
}

function resetSpeedDisplay() {
  speedState.testedAt = null;
  speedState.download = null;
  speedState.upload = null;
  speedState.latency = null;
  speedState.jitter = null;
  speedState.dataUsed = 0;
  speedState.downloadSeconds = null;
  speedState.downloadWindowSeconds = null;
  speedState.uploadSeconds = null;
  speedState.streams = SPEED_STREAMS;
  speedState.downloadStreams = SPEED_STREAMS;
  speedState.uploadStreams = SPEED_STREAMS;
  speedState.verdict = "";
  speedState.grade = "";

  setSpeedReadout(speedDownloadValue, speedDownloadBar, speedDownloadTrack, 0);
  setSpeedReadout(speedUploadValue, speedUploadBar, speedUploadTrack, 0);
  if (speedDownloadNote) speedDownloadNote.textContent = "Waiting for the test.";
  if (speedUploadNote) speedUploadNote.textContent = "Waiting for the test.";
  if (speedLatencyValue) speedLatencyValue.textContent = "--";
  if (speedJitterValue) speedJitterValue.textContent = "--";
  if (speedDataValue) speedDataValue.textContent = "0";
  if (speedGrade) {
    speedGrade.textContent = "--";
    speedGrade.className = "speed-grade";
  }
  if (speedVerdict) speedVerdict.textContent = "Testing this connection…";
  if (speedVerdictText) {
    speedVerdictText.textContent = "Measuring latency, download and upload. Keep this tab open.";
  }
  resetSpeedUses();
  updateSpeedNetworkInfo();
  clearSpeedDownload();
  if (speedAnnounce) speedAnnounce.textContent = "";
  $$(".speed-meter").forEach((meter) => meter.classList.remove("is-active", "is-done"));
}

function speedEma(previous, value) {
  if (!Number.isFinite(value) || value < 0) return previous;
  return previous > 0 ? previous * 0.6 + value * 0.4 : value;
}

function readSpeedNetworkProfile() {
  const connection =
    navigator.connection ||
    navigator.mozConnection ||
    navigator.webkitConnection ||
    {};
  const type = String(connection.type || "").toLowerCase();
  const effectiveType = String(connection.effectiveType || "").toLowerCase();
  const online = navigator.onLine !== false;

  let badge = "Online";
  if (!online) badge = "Offline";
  else if (type === "wifi") badge = "Wi-Fi";
  else if (type === "cellular") badge = "Mobile";
  else if (type === "ethernet") badge = "Wired";
  else if (type === "bluetooth") badge = "Bluetooth";
  else if (type === "wimax") badge = "WiMAX";

  return {
    badge,
    type,
    effectiveType,
    online,
    downlink: Number(connection.downlink),
    rtt: Number(connection.rtt),
  };
}

function speedNetworkSupportText() {
  const profile = readSpeedNetworkProfile();
  if (!profile.online) return "This device appears to be offline.";

  const support = "Works on Wi-Fi, 4G, 5G and 6G";
  if (profile.effectiveType === "4g") {
    return `${support} · browser reports 4G (5G/6G links also report 4G).`;
  }
  if (profile.effectiveType) {
    return `${support} · browser reports ${profile.effectiveType.toUpperCase()}.`;
  }
  if (Number.isFinite(profile.downlink) && profile.downlink > 0) {
    return `${support} · browser estimates ${profile.downlink.toFixed(1)} Mbps.`;
  }
  return `${support}.`;
}

function updateSpeedNetworkInfo() {
  const profile = readSpeedNetworkProfile();
  if (speedNetworkType) speedNetworkType.textContent = profile.badge;
  if (speedNetworkDetail) speedNetworkDetail.textContent = speedNetworkSupportText();
  if (speedNetworkLine) {
    speedNetworkLine.className = "speed-network-line";
    speedNetworkLine.title =
      "Browsers do not expose the cellular band. The meter measures the actual speed on whatever network is connected, including 4G, 5G and 6G.";
  }
}

function speedClassFor(download, upload, latency) {
  if (!Number.isFinite(download) || download <= 0) {
    return { label: "not measured", modifier: "" };
  }
  if (download >= 500 && upload >= 50 && latency <= 60) {
    return { label: "Gigabit-class (5G/6G-ready)", modifier: "is-good" };
  }
  if (download >= 150) {
    return { label: "5G-class", modifier: "is-good" };
  }
  if (download >= 25) {
    return { label: "4G-class", modifier: "is-good" };
  }
  if (download >= 5) {
    return { label: "3G/4G-class", modifier: "is-ok" };
  }
  return { label: "basic", modifier: "is-low" };
}

async function requestSpeedPing(timeout = 5000) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeout);

  try {
    const started = performance.now();
    const response = await fetch(
      `${SPEED_DOWN_ENDPOINT}0&r=${Math.random().toString(36).slice(2)}`,
      { cache: "no-store", signal: controller.signal }
    );
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    if (response.body) await response.body.cancel().catch(() => {});
    return performance.now() - started;
  } finally {
    window.clearTimeout(timer);
  }
}

function speedJitterFrom(samples) {
  if (samples.length < 2) return 0;

  const diffs = [];
  for (let index = 1; index < samples.length; index += 1) {
    diffs.push(Math.abs(samples[index] - samples[index - 1]));
  }

  // Ignore one-off spikes so a single slow probe does not inflate jitter.
  const sorted = [...diffs].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] || 0;
  const cap = Math.max(15, median * 4);
  const kept = diffs.filter((value) => value <= cap);
  const pool = kept.length ? kept : diffs;

  return Math.round(pool.reduce((total, value) => total + value, 0) / pool.length);
}

async function measureSpeedLatency() {
  // Warm up DNS and TLS first so connection setup is not counted as jitter.
  await requestSpeedPing().catch(() => {});
  await speedDelay(80);

  const samples = [];
  const stageStarted = performance.now();
  for (let index = 0; index < 8; index += 1) {
    if (performance.now() - stageStarted > 14000) break;
    try {
      samples.push(await requestSpeedPing());
    } catch {
      // One lost probe should not void the whole test.
    }
    if (index < 7) await speedDelay(70);
  }

  if (samples.length < 3) {
    throw new Error(
      "Could not reach the speed-test service. Check the connection, VPN or firewall and try again."
    );
  }

  // Drop the first timed probe so connection ramp-up is not reported as jitter.
  const stable = samples.length > 3 ? samples.slice(1) : samples;
  const sorted = [...stable].sort((a, b) => a - b);
  const latency = Math.round(sorted[Math.floor(sorted.length / 2)]);

  return { latency, jitter: speedJitterFrom(stable) };
}

async function measureSpeedDownload(bytes, onSample, streamCount = SPEED_STREAMS) {
  const streams = Math.max(1, Math.floor(streamCount));
  const perStream = Math.max(
    512 * 1024,
    Math.round(bytes / streams / SPEED_STREAM_STEP) * SPEED_STREAM_STEP
  );
  const targetBytes = perStream * streams;
  const controller = new AbortController();
  speedAbort = controller;
  const timer = window.setTimeout(() => controller.abort(), SPEED_TIMEOUT_MS);

  let received = 0;
  let firstByteAt = null;
  let lastByteAt = null;
  let at10 = null;
  let at90 = null;
  let bytesAt10 = 0;
  let bytesAt90 = 0;
  let lastSampleAt = performance.now();
  let lastSampleBytes = 0;
  let smoothed = 0;

  const mark = (now) => {
    if (at10 == null && received >= targetBytes * 0.1) {
      at10 = now;
      bytesAt10 = received;
    }
    if (at90 == null && received >= targetBytes * 0.9) {
      at90 = now;
      bytesAt90 = received;
    }
  };

  const sample = (now) => {
    if (now - lastSampleAt < 250) return;
    const seconds = Math.max(0.05, (now - lastSampleAt) / 1000);
    const mbps = ((received - lastSampleBytes) * 8) / (seconds * 1e6);
    smoothed = speedEma(smoothed, mbps);
    onSample?.(Math.min(1, received / targetBytes), smoothed);
    lastSampleAt = now;
    lastSampleBytes = received;
  };

  const runStream = async () => {
    const response = await fetch(
      `${SPEED_DOWN_ENDPOINT}${perStream}&r=${Math.random().toString(36).slice(2)}`,
      { cache: "no-store", signal: controller.signal }
    );
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    if (!response.body) {
      const buffer = await response.arrayBuffer();
      const now = performance.now();
      if (firstByteAt == null) firstByteAt = now;
      lastByteAt = now;
      received += buffer.byteLength;
      mark(now);
      sample(now);
      return;
    }

    const reader = response.body.getReader();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const now = performance.now();
      if (firstByteAt == null) firstByteAt = now;
      lastByteAt = now;
      received += value.length;
      mark(now);
      sample(now);
    }
  };

  try {
    const results = await Promise.allSettled(
      Array.from({ length: streams }, () => runStream())
    );
    const completedStreams = results.filter(
      (result) => result.status === "fulfilled"
    ).length;
    const failedStream = results.find((result) => result.status === "rejected");

    // One dropped stream should not void the test. Keep the bytes that did
    // arrive; only fail when every stream failed or almost no data arrived.
    if (completedStreams === 0 || received < 128 * 1024) {
      throw failedStream && failedStream.status === "rejected"
        ? failedStream.reason
        : new Error("Download failed.");
    }

    const begin = firstByteAt ?? performance.now();
    const end = lastByteAt ?? performance.now();
    const totalSeconds = Math.max(0.05, (end - begin) / 1000);
    let mbps = (received * 8) / (totalSeconds * 1e6);

    // Prefer the 10–90% window when it is long enough. This drops TCP slow start
    // and gives a steadier result than the full request average.
    let windowSeconds = 0;
    if (at10 != null && at90 != null) {
      windowSeconds = (at90 - at10) / 1000;
      const windowBytes = bytesAt90 - bytesAt10;
      if (windowSeconds >= SPEED_WINDOW_MIN_SECONDS && windowBytes > 0) {
        mbps = (windowBytes * 8) / (windowSeconds * 1e6);
      }
    }

    onSample?.(1, mbps);

    return {
      mbps,
      bytes: received,
      seconds: totalSeconds,
      windowSeconds,
      streams,
      completedStreams,
      targetBytes,
    };
  } finally {
    window.clearTimeout(timer);
    speedAbort = null;
  }
}

function measureSpeedUpload(bytes, onSample, streamCount = SPEED_STREAMS) {
  const streams = Math.max(1, Math.floor(streamCount));
  const perStream = Math.max(
    256 * 1024,
    Math.round(bytes / streams / SPEED_STREAM_STEP) * SPEED_STREAM_STEP
  );
  const targetBytes = perStream * streams;

  // Random bytes stop transport compression from shrinking the payload and
  // inflating the measured upload speed.
  const payload = new Uint8Array(perStream);
  let filled = false;
  try {
    if (window.crypto?.getRandomValues) {
      for (let offset = 0; offset < perStream; offset += 65536) {
        window.crypto.getRandomValues(
          payload.subarray(offset, Math.min(perStream, offset + 65536))
        );
      }
      filled = true;
    }
  } catch {
    // Fall back to the deterministic pattern below.
  }
  if (!filled) {
    for (let index = 0; index < perStream; index += 1) {
      payload[index] = (index * 37 + 11) & 0xff;
    }
  }

  return new Promise((resolve, reject) => {
    const xhrs = [];
    const uploaded = new Array(streams).fill(0);
    const totals = new Array(streams).fill(perStream);
    const completed = new Array(streams).fill(false);
    const controller = new AbortController();
    speedAbort = controller;

    let settled = false;
    let started = null;
    let smoothed = 0;
    let lastSampleAt = 0;
    let responses = 0;
    let failures = 0;
    let firstError = null;
    let responseAt = null;

    const totalUploaded = () =>
      uploaded.reduce((total, value) => total + value, 0);
    const confirmedBytes = () =>
      totals.reduce(
        (total, size, index) => total + (completed[index] ? size : 0),
        0
      );

    const emit = (progress, mbps) => {
      if (!Number.isFinite(mbps) || mbps < 0) return;
      smoothed = speedEma(smoothed, mbps);
      onSample?.(Math.min(1, Math.max(0, progress)), smoothed);
    };

    const clearSpeedAbort = () => {
      if (speedAbort === controller) speedAbort = null;
    };

    const abortAll = () => {
      try {
        controller.abort();
      } catch {
        // The abort signal is only used to keep external cancels consistent.
      }
      xhrs.forEach((xhr) => {
        if (xhr.readyState !== 4) {
          try {
            xhr.abort();
          } catch {
            // Ignore browsers that reject a second abort.
          }
        }
      });
    };

    const fail = (error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      abortAll();
      clearSpeedAbort();
      reject(error);
    };

    const succeed = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      const end = responseAt ?? performance.now();
      const seconds = Math.max(0.05, (end - (started ?? end)) / 1000);
      const totalBytes = confirmedBytes();
      const mbps = (totalBytes * 8) / (seconds * 1e6);
      emit(1, mbps);
      clearSpeedAbort();
      resolve({
        mbps,
        bytes: totalBytes,
        seconds,
        streams,
        completedStreams: responses,
        targetBytes,
      });
    };

    const finalize = () => {
      if (settled || responses + failures < streams) return;
      if (responses === 0) {
        fail(firstError || new Error("Upload request failed."));
        return;
      }
      // Use the streams that the server confirmed. A single dropped stream no
      // longer voids an otherwise valid measurement.
      succeed();
    };

    const recordFailure = (error) => {
      if (settled) return;
      failures += 1;
      if (!firstError) firstError = error;
      finalize();
    };

    const timer = window.setTimeout(
      () => fail(new Error("Upload timed out.")),
      SPEED_TIMEOUT_MS
    );

    const sample = () => {
      if (settled || started == null) return;
      const now = performance.now();
      if (now - lastSampleAt < 200) return;
      lastSampleAt = now;
      const seconds = Math.max(0.05, (now - started) / 1000);
      const bytesNow = totalUploaded();
      emit(bytesNow / targetBytes, (bytesNow * 8) / (seconds * 1e6));
    };

    started = performance.now();

    for (let index = 0; index < streams; index += 1) {
      const xhr = new XMLHttpRequest();
      let streamSettled = false;
      xhrs.push(xhr);

      const failStream = (error) => {
        if (streamSettled || settled) return;
        streamSettled = true;
        recordFailure(error);
      };

      xhr.open(
        "POST",
        `${SPEED_UP_ENDPOINT}?r=${Math.random().toString(36).slice(2)}`,
        true
      );
      xhr.timeout = SPEED_TIMEOUT_MS;
      // text/plain is CORS-safelisted, so the upload skips an extra preflight round trip.
      xhr.setRequestHeader("Content-Type", "text/plain");

      xhr.upload.onprogress = (event) => {
        if (settled) return;
        const loaded = event.lengthComputable ? event.loaded : totals[index];
        uploaded[index] = Math.max(
          uploaded[index],
          Math.min(totals[index], Number(loaded) || 0)
        );
        sample();
      };

      xhr.upload.onload = () => {
        // All bytes are handed to the network stack, but the server response is
        // the accurate point at which the upload actually finished.
        uploaded[index] = totals[index];
      };

      xhr.onload = () => {
        if (streamSettled || settled) return;
        if (xhr.status < 200 || xhr.status >= 300) {
          failStream(new Error(`HTTP ${xhr.status}`));
          return;
        }
        streamSettled = true;
        uploaded[index] = totals[index];
        completed[index] = true;
        responses += 1;
        responseAt = Math.max(responseAt ?? 0, performance.now());
        finalize();
      };

      xhr.onerror = () => failStream(new Error("Upload request failed."));
      xhr.ontimeout = () => failStream(new Error("Upload timed out."));
      xhr.onabort = () => failStream(new Error("Upload stopped."));

      xhr.send(payload);
    }
  });
}

function pickSpeedPayload(warmupMbps, minimum, maximum) {
  const step = SPEED_STREAM_STEP * SPEED_STREAMS;
  const floor = Math.max(minimum, step);
  if (!Number.isFinite(warmupMbps) || warmupMbps <= 0) return floor;

  const targetBytes = ((warmupMbps * 1e6) / 8) * SPEED_TARGET_SECONDS;
  const rounded = Math.round(targetBytes / step) * step;

  return Math.min(maximum, Math.max(floor, rounded));
}

function speedVerdictFor(download, upload, latency) {
  let grade = "E";
  let label = "Limited connection";
  let modifier = "is-low";
  let text =
    "This connection will struggle with modern streaming, video calls and large uploads. A wired connection or a plan upgrade will help most.";

  if (download >= 500 && upload >= 50) {
    grade = "A++";
    label = "Gigabit-class connection";
    modifier = "is-good";
    text =
      "Ready for 8K streaming, massive cloud backups and many devices at once. This is 5G/6G-class performance with plenty of headroom.";
  } else if (download >= 200 && upload >= 20) {
    grade = "A+";
    label = "Excellent connection";
    modifier = "is-good";
    text =
      "Ready for 4K streaming, cloud backups and several devices at once. This connection has plenty of headroom.";
  } else if (download >= 100) {
    grade = "A";
    label = "Very strong connection";
    modifier = "is-good";
    text =
      "Comfortable for 4K streaming, HD calls and large transfers. Only heavy multi-device uploads may notice the limit.";
  } else if (download >= 50) {
    grade = "B+";
    label = "Strong connection";
    modifier = "is-good";
    text =
      "Great for HD and 4K streaming, video calls and everyday work. Large backups will finish at a steady pace.";
  } else if (download >= 25) {
    grade = "B";
    label = "Good connection";
    modifier = "is-good";
    text =
      "Fine for HD streaming, video calls and browsing. 4K streaming and large uploads are possible but not instant.";
  } else if (download >= 10) {
    grade = "C";
    label = "Usable connection";
    modifier = "is-ok";
    text =
      "Good enough for browsing, email and HD video. Expect buffering on 4K and slow progress on large uploads.";
  } else if (download >= 3) {
    grade = "D";
    label = "Basic connection";
    modifier = "is-ok";
    text =
      "Browsing works, but video calls and streaming may buffer. Avoid large uploads until the connection improves.";
  }

  if (latency > 150) {
    text += " Latency is high, so calls and online games may lag.";
  } else if (latency > 80) {
    text += " Latency is moderate; real-time calls may occasionally stutter.";
  }

  return { grade, label, modifier, text };
}

function setSpeedUse(key, state, detail) {
  if (!speedUses) return;

  const item = $(`li[data-speed-use="${key}"]`, speedUses);
  if (!item) return;

  const note = $("small", item);
  const tag = $(".speed-use-tag", item);
  const label = state === "good" ? "READY" : state === "ok" ? "USABLE" : "LIMITED";

  item.className = `is-${state}`;
  if (note) note.textContent = detail;
  if (tag) tag.textContent = label;
}

function finishSpeedTest(result) {
  const streams = result.streams || SPEED_STREAMS;
  const downloadStreams = result.downloadStreams || streams;
  const uploadStreams = result.uploadStreams || streams;
  const streamPhrase = (completed, total) =>
    completed < total ? `${completed} of ${total} streams` : `${total} streams`;
  speedState.testedAt = new Date();
  speedState.download = result.download;
  speedState.upload = result.upload;
  speedState.latency = result.latency;
  speedState.jitter = result.jitter;
  speedState.downloadSeconds = Number.isFinite(result.downloadSeconds)
    ? result.downloadSeconds
    : null;
  speedState.downloadWindowSeconds = Number.isFinite(result.downloadWindowSeconds)
    ? result.downloadWindowSeconds
    : null;
  speedState.uploadSeconds = Number.isFinite(result.uploadSeconds)
    ? result.uploadSeconds
    : null;
  speedState.streams = streams;
  speedState.downloadStreams = downloadStreams;
  speedState.uploadStreams = uploadStreams;

  const verdict = speedVerdictFor(result.download, result.upload, result.latency);
  speedState.verdict = verdict.label;
  speedState.grade = verdict.grade;

  setSpeedReadout(speedDownloadValue, speedDownloadBar, speedDownloadTrack, result.download);
  setSpeedReadout(speedUploadValue, speedUploadBar, speedUploadTrack, result.upload);

  if (speedLatencyValue) speedLatencyValue.textContent = String(result.latency);
  if (speedJitterValue) speedJitterValue.textContent = String(result.jitter);
  if (speedDownloadNote) {
    const windowSeconds = Number(result.downloadWindowSeconds) || 0;
    const basis =
      windowSeconds >= SPEED_WINDOW_MIN_SECONDS
        ? `Measured in a ${windowSeconds.toFixed(1)}s steady window`
        : `Measured over ${(result.downloadSeconds || 0).toFixed(1)}s`;
    speedDownloadNote.textContent = `${basis} · ${formatBytes(
      result.downloadBytes
    )} total across ${streamPhrase(downloadStreams, streams)}.`;
  }
  if (speedUploadNote) {
    speedUploadNote.textContent = `${(result.uploadSeconds || 0).toFixed(
      1
    )}s server-confirmed · ${formatBytes(result.uploadBytes)} across ${streamPhrase(
      uploadStreams,
      streams
    )}.`;
  }

  if (speedGrade) {
    speedGrade.textContent = verdict.grade;
    speedGrade.className = `speed-grade ${verdict.modifier}`;
  }
  if (speedVerdict) speedVerdict.textContent = verdict.label;
  if (speedVerdictText) speedVerdictText.textContent = verdict.text;

  const measuredClass = speedClassFor(result.download, result.upload, result.latency);
  if (speedNetworkDetail) {
    speedNetworkDetail.textContent = `Measured ${measuredClass.label} · ${formatSpeed(
      result.download
    )} Mbps down / ${formatSpeed(result.upload)} Mbps up. Works on 4G, 5G and 6G.`;
  }
  if (speedNetworkLine) {
    speedNetworkLine.className = `speed-network-line ${measuredClass.modifier}`;
    speedNetworkLine.title =
      "This class is estimated from measured speed and latency, not the radio band. The test itself works on Wi-Fi, 4G, 5G and 6G.";
  }

  setSpeedUse(
    "browse",
    result.download >= 5 && result.upload >= 1 ? "good" : result.download >= 2 ? "ok" : "low",
    result.download >= 5 && result.upload >= 1
      ? "Comfortable for pages, mail and updates"
      : result.download >= 2
        ? "Workable, but pages may load slowly"
        : "Too slow for comfortable browsing"
  );

  setSpeedUse(
    "calls",
    result.download >= 8 && result.upload >= 3
      ? "good"
      : result.download >= 4 && result.upload >= 1.5
        ? "ok"
        : "low",
    result.download >= 8 && result.upload >= 3
      ? "HD video and screen sharing look healthy"
      : result.download >= 4 && result.upload >= 1.5
        ? "Should work, with occasional drops"
        : "Calls will likely stutter or drop"
  );

  setSpeedUse(
    "stream",
    result.download >= 25 && result.latency <= 120
      ? "good"
      : result.download >= 10
        ? "ok"
        : "low",
    result.download >= 25 && result.latency <= 120
      ? "4K streaming has enough bandwidth"
      : result.download >= 10
        ? "HD is fine; 4K may buffer"
        : "Streaming will buffer often"
  );

  setSpeedUse(
    "backup",
    result.upload >= 10 ? "good" : result.upload >= 3 ? "ok" : "low",
    result.upload >= 10
      ? "Large cloud backups will move quickly"
      : result.upload >= 3
        ? "Backups will work, but take a while"
        : "Cloud backup will be very slow"
  );

  setSpeedStatus("COMPLETE", "is-done");
  $$(".speed-meter").forEach((meter) => meter.classList.add("is-done"));
  if (speedAnnounce) {
    speedAnnounce.textContent = `Speed test complete. Download ${formatSpeed(
      result.download
    )} megabits per second. Upload ${formatSpeed(result.upload)} megabits per second. Latency ${
      result.latency
    } milliseconds, jitter ${result.jitter} milliseconds. ${verdict.label}. Measured ${
      measuredClass.label
    }.`;
  }
  prepareSpeedDownload();
}

function failSpeedTest(error) {
  const raw = error && error.message ? String(error.message).trim() : "";
  let message = "The test could not finish. Check the connection and try again.";

  if (error && error.name === "AbortError") {
    message = "The test timed out. Check the connection and try again.";
  } else if (navigator.onLine === false || /offline/i.test(raw)) {
    message = "This device appears to be offline. Reconnect to the network and try again.";
  } else if (/failed to fetch|network|load failed|cors/i.test(raw)) {
    message =
      "Could not reach the speed-test service. Check the connection, VPN or firewall and try again.";
  } else if (raw) {
    message = raw;
  }

  if (!/[.!?]$/.test(message)) message = `${message}.`;

  setSpeedStatus("STOPPED", "is-error");
  if (speedVerdict) speedVerdict.textContent = "Test not completed";
  if (speedVerdictText) speedVerdictText.textContent = `${message} No settings were changed on this device.`;
  if (speedGrade) {
    speedGrade.textContent = "--";
    speedGrade.className = "speed-grade is-low";
  }
  if (speedDownloadNote && speedState.download == null) {
    speedDownloadNote.textContent = "Download not measured.";
  }
  if (speedUploadNote && speedState.upload == null) {
    speedUploadNote.textContent = "Upload not measured.";
  }
  resetSpeedUses();
  updateSpeedNetworkInfo();
  $$(".speed-meter").forEach((meter) => meter.classList.remove("is-done"));
  if (speedAnnounce) speedAnnounce.textContent = `Speed test not completed. ${message}`;
}

async function runSpeedTest() {
  if (speedState.running) return;

  speedState.running = true;
  resetSpeedDisplay();

  if (runSpeedTestBtn) {
    runSpeedTestBtn.disabled = true;
    const label = $("span", runSpeedTestBtn);
    if (label) label.textContent = "Testing…";
  }
  if (speedProgress) speedProgress.hidden = false;
  if (speedVerdictCard) speedVerdictCard.setAttribute("aria-busy", "true");

  setSpeedStatus("TESTING", "is-running");
  setSpeedProgress(3, "Checking latency…");

  try {
    if (!navigator.onLine) {
      throw new Error("This device appears to be offline.");
    }

    const latency = await measureSpeedLatency();
    speedState.latency = latency.latency;
    speedState.jitter = latency.jitter;
    if (speedLatencyValue) speedLatencyValue.textContent = String(latency.latency);
    if (speedJitterValue) speedJitterValue.textContent = String(latency.jitter);

    setSpeedProgress(12, "Warming up download…");
    if (speedDownloadNote) {
      speedDownloadNote.textContent = `Opening ${SPEED_STREAMS} parallel download streams…`;
    }
    const warmupDownload = await measureSpeedDownload(SPEED_DOWNLOAD_WARMUP, null);
    addSpeedData(warmupDownload.bytes);

    const downloadBytes = pickSpeedPayload(
      warmupDownload.mbps,
      SPEED_DOWNLOAD_MIN,
      SPEED_DOWNLOAD_MAX
    );

    setSpeedProgress(24, "Measuring download…");
    if (speedDownloadNote) {
      speedDownloadNote.textContent = `Downloading ${formatBytes(
        downloadBytes
      )} across ${SPEED_STREAMS} streams…`;
    }
    const downloadMeter = $(".speed-meter-down");

    const download = await measureSpeedDownload(downloadBytes, (progress, mbps) => {
      setSpeedReadout(speedDownloadValue, speedDownloadBar, speedDownloadTrack, mbps);
      if (downloadMeter) downloadMeter.classList.add("is-active");
      if (speedDownloadNote) {
        speedDownloadNote.textContent = `Downloading… ${Math.round(progress * 100)}% of ${formatBytes(
          downloadBytes
        )}.`;
      }
    });

    addSpeedData(download.bytes);
    if (downloadMeter) downloadMeter.classList.remove("is-active");
    setSpeedReadout(speedDownloadValue, speedDownloadBar, speedDownloadTrack, download.mbps);
    if (speedDownloadNote) {
      speedDownloadNote.textContent = `${download.windowSeconds >= SPEED_WINDOW_MIN_SECONDS ? "Steady window" : "Transfer"} · ${formatBytes(
        download.bytes
      )} in ${download.seconds.toFixed(1)}s.`;
    }
    setSpeedProgress(58, "Warming up upload…");

    if (speedUploadNote) {
      speedUploadNote.textContent = `Opening ${SPEED_STREAMS} parallel upload streams…`;
    }
    const warmupUpload = await measureSpeedUpload(SPEED_UPLOAD_WARMUP, null);
    addSpeedData(warmupUpload.bytes);

    const uploadBytes = pickSpeedPayload(
      warmupUpload.mbps,
      SPEED_UPLOAD_MIN,
      SPEED_UPLOAD_MAX
    );

    setSpeedProgress(70, "Measuring upload…");
    if (speedUploadNote) {
      speedUploadNote.textContent = `Sending ${formatBytes(
        uploadBytes
      )} across ${SPEED_STREAMS} streams…`;
    }
    const uploadMeter = $(".speed-meter-up");

    const upload = await measureSpeedUpload(uploadBytes, (progress, mbps) => {
      setSpeedReadout(speedUploadValue, speedUploadBar, speedUploadTrack, mbps);
      if (uploadMeter) uploadMeter.classList.add("is-active");
      if (speedUploadNote) {
        speedUploadNote.textContent = `Uploading… ${Math.round(progress * 100)}% of ${formatBytes(
          uploadBytes
        )}.`;
      }
    });

    addSpeedData(upload.bytes);
    if (uploadMeter) uploadMeter.classList.remove("is-active");
    setSpeedReadout(speedUploadValue, speedUploadBar, speedUploadTrack, upload.mbps);
    if (speedUploadNote) {
      speedUploadNote.textContent = `Confirmed by the server in ${upload.seconds.toFixed(
        1
      )}s · ${formatBytes(upload.bytes)} sent.`;
    }

    setSpeedProgress(94, "Scoring the connection…");
    await speedDelay(320);

    finishSpeedTest({
      download: download.mbps,
      upload: upload.mbps,
      downloadBytes: download.bytes,
      uploadBytes: upload.bytes,
      downloadSeconds: download.seconds,
      uploadSeconds: upload.seconds,
      downloadWindowSeconds: download.windowSeconds,
      streams: SPEED_STREAMS,
      downloadStreams: download.completedStreams,
      uploadStreams: upload.completedStreams,
      latency: latency.latency,
      jitter: latency.jitter,
    });

    setSpeedProgress(100, "Test complete.");
  } catch (error) {
    failSpeedTest(error);
  } finally {
    speedState.running = false;
    if (speedProgress) speedProgress.hidden = true;
    if (speedVerdictCard) speedVerdictCard.setAttribute("aria-busy", "false");
    $$(".speed-meter").forEach((meter) => meter.classList.remove("is-active"));
    if (runSpeedTestBtn) {
      runSpeedTestBtn.disabled = false;
      const label = $("span", runSpeedTestBtn);
      if (label) label.textContent = "Test again";
    }
  }
}

function buildSpeedCsv() {
  const when = (speedState.testedAt || new Date()).toISOString();
  const network = readSpeedNetworkProfile();
  const measuredClass = speedClassFor(
    speedState.download ?? 0,
    speedState.upload ?? 0,
    speedState.latency ?? 0
  );
  const rows = [
    ["Cybersertex internet speed test"],
    ["Generated", when],
    ["Download (Mbps)", speedState.download == null ? "" : speedState.download.toFixed(2)],
    ["Upload (Mbps)", speedState.upload == null ? "" : speedState.upload.toFixed(2)],
    ["Latency (ms)", speedState.latency == null ? "" : String(speedState.latency)],
    ["Jitter (ms)", speedState.jitter == null ? "" : String(speedState.jitter)],
    [
      "Download transfer time (s)",
      speedState.downloadSeconds == null ? "" : speedState.downloadSeconds.toFixed(2),
    ],
    [
      "Download steady window (s)",
      speedState.downloadWindowSeconds == null
        ? ""
        : speedState.downloadWindowSeconds.toFixed(2),
    ],
    [
      "Upload server-confirmed time (s)",
      speedState.uploadSeconds == null ? "" : speedState.uploadSeconds.toFixed(2),
    ],
    ["Parallel streams", String(speedState.streams || SPEED_STREAMS)],
    [
      "Download streams completed",
      String(speedState.downloadStreams || speedState.streams || SPEED_STREAMS),
    ],
    [
      "Upload streams completed",
      String(speedState.uploadStreams || speedState.streams || SPEED_STREAMS),
    ],
    ["Test data (MB)", (speedState.dataUsed / 1024 / 1024).toFixed(2)],
    ["Verdict", speedState.verdict],
    ["Grade", speedState.grade],
    ["Connection type", network.badge],
    ["Browser effective type", network.effectiveType ? network.effectiveType.toUpperCase() : ""],
    [
      "Browser downlink estimate (Mbps)",
      Number.isFinite(network.downlink) ? network.downlink.toFixed(1) : "",
    ],
    ["Browser RTT estimate (ms)", Number.isFinite(network.rtt) ? String(network.rtt) : ""],
    ["Measured network class", measuredClass.label],
    ["Browser", navigator.userAgent],
    [
      "Note",
      `Measured in-browser through Cloudflare public speed endpoints using ${SPEED_STREAMS} parallel streams. Upload is timed from send until the server confirms receipt. Works on Wi-Fi, 4G, 5G and 6G; browsers do not expose the cellular band, so the class is estimated from measured speed and latency. Results vary with network conditions and concurrent traffic.`,
    ],
  ];

  return `\ufeff${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
}

function prepareSpeedDownload() {
  if (!downloadSpeedCsvBtn) return;

  clearSpeedDownload();

  const blob = new Blob([buildSpeedCsv()], { type: "text/csv;charset=utf-8" });
  const objectUrl = URL.createObjectURL(blob);
  const tested = speedState.testedAt || new Date();
  const date = `${tested.getFullYear()}-${String(tested.getMonth() + 1).padStart(2, "0")}-${String(
    tested.getDate()
  ).padStart(2, "0")}`;

  downloadSpeedCsvBtn.href = objectUrl;
  downloadSpeedCsvBtn.download = `cybersertex-speed-test-${date}.csv`;
  downloadSpeedCsvBtn.dataset.objectUrl = objectUrl;
  downloadSpeedCsvBtn.hidden = false;
}

runSpeedTestBtn?.addEventListener("click", runSpeedTest);

window.addEventListener("offline", () => {
  updateSpeedNetworkInfo();
  if (!speedState.running) setSpeedStatus("OFFLINE", "is-error");
});

window.addEventListener("online", () => {
  updateSpeedNetworkInfo();
  if (!speedState.running) setSpeedStatus("IDLE");
});

const speedConnection =
  navigator.connection || navigator.mozConnection || navigator.webkitConnection;
if (speedConnection) {
  if (typeof speedConnection.addEventListener === "function") {
    speedConnection.addEventListener("change", updateSpeedNetworkInfo);
  } else {
    speedConnection.onchange = updateSpeedNetworkInfo;
  }
}

updateSpeedNetworkInfo();

/* ------------------------------------------------------------
   Visitor IP, approximate location and admin summary
   ------------------------------------------------------------ */

const VISITOR_ENDPOINT = "https://ipwho.is/";
const VISITOR_RISK_ENDPOINT = "https://api.ipquery.io/?format=json";
const VISITOR_TIMEOUT_MS = 8000;
const VISITOR_LOG_KEY = "cybersertex-visitor-log-v1";
const VISITOR_LOG_THROTTLE_MS = 30 * 60 * 1000;
let visitorLogState = { signature: "", at: 0 };
try {
  const savedVisitorLog = JSON.parse(sessionStorage.getItem(VISITOR_LOG_KEY) || "null");
  if (savedVisitorLog && typeof savedVisitorLog.at === "number") {
    visitorLogState = savedVisitorLog;
  }
} catch (error) {
  // Session storage can be blocked; the in-memory state still throttles sends.
}
let visitorLogInFlight = false;
let visitorReady = false;

function visitorText(element) {
  return element?.textContent?.trim() || "";
}

function currentVisitorRecord() {
  const ipv4 = visitorText(visitorIpV4);
  const ipv6 = visitorText(visitorIpV6);
  if (!ipv4 || !ipv6 || /detecting|unavailable/i.test(`${ipv4} ${ipv6}`)) return null;

  return {
    createdAt: new Date().toISOString(),
    ipv4,
    ipv6,
    connectionType: visitorText(visitorIpType),
    location: visitorText(visitorLocation),
    region: visitorText(visitorRegion),
    provider: visitorText(visitorProvider),
    org: visitorText(visitorOrg),
    lookupStatus: visitorText(visitorStatus),
    vpn: {
      badge: visitorText(visitorVpnBadge),
      title: visitorText(visitorVpnTitle),
      detail: visitorText(visitorVpnDetail),
      score: visitorVpnScore?.hidden ? "" : visitorText(visitorVpnScore),
    },
  };
}

function makeVisitorSnapshotId() {
  const stamp = new Date().toISOString().slice(2, 10).replace(/-/g, "");
  let random = "";
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    random = window.crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
  } else {
    random = Math.random().toString(36).slice(2, 10).toUpperCase();
  }
  return `VS-${stamp}-${random}`;
}

function visitorTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch (error) {
    return "";
  }
}

function buildVisitorAdminPayload(record) {
  return {
    type: "visitor",
    snapshotId: makeVisitorSnapshotId(),
    visitedAt: record.createdAt,
    ipv4: record.ipv4,
    ipv6: record.ipv6,
    connectionType: record.connectionType,
    location: record.location,
    region: record.region,
    provider: record.provider,
    org: record.org,
    vpnBadge: record.vpn?.badge || "",
    vpnTitle: record.vpn?.title || "",
    vpnDetail: record.vpn?.detail || "",
    vpnScore: record.vpn?.score || "",
    platform: detectPlatform(),
    browser: detectBrowser(),
    language: navigator.language || "",
    timezone: visitorTimeZone(),
    screen: [window.screen?.width, window.screen?.height].filter(Boolean).join("x"),
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    page: window.location.href.split("#")[0],
    referrer: document.referrer || "",
    userAgent: navigator.userAgent,
  };
}

function visitorLogSignature(record) {
  return [
    record.ipv4,
    record.ipv6,
    record.location,
    record.provider,
    record.vpn?.badge,
  ].join("|");
}

/**
 * Forwards a compact connection summary to the Cybersertex admin through the
 * same Apps Script endpoint as the service form. Best-effort only: the summary
 * is throttled for 30 minutes per connection and a failed send never blocks the
 * page.
 */
async function logVisitorSnapshotToAdmin(record) {
  if (!record) return false;

  if (!FORM_ENDPOINT) return false;

  const signature = visitorLogSignature(record);
  const now = Date.now();

  try {
    const saved = JSON.parse(sessionStorage.getItem(VISITOR_LOG_KEY) || "null");
    if (saved && typeof saved.at === "number") visitorLogState = saved;
  } catch (error) {
    // Keep the in-memory state.
  }

  if (
    visitorLogState.signature === signature &&
    now - visitorLogState.at < VISITOR_LOG_THROTTLE_MS
  ) {
    return true;
  }

  if (visitorLogInFlight) return false;
  visitorLogInFlight = true;

  try {
    const response = await fetch(FORM_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
        Accept: "application/json",
      },
      body: JSON.stringify(buildVisitorAdminPayload(record)),
      redirect: "follow",
      keepalive: true,
    });

    const text = await response.text();
    let result = null;
    try {
      result = text ? JSON.parse(text) : null;
    } catch (error) {
      result = null;
    }

    if (!response.ok) {
      throw new Error((result && result.error) || `The admin endpoint returned ${response.status}.`);
    }
    if (result && (result.ok === false || result.success === false)) {
      throw new Error(result.error || "The admin endpoint rejected the visitor summary.");
    }

    visitorLogState = { signature, at: now };
    try {
      sessionStorage.setItem(VISITOR_LOG_KEY, JSON.stringify(visitorLogState));
    } catch (error) {
      // Session storage can be blocked; the in-memory throttle still applies.
    }
    return true;
  } catch (error) {
    return false;
  } finally {
    visitorLogInFlight = false;
  }
}

async function fetchVisitorJson(url, signal) {
  const response = await fetch(url, {
    cache: "no-store",
    signal,
    referrerPolicy: "no-referrer",
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function countryFlag(code) {
  const clean = typeof code === "string" ? code.trim().toUpperCase() : "";
  if (!/^[A-Z]{2}$/.test(clean)) return "";
  return String.fromCodePoint(
    ...[...clean].map((char) => 0x1f1e6 + char.charCodeAt(0) - 65)
  );
}

function visitorIpFamily(ip) {
  if (typeof ip !== "string" || !ip.trim()) return "";
  return ip.includes(":") ? "IPv6" : "IPv4";
}

function renderVisitorIpAddresses(info, risk) {
  const candidates = [];
  const infoIp = typeof info?.ip === "string" ? info.ip.trim() : "";
  const riskIp = typeof risk?.ip === "string" ? risk.ip.trim() : "";

  if (infoIp) {
    const declared = typeof info?.type === "string" ? info.type.trim().toUpperCase() : "";
    candidates.push({
      ip: infoIp,
      family:
        declared === "IPv4" || declared === "IPv6" ? declared : visitorIpFamily(infoIp),
    });
  }
  if (riskIp) candidates.push({ ip: riskIp, family: visitorIpFamily(riskIp) });

  const v4 = candidates.find((item) => item.family === "IPv4")?.ip || "";
  const v6 = candidates.find((item) => item.family === "IPv6")?.ip || "";

  if (visitorIpV4) visitorIpV4.textContent = v4 || "Not available";
  if (visitorIpV6) visitorIpV6.textContent = v6 || "Not available";
  if (visitorIpType) {
    visitorIpType.textContent =
      v4 && v6
        ? "Both IPv4 and IPv6 addresses seen from this browser"
        : "Public IP address on this connection";
  }
}

function setVisitorStatus(text, modifier = "") {
  if (!visitorStatus) return;
  visitorStatus.textContent = text;
  visitorStatus.className = `visitor-status${modifier ? ` ${modifier}` : ""}`;
}

function setVisitorBusy(busy) {
  visitorCard?.setAttribute("aria-busy", busy ? "true" : "false");
}

function resetVisitorPlaceholders() {
  if (visitorIpV4) visitorIpV4.textContent = "Detecting…";
  if (visitorIpV6) visitorIpV6.textContent = "Detecting…";
  if (visitorIpType) visitorIpType.textContent = "Public IP addresses on this connection";
  if (visitorLocation) visitorLocation.textContent = "Detecting…";
  if (visitorRegion) visitorRegion.textContent = "Approximate, based on your network";
  if (visitorProvider) visitorProvider.textContent = "Detecting…";
  if (visitorOrg) visitorOrg.textContent = "ISP or organization";
  if (visitorVpn) {
    visitorVpn.hidden = false;
    visitorVpn.className = "visitor-vpn is-unknown";
  }
  if (visitorVpnBadge) visitorVpnBadge.textContent = "CHECK";
  if (visitorVpnTitle) visitorVpnTitle.textContent = "Checking for a VPN…";
  if (visitorVpnDetail) {
    visitorVpnDetail.textContent = "Comparing this public IP with privacy intelligence.";
  }
  if (visitorVpnScore) {
    visitorVpnScore.hidden = true;
    visitorVpnScore.textContent = "";
  }
}

function renderVisitorSnapshot(data, risk) {
  const flag = data.flag?.emoji || "";
  const city = [data.city, data.region].filter(Boolean).join(", ");
  const country = typeof data.country === "string" ? data.country : "";
  const provider = data.connection?.isp || data.connection?.org || "";
  const org = data.connection?.org || "";
  const countryLine = [flag, country].filter(Boolean).join(" ");

  renderVisitorIpAddresses(data, risk);
  if (visitorLocation) visitorLocation.textContent = city || country || "Unknown";
  if (visitorRegion) {
    visitorRegion.textContent =
      city && countryLine ? `${countryLine} · approximate` : "Approximate, based on your network";
  }
  if (visitorProvider) visitorProvider.textContent = provider || "Unknown";
  if (visitorOrg) {
    visitorOrg.textContent = org && org !== provider ? org : "ISP or organization";
  }
  if (visitorRetry) visitorRetry.hidden = true;
  setVisitorStatus("Located", "is-ready");
}

function renderVisitorSnapshotFromRisk(report) {
  const location = report.location || {};
  const flag = countryFlag(location.country_code);
  const city = [location.city, location.state].filter(Boolean).join(", ");
  const country = typeof location.country === "string" ? location.country : "";
  const provider = report.isp?.isp || report.isp?.org || "";
  const org = report.isp?.org || "";
  const countryLine = [flag, country].filter(Boolean).join(" ");

  renderVisitorIpAddresses(null, report);
  if (visitorLocation) visitorLocation.textContent = city || country || "Unknown";
  if (visitorRegion) {
    visitorRegion.textContent =
      city && countryLine ? `${countryLine} · approximate` : "Approximate, based on your network";
  }
  if (visitorProvider) visitorProvider.textContent = provider || "Unknown";
  if (visitorOrg) {
    visitorOrg.textContent = org && org !== provider ? org : "ISP or organization";
  }
  if (visitorRetry) visitorRetry.hidden = true;
  setVisitorStatus("Located", "is-ready");
}

function renderVisitorVpn(report) {
  if (!visitorVpn) return;
  visitorVpn.hidden = false;

  const risk = report?.risk;
  if (!risk) {
    visitorVpn.className = "visitor-vpn is-unknown";
    if (visitorVpnBadge) visitorVpnBadge.textContent = "CHECK";
    if (visitorVpnTitle) visitorVpnTitle.textContent = "VPN check unavailable";
    if (visitorVpnDetail) {
      visitorVpnDetail.textContent =
        "The privacy lookup could not be reached, so VPN status is unknown. IP and location above are still shown.";
    }
    if (visitorVpnScore) visitorVpnScore.hidden = true;
    return;
  }

  const labels = [];
  if (risk.is_vpn) labels.push("VPN");
  if (risk.is_proxy) labels.push("Proxy");
  if (risk.is_tor) labels.push("Tor");
  const hosting = Boolean(risk.is_datacenter);
  const detected = labels.length > 0;
  const provider = report.isp?.isp || report.isp?.org || "";
  const place = [report.location?.city, report.location?.country]
    .filter(Boolean)
    .join(", ");
  const score = Number(risk.risk_score);

  if (detected) {
    visitorVpn.className = "visitor-vpn is-detected";
    if (visitorVpnBadge) visitorVpnBadge.textContent = labels[0];
    if (visitorVpnTitle) {
      visitorVpnTitle.textContent = `${labels.join(" + ")} connection detected`;
    }
    if (visitorVpnDetail) {
      const parts = [];
      if (hosting) parts.push("datacenter IP");
      if (provider) parts.push(provider);
      if (place) parts.push(place);
      if (Number.isFinite(score)) parts.push(`risk ${Math.round(score)}/100`);
      const summary = parts.length ? `${parts.join(" · ")}.` : "";
      visitorVpnDetail.textContent = `${summary} The IP and location above are the VPN exit point.`.trim();
    }
  } else if (hosting) {
    visitorVpn.className = "visitor-vpn is-unknown";
    if (visitorVpnBadge) visitorVpnBadge.textContent = "Hosting";
    if (visitorVpnTitle) visitorVpnTitle.textContent = "Hosting or datacenter IP";
    if (visitorVpnDetail) {
      visitorVpnDetail.textContent =
        "This IP belongs to a hosting provider. Some VPNs use these ranges, but no VPN or proxy was flagged.";
    }
  } else {
    visitorVpn.className = "visitor-vpn is-clear";
    if (visitorVpnBadge) visitorVpnBadge.textContent = "Direct";
    if (visitorVpnTitle) visitorVpnTitle.textContent = "No VPN, proxy or Tor detected";
    if (visitorVpnDetail) {
      visitorVpnDetail.textContent = risk.is_mobile
        ? "This looks like a mobile network connection, not a VPN. The IP and location above are your carrier's exit point."
        : "This connection appears to reach the internet directly through your ISP.";
    }
  }

  if (visitorVpnScore) {
    if (detected && Number.isFinite(score)) {
      visitorVpnScore.textContent = `${Math.round(score)}/100`;
      visitorVpnScore.hidden = false;
    } else {
      visitorVpnScore.hidden = true;
    }
  }
}


function renderVisitorError(message) {
  visitorReady = false;
  if (visitorIpV4) visitorIpV4.textContent = "Unavailable";
  if (visitorIpV6) visitorIpV6.textContent = "Unavailable";
  if (visitorIpType) visitorIpType.textContent = "Public IP addresses could not be read";
  if (visitorLocation) visitorLocation.textContent = "Unavailable";
  if (visitorRegion) visitorRegion.textContent = message;
  if (visitorProvider) visitorProvider.textContent = "Unavailable";
  if (visitorOrg) visitorOrg.textContent = "Network provider lookup failed";
  setVisitorStatus("Lookup failed", "is-error");
  if (visitorRetry) {
    visitorRetry.hidden = false;
    visitorRetry.title = message;
  }
  renderVisitorVpn(null);
}

async function loadVisitorSnapshot() {
  if (!visitorCard) return;
  setVisitorBusy(true);
  setVisitorStatus("Locating…", "is-loading");
  if (visitorRetry) visitorRetry.hidden = true;
  resetVisitorPlaceholders();

  if (navigator.onLine === false) {
    renderVisitorError("You appear to be offline. Reconnect and try again.");
    setVisitorBusy(false);
    return;
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), VISITOR_TIMEOUT_MS);

  try {
    const [infoResult, riskResult] = await Promise.allSettled([
      fetchVisitorJson(VISITOR_ENDPOINT, controller.signal),
      fetchVisitorJson(VISITOR_RISK_ENDPOINT, controller.signal),
    ]);

    const info = infoResult.status === "fulfilled" ? infoResult.value : null;
    const risk = riskResult.status === "fulfilled" ? riskResult.value : null;
    const infoValid = Boolean(info && info.success !== false && typeof info.ip === "string");
    const riskValid = Boolean(risk && risk.risk && typeof risk.ip === "string");

    if (!infoValid && !riskValid) {
      throw (
        (infoResult.status === "rejected" && infoResult.reason) ||
        (riskResult.status === "rejected" && riskResult.reason) ||
        new Error("Lookup failed.")
      );
    }

    if (infoValid) {
      renderVisitorSnapshot(info, risk);
    } else {
      renderVisitorSnapshotFromRisk(risk);
    }
    renderVisitorVpn(riskValid ? risk : null);
    await logVisitorSnapshotToAdmin(currentVisitorRecord());

    // If only the VPN lookup failed, keep the main IP details but offer a retry.
    if (!riskValid && visitorRetry) {
      visitorRetry.hidden = false;
      visitorRetry.title = "Retry the VPN and location lookup";
    }
    visitorReady = infoValid && riskValid;
  } catch (error) {
    renderVisitorError(
      controller.signal.aborted
        ? "The lookup timed out. Try again."
        : "Could not load IP and location right now. Try again."
    );
  } finally {
    window.clearTimeout(timer);
    setVisitorBusy(false);
  }
}

// Remove the snapshot database used by the retired Local visitor database panel.
try {
  if ("indexedDB" in window) {
    indexedDB.deleteDatabase("cybersertex-visitor-db");
  }
} catch (error) {
  // Storage can be blocked; the connection card no longer depends on it.
}

if (visitorCard) {
  loadVisitorSnapshot();
  visitorRetry?.addEventListener("click", () => loadVisitorSnapshot());

  window.addEventListener("online", () => {
    if (!visitorReady) loadVisitorSnapshot();
  });
}

/* ------------------------------------------------------------
   Deduplicated visitor counter
   ------------------------------------------------------------ */

const VISITOR_ID_KEY = "cybersertex-visitor-id-v1";
const VISITOR_COUNT_THROTTLE_MS = 5 * 60 * 1000;
const VISITOR_COUNT_TIMEOUT_MS = 10000;
const VISITOR_COUNT_API = "https://abacus.jasoncameron.dev";
const VISITOR_COUNT_NAMESPACE = "cybersertex-nabadwip";
const VISITOR_COUNT_TOTAL_KEY = "unique-visitors";
const VISITOR_COUNT_TOTAL_FLAG = "cybersertex-counter-total-v1";
const VISITOR_COUNT_DAY_FLAG = "cybersertex-counter-day-v1";
const visitorCounter = $("#visitorCounter");
const visitorCountTotal = $("#visitorCountTotal");
const visitorCountToday = $("#visitorCountToday");
const visitorCountNote = $("#visitorCountNote");
let visitorIdCache = "";
let visitorCountInFlight = false;
let visitorCountLastSync = 0;

function createVisitorId() {
  let id = "";
  try {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      id = window.crypto.randomUUID().replace(/-/g, "");
    }
  } catch (error) {
    id = "";
  }
  if (!id) {
    id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  }
  id = id.replace(/[^A-Za-z0-9]/g, "").slice(0, 40);
  return id.length >= 8 ? id : `visitor${Date.now().toString(36)}`;
}

/**
 * One stable ID per browser. It is stored locally and sent with the count
 * request so the backend can update the same row instead of adding a duplicate.
 */
function readVisitorId() {
  if (visitorIdCache) return visitorIdCache;

  try {
    const saved = localStorage.getItem(VISITOR_ID_KEY);
    if (/^[A-Za-z0-9_-]{8,64}$/.test(saved || "")) {
      visitorIdCache = saved;
      return visitorIdCache;
    }
  } catch (error) {
    // Fall through to session storage.
  }

  try {
    const saved = sessionStorage.getItem(VISITOR_ID_KEY);
    if (/^[A-Za-z0-9_-]{8,64}$/.test(saved || "")) {
      visitorIdCache = saved;
      return visitorIdCache;
    }
  } catch (error) {
    // Fall through to a fresh ID.
  }

  visitorIdCache = createVisitorId();
  try {
    localStorage.setItem(VISITOR_ID_KEY, visitorIdCache);
  } catch (error) {
    try {
      sessionStorage.setItem(VISITOR_ID_KEY, visitorIdCache);
    } catch (ignored) {
      // The in-memory ID still keeps this page view stable.
    }
  }
  return visitorIdCache;
}

function formatVisitorCount(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return "0";
  try {
    return new Intl.NumberFormat().format(Math.round(number));
  } catch (error) {
    return String(Math.round(number));
  }
}

const COUNTER_ROLL_MS = 650;
const counterRollTimers = new WeakMap();

function buildCounterValue(element, text) {
  element.textContent = "";

  const visual = document.createElement("span");
  visual.className = "counter-value";
  visual.setAttribute("aria-hidden", "true");

  [...text].forEach((char) => {
    if (/\d/.test(char)) {
      const digit = document.createElement("span");
      digit.className = "counter-digit";

      const track = document.createElement("span");
      track.className = "counter-digit-track";
      track.style.setProperty("--counter-offset", char);
      for (let face = 0; face < 20; face += 1) {
        const glyph = document.createElement("span");
        glyph.textContent = String(face % 10);
        track.appendChild(glyph);
      }

      digit.appendChild(track);
      visual.appendChild(digit);
    } else {
      const separator = document.createElement("span");
      separator.className = "counter-sep";
      separator.textContent = char;
      visual.appendChild(separator);
    }
  });

  const accessible = document.createElement("span");
  accessible.className = "sr-only";
  accessible.textContent = text;

  element.appendChild(visual);
  element.appendChild(accessible);
  return visual;
}

/**
 * Slides each changed digit to its new position (odometer style) instead of
 * swapping the number abruptly. The screen-reader text updates immediately.
 */
function animateCounterValue(element, value) {
  const text = formatVisitorCount(value);
  const previous = element.dataset.countValue;
  if (previous === String(value)) return;

  const structure = element.querySelector(".counter-value");
  const canRoll =
    structure &&
    typeof previous === "string" &&
    previous.length === text.length &&
    !prefersReducedMotion;

  if (!canRoll) {
    const visual = buildCounterValue(element, text);
    element.dataset.countValue = String(value);

    if (
      structure &&
      previous !== undefined &&
      previous !== String(value) &&
      !prefersReducedMotion &&
      typeof visual.animate === "function"
    ) {
      visual.animate(
        [
          { opacity: 0.35, transform: "translateY(0.35em)" },
          { opacity: 1, transform: "translateY(0)" },
        ],
        { duration: 520, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }
      );
    }
    return;
  }

  const previousText = formatVisitorCount(previous);
  const digits = element.querySelectorAll(".counter-digit");
  let digitIndex = 0;

  [...text].forEach((char, index) => {
    if (!/\d/.test(char)) return;

    const digit = digits[digitIndex];
    digitIndex += 1;
    const oldChar = previousText[index];
    if (!digit || oldChar === char) return;

    const track = digit.querySelector(".counter-digit-track");
    if (!track) return;

    const oldDigit = Number(oldChar);
    const newDigit = Number(char);
    const offset = newDigit < oldDigit ? newDigit + 10 : newDigit;

    track.style.transition = `transform ${COUNTER_ROLL_MS}ms cubic-bezier(0.16, 1, 0.3, 1)`;
    track.style.setProperty("--counter-offset", String(offset));

    const pending = counterRollTimers.get(track);
    if (pending) window.clearTimeout(pending);

    const timer = window.setTimeout(() => {
      track.style.transition = "none";
      track.style.setProperty("--counter-offset", char);
      window.requestAnimationFrame(() => {
        track.style.transition = "";
      });
      counterRollTimers.delete(track);
    }, COUNTER_ROLL_MS + 40);
    counterRollTimers.set(track, timer);
  });

  const accessible = element.querySelector(".sr-only");
  if (accessible) accessible.textContent = text;
  element.dataset.countValue = String(value);
}

function renderVisitorCounter(total, today, visits) {
  if (!visitorCounter) return false;

  const totalNumber = Number(total);
  if (!Number.isFinite(totalNumber) || totalNumber < 1) return false;

  if (visitorCountTotal) animateCounterValue(visitorCountTotal, totalNumber);
  if (visitorCountToday) animateCounterValue(visitorCountToday, today);

  if (visitorCountNote) {
    const visitNumber = Number(visits);
    visitorCountNote.textContent =
      Number.isFinite(visitNumber) && visitNumber > 1
        ? `You've visited ${formatVisitorCount(visitNumber)} times — counted once per browser.`
        : "One count per browser. Today shows unique visitors seen today.";
  }

  visitorCounter.hidden = false;
  return true;
}

function visitorCountDayKey() {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const values = {};
    parts.forEach((part) => {
      if (part.type !== "literal") values[part.type] = part.value;
    });
    if (values.year && values.month && values.day) {
      return `visitors-${values.year}-${values.month}-${values.day}`;
    }
  } catch (error) {
    // Fall back to the device date below.
  }
  const date = new Date();
  return `visitors-${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function claimCounterHit(key, storedValue) {
  try {
    const previous = localStorage.getItem(key) || "";
    if (previous === storedValue) return { hit: false, previous };
    localStorage.setItem(key, storedValue);
    return { hit: true, previous };
  } catch (error) {
    return { hit: false, previous: "" };
  }
}

function restoreCounterHit(key, previous) {
  try {
    if (previous) localStorage.setItem(key, previous);
    else localStorage.removeItem(key);
  } catch (error) {
    // Storage can be blocked; the next load simply tries again.
  }
}

async function fetchPublicCounter(action, key, signal) {
  const response = await fetch(
    `${VISITOR_COUNT_API}/${action}/${encodeURIComponent(VISITOR_COUNT_NAMESPACE)}/${encodeURIComponent(key)}`,
    {
      cache: "no-store",
      signal,
      headers: { Accept: "application/json" },
    }
  );

  if (action === "get" && response.status === 404) return 0;
  if (!response.ok) throw new Error(`The public counter returned ${response.status}.`);

  const data = await response.json();
  const value = Number(data && data.value);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error("The public counter returned an invalid value.");
  }
  return value;
}

/**
 * Built-in fallback for demo mode (no Apps Script endpoint). Abacus is a free,
 * CORS-enabled counter. The all-time key is incremented once per browser and the
 * daily key once per browser per day, so neither number double-counts a reload.
 */
async function fetchPublicVisitorCount(signal) {
  const totalClaim = claimCounterHit(VISITOR_COUNT_TOTAL_FLAG, "1");
  const dayKey = visitorCountDayKey();
  const dayClaim = claimCounterHit(VISITOR_COUNT_DAY_FLAG, dayKey);

  const [totalResult, todayResult] = await Promise.allSettled([
    fetchPublicCounter(totalClaim.hit ? "hit" : "get", VISITOR_COUNT_TOTAL_KEY, signal),
    fetchPublicCounter(dayClaim.hit ? "hit" : "get", dayKey, signal),
  ]);

  if (totalResult.status === "rejected" && totalClaim.hit) {
    restoreCounterHit(VISITOR_COUNT_TOTAL_FLAG, totalClaim.previous);
  }
  if (todayResult.status === "rejected" && dayClaim.hit) {
    restoreCounterHit(VISITOR_COUNT_DAY_FLAG, dayClaim.previous);
  }
  if (totalResult.status === "rejected") throw totalResult.reason;
  if (todayResult.status === "rejected") throw todayResult.reason;

  return { total: totalResult.value, today: todayResult.value, visits: 0 };
}

async function fetchServerVisitorCount(signal) {
  const response = await fetch(FORM_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain;charset=utf-8",
      Accept: "application/json",
    },
    body: JSON.stringify({
      type: "visitor-count",
      visitorId: readVisitorId(),
      page: window.location.href.split("#")[0],
    }),
    redirect: "follow",
    cache: "no-store",
    signal,
  });

  const text = await response.text();
  let result = null;
  try {
    result = text ? JSON.parse(text) : null;
  } catch (error) {
    result = null;
  }

  if (!response.ok) {
    throw new Error((result && result.error) || `The visitor counter returned ${response.status}.`);
  }
  if (!result || result.ok === false) {
    throw new Error((result && result.error) || "The visitor counter rejected the request.");
  }

  return { total: result.total, today: result.today, visits: result.visits };
}

/**
 * Prefers the Apps Script counter (Google Sheet, admin-controlled) when
 * configured. Otherwise uses the built-in public counter, so the page still
 * shows and updates a real dedicated count before the backend is deployed.
 */
async function syncVisitorCount(force = false) {
  if (!visitorCounter || visitorCountInFlight) return false;

  const now = Date.now();
  if (!force && visitorCountLastSync && now - visitorCountLastSync < VISITOR_COUNT_THROTTLE_MS) {
    return false;
  }
  if (navigator.onLine === false) return false;

  visitorCountInFlight = true;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), VISITOR_COUNT_TIMEOUT_MS);

  try {
    const result = FORM_ENDPOINT
      ? await fetchServerVisitorCount(controller.signal)
      : await fetchPublicVisitorCount(controller.signal);

    if (!renderVisitorCounter(result.total, result.today, result.visits)) {
      throw new Error("The visitor counter returned an invalid total.");
    }

    visitorCountLastSync = now;
    return true;
  } catch (error) {
    if (!visitorCountLastSync) visitorCounter.hidden = true;
    return false;
  } finally {
    window.clearTimeout(timer);
    visitorCountInFlight = false;
  }
}

if (visitorCounter) {
  syncVisitorCount(true);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) syncVisitorCount();
  });

  window.addEventListener("online", () => syncVisitorCount());

  window.setInterval(() => {
    if (!document.hidden) syncVisitorCount();
  }, VISITOR_COUNT_THROTTLE_MS);
}

/* ------------------------------------------------------------
   Cybersertex site assistant
   ------------------------------------------------------------ */

const CHAT_STORAGE_KEY = "cybersertex-chat-history-v1";
const CHAT_SESSION_KEY = "cybersertex-chat-session-v1";
const CHAT_LANG_STORAGE_KEY = "cybersertex-chat-lang-v1";
const CHAT_LANG_MANUAL_KEY = "cybersertex-chat-lang-manual-v1";
const CHAT_SOUND_STORAGE_KEY = "cybersertex-chat-sound-v1";
const CHAT_HISTORY_LIMIT = 30;
const CHAT_AI_TIMEOUT_MS = 14000;
const CHAT_AI_HISTORY_LIMIT = 10;
const chatWidget = $("#chatWidget");
const chatLauncher = $("#chatLauncher");
const chatPanel = $("#chatPanel");
const chatClose = $("#chatClose");
const chatClear = $("#chatClear");
const chatSound = $("#chatSound");
const chatMessagesEl = $("#chatMessages");
const chatQuickEl = $("#chatQuick");
const chatLanguageEl = $("#chatLanguage");
const chatForm = $("#chatForm");
const chatInput = $("#chatInput");
const chatSend = $("#chatSend");

const CHAT_GREETING = {
  id: "greeting",
  role: "bot",
  text:
    "Hi! I'm the Cybersertex site assistant. Ask in English, বাংলা or हिन्दी — I'll reply in your language.\n\nWhat do you need?",
  quick: ["Book a repair", "Build a PC", "Data recovery", "Hours", "Contact"],
};

const CHAT_FALLBACK = {
  id: "fallback",
  role: "bot",
  text:
    "I can help with repairs, custom builds, data recovery, cybersecurity, software, diagnostics, IT support, speed and health checks, or contact details.\n\nTry one of these, or describe the problem in your own words.",
  quick: ["Book a repair", "Build a PC", "Data recovery", "Hours", "Contact"],
};

const CHAT_LANG_LABELS = {
  en: "English",
  bn: "বাংলা",
  hi: "हिन्दी",
};

const CHAT_LANG_UI = {
  en: {
    placeholder: "Ask about repairs, builds, hours…",
    changed: "Okay, I'll reply in English. What would you like help with?",
    quick: ["Book a repair", "Build a PC", "Data recovery", "Hours", "Contact"],
  },
  bn: {
    placeholder: "মেরামত, বিল্ড, সময় নিয়ে জিজ্ঞাসা করুন…",
    changed:
      "ঠিক আছে, আমি এখন বাংলায় উত্তর দেব। মেরামত, পিসি বিল্ড, ডেটা রিকভারি, সিকিউরিটি বা যোগাযোগ—কী জানতে চান?",
    quick: ["মেরামতের বুকিং", "পিসি বানান", "ডেটা রিকভারি", "সময়", "যোগাযোগ"],
  },
  hi: {
    placeholder: "रिपेयर, बिल्ड, समय के बारे में पूछें…",
    changed:
      "ठीक है, अब मैं हिंदी में जवाब दूँगा। रिपेयर, पीसी बिल्ड, डेटा रिकवरी, सिक्योरिटी या संपर्क—क्या जानना चाहेंगे?",
    quick: ["रिपेयर बुक करें", "पीसी बनवाएं", "डेटा रिकवरी", "समय", "संपर्क"],
  },
};

const CHAT_LANG_HINTS = {
  bn: [
    "bangla", "bengali", "বাংলা", "বাংলায়", "kemon", "kemon acho", "kothay", "koto",
    "amar", "apnar", "lagbe", "korbo", "korben", "bolun", "dada", "didi",
    "namaskar", "dhanyabad", "bhalo", "valo",
  ],
  hi: [
    "hindi", "हिंदी", "हिन्दी", "kaise", "kitna", "kitne", "kya", "nahi", "chahiye",
    "mera", "aapka", "karo", "karen", "batao", "bhaiya", "dhanyavad", "theek",
    "kahan", "kab",
  ],
};

function chatAction(label, href, options = {}) {
  return { label, href, ...options };
}

const CHAT_WHATSAPP_TOPICS = {
  greeting: "General enquiry",
  hours: "Workshop hours and booking",
  contact: "Contact and appointment",
  warranty: "Warranty on a repair or part",
  repair: "Laptop or desktop repair",
  build: "Custom PC build or upgrade",
  recovery: "Data recovery",
  security: "Cybersecurity or account recovery",
  software: "Software development",
  diagnostics: "Diagnostics or OS installation",
  support: "IT or network support",
  accessories: "Computer accessories or parts",
  speed: "Internet speed meter",
  health: "PC health check",
  guides: "Advanced fix guides",
  guide: "Advanced fix guide follow-up",
  process: "Repair process",
  pricing: "Pricing and quote",
  turnaround: "Repair turnaround",
  about: "Website assistant",
  human: "Talking to the team",
  thanks: "Follow-up",
  bye: "Follow-up",
  fallback: "General enquiry",
};

const CHAT_WHATSAPP_IGNORE = /^(hi|hello|hey|namaste|thanks|thank you|thx|ok|okay|bye|goodbye|whatsapp|contact|email)$/i;
const CHAT_HANDOFF_LOG_KEY = "cybersertex-chat-handoffs-v1";
const CHAT_HANDOFF_SENT_KEY = "cybersertex-chat-handoffs-sent-v1";
const CHAT_HANDOFF_LIMIT = 20;

const chatHandoffSent = new Set();

function makeChatHandoffRef() {
  const now = new Date();
  const stamp = [
    String(now.getFullYear()).slice(-2),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("");
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(6);

  if (window.crypto && typeof window.crypto.getRandomValues === "function") {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }

  let suffix = "";
  bytes.forEach((byte) => {
    suffix += alphabet[byte % alphabet.length];
  });
  return `CH-${stamp}-${suffix}`;
}

function rememberChatHandoff(entry) {
  try {
    const raw = JSON.parse(sessionStorage.getItem(CHAT_HANDOFF_LOG_KEY) || "[]");
    const list = Array.isArray(raw) ? raw.slice(-(CHAT_HANDOFF_LIMIT - 1)) : [];
    list.push(entry);
    sessionStorage.setItem(CHAT_HANDOFF_LOG_KEY, JSON.stringify(list));
  } catch (error) {
    // Session storage can be blocked; the topic still goes into the WhatsApp text.
  }
}

/**
 * Sends the auto-selected topic to the optional Apps Script endpoint when the
 * visitor opens WhatsApp. Only the topic, reference, page and user agent are
 * sent; the visitor's typed chat message stays in the browser.
 */
function logChatHandoff(action) {
  const ref = action?.handoffRef;
  const topic = action?.topic;
  if (!ref || !topic || chatHandoffSent.has(ref)) return;
  chatHandoffSent.add(ref);

  try {
    const sent = JSON.parse(sessionStorage.getItem(CHAT_HANDOFF_SENT_KEY) || "[]");
    if (Array.isArray(sent) && sent.includes(ref)) return;
    const next = Array.isArray(sent) ? sent.slice(-39) : [];
    next.push(ref);
    sessionStorage.setItem(CHAT_HANDOFF_SENT_KEY, JSON.stringify(next));
  } catch (error) {
    // Fall back to the in-memory set.
  }

  if (!FORM_ENDPOINT) return;

  fetch(FORM_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain;charset=utf-8",
      Accept: "application/json",
    },
    body: JSON.stringify({
      type: "chat-handoff",
      ref,
      topic,
      submittedAt: new Date().toISOString(),
      source: window.location.href.split("#")[0],
      userAgent: navigator.userAgent,
    }),
    redirect: "follow",
    keepalive: true,
  }).catch(() => {
    // Handoff logging is best-effort; the WhatsApp message is still available.
  });
}

function buildChatWhatsAppUrl(intentId, userText = "", ref = makeChatHandoffRef()) {
  const topic = CHAT_WHATSAPP_TOPICS[intentId] || CHAT_WHATSAPP_TOPICS.fallback;
  const message = String(userText || "").replace(/\s+/g, " ").trim().slice(0, 400);
  const topicLine = `Topic: ${topic}`;
  const refLine = `Ref: ${ref}`;
  const lines = [
    "Hi Cybersertex, I'm contacting you from the website chat.",
    "",
    topicLine,
    refLine,
  ];

  if (message && !CHAT_WHATSAPP_IGNORE.test(message)) {
    lines.push("", `My message: ${message}`);
  }

  // Keep the topic and reference at the end too, so removing the top lines
  // does not remove every copy of the topic from the message.
  lines.push("", topicLine, refLine);

  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join("\n"))}`;
}

function prepareChatActions(actions, intentId, userText) {
  return (Array.isArray(actions) ? actions : []).map((action) => {
    if (!action || action.channel !== "whatsapp") return action;
    const topic = CHAT_WHATSAPP_TOPICS[intentId] || CHAT_WHATSAPP_TOPICS.fallback;
    const handoffRef = makeChatHandoffRef();
    rememberChatHandoff({ ref: handoffRef, topic, at: new Date().toISOString() });
    return {
      ...action,
      href: buildChatWhatsAppUrl(intentId, userText, handoffRef),
      topic,
      handoffRef,
      handoffIntent: intentId,
    };
  });
}

const CHAT_ACTIONS = {
  request: (service) => chatAction("Start a request", "#contact", { service }),
  whatsapp: chatAction("WhatsApp", `https://wa.me/${WHATSAPP_NUMBER}`, {
    external: true,
    channel: "whatsapp",
  }),
  email: chatAction("Email us", "mailto:cybersertex@outlook.com", { external: true }),
  repair: chatAction("Start a repair", "#contact", { service: "Laptop & Desktop Repair" }),
  build: chatAction("Plan a build", "#contact", { service: "Custom PC Build" }),
  recovery: chatAction("Start recovery", "#contact", { service: "Data Recovery" }),
  security: chatAction("Book a security audit", "#contact", { service: "Security Audit" }),
  software: chatAction("Discuss software", "#contact", { service: "Software Development" }),
  diagnostics: chatAction("Book a diagnostic", "#contact", { service: "Software & Hardware Diagnostics" }),
  support: chatAction("Get IT support", "#contact", { service: "IT Support" }),
  accessories: chatAction("Ask for parts", "#contact", { service: "Computer Accessories" }),
  health: chatAction("Open the health check", "#health"),
  speed: chatAction("Open the speed meter", "#speed"),
  securityScan: chatAction("Open Security Scan", "#security-check"),
  guides: chatAction("Browse fix guides", "#fix-guides"),
  process: chatAction("See the process", "#process"),
};

const CHAT_INTENTS = [
  {
    id: "greeting",
    keywords: ["hello", "hi", "hey", "namaste", "greetings", "good morning", "good afternoon", "good evening"],
    text:
      "Hello! I can point you to the right Cybersertex service or help you start a request. What are you dealing with — a repair, a new build, data loss, security, or something else?",
    quick: ["Book a repair", "Build a PC", "Data recovery", "Hours", "Contact"],
    actions: [CHAT_ACTIONS.whatsapp],
  },
  {
    id: "hours",
    keywords: ["hours", "hour", "open", "opening", "close", "closing", "timing", "time", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "holiday", "today"],
    text:
      "Workshop hours are Monday to Saturday:\n10:00 AM to 3:00 PM\n06:00 PM to 10:00 PM\n\nSunday is closed. The service desk is by appointment, and drop-off is available.",
    quick: ["Book a repair", "Send a request", "Talk to a person"],
    actions: [CHAT_ACTIONS.request("Something else"), CHAT_ACTIONS.whatsapp],
  },
  {
    id: "contact",
    keywords: ["contact", "phone", "whatsapp", "email", "call", "reach", "appointment", "book", "booking", "visit", "address", "location", "where", "desk", "drop", "send a request", "service request", "start a request"],
    text:
      "You can reach the team here:\n\nEmail: cybersertex@outlook.com\nWhatsApp: +91 70765 01101\nHours: Monday to Saturday, 10:00 AM–3:00 PM and 6:00 PM–10:00 PM.\n\nWorkshop: Baidikpara Road, Radhabazar, Nabadwip, Nadia, West Bengal 741302. Visits are by appointment, with drop-off available.",
    quick: ["Book a repair", "Hours", "Send a request"],
    actions: [CHAT_ACTIONS.whatsapp, CHAT_ACTIONS.email, CHAT_ACTIONS.request("Something else")],
  },
  {
    id: "warranty",
    keywords: ["warranty", "guarantee", "guaranteed", "after service", "after repair", "repair warranty", "parts warranty", "warranty on repair"],
    text:
      "Warranty terms depend on the repair or part involved, so they are confirmed for each job rather than promised in general. Ask the team when you receive the diagnosis and quote, and keep the invoice for any later claim.",
    quick: ["Book a diagnostic", "Get a quote", "WhatsApp"],
    actions: [CHAT_ACTIONS.diagnostics, CHAT_ACTIONS.request("Something else"), CHAT_ACTIONS.whatsapp],
  },
  {
    id: "repair",
    keywords: ["repair", "laptop", "desktop", "not powering", "no power", "charging", "charger", "battery", "hinge", "screen", "keyboard", "motherboard", "board", "chip", "chip level", "component level", "liquid", "water", "overheat", "fan", "dead", "boot", "broken", "fault", "phone", "book a repair", "repair request", "laptop repair"],
    text:
      "Cybersertex handles chip-level diagnostics and hardware repair for laptops and desktops — including no-power faults, charging issues, liquid damage, unstable performance and board-level failures.\n\nLaptops and desktops are the main repair focus; phone data recovery is also listed. Tell us the device and the exact symptom, and the team will confirm the next step. Cost and turnaround are confirmed after diagnosis, before any work starts. If a board is beyond economical repair, they will say so plainly.",
    quick: ["Book a repair", "Data recovery", "Diagnostics", "WhatsApp"],
    actions: [CHAT_ACTIONS.repair, CHAT_ACTIONS.whatsapp],
  },
  {
    id: "build",
    keywords: ["build", "gaming", "workstation", "creator", "everyday", "custom", "upgrade", "ram", "ssd", "gpu", "graphics", "processor", "cpu", "pc", "computer", "plan a build", "gaming pc", "custom pc", "new pc"],
    text:
      "Custom builds cover everyday systems, creator machines, gaming PCs and high-performance workstations. Parts are chosen around your software, budget, thermals and upgrade path, then the finished machine is stress-tested. Upgrades such as RAM, SSD, graphics and cooling are scoped to the existing machine.\n\nThe blueprints on the site are examples, not fixed packages. Final specification and quote follow a requirements consultation.",
    quick: ["Plan a build", "Gaming PC", "Workstation", "Talk to a person"],
    actions: [CHAT_ACTIONS.build, CHAT_ACTIONS.request("Gaming PC Build")],
  },
  {
    id: "recovery",
    keywords: ["data", "recover", "recovery", "deleted", "corrupt", "memory card", "sd card", "hard drive", "hdd", "files", "photos", "format", "lost", "start recovery", "data recovery", "recover data", "recover photos", "deleted photos", "phone recovery", "dead phone", "data loss"],
    text:
      "Often, yes. Recovery success depends on the failure type and the condition of the storage. If files are missing or a drive is failing, stop using the device and do not reinstall anything.\n\nCybersertex recovers from SSDs, HDDs, memory cards, laptops and mobile phones. Bring it in for assessment before making further changes. Cost and turnaround are confirmed after that assessment.",
    quick: ["Start recovery", "Data recovery", "WhatsApp"],
    actions: [CHAT_ACTIONS.recovery, CHAT_ACTIONS.whatsapp],
  },
  {
    id: "security",
    keywords: ["security", "hacked", "hack", "scam", "phishing", "virus", "malware", "password", "account", "privacy", "vpn", "firewall", "cyber", "audit", "breach", "book an audit", "security audit", "security scan", "account recovery"],
    text:
      "Cybersertex can help with account recovery, email and social media security, password cleanup, device checkups and phishing assessment.\n\nIf money has already been taken, contact your bank immediately. The team can help secure your accounts alongside that process. The site also has a Security Scan and Security Audit you can run before booking.",
    quick: ["Security Scan", "Book an audit", "Account recovery"],
    actions: [CHAT_ACTIONS.securityScan, CHAT_ACTIONS.security],
  },
  {
    id: "software",
    keywords: ["software", "app", "android", "website", "development", "developer", "code", "coding", "program", "automation", "web"],
    text:
      "Software development covers Windows and Android software built around a real problem — not a template. If you have a workflow that needs a custom tool, describe what it should do and the team can scope it.",
    quick: ["Discuss software", "Talk to a person"],
    actions: [CHAT_ACTIONS.software, CHAT_ACTIONS.whatsapp],
  },
  {
    id: "diagnostics",
    keywords: ["diagnostic", "diagnosis", "operating system", "os install", "windows", "windows install", "windows 10", "windows 11", "reinstall", "driver", "slow", "performance", "optimise", "optimize", "clean install", "book a diagnostic"],
    text:
      "Diagnostics covers software and hardware faults, clean operating system installation, driver setup, updates and system optimisation.\n\nThe team diagnoses the cause before reinstalling anything, so you do not lose data or time unnecessarily.",
    quick: ["Book a diagnostic", "PC health check", "OS install"],
    actions: [CHAT_ACTIONS.diagnostics, CHAT_ACTIONS.request("Operating System Install")],
  },
  {
    id: "support",
    keywords: ["it support", "support", "troubleshoot", "network", "wifi", "wi fi", "wireless", "router", "printer", "email setup", "remote", "no internet", "internet down", "internet is down", "internet not working", "internet slow", "internet is slow", "internet keeps dropping", "slow internet", "slow wifi", "wifi not working", "wifi is not working", "wifi is down", "wifi keeps dropping", "network is down", "network not working", "connection problem"],
    text:
      "IT support covers troubleshooting, fixes and upgrades without the runaround. Send the device, the symptom and anything you have already tried, and the team will suggest the next sensible step.",
    quick: ["Get IT support", "Book a diagnostic", "WhatsApp"],
    actions: [CHAT_ACTIONS.support, CHAT_ACTIONS.whatsapp],
  },
  {
    id: "accessories",
    keywords: ["accessories", "accessory", "parts", "component", "mouse", "monitor", "adapter", "cable", "ask for parts"],
    text:
      "Computer accessories and components can be matched to your machine and budget. Tell the team the model and what you need it for, so the recommendation fits instead of just being the cheapest option.",
    quick: ["Ask for parts", "Plan an upgrade"],
    actions: [CHAT_ACTIONS.accessories, CHAT_ACTIONS.request("Computer Upgrade")],
  },
  {
    id: "speed",
    keywords: ["speed", "internet", "download", "upload", "latency", "ping", "bandwidth", "network test", "speed meter", "internet speed", "open speed meter"],
    text:
      "The site has a live Internet Speed Meter that tests download, upload, latency and jitter with parallel streams. It also shows the measured network class — 4G-class, 5G-class or Gigabit-class.\n\nBrowser APIs cannot detect the actual cellular band or generation, so the result is based on measured throughput and connection hints.",
    quick: ["Open speed meter", "Why is my speed low?", "Talk to a person"],
    actions: [CHAT_ACTIONS.speed, CHAT_ACTIONS.request("PC Health Check")],
  },
  {
    id: "guides",
    keywords: ["fix guide", "fix guides", "repair guide", "how to fix", "troubleshooting", "troubleshoot", "guide", "guides", "step by step", "advanced fix"],
    text:
      "The site has advanced, problem-wise fix guides for no-power faults, charging, overheating, blue screens, boot loops, slow PCs, Wi-Fi drops, DNS problems, printers, hacked accounts, malware, data loss, failing drives and slow Android phones.\n\nOpen the Fix guides section, or describe the symptom and I will pull up the closest guide.",
    quick: ["No power", "Blue screen", "Slow PC", "Wi-Fi drops", "Data recovery"],
    actions: [CHAT_ACTIONS.guides, CHAT_ACTIONS.request("Something else")],
  },
  {
    id: "health",
    keywords: ["health check", "pc health", "hardware report", "battery health", "temperature", "system report", "health", "open health check", "pc health check"],
    text:
      "The PC Health Check runs a read-only browser scan for device, battery, storage, memory and performance signals. A Windows diagnostic script can produce a fuller hardware report.\n\nNothing is uploaded. You can download the report and send it to Cybersertex yourself if you want a reviewed diagnosis.",
    quick: ["Open health check", "Book a diagnostic", "WhatsApp"],
    actions: [CHAT_ACTIONS.health, CHAT_ACTIONS.diagnostics],
  },
  {
    id: "process",
    keywords: ["process", "steps", "how does it work", "how do you work", "workflow", "what happens", "procedure", "see the process"],
    text:
      "The process is the same for a repair, build or audit:\n\n1. Listen and diagnose the symptoms.\n2. Explain the options and cost before work starts.\n3. Fix, build or protect the system.\n4. Test and hand over with a walkthrough.\n\nNo jargon and no mystery invoices.",
    quick: ["Book a diagnostic", "See the process", "Start a request"],
    actions: [CHAT_ACTIONS.process, CHAT_ACTIONS.request("Something else")],
  },
  {
    id: "pricing",
    keywords: ["price", "pricing", "cost", "charge", "quote", "fee", "how much", "budget", "estimate", "payment", "get a quote"],
    text:
      "There are no fixed prices listed because the work depends on the diagnosis and parts. You get a clear diagnosis, recommended fix and cost before any work starts, and there is no obligation to proceed.\n\nFor a build, the final specification and quote follow a requirements consultation. Ask about accepted payment methods when you confirm the job.",
    quick: ["Get a quote", "Book a diagnostic", "WhatsApp"],
    actions: [CHAT_ACTIONS.request("Something else"), CHAT_ACTIONS.whatsapp],
  },
  {
    id: "turnaround",
    keywords: ["how long", "turnaround", "turnaround time", "repair time", "time taken", "duration", "days", "ready", "waiting", "when will", "how soon", "eta"],
    text:
      "There is no fixed turnaround listed, because it depends on the fault, parts and the current queue. After diagnosis, the team gives you an estimate and confirms the next step before work starts.\n\nFor an urgent job, message the team with the device and the exact symptom.",
    quick: ["Book a diagnostic", "WhatsApp", "Talk to a person"],
    actions: [CHAT_ACTIONS.diagnostics, CHAT_ACTIONS.whatsapp],
  },
  {
    id: "about",
    keywords: ["who are you", "what are you", "your name", "are you ai", "are you an ai", "ai", "robot", "chatbot", "assistant", "bot", "automated"],
    text:
      "I'm the automated Cybersertex site assistant. I answer from the information on this site — services, hours, contact options and next steps. I'm not a person and I can't inspect your device.\n\nFor a real diagnosis, send a service request or message the team on WhatsApp.",
    quick: ["Send a request", "WhatsApp", "Hours"],
    actions: [CHAT_ACTIONS.request("Something else"), CHAT_ACTIONS.whatsapp],
  },
  {
    id: "human",
    keywords: ["human", "person", "agent", "talk to someone", "real person", "call me", "staff", "talk to a person"],
    text:
      "I am an automated site guide, not a person. For a direct reply, message the team on WhatsApp or email. They can confirm availability, pricing and the next step.",
    quick: ["WhatsApp", "Email", "Send a request"],
    actions: [CHAT_ACTIONS.whatsapp, CHAT_ACTIONS.email, CHAT_ACTIONS.request("Something else")],
  },
  {
    id: "thanks",
    keywords: ["thanks", "thank you", "thx", "great", "nice", "perfect", "helpful"],
    text: "You're welcome. If you want a firm answer on a device or project, send the details through the service request form or WhatsApp.",
    quick: ["Send a request", "WhatsApp", "Hours"],
    actions: [CHAT_ACTIONS.request("Something else"), CHAT_ACTIONS.whatsapp],
  },
  {
    id: "bye",
    keywords: ["bye", "goodbye", "see you", "later"],
    text: "Take care. When you are ready, the request form and WhatsApp are both on the contact section.",
    quick: ["Send a request", "WhatsApp"],
    actions: [CHAT_ACTIONS.request("Something else"), CHAT_ACTIONS.whatsapp],
  },
];

/**
 * Local fallback replies in Bengali and Hindi. The AI route answers in the
 * visitor's language too; these keep the chat useful when AI is not configured
 * or the request fails.
 */
const CHAT_TRANSLATIONS = {
  fallback: {
    bn: {
      text:
        "আমি মেরামত, কাস্টম বিল্ড, ডেটা রিকভারি, সাইবারসিকিউরিটি, সফটওয়্যার, ডায়াগনস্টিকস, আইটি সাপোর্ট, স্পিড ও হেলথ চেক—এসব বিষয়ে সাহায্য করতে পারি।\n\nনিচের একটি বেছে নিন, অথবা নিজের ভাষায় সমস্যাটি লিখুন।",
      quick: ["মেরামতের বুকিং", "পিসি বানান", "ডেটা রিকভারি", "সময়", "যোগাযোগ"],
    },
    hi: {
      text:
        "मैं रिपेयर, कस्टम बिल्ड, डेटा रिकवरी, साइबर सिक्योरिटी, सॉफ्टवेयर, डायग्नोस्टिक्स, आईटी सपोर्ट, स्पीड और हेल्थ चेक में मदद कर सकता हूँ।\n\nनीचे से चुनें, या अपनी भाषा में समस्या लिखें।",
      quick: ["रिपेयर बुक करें", "पीसी बनवाएं", "डेटा रिकवरी", "समय", "संपर्क"],
    },
  },
  greeting: {
    bn: {
      text:
        "নমস্কার! আমি সাইবারসার্টেক্স সাইট অ্যাসিস্ট্যান্ট। মেরামত, নতুন পিসি বিল্ড, ডেটা রিকভারি, সিকিউরিটি, সফটওয়্যার, সময় বা যোগাযোগ—যেকোনো বিষয়ে সাহায্য করতে পারি।\n\nআপনার কী দরকার?",
      quick: ["মেরামতের বুকিং", "পিসি বানান", "ডেটা রিকভারি", "সময়", "যোগাযোগ"],
    },
    hi: {
      text:
        "नमस्ते! मैं साइबरसर्टेक्स साइट असिस्टेंट हूँ। रिपेयर, नया पीसी बिल्ड, डेटा रिकवरी, सिक्योरिटी, सॉफ्टवेयर, समय या संपर्क में मदद कर सकता हूँ।\n\nआपको क्या चाहिए?",
      quick: ["रिपेयर बुक करें", "पीसी बनवाएं", "डेटा रिकवरी", "समय", "संपर्क"],
    },
  },
  hours: {
    bn: {
      text:
        "ওয়ার্কশপের সময় সোমবার থেকে শনিবার:\nসকাল ১০:০০–দুপুর ৩:০০\nসন্ধ্যা ৬:০০–রাত ১০:০০\n\nরবিবার বন্ধ। সার্ভিস ডেস্কে আগে থেকে সময় নিতে হবে; ড্রপ-অফ করা যাবে।",
      quick: ["মেরামতের বুকিং", "অনুরোধ পাঠান", "কর্মীর সাথে কথা"],
    },
    hi: {
      text:
        "वर्कशॉप का समय सोमवार से शनिवार:\nसुबह 10:00–दोपहर 3:00\nशाम 6:00–रात 10:00\n\nरविवार बंद। सर्विस डेस्क अपॉइंटमेंट से है, ड्रॉप-ऑफ उपलब्ध है।",
      quick: ["रिपेयर बुक करें", "अनुरोध भेजें", "किसी व्यक्ति से बात"],
    },
  },
  contact: {
    bn: {
      text:
        "দলটির সঙ্গে যোগাযোগ:\n\nইমেল: cybersertex@outlook.com\nWhatsApp: +91 70765 01101\nসময়: সোমবার–শনিবার, সকাল ১০:০০–দুপুর ৩:০০ এবং সন্ধ্যা ৬:০০–রাত ১০:০০।\n\nওয়ার্কশপ: বাইদিকপাড়া রোড, রাধাবাজার, নবদ্বীপ, নদিয়া, পশ্চিমবঙ্গ ৭৪১৩০২। ভিজিট আগে থেকে সময় নিয়ে; ড্রপ-অফ আছে।",
      quick: ["মেরামতের বুকিং", "সময়", "অনুরোধ পাঠান"],
    },
    hi: {
      text:
        "टीम से संपर्क:\n\nईमेल: cybersertex@outlook.com\nWhatsApp: +91 70765 01101\nसमय: सोमवार–शनिवार, सुबह 10:00–दोपहर 3:00 और शाम 6:00–रात 10:00।\n\nवर्कशॉप: बैदिकपाड़ा रोड, राधाबाजार, नबद्वीप, नदिया, पश्चिम बंगाल 741302। विज़िट अपॉइंटमेंट से; ड्रॉप-ऑफ उपलब्ध है।",
      quick: ["रिपेयर बुक करें", "समय", "अनुरोध भेजें"],
    },
  },
  warranty: {
    bn: {
      text:
        "ওয়ারেন্টি নির্ভর করে কোন মেরামত বা পার্টসের উপর, তাই প্রতিটি কাজের জন্য আলাদাভাবে জানানো হয়। ডায়াগনোসিস ও কোটেশনের সময় দলকে জিজ্ঞাসা করুন এবং ভবিষ্যতের দাবির জন্য ইনভয়েস রাখুন।",
      quick: ["ডায়াগনস্টিক বুক", "কোটেশন নিন", "WhatsApp"],
    },
    hi: {
      text:
        "वारंटी इस पर निर्भर करती है कि कौन-सी मरम्मत या पार्ट है, इसलिए हर काम के लिए अलग से बताया जाता है। डायग्नोसिस और कोटेशन के समय टीम से पूछें और आगे के दावे के लिए इनवॉइस रखें।",
      quick: ["डायग्नोस्टिक बुक करें", "कोटेशन लें", "WhatsApp"],
    },
  },
  repair: {
    bn: {
      text:
        "সাইবারসার্টেক্স ল্যাপটপ ও ডেস্কটপের চিপ-লেভেল ডায়াগনোসিস এবং হার্ডওয়্যার মেরামত করে—পাওয়ার না আসা, চার্জিং সমস্যা, তরল ক্ষতি, অস্থির পারফরম্যান্স ও বোর্ড-লেভেল সমস্যা সহ।\n\nডিভাইস ও নির্দিষ্ট সমস্যাটি জানান; দল পরবর্তী ধাপ জানাবে। খরচ ও সময় ডায়াগনোসিসের পরে, কাজ শুরু করার আগে নিশ্চিত করা হয়।",
      quick: ["মেরামতের বুকিং", "ডেটা রিকভারি", "ডায়াগনস্টিকস", "WhatsApp"],
    },
    hi: {
      text:
        "साइबरसर्टेक्स लैपटॉप और डेस्कटॉप की चिप-लेवल डायग्नोसिस और हार्डवेयर रिपेयर करता है—पावर न आना, चार्जिंग समस्या, लिक्विड डैमेज, अस्थिर परफॉर्मेंस और बोर्ड-लेवल खराबी सहित।\n\nडिवाइस और सटीक लक्षण बताएं; टीम अगला कदम बताएगी। लागत और समय डायग्नोसिस के बाद, काम शुरू होने से पहले तय होता है।",
      quick: ["रिपेयर बुक करें", "डेटा रिकवरी", "डायग्नोस्टिक्स", "WhatsApp"],
    },
  },
  build: {
    bn: {
      text:
        "কাস্টম বিল্ডে দৈনন্দিন পিসি, ক্রিয়েটর মেশিন, গেমিং পিসি ও হাই-পারফরম্যান্স ওয়ার্কস্টেশন থাকে। আপনার সফটওয়্যার, বাজেট, তাপমাত্রা ও আপগ্রেড পরিকল্পনা অনুযায়ী পার্টস বাছা হয়, তারপর স্ট্রেস-টেস্ট করা হয়।\n\nসাইটের ব্লুপ্রিন্ট উদাহরণ, নির্দিষ্ট প্যাকেজ নয়। চূড়ান্ত স্পেসিফিকেশন ও কোটেশন আলোচনার পরে।",
      quick: ["বিল্ড পরিকল্পনা", "গেমিং পিসি", "ওয়ার্কস্টেশন", "কর্মীর সাথে কথা"],
    },
    hi: {
      text:
        "कस्टम बिल्ड में रोज़मर्रा के सिस्टम, क्रिएटर मशीन, गेमिंग पीसी और हाई-परफॉर्मेंस वर्कस्टेशन शामिल हैं। आपके सॉफ्टवेयर, बजट, तापमान और अपग्रेड प्लान के हिसाब से पार्ट्स चुने जाते हैं, फिर स्ट्रेस-टेस्ट किया जाता है।\n\nसाइट के ब्लूप्रिंट उदाहरण हैं, तय पैकेज नहीं। अंतिम स्पेसिफिकेशन और कोटेशन बातचीत के बाद।",
      quick: ["बिल्ड प्लान करें", "गेमिंग पीसी", "वर्कस्टेशन", "किसी व्यक्ति से बात"],
    },
  },
  recovery: {
    bn: {
      text:
        "অনেক ক্ষেত্রেই সম্ভব। সফলতা নির্ভর করে সমস্যার ধরন ও স্টোরেজের অবস্থার উপর। ফাইল হারিয়ে গেলে বা ড্রাইভ খারাপ হলে ডিভাইস ব্যবহার বন্ধ করুন এবং কিছু ইনস্টল করবেন না।\n\nSSD, HDD, মেমরি কার্ড, ল্যাপটপ ও মোবাইল ফোন থেকে রিকভারি করা হয়। আর কিছু করার আগে পরীক্ষার জন্য নিয়ে আসুন।",
      quick: ["রিকভারি শুরু", "ডেটা রিকভারি", "WhatsApp"],
    },
    hi: {
      text:
        "अक्सर हाँ। सफलता खराबी के प्रकार और स्टोरेज की स्थिति पर निर्भर करती है। फाइलें गायब हों या ड्राइव खराब हो तो डिवाइस का उपयोग बंद करें और कुछ इंस्टॉल न करें।\n\nSSD, HDD, मेमोरी कार्ड, लैपटॉप और मोबाइल फोन से रिकवरी की जाती है। आगे कुछ बदलने से पहले जाँच के लिए लाएँ।",
      quick: ["रिकवरी शुरू करें", "डेटा रिकवरी", "WhatsApp"],
    },
  },
  security: {
    bn: {
      text:
        "সাইবারসার্টেক্স অ্যাকাউন্ট রিকভারি, ইমেল ও সোশ্যাল মিডিয়া সিকিউরিটি, পাসওয়ার্ড পরিষ্কার, ডিভাইস চেকআপ ও ফিশিং মূল্যায়নে সাহায্য করে।\n\nটাকা চলে গেলে সঙ্গে সঙ্গে ব্যাংকে জানান। সাইটে Security Scan ও Security Audit আছে, বুকিংয়ের আগে চালাতে পারেন।",
      quick: ["সিকিউরিটি স্ক্যান", "অডিট বুক", "অ্যাকাউন্ট রিকভারি"],
    },
    hi: {
      text:
        "साइबरसर्टेक्स अकाउंट रिकवरी, ईमेल और सोशल मीडिया सिक्योरिटी, पासवर्ड सफाई, डिवाइस चेकअप और फिशिंग आकलन में मदद करता है।\n\nपैसे चले गए हों तो तुरंत बैंक से संपर्क करें। साइट पर Security Scan और Security Audit हैं, बुकिंग से पहले चला सकते हैं।",
      quick: ["सिक्योरिटी स्कैन", "ऑडिट बुक करें", "अकाउंट रिकवरी"],
    },
  },
  software: {
    bn: {
      text:
        "সফটওয়্যার ডেভেলপমেন্টে বাস্তব সমস্যার জন্য Windows ও Android সফটওয়্যার তৈরি হয়—টেমপ্লেট নয়। আপনার ওয়ার্কফ্লোর জন্য কাস্টম টুল দরকার হলে কী করা উচিত তা লিখুন, দল স্কোপ ঠিক করবে।",
      quick: ["সফটওয়্যার নিয়ে আলোচনা", "কর্মীর সাথে কথা"],
    },
    hi: {
      text:
        "सॉफ्टवेयर डेवलपमेंट में असली समस्या के लिए Windows और Android सॉफ्टवेयर बनाया जाता है—टेम्पलेट नहीं। आपके वर्कफ़्लो के लिए कस्टम टूल चाहिए तो बताएं कि उसे क्या करना चाहिए; टीम दायरा तय करेगी।",
      quick: ["सॉफ्टवेयर पर चर्चा", "किसी व्यक्ति से बात"],
    },
  },
  diagnostics: {
    bn: {
      text:
        "ডায়াগনস্টিকসে সফটওয়্যার ও হার্ডওয়্যার সমস্যা, পরিষ্কার অপারেটিং সিস্টেম ইনস্টল, ড্রাইভার সেটআপ, আপডেট ও সিস্টেম অপ্টিমাইজেশন থাকে।\n\nকিছু রিইনস্টল করার আগে দল কারণ খুঁজে বের করে, যাতে ডেটা বা সময় নষ্ট না হয়।",
      quick: ["ডায়াগনস্টিক বুক", "পিসি হেলথ চেক", "ওএস ইনস্টল"],
    },
    hi: {
      text:
        "डायग्नोस्टिक्स में सॉफ्टवेयर और हार्डवेयर खराबी, साफ ओएस इंस्टॉल, ड्राइवर सेटअप, अपडेट और सिस्टम ऑप्टिमाइज़ेशन शामिल है।\n\nकुछ रीइंस्टॉल करने से पहले टीम कारण ढूँढती है, ताकि डेटा या समय बर्बाद न हो।",
      quick: ["डायग्नोस्टिक बुक करें", "पीसी हेल्थ चेक", "ओएस इंस्टॉल"],
    },
  },
  support: {
    bn: {
      text:
        "আইটি সাপোর্টে ঝামেলা ছাড়াই ট্রাবলশুটিং, সমাধান ও আপগ্রেড হয়। ডিভাইস, সমস্যা এবং এখন পর্যন্ত যা চেষ্টা করেছেন তা পাঠান; দল পরবর্তী সঠিক পদক্ষেপ বলবে।",
      quick: ["আইটি সাপোর্ট", "ডায়াগনস্টিক বুক", "WhatsApp"],
    },
    hi: {
      text:
        "आईटी सपोर्ट में बिना परेशानी ट्रबलशूटिंग, समाधान और अपग्रेड मिलता है। डिवाइस, लक्षण और अब तक क्या आज़माया है, भेजें; टीम अगला सही कदम बताएगी।",
      quick: ["आईटी सपोर्ट", "डायग्नोस्टिक बुक करें", "WhatsApp"],
    },
  },
  accessories: {
    bn: {
      text:
        "কম্পিউটার অ্যাক্সেসরিজ ও যন্ত্রাংশ আপনার মেশিন ও বাজেট অনুযায়ী বাছা যায়। মডেল ও কী কাজে দরকার তা জানান, যাতে সবচেয়ে সস্তা নয়—উপযুক্ত সমাধান মেলে।",
      quick: ["পার্টস চাই", "আপগ্রেড পরিকল্পনা"],
    },
    hi: {
      text:
        "कंप्यूटर एक्सेसरीज़ और पार्ट्स आपकी मशीन और बजट के हिसाब से चुने जा सकते हैं। मॉडल और उपयोग बताएं, ताकि सबसे सस्ता नहीं—सही विकल्प मिले।",
      quick: ["पार्ट्स चाहिए", "अपग्रेड प्लान करें"],
    },
  },
  speed: {
    bn: {
      text:
        "সাইটে লাইভ ইন্টারনেট স্পিড মিটার আছে—ডাউনলোড, আপলোড, লেটেন্সি ও জিটার মাপে। মাপা গতির ভিত্তিতে নেটওয়ার্ক ক্লাসও দেখায়।\n\nব্রাউজার সেলুলার ব্যান্ড বা জেনারেশন শনাক্ত করতে পারে না, তাই ফলাফল মাপা থ্রুপুট ও কানেকশন সংকেতের উপর ভিত্তি করে।",
      quick: ["স্পিড মিটার খুলুন", "গতি কম কেন?", "কর্মীর সাথে কথা"],
    },
    hi: {
      text:
        "साइट पर लाइव इंटरनेट स्पीड मीटर है—डाउनलोड, अपलोड, लेटेंसी और जिटर मापता है। मापी गई गति के आधार पर नेटवर्क क्लास भी दिखाता है।\n\nब्राउज़र सेलुलर बैंड या जनरेशन नहीं पहचान सकता, इसलिए परिणाम मापे गए थ्रूपुट और कनेक्शन संकेतों पर आधारित है।",
      quick: ["स्पीड मीटर खोलें", "स्पीड कम क्यों है?", "किसी व्यक्ति से बात"],
    },
  },
  guides: {
    bn: {
      text:
        "সাইটে সমস্যা-ভিত্তিক অ্যাডভান্সড ফিক্স গাইড আছে—পাওয়ার, চার্জিং, গরম হওয়া, ব্লু স্ক্রিন, বুট লুপ, স্লো পিসি, ওয়াই-ফাই, DNS, প্রিন্টার, হ্যাক হওয়া অ্যাকাউন্ট, ম্যালওয়্যার, ডেটা লস, খারাপ ড্রাইভ ও ধীর অ্যান্ড্রয়েড ফোন।\n\nফিক্স গাইড বিভাগটি খুলুন, অথবা সমস্যাটি লিখুন—আমি সবচেয়ে কাছের গাইড দেখাব।",
      quick: ["পাওয়ার নেই", "ব্লু স্ক্রিন", "ধীর পিসি", "ওয়াই-ফাই ড্রপ", "ডেটা রিকভারি"],
    },
    hi: {
      text:
        "साइट पर समस्या-आधारित एडवांस फिक्स गाइड हैं—पावर, चार्जिंग, गर्मी, ब्लू स्क्रीन, बूट लूप, स्लो पीसी, Wi-Fi, DNS, प्रिंटर, हैक अकाउंट, मैलवेयर, डेटा लॉस, खराब ड्राइव और धीमा Android फोन।\n\nफिक्स गाइड सेक्शन खोलें, या समस्या लिखें—मैं सबसे करीबी गाइड दिखाऊँगा।",
      quick: ["पावर नहीं", "ब्लू स्क्रीन", "धीमा पीसी", "Wi-Fi ड्रॉप", "डेटा रिकवरी"],
    },
  },
  health: {
    bn: {
      text:
        "PC Health Check ডিভাইস, ব্যাটারি, স্টোরেজ, মেমরি ও পারফরম্যান্স সংকেতের জন্য রিড-অনলি ব্রাউজার স্ক্যান চালায়। Windows ডায়াগনস্টিক স্ক্রিপ্ট আরও বিস্তারিত হার্ডওয়্যার রিপোর্ট দেয়।\n\nকিছু আপলোড হয় না। রিপোর্ট ডাউনলোড করে সাইবারসার্টেক্সকে পাঠাতে পারেন।",
      quick: ["হেলথ চেক খুলুন", "ডায়াগনস্টিক বুক", "WhatsApp"],
    },
    hi: {
      text:
        "PC Health Check डिवाइस, बैटरी, स्टोरेज, मेमोरी और परफॉर्मेंस संकेतों के लिए रीड-ओनली ब्राउज़र स्कैन चलाता है। Windows डायग्नोस्टिक स्क्रिप्ट अधिक विस्तृत हार्डवेयर रिपोर्ट देती है।\n\nकुछ अपलोड नहीं होता। रिपोर्ट डाउनलोड करके साइबरसर्टेक्स को भेज सकते हैं।",
      quick: ["हेल्थ चेक खोलें", "डायग्नोस्टिक बुक करें", "WhatsApp"],
    },
  },
  process: {
    bn: {
      text:
        "মেরামত, বিল্ড বা অডিট—প্রক্রিয়া একই:\n\n১. সমস্যা শোনা ও ডায়াগনোসিস।\n২. কাজ শুরুর আগে বিকল্প ও খরচ জানানো।\n৩. ঠিক করা, বানানো বা সুরক্ষিত করা।\n৪. পরীক্ষা করে বুঝিয়ে দেওয়া।\n\nকোনো জার্গন নেই, কোনো লুকানো বিল নেই।",
      quick: ["ডায়াগনস্টিক বুক", "প্রক্রিয়া দেখুন", "অনুরোধ শুরু"],
    },
    hi: {
      text:
        "रिपेयर, बिल्ड या ऑडिट—प्रक्रिया एक ही है:\n\n1. लक्षण सुनना और डायग्नोसिस।\n2. काम शुरू होने से पहले विकल्प और लागत बताना।\n3. ठीक करना, बनाना या सुरक्षित करना।\n4. टेस्ट करके समझाकर देना।\n\nकोई शब्दजाल नहीं, कोई छिपा बिल नहीं।",
      quick: ["डायग्नोस्टिक बुक करें", "प्रक्रिया देखें", "अनुरोध शुरू करें"],
    },
  },
  pricing: {
    bn: {
      text:
        "নির্দিষ্ট দাম দেওয়া নেই, কারণ কাজ ডায়াগনোসিস ও যন্ত্রাংশের উপর নির্ভর করে। কাজ শুরুর আগে স্পষ্ট ডায়াগনোসিস, প্রস্তাবিত সমাধান ও খরচ জানানো হয়; এগোনো বাধ্যতামূলক নয়।\n\nবিল্ডের চূড়ান্ত স্পেসিফিকেশন ও কোটেশন আলোচনার পরে। পেমেন্ট পদ্ধতি কাজ নিশ্চিত করার সময় জিজ্ঞাসা করুন।",
      quick: ["কোটেশন নিন", "ডায়াগনস্টিক বুক", "WhatsApp"],
    },
    hi: {
      text:
        "तय कीमत नहीं दी गई है क्योंकि काम डायग्नोसिस और पार्ट्स पर निर्भर करता है। काम शुरू होने से पहले साफ डायग्नोसिस, सुझाया गया समाधान और लागत बताई जाती है; आगे बढ़ना ज़रूरी नहीं।\n\nबिल्ड के लिए अंतिम स्पेसिफिकेशन और कोटेशन बातचीत के बाद। भुगतान विकल्प काम पक्का करते समय पूछें।",
      quick: ["कोटेशन लें", "डायग्नोस्टिक बुक करें", "WhatsApp"],
    },
  },
  turnaround: {
    bn: {
      text:
        "নির্দিষ্ট সময় দেওয়া নেই, কারণ তা সমস্যা, যন্ত্রাংশ ও বর্তমান কাজের চাপের উপর নির্ভর করে। ডায়াগনোসিসের পরে দল আনুমানিক সময় জানায় এবং কাজ শুরুর আগে পরবর্তী ধাপ নিশ্চিত করে।\n\nজরুরি হলে ডিভাইস ও নির্দিষ্ট সমস্যা লিখে দলকে জানান।",
      quick: ["ডায়াগনস্টিক বুক", "WhatsApp", "কর্মীর সাথে কথা"],
    },
    hi: {
      text:
        "तय समय नहीं दिया गया है क्योंकि यह खराबी, पार्ट्स और मौजूदा काम के दबाव पर निर्भर करता है। डायग्नोसिस के बाद टीम अनुमान बताती है और काम शुरू होने से पहले अगला कदम तय करती है।\n\nजल्दी हो तो डिवाइस और सटीक लक्षण लिखकर टीम को बताएं।",
      quick: ["डायग्नोस्टिक बुक करें", "WhatsApp", "किसी व्यक्ति से बात"],
    },
  },
  about: {
    bn: {
      text:
        "আমি সাইবারসার্টেক্স সাইটের স্বয়ংক্রিয় অ্যাসিস্ট্যান্ট। সাইটে থাকা তথ্য—সেবা, সময়, যোগাযোগ ও পরবর্তী ধাপ—থেকে উত্তর দিই। আমি মানুষ নই এবং আপনার ডিভাইস দেখতে পারি না।\n\nপ্রকৃত ডায়াগনোসিসের জন্য অনুরোধ পাঠান বা WhatsApp-এ দলকে জানান।",
      quick: ["অনুরোধ পাঠান", "WhatsApp", "সময়"],
    },
    hi: {
      text:
        "मैं साइबरसर्टेक्स साइट का स्वचालित असिस्टेंट हूँ। साइट की जानकारी—सेवाएँ, समय, संपर्क और अगले कदम—से जवाब देता हूँ। मैं इंसान नहीं हूँ और आपका डिवाइस नहीं देख सकता।\n\nअसली डायग्नोसिस के लिए अनुरोध भेजें या WhatsApp पर टीम से बात करें।",
      quick: ["अनुरोध भेजें", "WhatsApp", "समय"],
    },
  },
  human: {
    bn: {
      text:
        "আমি স্বয়ংক্রিয় সাইট গাইড, মানুষ নই। সরাসরি উত্তর পেতে WhatsApp বা ইমেলে দলকে message করুন। তারা উপলব্ধতা, মূল্য ও পরবর্তী ধাপ নিশ্চিত করবে।",
      quick: ["WhatsApp", "ইমেল", "অনুরোধ পাঠান"],
    },
    hi: {
      text:
        "मैं स्वचालित साइट गाइड हूँ, इंसान नहीं। सीधा जवाब पाने के लिए WhatsApp या ईमेल पर टीम को संदेश भेजें। वे उपलब्धता, कीमत और अगला कदम बताएँगे।",
      quick: ["WhatsApp", "ईमेल", "अनुरोध भेजें"],
    },
  },
  thanks: {
    bn: {
      text:
        "আপনাকে স্বাগতম। ডিভাইস বা প্রজেক্টের নির্দিষ্ট উত্তর পেতে সার্ভিস অনুরোধ ফর্ম বা WhatsApp-এ বিস্তারিত পাঠান।",
      quick: ["অনুরোধ পাঠান", "WhatsApp", "সময়"],
    },
    hi: {
      text:
        "आपका स्वागत है। डिवाइस या प्रोजेक्ट पर पक्का जवाब चाहिए तो सर्विस अनुरोध फ़ॉर्म या WhatsApp पर जानकारी भेजें।",
      quick: ["अनुरोध भेजें", "WhatsApp", "समय"],
    },
  },
  bye: {
    bn: {
      text:
        "ভালো থাকুন। প্রস্তুত হলে যোগাযোগ বিভাগে অনুরোধ ফর্ম ও WhatsApp দুটোই আছে।",
      quick: ["অনুরোধ পাঠান", "WhatsApp"],
    },
    hi: {
      text:
        "अपना ख्याल रखें। तैयार हों तो संपर्क सेक्शन में अनुरोध फ़ॉर्म और WhatsApp दोनों हैं।",
      quick: ["अनुरोध भेजें", "WhatsApp"],
    },
  },
};

const FIX_GUIDE_CATEGORIES = [
  { id: "all", label: "All guides" },
  { id: "hardware", label: "Hardware & power" },
  { id: "windows", label: "Windows & boot" },
  { id: "network", label: "Network & internet" },
  { id: "security", label: "Security & accounts" },
  { id: "data", label: "Data & storage" },
  { id: "performance", label: "Speed & cooling" },
  { id: "mobile", label: "Phones" },
];

/**
 * Problem-wise advanced fix guides. The English steps are the on-page guide;
 * `locale.bn` and `locale.hi` carry the translated title, summary, checks and
 * steps that the chat uses when the visitor writes in Bengali or Hindi.
 */
const FIX_GUIDES = [
  {
    id: "no-power",
    category: "hardware",
    title: "Laptop or desktop won't power on",
    summary:
      "No lights, no fan, no POST. Isolate power delivery before opening anything.",
    keywords: [
      "no power", "won't turn on", "wont turn on", "not turning on", "dead laptop",
      "dead pc", "dead computer", "no display", "no boot", "power button",
      "power issue", "not switching on",
    ],
    checks: [
      "Try a known-good charger and wall socket.",
      "Hold power for 20 seconds, then test with the battery removed if it is removable.",
      "Listen for fan spin or look for board LEDs.",
    ],
    steps: [
      "Disconnect every peripheral and external display; test with the minimum set (power only).",
      "On a desktop, reseat the 24-pin and 8-pin CPU power, then test the PSU with the bridge method only if you are trained.",
      "On a laptop, measure adapter voltage under load; inspect the DC jack and battery connector for corrosion or a broken solder joint.",
      "If standby voltage is present but the board never starts, stop shorting the power pins and book a board-level diagnostic.",
    ],
    locale: {
      bn: {
        title: "ল্যাপটপ বা ডেস্কটপ চালু হচ্ছে না",
        summary:
          "লাইট নেই, ফ্যান ঘুরছে না, POST নেই। কিছু খোলার আগে পাওয়ার সাপ্লাই আলাদা করে পরীক্ষা করুন।",
        checks: [
          "পরিচিত ভালো চার্জার ও দেয়ালের সকেট দিয়ে চেষ্টা করুন।",
          "২০ সেকেন্ড পাওয়ার চেপে ধরুন; ব্যাটারি খোলা যায় এমন হলে ব্যাটারি ছাড়া চালু দেখুন।",
          "ফ্যান বা মাদারবোর্ড LED-এর কোনো সংকেত আছে কি না দেখুন।",
        ],
        steps: [
          "সব পেরিফেরাল ও বাইরের ডিসপ্লে খুলে শুধু পাওয়ার দিয়ে ন্যূনতম কনফিগারেশনে পরীক্ষা করুন।",
          "ডেস্কটপে 24-pin ও 8-pin CPU পাওয়ার আবার বসান; প্রশিক্ষণ থাকলে তবেই PSU ব্রিজ-টেস্ট করুন।",
          "ল্যাপটপে লোডে অ্যাডাপ্টার ভোল্টেজ মাপুন; DC জ্যাক ও ব্যাটারি কানেক্টরে ক্ষয় বা ভাঙা সোল্ডার দেখুন।",
          "স্ট্যান্ডবাই ভোল্টেজ থাকলেও বোর্ড চালু না হলে বারবার পাওয়ার পিন শর্ট না করে বোর্ড-লেভেল ডায়াগনস্টিক বুক করুন।",
        ],
      },
      hi: {
        title: "लैपटॉप या डेस्कटॉप चालू नहीं हो रहा",
        summary:
          "कोई लाइट नहीं, फैन नहीं, POST नहीं। कुछ खोलने से पहले पावर डिलीवरी अलग करके जाँचें।",
        checks: [
          "ज्ञात अच्छा चार्जर और दीवार सॉकेट आज़माएँ।",
          "20 सेकंड पावर दबाएँ; बैटरी निकलती हो तो बैटरी के बिना चालू देखें।",
          "फैन या बोर्ड LED का कोई संकेत देखें।",
        ],
        steps: [
          "सभी पेरिफेरल और बाहरी डिस्प्ले हटाकर सिर्फ पावर के साथ न्यूनतम कॉन्फ़िगरेशन में जाँचें।",
          "डेस्कटॉप में 24-pin और 8-pin CPU पावर फिर से लगाएँ; प्रशिक्षित हों तभी PSU ब्रिज-टेस्ट करें।",
          "लैपटॉप में लोड पर अडैप्टर वोल्टेज मापें; DC जैक और बैटरी कनेक्टर में जंग या टूटा सोल्डर देखें।",
          "स्टैंडबाय वोल्टेज होने पर भी बोर्ड शुरू न हो तो पावर पिन बार-बार शॉर्ट न करें; बोर्ड-लेवल डायग्नोस्टिक बुक करें।",
        ],
      },
    },
  },
  {
    id: "charging",
    category: "hardware",
    title: "Not charging or charging intermittently",
    summary:
      "Running only on AC or charging on and off usually means a jack, cable, battery or charging-IC fault.",
    keywords: [
      "not charging", "won't charge", "wont charge", "charging problem", "charger",
      "dc jack", "battery not charging", "charging port", "plugged in not charging",
      "charge", "charging",
    ],
    checks: [
      "Wiggle the plug and watch the charging LED.",
      "Try another adapter with the same voltage and equal or higher amperage.",
      "Check the battery report in Windows.",
    ],
    steps: [
      "Record adapter voltage and wattage, and whether the LED drops when the cable moves.",
      "Clean the barrel or Type-C port with isopropyl alcohol and a non-metallic brush; inspect for bent pins or burn marks.",
      "Run powercfg /batteryreport and compare design capacity with full-charge capacity.",
      "If a Type-C port charges on only one side, suspect the PD controller or a damaged port; book chip-level service.",
    ],
    locale: {
      bn: {
        title: "চার্জ হচ্ছে না বা মাঝে মাঝে চার্জ হয়",
        summary:
          "শুধু চার্জারে চলা বা মাঝে মাঝে চার্জ হওয়া সাধারণত জ্যাক, কেবল, ব্যাটারি বা চার্জিং IC-এর সমস্যা।",
        checks: [
          "প্লাগ নাড়িয়ে চার্জিং LED দেখুন।",
          "একই ভোল্টেজ ও সমান বা বেশি অ্যাম্পেরেজের অন্য অ্যাডাপ্টার চেষ্টা করুন।",
          "Windows ব্যাটারি রিপোর্ট দেখুন।",
        ],
        steps: [
          "অ্যাডাপ্টারের ভোল্টেজ, ওয়াট ও কেবল নাড়ালে LED পড়ে কি না লিখে রাখুন।",
          "আইসোপ্রোপাইল অ্যালকোহল ও নন-মেটাল ব্রাশ দিয়ে পোর্ট পরিষ্কার করুন; বাঁকা পিন বা পোড়া দাগ দেখুন।",
          "powercfg /batteryreport চালিয়ে ডিজাইন ক্যাপাসিটি ও ফুল চার্জ ক্যাপাসিটি মিলিয়ে দেখুন।",
          "Type-C পোর্টের এক দিকেই চার্জ হলে PD কন্ট্রোলার বা পোর্ট ক্ষতিগ্রস্ত হতে পারে; চিপ-লেভেল সার্ভিস নিন।",
        ],
      },
      hi: {
        title: "चार्ज नहीं हो रहा या रुक-रुककर होता है",
        summary:
          "सिर्फ चार्जर पर चलना या रुक-रुककर चार्ज होना आमतौर पर जैक, केबल, बैटरी या चार्जिंग IC की खराबी है।",
        checks: [
          "प्लग हिलाकर चार्जिंग LED देखें।",
          "समान वोल्टेज और बराबर या ज़्यादा अम्पेयर का दूसरा अडैप्टर आज़माएँ।",
          "Windows बैटरी रिपोर्ट देखें।",
        ],
        steps: [
          "अडैप्टर का वोल्टेज, वाट और केबल हिलने पर LED गिरती है या नहीं, लिखें।",
          "आइसोप्रोपिल अल्कोहल और नॉन-मेटल ब्रश से पोर्ट साफ करें; मुड़े पिन या जले निशान देखें।",
          "powercfg /batteryreport चलाकर डिज़ाइन और फुल-चार्ज कैपेसिटी तुलना करें।",
          "Type-C पोर्ट के सिर्फ एक तरफ चार्ज हो तो PD कंट्रोलर या पोर्ट खराब हो सकता है; चिप-लेवल सर्विस लें।",
        ],
      },
    },
  },
  {
    id: "overheat",
    category: "performance",
    title: "Overheating, loud fan or thermal shutdown",
    summary:
      "Throttling, sudden fan ramp-up or shutdowns under load are airflow and cooling faults, not just dust.",
    keywords: [
      "overheat", "overheating", "hot laptop", "fan loud", "fan noise",
      "thermal throttle", "throttling", "shuts down under load", "temperature",
      "heat", "thermal paste",
    ],
    checks: [
      "Watch temperatures at idle and under load.",
      "Feel the exhaust airflow and listen for a grinding fan.",
      "Note whether it only fails on a soft surface.",
    ],
    steps: [
      "Use a hardware monitor to log CPU/GPU package temperatures and clock speed for 10 minutes under load.",
      "Clear the heatsink fins and fan hub; do not spin the fan with compressed air.",
      "Replace dried thermal paste and, where used, thermal pads with the correct thickness.",
      "Test on a hard surface with the vents clear. If it still throttles, check the fan curve, undervolt and battery/VRM health.",
    ],
    locale: {
      bn: {
        title: "গরম হয়ে শাটডাউন বা থ্রটলিং",
        summary:
          "লোডে ফ্যান জোরে ঘোরা, থ্রটলিং বা হঠাৎ বন্ধ হওয়া কেবল ধুলোর নয়—এয়ারফ্লো ও কুলিংয়ের সমস্যা।",
        checks: [
          "আইডল ও লোডে তাপমাত্রা দেখুন।",
          "এক্সহস্ট বাতাস ও ফ্যানের শব্দ পরীক্ষা করুন।",
          "নরম বিছানায় রাখলেই সমস্যা হয় কি না দেখুন।",
        ],
        steps: [
          "হার্ডওয়্যার মনিটর দিয়ে ১০ মিনিট লোডে CPU/GPU তাপমাত্রা ও ক্লক লগ করুন।",
          "হিটসিঙ্ক ফিন ও ফ্যান পরিষ্কার করুন; কম্প্রেসড এয়ার দিয়ে ফ্যান ঘোরাবেন না।",
          "শুকিয়ে যাওয়া থার্মাল পেস্ট এবং প্রয়োজনে সঠিক পুরুত্বের থার্মাল প্যাড বদলান।",
          "শক্ত سطحে ভেন্ট খোলা রেখে পরীক্ষা করুন। তবু থ্রটল হলে ফ্যান কার্ভ, আন্ডারভোল্ট ও ব্যাটারি/VRM দেখুন।",
        ],
      },
      hi: {
        title: "गर्म होकर शटडाउन या थ्रॉटलिंग",
        summary:
          "लोड पर फैन तेज़, थ्रॉटलिंग या अचानक बंद होना सिर्फ धूल नहीं—एयरफ्लो और कूलिंग की खराबी है।",
        checks: [
          "आइडल और लोड पर तापमान देखें।",
          "एग्ज़ॉस्ट हवा और फैन की आवाज़ जाँचें।",
          "नरम सतह पर रखने से ही समस्या होती है?",
        ],
        steps: [
          "हार्डवेयर मॉनिटर से 10 मिनट लोड पर CPU/GPU तापमान और क्लॉक लॉग करें।",
          "हीटसिंक फिन और फैन साफ करें; कंप्रेस्ड एयर से फैन न घुमाएँ।",
          "सूखा थर्मल पेस्ट और ज़रूरत पर सही मोटाई के थर्मल पैड बदलें।",
          "सख्त सतह पर वेंट खुला रखकर जाँचें। फिर भी थ्रॉटल हो तो फैन कर्व, अंडरवॉल्ट और बैटरी/VRM देखें।",
        ],
      },
    },
  },
  {
    id: "bsod",
    category: "windows",
    title: "Blue screen (BSOD) or random crashes",
    summary:
      "A bug-check is a signal. Capture the stop code and dump before changing hardware.",
    keywords: [
      "bsod", "blue screen", "stop code", "bug check", "crash", "crashes",
      "kernel", "minidump", "system crash", "restart randomly", "random restart",
    ],
    checks: [
      "Photograph the stop code.",
      "Note what you installed or updated just before it started.",
      "Run Windows Memory Diagnostic.",
    ],
    steps: [
      "Disable automatic restart so the stop code stays on screen.",
      "Read the minidump with WinDbg or BlueScreenView and note the failing module or driver.",
      "Roll back the matching driver, remove the recent update, and test with sfc /scannow and DISM /Online /Cleanup-Image /RestoreHealth.",
      "Test RAM one stick at a time and check storage SMART data. If the stop code moves randomly, suspect RAM, storage or the board.",
    ],
    locale: {
      bn: {
        title: "ব্লু স্ক্রিন (BSOD) বা বারবার ক্র্যাশ",
        summary:
          "বাগ-চেক একটি সংকেত। হার্ডওয়্যার বদলানোর আগে স্টপ কোড ও ডাম্প সংরক্ষণ করুন।",
        checks: [
          "স্টপ কোডের ছবি তুলুন।",
          "শুরু হওয়ার ঠিক আগে কী ইনস্টল বা আপডেট হয়েছিল মনে করুন।",
          "Windows Memory Diagnostic চালান।",
        ],
        steps: [
          "অটোমেটিক রিস্টার্ট বন্ধ করুন যাতে স্টপ কোড স্ক্রিনে থাকে।",
          "WinDbg বা BlueScreenView দিয়ে মিনিডাম্প পড়ে সমস্যার মডিউল বা ড্রাইভার চিহ্নিত করুন।",
          "সংশ্লিষ্ট ড্রাইভার রোলব্যাক করুন, সাম্প্রতিক আপডেট সরান; sfc /scannow ও DISM রিস্টোর চালান।",
          "একটি একটি করে RAM স্ট্রিক পরীক্ষা করুন ও স্টোরেজ SMART দেখুন। কোড এলোমেলো হলে RAM, স্টোরেজ বা বোর্ড সন্দেহ করুন।",
        ],
      },
      hi: {
        title: "ब्लू स्क्रीन (BSOD) या बार-बार क्रैश",
        summary:
          "बग-चेक एक संकेत है। हार्डवेयर बदलने से पहले स्टॉप कोड और डंप सुरक्षित करें।",
        checks: [
          "स्टॉप कोड की फोटो लें।",
          "शुरू होने से ठीक पहले क्या इंस्टॉल या अपडेट हुआ याद करें।",
          "Windows Memory Diagnostic चलाएँ।",
        ],
        steps: [
          "ऑटोमैटिक रीस्टार्ट बंद करें ताकि स्टॉप कोड स्क्रीन पर रहे।",
          "WinDbg या BlueScreenView से मिनीडंप पढ़कर खराब मॉड्यूल या ड्राइवर पहचानें।",
          "संबंधित ड्राइवर रोलबैक करें, हाल का अपडेट हटाएँ; sfc /scannow और DISM रीस्टोर चलाएँ।",
          "एक-एक RAM स्टिक जाँचें और स्टोरेज SMART देखें। कोड बेतरतीब हो तो RAM, स्टोरेज या बोर्ड पर शक करें।",
        ],
      },
    },
  },
  {
    id: "boot-loop",
    category: "windows",
    title: "Windows boot loop or automatic repair loop",
    summary:
      "Repair loops are often caused by a pending update, a bad driver, a failing SSD or a corrupted boot configuration.",
    keywords: [
      "boot loop", "repair loop", "won't boot", "wont boot", "stuck on logo",
      "automatic repair", "boot failure", "startup loop", "windows won't start",
      "no boot device", "boot error",
    ],
    checks: [
      "Can you reach BIOS/UEFI and see the drive?",
      "Does Safe Mode start?",
      "Did it start after an update or power cut?",
    ],
    steps: [
      "Back up data first by moving the drive to another PC or a USB enclosure.",
      "Boot into WinRE and try Startup Repair, then System Restore.",
      "Run chkdsk C: /f and bootrec /fixboot and /rebuildbcd from the command prompt.",
      "If the drive is missing or SMART is failing, stop reinstall attempts and book data recovery.",
    ],
    locale: {
      bn: {
        title: "উইন্ডোজ বুট লুপ বা রিপেয়ার লুপ",
        summary:
          "পেন্ডিং আপডেট, খারাপ ড্রাইভার, দুর্বল SSD বা নষ্ট বুট কনফিগারেশন সাধারণ কারণ।",
        checks: [
          "BIOS/UEFI-তে ঢুকে ড্রাইভ দেখা যায়?",
          "Safe Mode চালু হয়?",
          "আপডেট বা পাওয়ার কাটের পরে শুরু হয়েছে?",
        ],
        steps: [
          "প্রথমে ডেটা ব্যাকআপ করুন—ড্রাইভ অন্য পিসি বা USB এনক্লোজারে নিয়ে।",
          "WinRE-তে গিয়ে Startup Repair, তারপর System Restore চেষ্টা করুন।",
          "কমান্ড প্রম্পট থেকে chkdsk C: /f এবং bootrec /fixboot ও /rebuildbcd চালান।",
          "ড্রাইভ না দেখা গেলে বা SMART খারাপ হলে রিইনস্টল বন্ধ করে ডেটা রিকভারির জন্য নিয়ে আসুন।",
        ],
      },
      hi: {
        title: "Windows बूट लूप या रिपेयर लूप",
        summary:
          "पेंडिंग अपडेट, खराब ड्राइवर, कमज़ोर SSD या खराब बूट कॉन्फ़िगरेशन आम कारण हैं।",
        checks: [
          "BIOS/UEFI में ड्राइव दिखती है?",
          "Safe Mode शुरू होता है?",
          "अपडेट या पावर कट के बाद शुरू हुआ?",
        ],
        steps: [
          "पहले डेटा बैकअप करें—ड्राइव को दूसरे PC या USB एनक्लोज़र में लगाकर।",
          "WinRE में जाकर Startup Repair, फिर System Restore आज़माएँ।",
          "कमांड प्रॉम्प्ट से chkdsk C: /f और bootrec /fixboot व /rebuildbcd चलाएँ।",
          "ड्राइव न दिखे या SMART खराब हो तो रीइंस्टॉल रोकें और डेटा रिकवरी के लिए लाएँ।",
        ],
      },
    },
  },
  {
    id: "slow-pc",
    category: "performance",
    title: "Slow PC, lag or high disk usage",
    summary:
      "Measure before deleting. Startup load, storage health, RAM pressure and thermals explain most slowdowns.",
    keywords: [
      "slow pc", "slow laptop", "slow computer", "lag", "lagging", "freezing",
      "takes long", "high disk usage", "100 disk", "slow after update",
      "performance", "very slow",
    ],
    checks: [
      "Check Task Manager startup and disk queue.",
      "Look for 100% disk usage at idle.",
      "Compare boot time after a clean restart.",
    ],
    steps: [
      "Capture startup apps, CPU/RAM/disk usage and temperature at idle for 5 minutes.",
      "Check SSD/HDD SMART health and free space; keep at least 15-20% free.",
      "Update chipset and storage drivers, disable duplicate startup services, and scan for unwanted scheduled tasks.",
      "If disk usage stays at 100%, test the drive and RAM; consider a clean OS install only after data is backed up.",
    ],
    locale: {
      bn: {
        title: "পিসি খুব ধীর বা লোড নিচ্ছে",
        summary:
          "মুছার আগে মাপুন। স্টার্টআপ লোড, স্টোরেজ হেলথ, RAM চাপ ও তাপমাত্রা বেশিরভাগ ধীরগতির কারণ।",
        checks: [
          "Task Manager-এ startup ও disk queue দেখুন।",
          "আইডলে ১০০% ডিস্ক ব্যবহার হচ্ছে কি না দেখুন।",
          "ক্লিন রিস্টার্টের পরে বুট টাইম মেলান।",
        ],
        steps: [
          "৫ মিনিট আইডলে startup অ্যাপ, CPU/RAM/disk ব্যবহার ও তাপমাত্রা লিখে রাখুন।",
          "SSD/HDD SMART ও ফাঁকা জায়গা দেখুন; অন্তত ১৫–২০% খালি রাখুন।",
          "চিপসেট ও স্টোরেজ ড্রাইভার আপডেট করুন, অপ্রয়োজনীয় startup ও শিডিউলড টাস্ক বন্ধ করুন।",
          "ডিস্ক ১০০%-এ থাকলে ড্রাইভ ও RAM পরীক্ষা করুন; ব্যাকআপের পরেই ক্লিন ইনস্টল ভাবুন।",
        ],
      },
      hi: {
        title: "PC बहुत धीमा या लोड ले रहा है",
        summary:
          "मिटाने से पहले मापें। स्टार्टअप लोड, स्टोरेज हेल्थ, RAM दबाव और तापमान ज़्यादातर धीमेपन की वजह हैं।",
        checks: [
          "Task Manager में startup और disk queue देखें।",
          "आइडल पर 100% डिस्क यूज़ेज है?",
          "क्लीन रीस्टार्ट के बाद बूट टाइम तुलना करें।",
        ],
        steps: [
          "5 मिनट आइडल पर startup ऐप, CPU/RAM/disk उपयोग और तापमान लिखें।",
          "SSD/HDD SMART और खाली जगह देखें; कम से कम 15–20% खाली रखें।",
          "चिपसेट और स्टोरेज ड्राइवर अपडेट करें, अनावश्यक startup और शेड्यूल्ड टास्क बंद करें।",
          "डिस्क 100% पर रहे तो ड्राइव और RAM जाँचें; बैकअप के बाद ही क्लीन इंस्टॉल सोचें।",
        ],
      },
    },
  },
  {
    id: "wifi-drop",
    category: "network",
    title: "Wi-Fi keeps disconnecting",
    summary:
      "Drops on one device point to that device; drops on every device point to the router, channel or ISP.",
    keywords: [
      "wifi drops", "wi fi drops", "wifi disconnects", "wifi keeps disconnecting",
      "wifi unstable", "wifi not working", "wifi is not working", "slow wifi",
      "weak wifi", "signal drop", "network drop", "wifi down", "wifi keeps dropping",
    ],
    checks: [
      "Test another device on the same Wi-Fi.",
      "Try 2.4 GHz and 5 GHz separately.",
      "Note whether drops happen near a microwave, USB 3 hub or thick wall.",
    ],
    steps: [
      "Ping the router and 1.1.1.1 for 10 minutes; compare where packet loss begins.",
      "Change the router channel to a clear one, prefer 5 GHz nearby, and separate the 2.4/5 GHz SSIDs for testing.",
      "Update the Wi-Fi driver and disable aggressive power saving on the adapter.",
      "If only the router link drops, check firmware, heat and channel congestion; if the router ping is clean but the internet drops, escalate to the ISP.",
    ],
    locale: {
      bn: {
        title: "ওয়াই-ফাই বারবার ডিসকানেক্ট",
        summary:
          "একটি ডিভাইসে ড্রপ হলে ডিভাইসের সমস্যা; সব ডিভাইসে হলে রাউটার, চ্যানেল বা ISP।",
        checks: [
          "একই ওয়াই-ফাইতে অন্য ডিভাইস পরীক্ষা করুন।",
          "2.4 GHz ও 5 GHz আলাদা করে দেখুন।",
          "মাইক্রোওয়েভ, USB 3 হাব বা মোটা দেয়ালের কাছে হয় কি না দেখুন।",
        ],
        steps: [
          "১০ মিনিট রাউটার ও 1.1.1.1-এ পিং চালিয়ে দেখুন কোথায় প্যাকেট লস শুরু হয়।",
          "রাউটারের চ্যানেল বদলান, কাছে হলে 5 GHz রাখুন, পরীক্ষার জন্য SSID আলাদা করুন।",
          "ওয়াই-ফাই ড্রাইভার আপডেট করুন এবং অ্যাডাপ্টারের পাওয়ার সেভিং কমান।",
          "শুধু রাউটার লিংক ড্রপ হলে ফার্মওয়্যার, তাপ ও ভিড় দেখুন; রাউটার পিং ঠিক থাকলে ISP-তে জানান।",
        ],
      },
      hi: {
        title: "Wi-Fi बार-बार डिसकनेक्ट होता है",
        summary:
          "एक डिवाइस पर ड्रॉप हो तो डिवाइस; सभी पर हो तो राउटर, चैनल या ISP।",
        checks: [
          "उसी Wi-Fi पर दूसरा डिवाइस जाँचें।",
          "2.4 GHz और 5 GHz अलग-अलग देखें।",
          "माइक्रोवेव, USB 3 हब या मोटी दीवार के पास होता है?",
        ],
        steps: [
          "10 मिनट राउटर और 1.1.1.1 पर पिंग चलाकर देखें पैकेट लॉस कहाँ शुरू होता है।",
          "राउटर चैनल बदलें, पास में 5 GHz रखें, टेस्ट के लिए SSID अलग करें।",
          "Wi-Fi ड्राइवर अपडेट करें और अडैप्टर का पावर सेविंग कम करें।",
          "सिर्फ राउटर लिंक ड्रॉप हो तो फर्मवेयर, गर्मी और भीड़ देखें; राउटर पिंग ठीक हो तो ISP से संपर्क करें।",
        ],
      },
    },
  },
  {
    id: "dns-internet",
    category: "network",
    title: "Connected but no internet",
    summary:
      "DNS, DHCP, a captive portal or an upstream outage usually explains a connected network with no browsing.",
    keywords: [
      "no internet", "connected no internet", "dns", "dns error",
      "internet not working", "can't browse", "cannot browse", "ping works",
      "page not loading", "gateway", "ipconfig", "no internet access",
    ],
    checks: [
      "Does ping 1.1.1.1 work when a site name fails?",
      "Try another browser and another device.",
      "Check the router WAN light.",
    ],
    steps: [
      "Run ipconfig /all, then ipconfig /flushdns and ipconfig /release plus /renew.",
      "Set DNS to 1.1.1.1 and 8.8.8.8 temporarily and retest.",
      "Disable any VPN or proxy and check the hosts file for unexpected entries.",
      "If the router has no WAN address, power-cycle the ONT/router and contact the ISP with the line status.",
    ],
    locale: {
      bn: {
        title: "ইন্টারনেট কানেক্টেড কিন্তু চলছে না",
        summary:
          "DNS, DHCP, ক্যাপটিভ পোর্টাল বা ISP আউটেজ সাধারণ কারণ।",
        checks: [
          "সাইট না খুললেও ping 1.1.1.1 কাজ করে?",
          "অন্য ব্রাউজার ও ডিভাইস চেষ্টা করুন।",
          "রাউটারের WAN লাইট দেখুন।",
        ],
        steps: [
          "ipconfig /all দেখুন, তারপর /flushdns, /release ও /renew চালান।",
          "সাময়িকভাবে DNS 1.1.1.1 ও 8.8.8.8 সেট করে আবার পরীক্ষা করুন।",
          "VPN বা প্রক্সি বন্ধ করুন এবং hosts ফাইলে অপরিচিত এন্ট্রি দেখুন।",
          "রাউটারে WAN অ্যাড্রেস না থাকলে ONT/রাউটার রিস্টার্ট করুন ও লাইন স্ট্যাটাস নিয়ে ISP-তে যোগাযোগ করুন।",
        ],
      },
      hi: {
        title: "इंटरनेट कनेक्ट है पर चल नहीं रहा",
        summary:
          "DNS, DHCP, कैप्टिव पोर्टल या ISP आउटेज आम कारण हैं।",
        checks: [
          "साइट न खुले पर ping 1.1.1.1 चलता है?",
          "दूसरा ब्राउज़र और दूसरा डिवाइस आज़माएँ।",
          "राउटर की WAN लाइट देखें।",
        ],
        steps: [
          "ipconfig /all देखें, फिर /flushdns, /release और /renew चलाएँ।",
          "अस्थायी रूप से DNS 1.1.1.1 और 8.8.8.8 सेट करके फिर जाँचें।",
          "VPN या प्रॉक्सी बंद करें और hosts फाइल में अनजान एंट्री देखें।",
          "राउटर में WAN एड्रेस न हो तो ONT/राउटर रीस्टार्ट करें और लाइन स्थिति के साथ ISP से संपर्क करें।",
        ],
      },
    },
  },
  {
    id: "printer-offline",
    category: "network",
    title: "Printer offline or print queue stuck",
    summary:
      "Offline printers are usually a stale queue, a changed IP or a driver/spooler fault, not a dead printer.",
    keywords: [
      "printer offline", "printer not printing", "print queue", "spooler",
      "printer stuck", "printer not found", "printer error", "printing problem",
      "printer",
    ],
    checks: [
      "Print a self-test page from the printer.",
      "Confirm the printer IP and that it answers ping.",
      "Check the queue for a stuck job.",
    ],
    steps: [
      "Clear the print queue and restart the Print Spooler service.",
      "Set a DHCP reservation or a static IP so the driver does not point at an old address.",
      "Remove and re-add the printer with the vendor driver rather than a generic one.",
      "If the self-test fails or the printer drops off the network, test its network cable/Wi-Fi and power supply.",
    ],
    locale: {
      bn: {
        title: "প্রিন্টার অফলাইন বা প্রিন্ট আটকে আছে",
        summary:
          "সাধারণত পুরনো কিউ, বদলে যাওয়া IP বা ড্রাইভার/স্পুলার সমস্যা—প্রিন্টার নষ্ট নয়।",
        checks: [
          "প্রিন্টারের সেলফ-টেস্ট পেজ ছাপুন।",
          "প্রিন্টারের IP ও পিং মিলিয়ে দেখুন।",
          "কিউতে আটকে থাকা জব দেখুন।",
        ],
        steps: [
          "প্রিন্ট কিউ পরিষ্কার করুন এবং Print Spooler সার্ভিস রিস্টার্ট করুন।",
          "DHCP রিজার্ভেশন বা স্ট্যাটিক IP দিন, যাতে ড্রাইভার পুরনো ঠিকানায় না যায়।",
          "জেনেরিক নয়—ভেন্ডরের ড্রাইভার দিয়ে প্রিন্টার আবার যোগ করুন।",
          "সেলফ-টেস্ট ফেল করলে বা নেটওয়ার্ক থেকে ঝরে গেলে কেবল/ওয়াই-ফাই ও পাওয়ার সাপ্লাই পরীক্ষা করুন।",
        ],
      },
      hi: {
        title: "प्रिंटर ऑफलाइन या प्रिंट अटका है",
        summary:
          "आमतौर पर पुरानी क्यू, बदला हुआ IP या ड्राइवर/स्पूलर खराबी—प्रिंटर खराब नहीं।",
        checks: [
          "प्रिंटर का सेल्फ-टेस्ट पेज छापें।",
          "प्रिंटर IP और पिंग मिलाएँ।",
          "क्यू में अटका जॉब देखें।",
        ],
        steps: [
          "प्रिंट क्यू साफ करें और Print Spooler सर्विस रीस्टार्ट करें।",
          "DHCP रिज़र्वेशन या स्टैटिक IP दें ताकि ड्राइवर पुराने पते पर न जाए।",
          "जेनेरिक नहीं—वेंडर ड्राइवर से प्रिंटर फिर जोड़ें।",
          "सेल्फ-टेस्ट फेल हो या नेटवर्क से गिरे तो केबल/Wi-Fi और पावर सप्लाई जाँचें।",
        ],
      },
    },
  },
  {
    id: "account-hack",
    category: "security",
    title: "Account hacked or email taken over",
    summary:
      "Secure the account, revoke sessions and preserve evidence before cleaning the device.",
    keywords: [
      "hacked", "account hacked", "email hacked", "account recovery",
      "someone logged in", "password changed", "2fa", "two factor", "session",
      "phishing", "instagram hacked", "facebook hacked", "email takeover",
      "account compromised",
    ],
    checks: [
      "Check sent items, rules and forwarding addresses.",
      "Review active sessions and recovery details.",
      "Ask contacts whether they received strange messages.",
    ],
    steps: [
      "From a clean device, change the password and enable app-based 2FA; remove unknown recovery emails and phones.",
      "Revoke all sessions, delete unknown app passwords, and remove mail forwarding or auto-reply rules.",
      "Check bank and payment apps, and report unauthorised transactions immediately.",
      "Scan the original device before signing back in, and report the account to the provider if it is still being taken over.",
    ],
    locale: {
      bn: {
        title: "অ্যাকাউন্ট হ্যাক বা ইমেইল দখল",
        summary:
          "ডিভাইস পরিষ্কার করার আগে অ্যাকাউন্ট সুরক্ষিত করুন, সেশন বাতিল করুন ও প্রমাণ রাখুন।",
        checks: [
          "Sent items, রুল ও ফরওয়ার্ডিং দেখুন।",
          "অ্যাক্টিভ সেশন ও রিকভারি তথ্য দেখুন।",
          "পরিচিতদের কাছে অদ্ভুত মেসেজ গেছে কি না জিজ্ঞাসা করুন।",
        ],
        steps: [
          "পরিষ্কার ডিভাইস থেকে পাসওয়ার্ড বদলান, অ্যাপ-ভিত্তিক 2FA চালু করুন এবং অপরিচিত রিকভারি ইমেইল/ফোন সরান।",
          "সব সেশন বাতিল করুন, অপরিচিত অ্যাপ পাসওয়ার্ড ও মেইল ফরওয়ার্ড বা অটো-রিপ্লাই রুল মুছুন।",
          "ব্যাংক ও পেমেন্ট অ্যাপ দেখুন এবং অননুমোদিত লেনদেন সঙ্গে সঙ্গে জানান।",
          "আবার সাইন ইন করার আগে মূল ডিভাইস স্ক্যান করুন; দখল চলতে থাকলে প্রোভাইডারকে রিপোর্ট করুন।",
        ],
      },
      hi: {
        title: "अकाउंट हैक या ईमेल पर कब्ज़ा",
        summary:
          "डिवाइस साफ करने से पहले अकाउंट सुरक्षित करें, सेशन रद्द करें और सबूत रखें।",
        checks: [
          "Sent items, रूल और फ़ॉरवर्डिंग देखें।",
          "एक्टिव सेशन और रिकवरी जानकारी देखें।",
          "परिचितों से पूछें कि कोई अजीब मैसेज आया?",
        ],
        steps: [
          "साफ डिवाइस से पासवर्ड बदलें, ऐप-आधारित 2FA चालू करें और अनजान रिकवरी ईमेल/फोन हटाएँ।",
          "सभी सेशन रद्द करें, अनजान ऐप पासवर्ड और मेल फ़ॉरवर्ड या ऑटो-रिप्लाई रूल मिटाएँ।",
          "बैंक और पेमेंट ऐप देखें, और अनधिकृत लेनदेन तुरंत बताएँ।",
          "फिर साइन इन करने से पहले मूल डिवाइस स्कैन करें; कब्ज़ा जारी रहे तो प्रोवाइडर को रिपोर्ट करें।",
        ],
      },
    },
  },
  {
    id: "malware",
    category: "security",
    title: "Virus, malware or ransomware infection",
    summary:
      "Containment comes first: disconnect, preserve evidence, then clean.",
    keywords: [
      "virus", "malware", "ransomware", "trojan", "adware", "popup", "pop up",
      "infected", "encrypted files", "ransom", "suspicious app", "remote access",
      "antivirus",
    ],
    checks: [
      "Look for renamed or encrypted files and a ransom note.",
      "Check startup apps, browser extensions and scheduled tasks.",
      "Note any remote-access tool you did not install.",
    ],
    steps: [
      "Disconnect from Wi-Fi and Ethernet; do not pay or delete the note, and photograph it.",
      "Boot from a rescue USB and copy important files to a clean, write-once backup before cleaning.",
      "Run a full offline scan, remove unknown startup entries and extensions, and reset browser sync.",
      "If files are encrypted or a remote tool was active, book an incident review and change passwords from a clean device.",
    ],
    locale: {
      bn: {
        title: "ভাইরাস, ম্যালওয়্যার বা র‍্যানসমওয়্যার",
        summary:
          "প্রথমে সংক্রমণ থামান: ডিসকানেক্ট করুন, প্রমাণ রাখুন, তারপর পরিষ্কার করুন।",
        checks: [
          "ফাইল নাম বদলে যাওয়া বা মজার নোট দেখুন।",
          "Startup, ব্রাউজার এক্সটেনশন ও শিডিউলড টাস্ক দেখুন।",
          "আপনি ইনস্টল করেননি এমন রিমোট-অ্যাক্সেস টুল দেখুন।",
        ],
        steps: [
          "ওয়াই-ফাই ও ইথারনেট বন্ধ করুন; টাকা দেবেন না, নোট মুছবেন না—ছবি তুলুন।",
          "রেসকিউ USB থেকে বুট করে জরুরি ফাইল পরিষ্কার ও রাইট-ওয়ান্স ব্যাকআপে কপি করুন।",
          "ফুল অফলাইন স্ক্যান চালান, অপরিচিত startup ও এক্সটেনশন সরান এবং ব্রাউজার সিঙ্ক রিসেট করুন।",
          "ফাইল এনক্রিপ্ট হলে বা রিমোট টুল সক্রিয় থাকলে ইনসিডেন্ট রিভিউ নিন এবং পরিষ্কার ডিভাইস থেকে পাসওয়ার্ড বদলান।",
        ],
      },
      hi: {
        title: "वायरस, मैलवेयर या रैनसमवेयर",
        summary:
          "पहले संक्रमण रोकें: डिसकनेक्ट करें, सबूत रखें, फिर साफ करें।",
        checks: [
          "फाइल नाम बदले या फिरौती नोट दिखे?",
          "Startup, ब्राउज़र एक्सटेंशन और शेड्यूल्ड टास्क देखें।",
          "आपने इंस्टॉल न किया हो ऐसा रिमोट-एक्सेस टूल देखें।",
        ],
        steps: [
          "Wi-Fi और ईथरनेट बंद करें; पैसे न दें, नोट न मिटाएँ—फोटो लें।",
          "रेस्क्यू USB से बूट करके ज़रूरी फाइलें साफ और राइट-वन्स बैकअप में कॉपी करें।",
          "फुल ऑफलाइन स्कैन चलाएँ, अनजान startup और एक्सटेंशन हटाएँ, ब्राउज़र सिंक रीसेट करें।",
          "फाइलें एन्क्रिप्ट हों या रिमोट टूल सक्रिय हो तो इंसिडेंट रिव्यू लें और साफ डिवाइस से पासवर्ड बदलें।",
        ],
      },
    },
  },
  {
    id: "data-loss",
    category: "data",
    title: "Deleted, formatted or missing files",
    summary:
      "Stop writing to the drive now. Every new write lowers the chance of recovery.",
    keywords: [
      "data loss", "data recovery", "deleted files", "deleted photos",
      "formatted drive", "recover files", "recovery", "missing files",
      "partition lost", "sd card", "memory card", "accidentally deleted",
      "lost photos",
    ],
    checks: [
      "Is the drive detected in BIOS or Disk Management?",
      "Does it click, beep or spin down?",
      "Was the loss from delete, format, partition change or failure?",
    ],
    steps: [
      "Power off and remove the drive; do not run chkdsk, defrag or a reinstall on it.",
      "Connect it read-only through a USB adapter and image it with ddrescue or a recovery tool.",
      "Recover to a different drive, never back to the source.",
      "For clicking, dropped or encrypted drives, stop and bring it in for a safe assessment.",
    ],
    locale: {
      bn: {
        title: "মুছে যাওয়া, ফরম্যাট বা হারানো ফাইল",
        summary:
          "ডিলিট, ফরম্যাট বা ফাইল হারালে এখনই ড্রাইভে লেখা বন্ধ করুন। নতুন লেখা রিকভারির সম্ভাবনা কমায়।",
        checks: [
          "BIOS বা Disk Management-এ ড্রাইভ দেখা যায়?",
          "ক্লিক, বিপ বা স্পিন-ডাউন শব্দ হয়?",
          "ডিলিট, ফরম্যাট, পার্টিশন বদল নাকি ফেলিওর?",
        ],
        steps: [
          "পাওয়ার অফ করে ড্রাইভ খুলুন; তাতে chkdsk, defrag বা রিইনস্টল চালাবেন না।",
          "USB অ্যাডাপ্টারে রিড-অনলি 연결 করে ddrescue বা রিকভারি টুলে ইমেজ তৈরি করুন।",
          "অন্য ড্রাইভে রিকভার করুন—কখনো সোর্সে নয়।",
          "ক্লিক, পড়ে যাওয়া বা এনক্রিপ্টেড ড্রাইভ হলে থামুন এবং নিরাপদ পরীক্ষার জন্য নিয়ে আসুন।",
        ],
      },
      hi: {
        title: "मिटी, फॉर्मेट या खोई फाइलें",
        summary:
          "डिलीट, फॉर्मेट या फाइल खोने पर अब ड्राइव पर लिखना बंद करें। नई लिखाई रिकवरी की संभावना घटाती है।",
        checks: [
          "BIOS या Disk Management में ड्राइव दिखती है?",
          "क्लिक, बीप या स्पिन-डाउन आवाज़?",
          "डिलीट, फॉर्मेट, पार्टीशन बदलाव या फेल्योर?",
        ],
        steps: [
          "पावर बंद करके ड्राइव निकालें; उस पर chkdsk, defrag या रीइंस्टॉल न चलाएँ।",
          "USB अडैप्टर से रीड-ओनली जोड़कर ddrescue या रिकवरी टूल से इमेज बनाएँ।",
          "दूसरी ड्राइव पर रिकवर करें—कभी सोर्स पर नहीं।",
          "क्लिक, गिरी या एन्क्रिप्टेड ड्राइव हो तो रुकें और सुरक्षित जाँच के लिए लाएँ।",
        ],
      },
    },
  },
  {
    id: "drive-fail",
    category: "data",
    title: "Hard drive or SSD is failing",
    summary:
      "SMART warnings, clicks and disappearing drives are hardware failures. Back up before benchmarking.",
    keywords: [
      "drive failing", "hard drive clicking", "clicking sound", "smart error",
      "disk not detected", "ssd failing", "bad sectors", "drive disappears",
      "disk failure", "hard drive", "ssd", "drive",
    ],
    checks: [
      "Read SMART reallocated and pending sectors.",
      "Listen for clicking or beeping.",
      "Check whether the drive disappears under load.",
    ],
    steps: [
      "Copy the most important files first, smallest and most critical first.",
      "Read SMART attributes and run a full surface scan; stop at the first major error.",
      "Replace the cable or enclosure and retest before condemning the drive.",
      "If reallocated or pending sectors rise, replace the drive and restore from backup; do not keep using it.",
    ],
    locale: {
      bn: {
        title: "হার্ড ডিস্ক বা SSD খারাপ হচ্ছে",
        summary:
          "SMART সতর্কতা, ক্লিক ও হারিয়ে যাওয়া ড্রাইভ হার্ডওয়্যার ফেলিওরের লক্ষণ। বেঞ্চমার্কের আগে ব্যাকআপ নিন।",
        checks: [
          "SMART reallocated ও pending সেক্টর দেখুন।",
          "ক্লিক বা বিপ শব্দ শুনুন।",
          "লোডে ড্রাইভ হারিয়ে যায় কি না দেখুন।",
        ],
        steps: [
          "সবচেয়ে জরুরি ফাইল আগে কপি করুন—ছোট ও গুরুত্বপূর্ণ আগে।",
          "SMART অ্যাট্রিবিউট ও ফুল সারফেস স্ক্যান করুন; বড় এরর পেলে থামুন।",
          "ড্রাইভকে দোষ দেওয়ার আগে কেবল বা এনক্লোজার বদলে আবার পরীক্ষা করুন।",
          "Reallocated বা pending সেক্টর বাড়লে ড্রাইভ বদলে ব্যাকআপ থেকে রিস্টোর করুন; ব্যবহার চালিয়ে যাবেন না।",
        ],
      },
      hi: {
        title: "हार्ड डिस्क या SSD खराब हो रही है",
        summary:
          "SMART चेतावनी, क्लिक और गायब होती ड्राइव हार्डवेयर फेल्योर के संकेत हैं। बेंचमार्क से पहले बैकअप लें।",
        checks: [
          "SMART reallocated और pending सेक्टर देखें।",
          "क्लिक या बीप सुनें।",
          "लोड पर ड्राइव गायब होती है?",
        ],
        steps: [
          "सबसे ज़रूरी फाइलें पहले कॉपी करें—छोटी और महत्वपूर्ण पहले।",
          "SMART एट्रिब्यूट और फुल सरफेस स्कैन करें; बड़ी एरर पर रुकें।",
          "ड्राइव को दोष देने से पहले केबल या एनक्लोज़र बदलकर फिर जाँचें।",
          "Reallocated या pending सेक्टर बढ़ें तो ड्राइव बदलें और बैकअप से रीस्टोर करें; इस्तेमाल जारी न रखें।",
        ],
      },
    },
  },
  {
    id: "android-full",
    category: "mobile",
    title: "Android phone full, slow or hanging",
    summary:
      "Clean storage and cache, then find the misbehaving app before a factory reset.",
    keywords: [
      "android slow", "phone slow", "phone storage full", "storage full",
      "android lag", "factory reset", "phone hanging", "apps crashing",
      "mobile slow", "phone full", "android storage",
    ],
    checks: [
      "Check Settings > Storage for the largest items.",
      "Boot into Safe Mode to test third-party apps.",
      "Note whether the phone is hot or charging slowly.",
    ],
    steps: [
      "Back up photos and chat data, then clear app caches (not data) and remove unused downloads.",
      "Uninstall or disable heavy apps, and check for unknown device-admin apps.",
      "Update the system and Play Services, then clear the cache partition if the manufacturer supports it.",
      "If storage is fine but it still lags, test Safe Mode and battery health; a factory reset is the last step after backup.",
    ],
    locale: {
      bn: {
        title: "অ্যান্ড্রয়েড ফোন ভরে গেছে বা ধীর",
        summary:
          "ফ্যাক্টরি রিসেটের আগে স্টোরেজ ও ক্যাশ পরিষ্কার করুন এবং দোষী অ্যাপ খুঁজুন।",
        checks: [
          "Settings > Storage-এ সবচেয়ে বড় আইটেম দেখুন।",
          "Safe Mode-এ তৃতীয় পক্ষের অ্যাপ পরীক্ষা করুন।",
          "ফোন গরম বা ধীরে চার্জ হচ্ছে কি না দেখুন।",
        ],
        steps: [
          "ছবি ও চ্যাট ব্যাকআপ নিন, অ্যাপ ক্যাশ (ডেটা নয়) পরিষ্কার করুন এবং অপ্রয়োজনীয় ডাউনলোড মুছুন।",
          "ভারী অ্যাপ আনইনস্টল বা ডিজেবল করুন এবং অপরিচিত device-admin অ্যাপ দেখুন।",
          "সিস্টেম ও Play Services আপডেট করুন; প্রস্তুতকারক সমর্থন করলে cache partition পরিষ্কার করুন।",
          "স্টোরেজ ঠিক থাকলেও ল্যাগ থাকলে Safe Mode ও ব্যাটারি হেলথ দেখুন; ব্যাকআপের পরে ফ্যাক্টরি রিসেট শেষ উপায়।",
        ],
      },
      hi: {
        title: "Android फोन भर गया या धीमा है",
        summary:
          "फैक्टरी रीसेट से पहले स्टोरेज और कैश साफ करें और दोषी ऐप खोजें।",
        checks: [
          "Settings > Storage में सबसे बड़ी चीज़ें देखें।",
          "Safe Mode में तीसरे पक्ष के ऐप जाँचें।",
          "फोन गर्म या धीरे चार्ज हो रहा है?",
        ],
        steps: [
          "फोटो और चैट बैकअप लें, ऐप कैश (डेटा नहीं) साफ करें और अनावश्यक डाउनलोड हटाएँ।",
          "भारी ऐप अनइंस्टॉल या डिसेबल करें और अनजान device-admin ऐप देखें।",
          "सिस्टम और Play Services अपडेट करें; निर्माता सपोर्ट करे तो cache partition साफ करें।",
          "स्टोरेज ठीक होकर भी लैग रहे तो Safe Mode और बैटरी हेल्थ देखें; बैकअप के बाद फैक्टरी रिसेट आखिरी उपाय।",
        ],
      },
    },
  },
];

const GUIDE_QUICK_REPLIES = {
  en: ["Book a diagnostic", "More fix guides", "WhatsApp"],
  bn: ["ডায়াগনস্টিক বুক", "আরও ফিক্স গাইড", "WhatsApp"],
  hi: ["डायग्नोस्टिक बुक करें", "और फिक्स गाइड", "WhatsApp"],
};

const GUIDE_CHAT_LABELS = {
  en: { checks: "Quick checks", steps: "Advanced steps", open: "Open full guide" },
  bn: { checks: "দ্রুত পরীক্ষা", steps: "অ্যাডভান্সড ধাপ", open: "পুরো গাইড খুলুন" },
  hi: { checks: "त्वरित जाँच", steps: "एडवांस स्टेप", open: "पूरी गाइड खोलें" },
};

// Localized symptom words so Bengali and Hindi messages can reach a guide even
// when they do not repeat the full translated title.
const FIX_GUIDE_LOCALE_KEYWORDS = {
  "no-power": {
    bn: ["চালু হচ্ছে না", "চালু হয় না", "পাওয়ার নেই", "কোনো লাইট নেই", "স্টার্ট হচ্ছে না"],
    hi: ["चालू नहीं", "पावर नहीं", "स्टार्ट नहीं", "कोई लाइट नहीं", "बंद है"],
  },
  charging: {
    bn: ["চার্জ হচ্ছে না", "চার্জ হয় না", "চার্জ হয় না", "চার্জার", "চার্জিং", "প্লাগ ইন"],
    hi: ["चार्ज नहीं", "चार्ज नहीं हो", "चार्जर", "चार्जिंग", "प्लग इन"],
  },
  overheat: {
    bn: ["গরম", "গরম হচ্ছে", "তাপমাত্রা", "ফ্যান", "থার্মাল", "ওভারহিট"],
    hi: ["गर्म", "गर्म हो", "तापमान", "फैन", "थर्मल", "ओवरहीट"],
  },
  bsod: {
    bn: ["ব্লু স্ক্রিন", "নীল স্ক্রিন", "ক্র্যাশ", "স্টপ কোড", "বারবার রিস্টার্ট"],
    hi: ["ब्लू स्क्रीन", "क्रैश", "स्टॉप कोड", "बार-बार रीस्टार्ट"],
  },
  "boot-loop": {
    bn: ["বুট লুপ", "বুট হচ্ছে না", "উইন্ডোজ চালু", "অটোমেটিক রিপেয়ার", "লোগোতে আটকে"],
    hi: ["बूट लूप", "बूट नहीं", "विंडोज़ शुरू", "ऑटोमैटिक रिपेयर", "लोगो पर अटका"],
  },
  "slow-pc": {
    bn: ["ধীর", "স্লো", "ল্যাগ", "হ্যাং", "ফ্রিজ", "ডিস্ক ১০০", "খুব ধীর"],
    hi: ["धीमा", "स्लो", "लैग", "हैंग", "फ्रीज", "डिस्क 100", "बहुत धीमा"],
  },
  "wifi-drop": {
    bn: ["ওয়াইফাই", "ওয়াই-ফাই", "ওয়াই ফাই", "ডিসকানেক্ট", "নেটওয়ার্ক ড্রপ", "সিগন্যাল"],
    hi: ["वाईफाई", "वाई-फाई", "वाई फाई", "डिसकनेक्ट", "नेटवर्क ड्रॉप", "सिग्नल"],
  },
  "dns-internet": {
    bn: ["ইন্টারনেট চলছে না", "ইন্টারনেট নেই", "ডিএনএস", "DNS", "পেজ খুলছে না", "কানেক্টেড কিন্তু"],
    hi: ["इंटरनेट नहीं", "इंटरनेट नहीं चल", "डीएनएस", "DNS", "पेज नहीं खुल", "कनेक्टेड लेकिन"],
  },
  "printer-offline": {
    bn: ["প্রিন্টার", "প্রিন্ট হচ্ছে না", "প্রিন্ট কিউ", "প্রিন্টার অফলাইন"],
    hi: ["प्रिंटर", "प्रिंट नहीं", "प्रिंट क्यू", "प्रिंटर ऑफलाइन"],
  },
  "account-hack": {
    bn: ["হ্যাক", "অ্যাকাউন্ট দখল", "পাসওয়ার্ড বদলে", "লগইন", "ইমেইল হ্যাক", "২এফএ", "2FA"],
    hi: ["हैक", "अकाउंट पर कब्ज़ा", "पासवर्ड बदल", "लॉगिन", "ईमेल हैक", "2FA"],
  },
  malware: {
    bn: ["ভাইরাস", "ম্যালওয়্যার", "র‍্যানসমওয়্যার", "র‍্যানসম", "পপআপ", "সংক্রমিত", "এনক্রিপ্ট"],
    hi: ["वायरस", "मैलवेयर", "रैनसमवेयर", "रैनसम", "पॉपअप", "संक्रमित", "एन्क्रिप्ट"],
  },
  "data-loss": {
    bn: ["ডেটা লস", "ফাইল মুছে", "ছবি মুছে", "ফরম্যাট", "রিকভারি", "হারিয়ে গেছে", "মেমোরি কার্ড"],
    hi: ["डेटा लॉस", "फाइल मिट", "फोटो मिट", "फॉर्मेट", "रिकवरी", "खो गई", "मेमोरी कार्ड"],
  },
  "drive-fail": {
    bn: ["হার্ড ডিস্ক", "হার্ডডিস্ক", "এসএসডি", "SSD", "ক্লিক", "ব্যাড সেক্টর", "ড্রাইভ নষ্ট", "ড্রাইভ দেখা যাচ্ছে না"],
    hi: ["हार्ड डिस्क", "हार्डडिस्क", "एसएसडी", "SSD", "क्लिक", "बैड सेक्टर", "ड्राइव खराब", "ड्राइव नहीं दिख"],
  },
  "android-full": {
    bn: ["অ্যান্ড্রয়েড", "ফোন ভরে", "স্টোরেজ ফুল", "ফোন ধীর", "মোবাইল ধীর", "হ্যাং", "ফ্যাক্টরি রিসেট"],
    hi: ["एंड्रॉइड", "फोन भर", "स्टोरेज फुल", "फोन धीमा", "मोबाइल धीमा", "हैंग", "फैक्टरी रीसेट"],
  },
};

const GUIDE_STOP_TOKENS = new Set([
  "এবং", "বা", "না", "কি", "আমার", "আমি", "আমরা", "একটা", "একটি", "হয়", "হচ্ছে", "হয়েছে", "করে", "থেকে", "জন্য", "সাথে", "আর", "ও",
  "और", "या", "नहीं", "क्या", "मेरा", "मैं", "हम", "एक", "हो", "है", "हैं", "होता", "होती", "रहा", "रही", "से", "के", "की", "का", "को", "में", "पर",
  "the", "and", "or", "not", "won't", "wont", "is", "are", "my", "a", "an", "to", "on", "in", "of", "for", "with", "keeps", "keep",
]);

function getLocalizedFixGuide(guide, lang = "en") {
  if (lang === "en" || !guide.locale?.[lang]) return guide;
  return { ...guide, ...guide.locale[lang] };
}

function scoreFixGuideText(text, tokens, phrases, tokenWeight = 2) {
  let score = 0;

  (phrases || []).forEach((phrase) => {
    const norm = normalizeChatText(phrase);
    if (!norm) return;

    if (norm.includes(" ")) {
      if (text.includes(norm)) score += 4;
      return;
    }

    if (tokens.has(norm)) {
      score += tokenWeight;
      return;
    }

    for (const token of tokens) {
      if (token.startsWith(norm) && token.length <= norm.length + 4) {
        score += 1;
        break;
      }
    }
  });

  return score;
}

function scoreFixGuideTitle(text, tokens, title) {
  const norm = normalizeChatText(title);
  if (!norm) return 0;
  if (text.includes(norm)) return 5;

  const parts = [...new Set(norm.split(" ").filter((token) => token.length >= 3 && !GUIDE_STOP_TOKENS.has(token)))];
  let matches = 0;
  parts.forEach((token) => {
    if (tokens.has(token)) matches += 1;
  });

  return matches >= 2 ? Math.min(6, matches + 1) : 0;
}

function matchFixGuide(value, lang = "en") {
  const text = normalizeChatText(value);
  if (!text) return null;

  const tokens = new Set(text.split(" ").filter(Boolean));
  let best = null;

  FIX_GUIDES.forEach((guide) => {
    const locale = guide.locale?.[lang];
    const phrases = [
      ...guide.keywords,
      ...(locale ? [locale.title, ...(locale.checks || [])] : []),
    ];
    let score = scoreFixGuideText(text, tokens, phrases);
    score += scoreFixGuideTitle(text, tokens, locale?.title || guide.title);
    score += scoreFixGuideText(text, tokens, FIX_GUIDE_LOCALE_KEYWORDS[guide.id]?.[lang] || [], 3);

    if (!best || score > best.score) best = { guide, score };
  });

  return best && best.score >= 3 ? best.guide : null;
}

function buildGuideReply(guide, lang = "en") {
  const localized = getLocalizedFixGuide(guide, lang);
  const labels = GUIDE_CHAT_LABELS[lang] || GUIDE_CHAT_LABELS.en;
  const checks = (localized.checks || [])
    .map((check) => `• ${check}`)
    .join("\n");
  const steps = (localized.steps || [])
    .map((step, index) => `${index + 1}. ${step}`)
    .join("\n");

  return {
    id: "guide",
    guideId: guide.id,
    role: "bot",
    text: `${localized.title}\n\n${localized.summary}\n\n${labels.checks}\n${checks}\n\n${labels.steps}\n${steps}`,
    quick: GUIDE_QUICK_REPLIES[lang] || GUIDE_QUICK_REPLIES.en,
    actions: [
      { label: labels.open, href: "#fix-guides", guide: guide.id },
      CHAT_ACTIONS.whatsapp,
    ],
  };
}

const CHAT_LOCALE_KEYWORDS = {
  bn: {
    greeting: ["হ্যালো", "হাই", "নমস্কার", "শুভ সকাল", "শুভ সন্ধ্যা"],
    hours: ["সময়", "খোলা", "বন্ধ", "কখন", "সোমবার", "রবিবার", "আজ"],
    contact: ["যোগাযোগ", "ফোন", "ইমেল", "ঠিকানা", "কোথায়", "অ্যাপয়েন্টমেন্ট", "বুকিং", "বুক", "অনুরোধ", "রিকোয়েস্ট", "ফর্ম"],
    warranty: ["ওয়ারেন্টি", "গ্যারান্টি"],
    repair: ["মেরামত", "মেরামতের বুকিং", "মেরামত বুকিং", "ল্যাপটপ", "ডেস্কটপ", "চার্জ", "চার্জার", "ব্যাটারি", "স্ক্রিন", "কীবোর্ড", "মাদারবোর্ড", "পানি", "ওভারহিট", "চালু", "নষ্ট", "ভাঙা"],
    build: ["বিল্ড", "গেমিং", "ওয়ার্কস্টেশন", "কাস্টম", "আপগ্রেড", "র‍্যাম", "এসএসডি", "গ্রাফিক্স", "প্রসেসর", "পিসি", "কম্পিউটার", "নতুন পিসি"],
    recovery: ["ডেটা", "রিকভারি", "মুছে", "ফাইল", "ছবি", "ফরম্যাট", "হারিয়ে", "মেমরি কার্ড", "হার্ড ডিস্ক"],
    security: ["সিকিউরিটি", "হ্যাক", "স্ক্যাম", "ফিশিং", "ভাইরাস", "ম্যালওয়্যার", "পাসওয়ার্ড", "অ্যাকাউন্ট", "অ্যাকাউন্ট রিকভারি", "প্রাইভেসি", "ভিপিএন", "ফায়ারওয়াল", "সাইবার", "অডিট", "অডিট বুক", "ব্রিচ"],
    software: ["সফটওয়্যার", "অ্যাপ", "অ্যান্ড্রয়েড", "ওয়েবসাইট", "ডেভেলপমেন্ট", "কোড", "প্রোগ্রাম", "অটোমেশন"],
    diagnostics: ["ডায়াগনস্টিক", "ডায়াগনস্টিক বুক", "ডায়াগনোসিস", "অপারেটিং সিস্টেম", "উইন্ডোজ", "ওএস", "ইনস্টল", "রিইনস্টল", "ড্রাইভার", "স্লো", "ধীর", "পারফরম্যান্স", "অপ্টিমাইজ"],
    support: ["আইটি সাপোর্ট", "সাপোর্ট", "নেটওয়ার্ক", "ওয়াইফাই", "রাউটার", "প্রিন্টার", "ইন্টারনেট", "কানেকশন"],
    accessories: ["অ্যাক্সেসরিজ", "পার্টস", "যন্ত্রাংশ", "মাউস", "মনিটর", "অ্যাডাপ্টার", "কেবল"],
    speed: ["স্পিড", "গতি", "ডাউনলোড", "আপলোড", "লেটেন্সি", "পিং", "ব্যান্ডউইথ", "স্পিড মিটার"],
    guides: ["ফিক্স গাইড", "ফিক্স গাইডস", "সমস্যার সমাধান", "কীভাবে ঠিক করব", "ট্রাবলশুটিং", "গাইড", "ধাপে ধাপে"],
    health: ["হেলথ চেক", "পিসি হেলথ", "ব্যাটারি হেলথ", "তাপমাত্রা", "সিস্টেম রিপোর্ট", "স্বাস্থ্য"],
    process: ["প্রক্রিয়া", "ধাপ", "কীভাবে কাজ", "কিভাবে কাজ"],
    pricing: ["দাম", "মূল্য", "খরচ", "কত", "টাকা", "কোটেশন", "বাজেট", "ফি", "পেমেন্ট"],
    turnaround: ["কত সময়", "কতদিন", "কবে", "প্রস্তুত", "অপেক্ষা"],
    about: ["তুমি কে", "আপনি কে", "তোমার নাম", "তুমি কি এআই", "রোবট", "চ্যাটবট", "অ্যাসিস্ট্যান্ট"],
    human: ["মানুষ", "কর্মী", "ব্যক্তি", "কথা বলতে", "ফোন করুন"],
    thanks: ["ধন্যবাদ", "থ্যাংকস", "ভালো", "সুন্দর", "সহায়ক"],
    bye: ["বিদায়", "আল্লাহ হাফেজ", "পরে", "দেখা হবে"],
  },
  hi: {
    greeting: ["हैलो", "हाय", "नमस्ते", "सुप्रभात", "शुभ संध्या"],
    hours: ["समय", "खुला", "बंद", "कब", "सोमवार", "रविवार", "आज"],
    contact: ["संपर्क", "फोन", "ईमेल", "पता", "कहाँ", "अपॉइंटमेंट", "बुकिंग", "बुक", "अनुरोध", "रिक्वेस्ट", "फॉर्म"],
    warranty: ["वारंटी", "गारंटी"],
    repair: ["रिपेयर", "रिपेयर बुक", "मरम्मत", "मरम्मत बुक", "लैपटॉप", "डेस्कटॉप", "चार्ज", "चार्जर", "बैटरी", "स्क्रीन", "कीबोर्ड", "मदरबोर्ड", "पानी", "ओवरहीट", "चालू", "खराब", "टूटा"],
    build: ["बिल्ड", "गेमिंग", "वर्कस्टेशन", "कस्टम", "अपग्रेड", "रैम", "एसएसडी", "ग्राफिक्स", "प्रोसेसर", "पीसी", "कंप्यूटर", "नया पीसी"],
    recovery: ["डेटा", "रिकवरी", "मिटा", "फाइल", "फोटो", "फॉर्मेट", "खोया", "मेमोरी कार्ड", "हार्ड डिस्क"],
    security: ["सिक्योरिटी", "हैक", "स्कैम", "फिशिंग", "वायरस", "मैलवेयर", "पासवर्ड", "अकाउंट", "अकाउंट रिकवरी", "प्राइवेसी", "वीपीएन", "फायरवॉल", "साइबर", "ऑडिट", "ऑडिट बुक", "ब्रिच"],
    software: ["सॉफ्टवेयर", "ऐप", "एंड्रॉइड", "वेबसाइट", "डेवलपमेंट", "कोड", "प्रोग्राम", "ऑटोमेशन"],
    diagnostics: ["डायग्नोस्टिक", "डायग्नोस्टिक बुक", "डायग्नोसिस", "ऑपरेटिंग सिस्टम", "विंडोज", "ओएस", "इंस्टॉल", "रीइंस्टॉल", "ड्राइवर", "स्लो", "धीमा", "परफॉर्मेंस", "ऑप्टिमाइज़"],
    support: ["आईटी सपोर्ट", "सपोर्ट", "नेटवर्क", "वाईफाई", "राउटर", "प्रिंटर", "इंटरनेट", "कनेक्शन"],
    accessories: ["एक्सेसरीज़", "पार्ट्स", "माउस", "मॉनिटर", "अडैप्टर", "केबल"],
    speed: ["स्पीड", "गति", "डाउनलोड", "अपलोड", "लेटेंसी", "पिंग", "बैंडविड्थ", "स्पीड मीटर"],
    guides: ["फिक्स गाइड", "फिक्स गाइड्स", "समस्या का समाधान", "कैसे ठीक करें", "ट्रबलशूटिंग", "गाइड", "स्टेप बाय स्टेप"],
    health: ["हेल्थ चेक", "पीसी हेल्थ", "बैटरी हेल्थ", "तापमान", "सिस्टम रिपोर्ट", "स्वास्थ्य"],
    process: ["प्रक्रिया", "चरण", "कैसे काम", "कैसे होता"],
    pricing: ["दाम", "कीमत", "मूल्य", "खर्च", "खर्चा", "कितना", "कितनी", "कितने", "कोटेशन", "बजट", "फीस", "पेमेंट"],
    turnaround: ["कितना समय", "कितने दिन", "कब", "तैयार", "इंतजार"],
    about: ["तुम कौन", "आप कौन", "तुम्हारा नाम", "क्या तुम एआई", "रोबोट", "चैटबॉट", "असिस्टेंट"],
    human: ["इंसान", "व्यक्ति", "कर्मचारी", "बात करनी", "फोन करें"],
    thanks: ["धन्यवाद", "थैंक्स", "अच्छा", "बढ़िया", "मददगार"],
    bye: ["अलविदा", "फिर मिलेंगे", "बाद में", "अल्लाह हाफिज"],
  },
};

function normalizeChatText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function scoreChatIntent(text, intent, lang = "en") {
  const tokens = text.split(" ").filter(Boolean);
  const tokenSet = new Set(tokens);
  const keywords = intent.keywords.concat(CHAT_LOCALE_KEYWORDS[lang]?.[intent.id] || []);
  let score = 0;

  keywords.forEach((keyword) => {
    if (keyword.includes(" ")) {
      const phrase = keyword.split(" ").filter(Boolean);
      for (let i = 0; i <= tokens.length - phrase.length; i += 1) {
        let matches = true;
        for (let j = 0; j < phrase.length; j += 1) {
          if (tokens[i + j] !== phrase[j]) {
            matches = false;
            break;
          }
        }
        if (matches) {
          score += 3;
          break;
        }
      }
      return;
    }
    if (tokenSet.has(keyword)) {
      score += 2;
      return;
    }
    for (const token of tokens) {
      if (token.startsWith(keyword) && token.length <= keyword.length + 4) {
        score += 1;
        break;
      }
    }
  });

  return score;
}

function resolveChatIntent(value, lang = "en") {
  const text = normalizeChatText(value);
  if (!text) return CHAT_FALLBACK;

  const ranked = CHAT_INTENTS.map((intent) => ({
    intent,
    score: scoreChatIntent(text, intent, lang),
  }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  if (!ranked.length) return CHAT_FALLBACK;
  return ranked[0].intent;
}

function detectChatLanguage(value, fallback = "en") {
  const raw = String(value || "");
  if (!raw.trim()) return fallback;

  if (/[\u0980-\u09FF]/.test(raw)) return "bn";
  if (/[\u0900-\u097F]/.test(raw)) return "hi";

  const text = normalizeChatText(raw);
  const tokens = new Set(text.split(" ").filter(Boolean));
  const hasPhrase = (phrase) =>
    phrase.includes(" ") ? text.includes(phrase) : tokens.has(phrase);

  if (tokens.has("english") || tokens.has("angrezi")) return "en";
  if (tokens.has("hindi")) return "hi";
  if (tokens.has("bangla") || tokens.has("bengali")) return "bn";

  // Score romanized hints instead of first-match: common words such as "bhai"
  // appear in both languages, so the stronger signal wins and a tie keeps the
  // visitor's current language.
  const bnScore = CHAT_LANG_HINTS.bn.filter(hasPhrase).length;
  const hiScore = CHAT_LANG_HINTS.hi.filter(hasPhrase).length;
  if (bnScore > hiScore) return "bn";
  if (hiScore > bnScore) return "hi";
  return fallback;
}

function guessBrowserChatLanguage() {
  const tags = String(
    Array.isArray(navigator.languages) && navigator.languages.length
      ? navigator.languages.join(",")
      : navigator.language || ""
  ).toLowerCase();

  if (/(^|,)(bn|beng)(-|,|$)/.test(tags)) return "bn";
  if (/(^|,)(hi|hin)(-|,|$)/.test(tags)) return "hi";
  return "en";
}

function loadChatLanguage() {
  try {
    const saved = sessionStorage.getItem(CHAT_LANG_STORAGE_KEY);
    if (saved && CHAT_LANG_LABELS[saved]) return saved;
  } catch (error) {
    // Storage can be blocked; fall back to the browser hint.
  }
  return guessBrowserChatLanguage();
}

function loadChatLanguageManual() {
  try {
    return sessionStorage.getItem(CHAT_LANG_MANUAL_KEY) === "1";
  } catch (error) {
    return false;
  }
}

function saveChatLanguageManual(value) {
  try {
    if (value) sessionStorage.setItem(CHAT_LANG_MANUAL_KEY, "1");
    else sessionStorage.removeItem(CHAT_LANG_MANUAL_KEY);
  } catch (error) {
    // Storage can be blocked; the in-memory flag still applies.
  }
}

function updateChatLanguageUi() {
  $$("[data-chat-lang]").forEach((button) => {
    const active = button.dataset.chatLang === chatLanguage;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });

  const ui = CHAT_LANG_UI[chatLanguage] || CHAT_LANG_UI.en;
  if (chatInput) chatInput.placeholder = ui.placeholder;
}

function setChatLanguage(lang, options = {}) {
  if (!CHAT_LANG_LABELS[lang]) return;
  const changed = lang !== chatLanguage;
  chatLanguage = lang;

  if (options.manual) {
    chatLanguageManual = true;
    saveChatLanguageManual(true);
  }

  try {
    sessionStorage.setItem(CHAT_LANG_STORAGE_KEY, chatLanguage);
  } catch (error) {
    // Storage can be blocked; the in-memory choice still applies.
  }

  updateChatLanguageUi();

  if (options.announce && changed) {
    const ui = CHAT_LANG_UI[chatLanguage];
    addChatMessage({ role: "bot", text: ui.changed, quick: ui.quick }, { type: true });
  }
}

function localizeChatReply(intent, lang = chatLanguage) {
  const base = intent && intent.id ? intent : CHAT_FALLBACK;
  if (lang === "en") return base;

  const translated = CHAT_TRANSLATIONS[base.id]?.[lang];
  if (!translated) return base;
  return { ...base, text: translated.text, quick: translated.quick };
}

function localizedGreeting() {
  const translated = CHAT_TRANSLATIONS.greeting?.[chatLanguage];
  if (!translated) return CHAT_GREETING;
  return { ...CHAT_GREETING, text: translated.text, quick: translated.quick };
}

function getChatActionHref(action) {
  const href = action?.href || "";
  const isWhatsApp = action?.channel === "whatsapp" || href.startsWith("https://wa.me/");

  if (!isWhatsApp) return href || "#contact";

  if (action.handoffRef && action.topic) {
    return href || buildChatWhatsAppUrl(action.handoffIntent || "fallback", "", action.handoffRef);
  }

  // Older saved histories already contain a prefill; leave it intact.
  if (href && /[?&]text=/.test(href)) return href;

  const intentId = action.handoffIntent || "fallback";
  const topic = CHAT_WHATSAPP_TOPICS[intentId] || CHAT_WHATSAPP_TOPICS.fallback;
  action.handoffRef = makeChatHandoffRef();
  action.topic = topic;
  action.handoffIntent = intentId;
  rememberChatHandoff({ ref: action.handoffRef, topic, at: new Date().toISOString() });
  return buildChatWhatsAppUrl(intentId, "", action.handoffRef);
}

function scrollChatToBottom() {
  if (chatMessagesEl) chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
}

function typeChatText(element, fullText, token) {
  return new Promise((resolve) => {
    const text = String(fullText || "");
    if (!text) {
      resolve(true);
      return;
    }

    const total = text.length;
    const duration = Math.min(2800, Math.max(520, total * 12));
    const start = performance.now();
    let shown = 0;
    let lastTick = 0;
    let lastFrameAt = start;
    let finished = false;
    let watchdog = 0;

    const finish = (result) => {
      if (finished) return;
      finished = true;
      window.clearInterval(watchdog);
      element.textContent = text;
      resolve(result);
    };

    const frame = (now) => {
      if (finished) return;
      lastFrameAt = now;
      if (token !== chatTypeToken) {
        finish(false);
        return;
      }

      const progress = Math.min(1, (now - start) / duration);
      const count = Math.floor(progress * total);
      if (count > shown) {
        element.textContent = text.slice(0, count);
        shown = count;
        scrollChatToBottom();
        if (now - lastTick >= 48) {
          lastTick = now;
          playChatTypingTick();
        }
      }

      if (progress < 1) {
        window.requestAnimationFrame(frame);
      } else {
        finish(true);
      }
    };

    // Background or occluded panes can pause animation frames. If no frame has
    // arrived for a while, reveal the full text instead of leaving it blank;
    // normal typing keeps its full duration.
    watchdog = window.setInterval(() => {
      if (finished) {
        window.clearInterval(watchdog);
        return;
      }
      if (performance.now() - lastFrameAt > 600) finish(true);
    }, 220);
    window.requestAnimationFrame(frame);
  });
}

function renderChatMessage(message, options = {}) {
  if (!chatMessagesEl) return Promise.resolve(false);

  const bubble = document.createElement("div");
  bubble.className = `chat-message is-${message.role === "user" ? "user" : "bot"}`;

  const body = document.createElement("span");
  body.className = "chat-text";
  body.textContent = message.text;
  bubble.append(body);

  const extras = document.createElement("div");
  extras.className = "chat-extras";

  if (Array.isArray(message.actions) && message.actions.length) {
    const actions = document.createElement("div");
    actions.className = "chat-actions";

    message.actions.forEach((action) => {
      if (!action?.label) return;
      const link = document.createElement("a");
      const resolvedHref = getChatActionHref(action);
      const isWhatsApp = action.channel === "whatsapp" || resolvedHref.startsWith("https://wa.me/");
      link.className = "chat-action";
      link.href = resolvedHref;
      link.textContent = action.label;

      if (action.service) link.dataset.serviceLink = action.service;
      if (action.external) {
        link.target = "_blank";
        link.rel = "noopener";
      }
      if (isWhatsApp) {
        link.title = action.topic
          ? `WhatsApp — topic added automatically: ${action.topic}`
          : "WhatsApp";
        link.addEventListener("click", () => logChatHandoff(action));
      }
      if (action.guide) {
        link.addEventListener("click", (event) => {
          event.preventDefault();
          closeChatWidget();
          const card = document.getElementById(`guide-${action.guide}`);
          if (!card) {
            window.location.hash = "#fix-guides";
            return;
          }
          // The visitor may have filtered the grid earlier; reveal this card.
          const search = document.getElementById("guideSearch");
          if (search && search.value) search.value = "";
          if (typeof guideFilter !== "undefined") guideFilter = "all";
          $$("[data-guide-filter]").forEach((chip) => {
            chip.setAttribute("aria-pressed", String(chip.dataset.guideFilter === "all"));
          });
          if (typeof filterFixGuides === "function") filterFixGuides();
          card.open = true;
          window.requestAnimationFrame(() => {
            card.scrollIntoView({ behavior: "instant", block: "center" });
          });
        });
      } else if (action.href?.startsWith("#")) {
        link.addEventListener("click", () => closeChatWidget());
      }
      actions.append(link);
    });

    if (actions.childElementCount) extras.append(actions);
  }

  const whatsappAction = (message.actions || []).find(
    (action) => action?.topic && (action.channel === "whatsapp" || action.href?.startsWith("https://wa.me/"))
  );

  if (whatsappAction) {
    const topic = document.createElement("p");
    topic.className = "chat-topic";
    topic.textContent = `Topic added by the site: ${whatsappAction.topic}`;
    if (whatsappAction.handoffRef) topic.textContent += ` · Ref ${whatsappAction.handoffRef}`;
    topic.title =
      "The site adds this topic to the WhatsApp message. WhatsApp still lets the sender edit the message text.";
    extras.append(topic);
  }

  const shouldType = options.type === true && message.role !== "user" && !prefersReducedMotion;
  const appendExtras = () => {
    if (extras.childElementCount) bubble.append(extras);
    scrollChatToBottom();
  };

  if (!shouldType) {
    appendExtras();
    chatMessagesEl.append(bubble);
    scrollChatToBottom();
    return Promise.resolve(true);
  }

  chatTypeToken += 1;
  const token = chatTypeToken;
  body.textContent = "";
  bubble.classList.add("is-typing");
  bubble.setAttribute("aria-live", "off");
  chatMessagesEl.append(bubble);
  scrollChatToBottom();

  return typeChatText(body, message.text, token).then((finished) => {
    bubble.classList.remove("is-typing");
    bubble.removeAttribute("aria-live");
    if (!finished) body.textContent = message.text;
    appendExtras();
    return finished;
  });
}

function setChatQuickReplies(labels) {
  if (!chatQuickEl) return;
  chatQuickEl.replaceChildren();

  (labels || []).slice(0, 5).forEach((label) => {
    const button = document.createElement("button");
    button.className = "chat-quick-btn";
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", () => {
      primeChatAudio();
      sendChatMessage(label);
    });
    chatQuickEl.append(button);
  });
}

function loadChatHistory() {
  try {
    const raw = sessionStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((message) => message && typeof message.text === "string")
      .slice(-CHAT_HISTORY_LIMIT);
  } catch (error) {
    return [];
  }
}

function saveChatHistory() {
  try {
    sessionStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(chatHistory.slice(-CHAT_HISTORY_LIMIT)));
  } catch (error) {
    // Storage can be blocked in private or restricted browsing; the chat still works in memory.
  }
}

function makeChatSessionId() {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(10);

  if (window.crypto && typeof window.crypto.getRandomValues === "function") {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }

  let suffix = "";
  bytes.forEach((byte) => {
    suffix += alphabet[byte % alphabet.length];
  });
  return `CS-${suffix}`;
}

function getChatSessionId() {
  try {
    const saved = sessionStorage.getItem(CHAT_SESSION_KEY);
    if (saved && /^CS-[A-Z0-9-]{6,50}$/i.test(saved)) return saved;
    const id = makeChatSessionId();
    sessionStorage.setItem(CHAT_SESSION_KEY, id);
    return id;
  } catch (error) {
    return makeChatSessionId();
  }
}

function buildChatAiHistory() {
  return chatHistory
    .slice(-CHAT_AI_HISTORY_LIMIT)
    .map((message) => ({
      role: message.role === "user" ? "user" : "model",
      text: String(message.text || "").slice(0, 1000),
    }))
    .filter((message) => message.text);
}

function waitChatDelay(ms) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, Math.max(0, ms));
  });
}

/**
 * Asks the Apps Script endpoint for an AI-written reply. The endpoint holds the
 * model key server-side. Any missing endpoint, timeout, HTTP error or empty
 * reply resolves to "" so the caller keeps the built-in local answer.
 */
async function requestChatAiReply(lang = chatLanguage) {
  if (!FORM_ENDPOINT) return "";

  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timeout = controller
    ? window.setTimeout(() => controller.abort(), CHAT_AI_TIMEOUT_MS)
    : 0;

  try {
    const response = await fetch(FORM_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
        Accept: "application/json",
      },
      body: JSON.stringify({
        type: "chat",
        sessionId: getChatSessionId(),
        language: lang,
        page: window.location.href.split("#")[0],
        history: buildChatAiHistory(),
      }),
      redirect: "follow",
      signal: controller ? controller.signal : undefined,
    });

    const text = await response.text();
    let result = null;
    try {
      result = text ? JSON.parse(text) : null;
    } catch (error) {
      result = null;
    }

    if (!response.ok || !result) return "";
    if (result.ok === false || result.success === false) return "";

    const reply = typeof result.reply === "string" ? result.reply.trim() : "";
    return reply.slice(0, 1600);
  } catch (error) {
    return "";
  } finally {
    if (timeout) window.clearTimeout(timeout);
  }
}

let chatHistory = [];
let chatBusy = false;
let chatRequestSeq = 0;
let chatLanguage = "en";
let chatLanguageManual = false;
let chatTypeToken = 0;
let chatSoundEnabled = true;
let chatAudioContext = null;

function loadChatSound() {
  try {
    const saved = localStorage.getItem(CHAT_SOUND_STORAGE_KEY);
    if (saved === "off") return false;
    if (saved === "on") return true;
  } catch (error) {
    // Storage can be blocked; typing sound stays on by default.
  }
  return true;
}

function saveChatSound() {
  try {
    localStorage.setItem(CHAT_SOUND_STORAGE_KEY, chatSoundEnabled ? "on" : "off");
  } catch (error) {
    // Storage can be blocked; the in-memory choice still applies.
  }
}

function updateChatSoundUi() {
  if (!chatSound) return;
  chatSound.setAttribute("aria-pressed", String(chatSoundEnabled));
  const label = chatSoundEnabled ? "Mute typing sound" : "Turn typing sound on";
  chatSound.setAttribute("aria-label", label);
  chatSound.title = label;
}

function setChatSound(enabled) {
  chatSoundEnabled = Boolean(enabled);
  saveChatSound();
  updateChatSoundUi();
  if (chatSoundEnabled) primeChatAudio();
}

function primeChatAudio() {
  if (!chatSoundEnabled || prefersReducedMotion) return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  try {
    if (!chatAudioContext) chatAudioContext = new AudioCtx();
    if (chatAudioContext.state === "suspended") {
      chatAudioContext.resume().catch(() => {});
    }
  } catch (error) {
    chatAudioContext = null;
  }
}

function playChatTypingTick() {
  if (!chatSoundEnabled || prefersReducedMotion) return;
  if (!chatAudioContext || chatAudioContext.state !== "running") return;

  try {
    const now = chatAudioContext.currentTime;
    const osc = chatAudioContext.createOscillator();
    const gain = chatAudioContext.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(820 + Math.random() * 260, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.014, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
    osc.connect(gain).connect(chatAudioContext.destination);
    osc.start(now);
    osc.stop(now + 0.035);
  } catch (error) {
    // Audio is decoration; never let it interrupt the chat.
  }
}

function addChatMessage(message, options = {}) {
  const normalized = {
    role: message.role === "user" ? "user" : "bot",
    text: String(message.text || "").slice(0, 2000),
    actions: Array.isArray(message.actions) ? message.actions.slice(0, 4) : [],
    quick: Array.isArray(message.quick) ? message.quick.slice(0, 5) : [],
  };

  chatHistory.push(normalized);
  chatHistory = chatHistory.slice(-CHAT_HISTORY_LIMIT);
  const rendered = renderChatMessage(normalized, { type: options.type === true });
  saveChatHistory();

  if (normalized.role === "bot") {
    rendered.then((finished) => {
      if (finished) setChatQuickReplies(normalized.quick);
    });
  }

  return rendered;
}

function showChatTyping() {
  hideChatTyping();
  if (!chatMessagesEl) return;

  const typing = document.createElement("div");
  typing.className = "chat-message is-bot";
  typing.id = "chatTyping";
  typing.setAttribute("aria-label", "Assistant is typing");
  typing.innerHTML = '<span class="chat-typing" aria-hidden="true"><span></span><span></span><span></span></span>';
  chatMessagesEl.append(typing);
  chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
}

function hideChatTyping() {
  $("#chatTyping")?.remove();
}

async function sendChatMessage(value) {
  if (!chatWidget || chatBusy) return;

  const text = String(value || "").trim().slice(0, 500);
  if (!text) return;

  const isFirstUserMessage = !chatHistory.some((message) => message.role === "user");

  chatBusy = true;
  chatRequestSeq += 1;
  const seq = chatRequestSeq;

  addChatMessage({ role: "user", text });
  setChatQuickReplies([]);
  if (chatInput) {
    chatInput.value = "";
    chatInput.focus({ preventScroll: true });
  }
  showChatTyping();

  try {
    // The first message of a new chat defaults to English unless it carries a
    // Bengali or Hindi signal. An explicit language choice always overrides that.
    const fallbackLang = isFirstUserMessage && !chatLanguageManual ? "en" : chatLanguage;
    const lang = detectChatLanguage(text, fallbackLang);
    if (lang !== chatLanguage) setChatLanguage(lang);

    const intent = resolveChatIntent(text, lang);
    const guide = matchFixGuide(text, lang);
    const localReply = guide ? buildGuideReply(guide, lang) : localizeChatReply(intent, lang);
    const startedAt = Date.now();

    let aiText = "";
    try {
      aiText = await requestChatAiReply(lang);
    } catch (error) {
      aiText = "";
    }

    // A reset or a newer message replaced this request; drop the stale reply.
    if (seq !== chatRequestSeq) return;

    const minDelay = aiText ? 260 : Math.min(850, 380 + text.length * 8);
    const elapsed = Date.now() - startedAt;
    if (elapsed < minDelay) await waitChatDelay(minDelay - elapsed);
    if (seq !== chatRequestSeq) return;

    hideChatTyping();
    await addChatMessage(
      {
        role: "bot",
        text: aiText || localReply.text,
        actions: prepareChatActions(localReply.actions, localReply.id || "fallback", text),
        quick: localReply.quick,
      },
      { type: true }
    );
  } finally {
    if (seq === chatRequestSeq) chatBusy = false;
  }
}

function openChatWidget() {
  if (!chatPanel || !chatLauncher) return;
  chatPanel.hidden = false;
  chatLauncher.setAttribute("aria-expanded", "true");
  window.requestAnimationFrame(() => {
    chatInput?.focus({ preventScroll: true });
    if (chatMessagesEl) chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
  });
}

function closeChatWidget() {
  if (!chatPanel || !chatLauncher) return;
  chatPanel.hidden = true;
  chatLauncher.setAttribute("aria-expanded", "false");
  chatLauncher.focus({ preventScroll: true });
}

function resetChatWidget() {
  chatRequestSeq += 1;
  chatTypeToken += 1;
  chatBusy = false;
  hideChatTyping();
  chatHistory = [];
  chatHandoffSent.clear();
  try {
    sessionStorage.removeItem(CHAT_HANDOFF_LOG_KEY);
    sessionStorage.removeItem(CHAT_HANDOFF_SENT_KEY);
    sessionStorage.removeItem(CHAT_SESSION_KEY);
  } catch (error) {
    // Storage can be blocked; the in-memory chat still resets.
  }
  saveChatHistory();
  if (chatMessagesEl) chatMessagesEl.replaceChildren();
  addChatMessage(localizedGreeting(), { type: true });
}

function initChatWidget() {
  if (!chatWidget || !chatLauncher || !chatPanel) return;

  chatLanguage = loadChatLanguage();
  chatLanguageManual = loadChatLanguageManual();
  chatSoundEnabled = loadChatSound();
  updateChatLanguageUi();
  updateChatSoundUi();

  chatHistory = loadChatHistory();
  chatHistory.forEach((message) => renderChatMessage(message));

  if (!chatHistory.length) {
    addChatMessage(localizedGreeting(), { type: true });
  } else {
    const lastBot = [...chatHistory].reverse().find((message) => message.role === "bot");
    setChatQuickReplies(lastBot?.quick || localizedGreeting().quick);
    if (chatMessagesEl) chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
  }

  chatLanguageEl?.addEventListener("click", (event) => {
    const button = event.target.closest?.("[data-chat-lang]");
    if (!button) return;
    primeChatAudio();
    setChatLanguage(button.dataset.chatLang, { announce: true, manual: true });
  });

  chatSound?.addEventListener("click", () => {
    setChatSound(!chatSoundEnabled);
  });

  chatLauncher.addEventListener("click", () => {
    primeChatAudio();
    if (chatPanel.hidden) openChatWidget();
    else closeChatWidget();
  });

  chatClose?.addEventListener("click", closeChatWidget);
  chatClear?.addEventListener("click", resetChatWidget);

  chatForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    primeChatAudio();
    sendChatMessage(chatInput?.value || "");
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !chatPanel.hidden) closeChatWidget();
  });
}

/* ------------------------------------------------------------
   Fix-guide library
   ------------------------------------------------------------ */

let guideFilter = "all";

function getGuideCategoryLabel(id) {
  return FIX_GUIDE_CATEGORIES.find((category) => category.id === id)?.label || "Fix guide";
}

function guideSearchText(guide) {
  const localized = ["bn", "hi"].flatMap((lang) => {
    const locale = guide.locale?.[lang];
    const keywords = FIX_GUIDE_LOCALE_KEYWORDS[guide.id]?.[lang] || [];
    return locale ? [locale.title, locale.summary, ...(locale.checks || []), ...keywords] : keywords;
  });

  return normalizeChatText(
    [guide.title, guide.summary, ...guide.keywords, getGuideCategoryLabel(guide.category), ...localized].join(" ")
  );
}

function buildGuideCard(guide) {
  const card = document.createElement("details");
  card.className = "guide-card";
  card.id = `guide-${guide.id}`;
  card.dataset.guideCategory = guide.category;
  card.dataset.guideSearch = guideSearchText(guide);

  const summary = document.createElement("summary");
  const top = document.createElement("span");
  top.className = "guide-card-top";

  const category = document.createElement("span");
  category.className = "guide-cat";
  category.textContent = getGuideCategoryLabel(guide.category);

  const plus = document.createElement("span");
  plus.className = "guide-plus";
  plus.setAttribute("aria-hidden", "true");
  top.append(category, plus);

  const title = document.createElement("span");
  title.className = "guide-title";
  title.textContent = guide.title;

  const description = document.createElement("span");
  description.className = "guide-summary";
  description.textContent = guide.summary;

  summary.append(top, title, description);

  const body = document.createElement("div");
  body.className = "guide-body";

  const checksBlock = document.createElement("div");
  checksBlock.className = "guide-block";
  const checksTitle = document.createElement("h4");
  checksTitle.textContent = "Quick checks";
  const checksList = document.createElement("ul");
  checksList.className = "guide-checks";
  guide.checks.forEach((check) => {
    const item = document.createElement("li");
    item.textContent = check;
    checksList.append(item);
  });
  checksBlock.append(checksTitle, checksList);

  const stepsBlock = document.createElement("div");
  stepsBlock.className = "guide-block";
  const stepsTitle = document.createElement("h4");
  stepsTitle.textContent = "Advanced steps";
  const stepsList = document.createElement("ol");
  stepsList.className = "guide-steps";
  guide.steps.forEach((step) => {
    const item = document.createElement("li");
    item.textContent = step;
    stepsList.append(item);
  });
  stepsBlock.append(stepsTitle, stepsList);

  const actions = document.createElement("div");
  actions.className = "guide-actions";

  const request = document.createElement("a");
  request.className = "btn btn-small btn-primary";
  request.href = "#contact";
  request.dataset.serviceLink = "Software & Hardware Diagnostics";
  request.textContent = "Book a diagnostic";

  const whatsapp = document.createElement("a");
  whatsapp.className = "btn btn-small btn-ghost";
  whatsapp.href = buildChatWhatsAppUrl("guide", `I need help with: ${guide.title}`);
  whatsapp.target = "_blank";
  whatsapp.rel = "noopener";
  whatsapp.textContent = "WhatsApp";

  actions.append(request, whatsapp);
  body.append(checksBlock, stepsBlock, actions);
  card.append(summary, body);
  return card;
}

function filterFixGuides() {
  const grid = $("#guidesGrid");
  if (!grid) return;

  const query = normalizeChatText($("#guideSearch")?.value || "");
  let visible = 0;

  $$(".guide-card", grid).forEach((card) => {
    const categoryMatch = guideFilter === "all" || card.dataset.guideCategory === guideFilter;
    const searchMatch = !query || card.dataset.guideSearch.includes(query);
    const show = categoryMatch && searchMatch;
    card.hidden = !show;
    if (show) visible += 1;
  });

  const count = $("#guideCount");
  if (count) count.textContent = `${visible} guide${visible === 1 ? "" : "s"}`;

  const empty = $("#guidesEmpty");
  if (empty) empty.hidden = visible !== 0;
}

function renderFixGuides() {
  const grid = $("#guidesGrid");
  if (!grid) return;

  const fragment = document.createDocumentFragment();
  FIX_GUIDES.forEach((guide) => fragment.append(buildGuideCard(guide)));
  grid.replaceChildren(fragment);

  const filters = $("#guideFilters");
  if (filters && !filters.childElementCount) {
    FIX_GUIDE_CATEGORIES.forEach((category) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "guide-filter";
      button.dataset.guideFilter = category.id;
      button.textContent = category.label;
      button.setAttribute("aria-pressed", String(category.id === guideFilter));
      button.addEventListener("click", () => {
        guideFilter = category.id;
        $$("[data-guide-filter]", filters).forEach((chip) => {
          chip.setAttribute("aria-pressed", String(chip.dataset.guideFilter === guideFilter));
        });
        filterFixGuides();
      });
      filters.append(button);
    });
  }

  filterFixGuides();
}

function initFixGuides() {
  const grid = $("#guidesGrid");
  if (!grid) return;
  renderFixGuides();
  $("#guideSearch")?.addEventListener("input", filterFixGuides);
}

/* ------------------------------------------------------------
   Platform deep-scan tabs and scan shortcuts
   ------------------------------------------------------------ */

function activateDeviceCheck(name, focusTab = false) {
  const tabs = $$("[data-device-tab]");
  const panels = $$("[data-device-panel]");
  if (!tabs.length) return;

  const hasMatch = tabs.some((tab) => tab.dataset.deviceTab === name);
  const target = hasMatch ? name : "health";

  tabs.forEach((tab) => {
    const active = tab.dataset.deviceTab === target;
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
    if (active && focusTab) tab.focus();
  });

  panels.forEach((panel) => {
    panel.hidden = panel.dataset.devicePanel !== target;
  });
}

const DEFERRED_SECTION_SELECTOR = [
  ".services-section",
  ".builds-section",
  ".security-section",
  ".health-section",
  ".speed-section",
  ".process-section",
  ".recovery-section",
  ".reviews-section",
  ".guides-section",
  ".faq-section",
  ".contact-section",
].join(",");

function markDeferredAbove(target) {
  $$(".is-anchor-above").forEach((section) => section.classList.remove("is-anchor-above"));

  $$(DEFERRED_SECTION_SELECTOR).forEach((section) => {
    if (section === target || section.contains(target)) return;

    const position = section.compareDocumentPosition(target);
    if (position & Node.DOCUMENT_POSITION_FOLLOWING) {
      section.classList.add("is-anchor-above");
    }
  });
}

function resolveAnchorJump(target, behavior = "instant") {
  if (!target) return;

  let jumped = false;
  const jump = () => {
    if (jumped) return;
    jumped = true;
    target.scrollIntoView({ behavior, block: "start" });

    // Deferred sections just above the target may still be placeholders when
    // the jump happens. Keep the resolving class on (collapsing the sections
    // again would move the target) and correct late drift as they render.
    let userMoved = false;
    const cancelUser = () => {
      userMoved = true;
    };
    window.addEventListener("wheel", cancelUser, { passive: true, once: true });
    window.addEventListener("touchstart", cancelUser, { passive: true, once: true });
    window.addEventListener("keydown", cancelUser, { once: true });

    const expectedTop =
      parseFloat(window.getComputedStyle(document.documentElement).scrollPaddingTop) || 0;

    const correct = (tolerance) => {
      if (userMoved) return;
      // scrollIntoView honours scroll-padding-top for the sticky header, so only
      // the drift beyond that expected offset needs correcting.
      const delta = target.getBoundingClientRect().top - expectedTop;
      if (Math.abs(delta) > tolerance) {
        // Force an instant correction even when the page styles smooth scrolling.
        window.scrollBy({ top: delta, behavior: "instant" });
      }
    };

    window.setTimeout(() => correct(4), behavior === "smooth" ? 700 : 500);
    window.setTimeout(() => correct(6), 1500);

    // Late web-font swaps can change the height of the sections above the
    // target. Re-anchor once fonts and the full page have settled.
    const jumpedAt = performance.now();
    const settle = () => {
      if (userMoved || performance.now() - jumpedAt > 8000) return;
      correct(6);
    };
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => window.setTimeout(settle, 60));
    }
    window.addEventListener("load", () => window.setTimeout(settle, 80), { once: true });
  };

  // A background or occluded tab can pause animation frames, so the timer keeps
  // the jump from being skipped entirely.
  window.requestAnimationFrame(jump);
  window.setTimeout(jump, 80);
}

function scrollToPageSection(hash, behavior = "instant") {
  if (!hash || hash === "#" || hash === "#top") return false;
  const id = hash.replace(/^#/, "");
  if (!id) return false;

  const target = document.getElementById(id);
  if (!target) return false;

  markDeferredAbove(target);
  document.documentElement.classList.add("is-resolving-anchor");
  resolveAnchorJump(target, behavior);
  return true;
}

function initDeviceCheckTabs() {
  const tabs = $$("[data-device-tab]");
  if (!tabs.length) return;

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activateDeviceCheck(tab.dataset.deviceTab));
    tab.addEventListener("keydown", (event) => {
      let nextIndex = null;

      if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
      else if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === "Home") nextIndex = 0;
      else if (event.key === "End") nextIndex = tabs.length - 1;

      if (nextIndex == null) return;
      event.preventDefault();
      activateDeviceCheck(tabs[nextIndex].dataset.deviceTab, true);
    });
  });

  const scrollToDeviceSection = () => {
    const section = document.getElementById("health");
    if (!section) return;

    // The class stays on for this page view. Removing it would collapse the
    // sections above and shift the device section away from the viewport top.
    markDeferredAbove(section);
    document.documentElement.classList.add("is-resolving-anchor");
    resolveAnchorJump(section, "instant");
  };

  const syncFromHash = () => {
    const hash = window.location.hash;
    if (hash === "#security-check" || hash === "#health") {
      activateDeviceCheck(hash === "#security-check" ? "security" : "health");

      // The panel starts hidden during document parsing, so the browser cannot
      // scroll to its anchor on first load. Render the deferred sections first,
      // then jump once so the target lands at its real height.
      scrollToDeviceSection();
      return;
    }

    if (hash) scrollToPageSection(hash, "instant");
  };

  syncFromHash();
  window.addEventListener("hashchange", syncFromHash);

  document.addEventListener("click", (event) => {
    const link = event.target.closest?.('a[href="#health"], a[href="#security-check"]');
    if (!link) return;

    event.preventDefault();
    const hash = link.getAttribute("href");
    activateDeviceCheck(hash === "#security-check" ? "security" : "health");

    // Update the address without triggering a second native scroll to the
    // hidden panel; keep the tab strip visible at the top of the section.
    if (window.history?.pushState) window.history.pushState(null, "", hash);
    else window.location.hash = hash;
    scrollToDeviceSection();
  });

  // Deferred sections can change height after they render, so a native anchor
  // jump can land far below or above the target. Resolve in-page anchors with
  // every section above the target rendered first.
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented) return;

    const link = event.target.closest?.('a[href^="#"]');
    if (!link || link.classList.contains("skip-link")) return;

    const hash = link.getAttribute("href");
    if (!hash || hash === "#" || hash === "#top") return;
    if (hash === "#health" || hash === "#security-check") return;
    if (!document.getElementById(hash.slice(1))) return;

    event.preventDefault();
    if (window.history?.pushState) window.history.pushState(null, "", hash);
    else window.location.hash = hash;
    scrollToPageSection(hash, "instant");
  });
}

function activatePlatform(group, name, focusTab = false) {
  const tabs = $$("[data-platform-tab]", group);
  const panels = $$("[data-platform-panel]", group);
  if (!tabs.length) return;

  const hasMatch = tabs.some((tab) => tab.dataset.platformTab === name);
  const target = hasMatch ? name : tabs[0].dataset.platformTab;

  tabs.forEach((tab) => {
    const active = tab.dataset.platformTab === target;
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
    if (active && focusTab) tab.focus();
  });

  panels.forEach((panel) => {
    panel.hidden = panel.dataset.platformPanel !== target;
  });
}

function initPlatformSwitches() {
  const detected = detectPlatform();

  $$("[data-platform-switch]").forEach((group) => {
    const tabs = $$("[data-platform-tab]", group);
    if (!tabs.length) return;

    tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => activatePlatform(group, tab.dataset.platformTab));
      tab.addEventListener("keydown", (event) => {
        let nextIndex = null;

        if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
        else if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === "Home") nextIndex = 0;
        else if (event.key === "End") nextIndex = tabs.length - 1;

        if (nextIndex == null) return;
        event.preventDefault();
        activatePlatform(group, tabs[nextIndex].dataset.platformTab, true);
      });
    });

    activatePlatform(group, detected);
  });
}

function initScanShortcuts() {
  $$("[data-run-scan]").forEach((button) => {
    button.addEventListener("click", () => {
      const isSecurity = button.dataset.runScan === "security";
      activateDeviceCheck(isSecurity ? "security" : "health");
      const id = isSecurity ? "runLoopholeScan" : "runHealthScan";
      const target = document.getElementById(id);
      if (!target) return;
      target.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "center",
      });
      if (!target.disabled) target.click();
    });
  });
}

initDeviceCheckTabs();
initPlatformSwitches();
initScanShortcuts();
initFixGuides();
initChatWidget();
