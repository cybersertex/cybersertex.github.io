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
      payload.message.length > limit ? `${payload.message.slice(0, limit).trimEnd()}...` : payload.message;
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
    if (label) label.textContent = "Sending request...";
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
  return value.length > maxLength ? `${value.slice(0, maxLength - 1)}...` : value;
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
    progress: "Reading processor and memory...",
    run: checkProcessor,
  },
  {
    id: "memory",
    label: "Memory",
    weight: 1.2,
    progress: "Reading processor and memory...",
    run: checkMemory,
  },
  {
    id: "graphics",
    label: "Graphics",
    weight: 0.9,
    progress: "Checking graphics acceleration...",
    run: checkGraphics,
  },
  {
    id: "responsiveness",
    label: "Responsiveness",
    weight: 1.2,
    progress: "Measuring frame pacing...",
    run: checkResponsiveness,
  },
  {
    id: "network",
    label: "Network",
    weight: 0.7,
    progress: "Checking the connection...",
    run: checkNetwork,
  },
  {
    id: "battery",
    label: "Battery",
    weight: 0.6,
    progress: "Checking battery and storage...",
    run: checkBattery,
  },
  {
    id: "storage",
    label: "Storage quota",
    weight: 0.8,
    progress: "Checking battery and storage...",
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
  if (healthVerdict) healthVerdict.textContent = "Scanning...";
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
    if (label) label.textContent = "Scanning...";
  }
  if (healthProgress) healthProgress.hidden = false;
  if (healthResult) {
    healthResult.classList.add("is-scanning");
    healthResult.setAttribute("aria-busy", "true");
  }

  setHealthProgress(4, "Starting local scan...");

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

    setHealthProgress(100, "Compiling your report...");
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
    progress: "Checking the connection security...",
    run: loopholeCheckSecureContext,
  },
  {
    id: "mixed",
    label: "Mixed content",
    weight: 1.3,
    progress: "Looking for insecure resources...",
    run: loopholeCheckMixedContent,
  },
  {
    id: "webrtc",
    label: "WebRTC leak",
    weight: 1.3,
    progress: "Probing WebRTC for local addresses...",
    run: loopholeCheckWebRtc,
  },
  {
    id: "third-party",
    label: "Third-party code",
    weight: 0.8,
    progress: "Tracing external scripts and styles...",
    run: loopholeCheckThirdParty,
  },
  {
    id: "frames",
    label: "Embedded frames",
    weight: 1,
    progress: "Auditing embedded frames...",
    run: loopholeCheckFrames,
  },
  {
    id: "cookies",
    label: "Readable cookies",
    weight: 0.8,
    progress: "Checking script-readable cookies...",
    run: loopholeCheckCookies,
  },
  {
    id: "privacy",
    label: "Privacy signals",
    weight: 0.4,
    progress: "Reading privacy preferences...",
    run: loopholeCheckPrivacySignals,
  },
  {
    id: "freshness",
    label: "Browser freshness",
    weight: 1.1,
    progress: "Checking browser and OS age...",
    run: loopholeCheckFreshness,
  },
  {
    id: "fingerprint",
    label: "Fingerprint surface",
    weight: 0.5,
    progress: "Measuring the fingerprint surface...",
    run: loopholeCheckFingerprint,
  },
  {
    id: "service-worker",
    label: "Service worker",
    weight: 0.7,
    progress: "Checking service worker control...",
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
  if (loopholeVerdict) loopholeVerdict.textContent = "Scanning...";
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
    if (label) label.textContent = "Scanning...";
  }
  if (loopholeProgress) loopholeProgress.hidden = false;
  if (loopholeResult) {
    loopholeResult.classList.add("is-scanning");
    loopholeResult.setAttribute("aria-busy", "true");
  }

  setLoopholeProgress(4, "Starting exposure scan...");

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

    setLoopholeProgress(100, "Compiling your exposure report...");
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
  if (speedVerdict) speedVerdict.textContent = "Testing this connection...";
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
    if (label) label.textContent = "Testing...";
  }
  if (speedProgress) speedProgress.hidden = false;
  if (speedVerdictCard) speedVerdictCard.setAttribute("aria-busy", "true");

  setSpeedStatus("TESTING", "is-running");
  setSpeedProgress(3, "Checking latency...");

  try {
    if (!navigator.onLine) {
      throw new Error("This device appears to be offline.");
    }

    const latency = await measureSpeedLatency();
    speedState.latency = latency.latency;
    speedState.jitter = latency.jitter;
    if (speedLatencyValue) speedLatencyValue.textContent = String(latency.latency);
    if (speedJitterValue) speedJitterValue.textContent = String(latency.jitter);

    setSpeedProgress(12, "Warming up download...");
    if (speedDownloadNote) {
      speedDownloadNote.textContent = `Opening ${SPEED_STREAMS} parallel download streams...`;
    }
    const warmupDownload = await measureSpeedDownload(SPEED_DOWNLOAD_WARMUP, null);
    addSpeedData(warmupDownload.bytes);

    const downloadBytes = pickSpeedPayload(
      warmupDownload.mbps,
      SPEED_DOWNLOAD_MIN,
      SPEED_DOWNLOAD_MAX
    );

    setSpeedProgress(24, "Measuring download...");
    if (speedDownloadNote) {
      speedDownloadNote.textContent = `Downloading ${formatBytes(
        downloadBytes
      )} across ${SPEED_STREAMS} streams...`;
    }
    const downloadMeter = $(".speed-meter-down");

    const download = await measureSpeedDownload(downloadBytes, (progress, mbps) => {
      setSpeedReadout(speedDownloadValue, speedDownloadBar, speedDownloadTrack, mbps);
      if (downloadMeter) downloadMeter.classList.add("is-active");
      if (speedDownloadNote) {
        speedDownloadNote.textContent = `Downloading... ${Math.round(progress * 100)}% of ${formatBytes(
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
    setSpeedProgress(58, "Warming up upload...");

    if (speedUploadNote) {
      speedUploadNote.textContent = `Opening ${SPEED_STREAMS} parallel upload streams...`;
    }
    const warmupUpload = await measureSpeedUpload(SPEED_UPLOAD_WARMUP, null);
    addSpeedData(warmupUpload.bytes);

    const uploadBytes = pickSpeedPayload(
      warmupUpload.mbps,
      SPEED_UPLOAD_MIN,
      SPEED_UPLOAD_MAX
    );

    setSpeedProgress(70, "Measuring upload...");
    if (speedUploadNote) {
      speedUploadNote.textContent = `Sending ${formatBytes(
        uploadBytes
      )} across ${SPEED_STREAMS} streams...`;
    }
    const uploadMeter = $(".speed-meter-up");

    const upload = await measureSpeedUpload(uploadBytes, (progress, mbps) => {
      setSpeedReadout(speedUploadValue, speedUploadBar, speedUploadTrack, mbps);
      if (uploadMeter) uploadMeter.classList.add("is-active");
      if (speedUploadNote) {
        speedUploadNote.textContent = `Uploading... ${Math.round(progress * 100)}% of ${formatBytes(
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

    setSpeedProgress(94, "Scoring the connection...");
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
  if (visitorIpV4) visitorIpV4.textContent = "Detecting...";
  if (visitorIpV6) visitorIpV6.textContent = "Detecting...";
  if (visitorIpType) visitorIpType.textContent = "Public IP addresses on this connection";
  if (visitorLocation) visitorLocation.textContent = "Detecting...";
  if (visitorRegion) visitorRegion.textContent = "Approximate, based on your network";
  if (visitorProvider) visitorProvider.textContent = "Detecting...";
  if (visitorOrg) visitorOrg.textContent = "ISP or organization";
  if (visitorVpn) {
    visitorVpn.hidden = false;
    visitorVpn.className = "visitor-vpn is-unknown";
  }
  if (visitorVpnBadge) visitorVpnBadge.textContent = "CHECK";
  if (visitorVpnTitle) visitorVpnTitle.textContent = "Checking for a VPN...";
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
  setVisitorStatus("Locating...", "is-loading");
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
    const visitorRecord = currentVisitorRecord();
    visitorCountResolvedIp = normalizeVisitorIp(visitorRecord?.ipv4) || normalizeVisitorIp(visitorRecord?.ipv6) || "";
    await logVisitorSnapshotToAdmin(visitorRecord);
    syncVisitorCount(true);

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
    syncVisitorCount();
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
   Visitor counter (IP-based)
   ------------------------------------------------------------ */

const VISITOR_COUNT_THROTTLE_MS = 5 * 60 * 1000;
const VISITOR_COUNT_TIMEOUT_MS = 10000;
const VISITOR_COUNT_API = "https://abacus.jasoncameron.dev";
const VISITOR_COUNT_NAMESPACE = "cybersertex-nabadwip";
const VISITOR_COUNT_TOTAL_KEY = "unique-visitors-ip";
const VISITOR_COUNT_TOTAL_FLAG = "cybersertex-counter-total-ip-v1";
const VISITOR_COUNT_DAY_FLAG = "cybersertex-counter-day-ip-v1";
const visitorCounter = $("#visitorCounter");
const visitorCountToday = $("#visitorCountToday");
const visitorCountNote = $("#visitorCountNote");
let visitorCountInFlight = false;
let visitorCountLastSync = 0;
let visitorCountResolvedIp = "";

function normalizeVisitorIp(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (/^unavailable$/i.test(raw) || /^detecting/i.test(raw) || /^not available$/i.test(raw)) return "";
  // Basic sanity check for IPv4/IPv6 characters.
  if (!/^[a-fA-F0-9:.]+$/.test(raw)) return "";
  return raw.toLowerCase();
}

function getVisitorIpForCount() {
  const direct = normalizeVisitorIp(visitorCountResolvedIp);
  if (direct) return direct;

  const ipv4 = normalizeVisitorIp(visitorIpV4?.textContent);
  const ipv6 = normalizeVisitorIp(visitorIpV6?.textContent);
  const ip = ipv4 || ipv6 || "";
  if (ip) visitorCountResolvedIp = ip;
  return ip;
}

async function hashVisitorValue(value) {
  const text = String(value || "");
  try {
    if (window.crypto?.subtle && window.isSecureContext) {
      const bytes = new TextEncoder().encode(text);
      const digest = await window.crypto.subtle.digest("SHA-256", bytes);
      return [...new Uint8Array(digest)]
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("")
        .slice(0, 32);
    }
  } catch (error) {
    // Fall through to a small non-crypto hash.
  }

  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `h${(hash >>> 0).toString(16)}${text.length.toString(16)}`;
}

async function getVisitorCountId() {
  const ip = getVisitorIpForCount();
  if (!ip) return "";
  return hashVisitorValue(`cybersertex-ip:${ip}`);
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

function easeOutCounter(t) {
  return 1 - Math.pow(1 - t, 3);
}

const counterCountUps = new WeakMap();

function countUpCounterValue(element, target, duration = 1100) {
  const end = Math.max(0, Math.round(Number(target) || 0));
  const running = counterCountUps.get(element);
  if (running) {
    if (running.raf) window.cancelAnimationFrame(running.raf);
    if (running.timeout) window.clearTimeout(running.timeout);
  }

  if (prefersReducedMotion || end <= 0) {
    animateCounterValue(element, end);
    return;
  }

  const start = performance.now();
  let last = -1;
  let finished = false;

  const finish = () => {
    if (finished) return;
    finished = true;
    const active = counterCountUps.get(element);
    if (active?.raf) window.cancelAnimationFrame(active.raf);
    if (active?.timeout) window.clearTimeout(active.timeout);
    counterCountUps.delete(element);
    animateCounterValue(element, end);
  };

  const tick = (now) => {
    if (finished) return;
    const progress = Math.min(1, (now - start) / duration);
    const value = Math.round(end * easeOutCounter(progress));
    if (value !== last) {
      animateCounterValue(element, value);
      last = value;
    }
    if (progress < 1) {
      const raf = window.requestAnimationFrame(tick);
      counterCountUps.set(element, { raf, timeout: counterCountUps.get(element)?.timeout });
    } else {
      finish();
    }
  };

  // Fallback: if rAF is throttled (background tab), don't leave the counter at 0.
  const timeout = window.setTimeout(finish, duration + 150);
  counterCountUps.set(element, { raf: 0, timeout });
  animateCounterValue(element, 0);
  const raf = window.requestAnimationFrame(tick);
  counterCountUps.set(element, { raf, timeout });
}

function renderVisitorCounter(total, today, visits) {
  if (!visitorCounter) return false;

  const totalNumber = Number(total);
  const todayNumber = Number.isFinite(Number(today)) && Number(today) >= 0 ? Math.round(Number(today)) : 0;
  const hasTotal = Number.isFinite(totalNumber) && totalNumber >= 1;
  if (!hasTotal && todayNumber < 0) return false;

  const firstReveal = !visitorCountToday?.dataset.countValue;
  const stopCountUp = (element) => {
    const running = counterCountUps.get(element);
    if (!running) return;
    if (typeof running === "number") {
      window.cancelAnimationFrame(running);
    } else {
      if (running.raf) window.cancelAnimationFrame(running.raf);
      if (running.timeout) window.clearTimeout(running.timeout);
    }
    counterCountUps.delete(element);
  };

  if (visitorCountToday) {
    if (firstReveal) countUpCounterValue(visitorCountToday, todayNumber, 900);
    else {
      stopCountUp(visitorCountToday);
      animateCounterValue(visitorCountToday, todayNumber);
    }
  }

  if (visitorCountNote) {
    const visitNumber = Number(visits);
    if (Number.isFinite(visitNumber) && visitNumber > 1) {
      visitorCountNote.textContent = `This IP has visited ${formatVisitorCount(visitNumber)} times. Counted by IP address.`;
    } else {
      visitorCountNote.textContent = "Counted by IP address. Updates automatically.";
    }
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
 * Built-in fallback for demo mode (no Apps Script endpoint). Counts by public
 * IP address: the same IP is counted once total and once per day. The IP is
 * hashed before being used in local dedupe keys.
 */
async function fetchPublicVisitorCount(signal) {
  const visitorId = await getVisitorCountId();
  if (!visitorId) {
    throw new Error("Waiting for visitor IP.");
  }

  const dayKey = visitorCountDayKey();
  const totalClaim = claimCounterHit(VISITOR_COUNT_TOTAL_FLAG, visitorId);
  const dayClaim = claimCounterHit(VISITOR_COUNT_DAY_FLAG, `${dayKey}:${visitorId}`);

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
  const visitorId = await getVisitorCountId();
  if (!visitorId) {
    throw new Error("Waiting for visitor IP.");
  }

  const response = await fetch(FORM_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain;charset=utf-8",
      Accept: "application/json",
    },
    body: JSON.stringify({
      type: "visitor-count",
      visitorId,
      ipHash: visitorId,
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
  // The count is IP-based, so the first sync happens after the visitor snapshot
  // resolves. These hooks keep it fresh after that.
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

function normalizeChatText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[\u0980-\u09FF\u0900-\u097F]/g, (m) => ` ${m} `)
    .replace(/[^a-z0-9\u0980-\u09FF\u0900-\u097F\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function detectChatLanguage(value, fallback = chatLanguage || "en") {
  const raw = String(value || "").trim();
  if (!raw) return fallback;

  // Strong script signals.
  if (/[\u0980-\u09FF]/.test(raw)) return "bn"; // Bengali script
  if (/[\u0900-\u097F]/.test(raw)) return "hi"; // Devanagari (Hindi)

  const text = normalizeChatText(raw);
  if (!text) return fallback || "en";
  const tokens = new Set(text.split(" ").filter(Boolean));
  const hasPhrase = (phrase) => {
    const p = normalizeChatText(phrase);
    return p.includes(" ") ? text.includes(p) : tokens.has(p);
  };

  // Explicit language requests.
  if (tokens.has("english") || tokens.has("ingreji") || tokens.has("angreji")) return "en";
  if (tokens.has("bangla") || tokens.has("bengali") || tokens.has("bn")) return "bn";
  if (tokens.has("hindi") || tokens.has("hn")) return "hi";

  const bnHints = (CHAT_LANG_HINTS && CHAT_LANG_HINTS.bn) || [];
  const hiHints = (CHAT_LANG_HINTS && CHAT_LANG_HINTS.hi) || [];
  const bnScore = bnHints.reduce((n, p) => n + (hasPhrase(p) ? 1 : 0), 0);
  const hiScore = hiHints.reduce((n, p) => n + (hasPhrase(p) ? 1 : 0), 0);

  if (bnScore > hiScore && bnScore > 0) return "bn";
  if (hiScore > bnScore && hiScore > 0) return "hi";
  // If user manually picked a language, keep it for ambiguous/roman text.
  if (chatLanguageManual && (chatLanguage === "bn" || chatLanguage === "hi" || chatLanguage === "en")) return chatLanguage;
  return fallback || "en";
}

// Native-script keywords so Bengali and Hindi questions match the right intent
// even when the user writes naturally instead of using English or romanized words.
const CHAT_NATIVE_KEYWORDS = {
  bn: {
    greeting: ["নমস্কার", "হ্যালো", "কেমন আছেন", "কেমন আছো", "সাহায্য"],
    hours: ["সময়", "সময়", "সময়সূচি", "কখন", "খোলা", "বন্ধ", "কতটার"],
    contact: ["যোগাযোগ", "ঠিকানা", "ফোন", "ইমেইল", "হোয়াটসঅ্যাপ", "হোয়াটসঅ্যাপ", "কোথায়", "কোথায়"],
    warranty: ["ওয়ারেন্টি", "ওয়ারেন্টি", "গ্যারান্টি"],
    repair: ["মেরামত", "ল্যাপটপ", "কম্পিউটার", "পাওয়ার", "পাওয়ার", "চালু", "ব্যাটারি", "চার্জ", "স্ক্রিন", "গরম", "খারাপ", "নষ্ট", "সমস্যা", "চিপ"],
    build: ["বিল্ড", "কাস্টম", "আপগ্রেড", "র‍্যাম", "গ্রাফিক্স", "কনফিগারেশন"],
    recovery: ["ডেটা", "রিকভারি", "মুছে", "হারিয়ে", "হারিয়ে", "ফাইল", "হার্ড ড্রাইভ"],
    security: ["নিরাপত্তা", "সিকিউরিটি", "হ্যাক", "ভাইরাস", "মালওয়্যার", "পাসওয়ার্ড", "ফিশিং"],
    software: ["সফটওয়্যার", "সফ্টওয়্যার", "অ্যাপ", "ওয়েবসাইট", "ওয়েবসাইট", "প্রোগ্রাম"],
    diagnostics: ["ডায়াগনস্টিক", "ডায়াগনস্টিক", "ইনস্টল", "ফরম্যাট", "ব্লু স্ক্রিন", "ড্রাইভার"],
    support: ["সাপোর্ট", "ওয়াইফাই", "ওয়াইফাই", "প্রিন্টার", "নেটওয়ার্ক", "সেটআপ"],
    accessories: ["অ্যাক্সেসরিজ", "পার্টস", "মনিটর", "কীবোর্ড", "মাউস"],
    speed: ["স্পিড", "ইন্টারনেট", "ডাউনলোড", "আপলোড", "পিং"],
    health: ["হেলথ চেক", "স্বাস্থ্য", "টেম্পারেচার", "স্টোরেজ"],
    guides: ["গাইড", "কীভাবে", "কিভাবে", "ধাপ"],
    process: ["প্রক্রিয়া", "প্রক্রিয়া", "কাজের ধাপ"],
    pricing: ["দাম", "খরচ", "কোট", "মূল্য", "কত টাকা"],
    turnaround: ["কত সময়", "কত সময়", "কত দিন", "জরুরি"],
    about: ["তুমি কে", "আপনি কে", "বট", "অ্যাসিস্ট্যান্ট"],
    human: ["মানুষ", "সরাসরি", "কথা বল"],
    thanks: ["ধন্যবাদ"],
    bye: ["বিদায়", "বিদেয়", "ভালো থাকবেন"],
  },
  hi: {
    greeting: ["नमस्ते", "नमस्कार", "हैलो", "कैसे हो", "कैसे हैं", "मदद"],
    hours: ["समय", "समय सारणी", "कब", "खुला", "बंद", "कितने बजे"],
    contact: ["संपर्क", "पता", "फ़ोन", "फोन", "ईमेल", "व्हाट्सएप", "कहाँ"],
    warranty: ["वारंटी", "गारंटी"],
    repair: ["मरम्मत", "लैपटॉप", "कंप्यूटर", "पावर", "चालू", "बैटरी", "चार्ज", "स्क्रीन", "गर्म", "खराब", "समस्या", "ठीक"],
    build: ["बिल्ड", "कस्टम", "अपग्रेड", "रैम", "ग्राफ़िक्स", "कॉन्फ़िगरेशन"],
    recovery: ["डेटा", "रिकवरी", "मिटा", "खो", "फ़ाइल", "हार्ड ड्राइव"],
    security: ["सुरक्षा", "हैक", "वायरस", "मैलवेयर", "पासवर्ड", "फ़िशिंग"],
    software: ["सॉफ़्टवेयर", "सॉफ्टवेयर", "ऐप", "वेबसाइट", "प्रोग्राम"],
    diagnostics: ["डायग्नोस्टिक", "इंस्टॉल", "फ़ॉर्मैट", "ब्लू स्क्रीन", "ड्राइवर"],
    support: ["सपोर्ट", "वाई-फ़ाई", "प्रिंटर", "नेटवर्क", "सेटअप"],
    accessories: ["एक्सेसरीज़", "पार्ट्स", "मॉनिटर", "कीबोर्ड", "माउस"],
    speed: ["स्पीड", "इंटरनेट", "डाउनलोड", "अपलोड", "पिंग"],
    health: ["हेल्थ चेक", "तापमान", "स्टोरेज", "बैटरी हेल्थ"],
    guides: ["गाइड", "कैसे", "चरण"],
    process: ["प्रक्रिया", "काम के चरण"],
    pricing: ["कीमत", "खर्च", "कोट", "कितना पैसा", "कितने रुपये"],
    turnaround: ["कितना समय", "कितने दिन", "जरूरी"],
    about: ["तुम कौन हो", "आप कौन हैं", "बॉट", "असिस्टेंट"],
    human: ["इंसान", "सीधे", "बात कर"],
    thanks: ["धन्यवाद", "शुक्रिया"],
    bye: ["अलविदा", "ध्यान रखिए"],
  },
};
function scoreChatIntent(text, intent) {
  const keywords = [
    ...(Array.isArray(intent?.keywords) ? intent.keywords : []),
    ...(CHAT_NATIVE_KEYWORDS.bn?.[intent?.id] || []),
    ...(CHAT_NATIVE_KEYWORDS.hi?.[intent?.id] || []),
  ];
  if (!text || !keywords.length) return 0;
  let score = 0;
  const padded = ` ${text} `;
  keywords.forEach((kw) => {
    const k = normalizeChatText(kw);
    if (!k) return;
    if (k.includes(" ")) {
      if (padded.includes(` ${k} `)) score += Math.min(6, 2 + k.split(" ").length);
      return;
    }
    if (padded.includes(` ${k} `)) score += 2;
    // light prefix match for natural/inflected words (e.g. repairing/repair)
    const re = new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[a-z]{0,4}\\b`, "i");
    if (re.test(text)) score += 1;
  });
  return score;
}

function resolveChatIntent(value, lang = "en") {
  const text = normalizeChatText(value);
  if (!text) return CHAT_INTENTS.find((i) => i.id === "fallback") || CHAT_FALLBACK;

  // Natural quick intents from common conversational phrases.
  const phraseMap = [
    { id: "greeting", pats: ["how are you", "kemon acho", "kemn acho", "kaise ho", "kaisi ho", "ki obostha"] },
    { id: "hours", pats: ["when are you open", "open now", "khola ache", "khola ki", "kab khula", "kab khulega", "koto baje", "somoy ki"] },
    { id: "contact", pats: ["kothay", "kotha", "kahan ho", "address ta", "number ta", "phone number", "whatsapp number"] },
    { id: "pricing", pats: ["how much", "koto khoroch", "koto taka", "kitna lagega", "kitna kharcha", "dam koto"] },
    { id: "repair", pats: ["not working", "kaj korche na", "kam nahi kar raha", "kaam nahi kar raha", "thik korte hobe", "thik karna hai", "problem hochhe"] },
  ];
  for (const entry of phraseMap) {
    if (entry.pats.some((p) => text.includes(normalizeChatText(p)))) {
      const found = CHAT_INTENTS.find((i) => i.id === entry.id);
      if (found) return found;
    }
  }

  const ranked = CHAT_INTENTS.map((intent) => ({ intent, score: scoreChatIntent(text, intent) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  if (!ranked.length) return CHAT_INTENTS.find((i) => i.id === "fallback") || CHAT_FALLBACK;
  return ranked[0].intent;
}

// Fix-guide helpers (safe fallbacks; keep chat working even without a guide dataset).
function isFixGuideListRequest(text) {
  const t = normalizeChatText(text);
  if (!t) return false;
  return /\b(fix guide|fix guides|guides|guide list|troubleshoot|troubleshooting)\b/.test(t) ||
    t.includes("ফিক্স গাইড") || t.includes("गाइड") || t.includes("समस्या गाइड");
}

function matchFixGuide() {
  return null;
}

function buildFixGuideListReply(lang = chatLanguage) {
  const fallback = localizeChatReply(CHAT_INTENTS.find((i) => i.id === "guides") || CHAT_FALLBACK, lang);
  return fallback;
}

function buildGuideReply() {
  return localizeChatReply(CHAT_INTENTS.find((i) => i.id === "guides") || CHAT_FALLBACK, chatLanguage);
}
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
  guides: chatAction("Browse fix guides", "#contact", { showGuideList: true }),
  process: chatAction("See the process", "#process"),
};

const CHAT_GREETING = {
  id: "greeting",
  role: "bot",
  text:
    "Hi! I'm the Cybersertex site assistant. I can reply in English, \u09AC\u09BE\u0982\u09B2\u09BE, or \u0939\u093F\u0928\u094D\u0926\u0940.\n\nHow can I help you today?",
  quick: ["Book a repair", "Fix guides", "Build a PC", "Data recovery", "Hours"],
};

const CHAT_FALLBACK = {
  id: "fallback",
  role: "bot",
  text:
    "I can help with repairs, custom builds, data recovery, cybersecurity, software, diagnostics, IT support, speed and health checks, fix guides, or contact details.\n\nDescribe the problem in your own words, and I'll guide you.",
  quick: ["Book a repair", "Fix guides", "Build a PC", "Data recovery", "Hours"],
};

const CHAT_LANG_LABELS = { en: "English", bn: "\u09AC\u09BE\u0982\u09B2\u09BE", hi: "\u0939\u093F\u0928\u094D\u0926\u0940" };

const CHAT_LANG_UI = {
  en: {
    placeholder: "Ask about repairs, builds, hours...",
    changed: "Okay, I'll reply in English. What would you like help with?",
    quick: ["Book a repair", "Fix guides", "Build a PC", "Data recovery", "Hours"],
  },
  bn: {
    placeholder: "\u09AE\u09C7\u09B0\u09BE\u09AE\u09A4, \u09AC\u09BF\u09B2\u09CD\u09A1, \u09B8\u09AE\u09AF\u09BC \u09A8\u09BF\u09AF\u09BC\u09C7 \u09B2\u09BF\u0996\u09C1\u09A8...",
    changed: "\u09A0\u09BF\u0995 \u0986\u099B\u09C7, \u098F\u0996\u09A8 \u09A5\u09C7\u0995\u09C7 \u0986\u09AE\u09BF \u09AC\u09BE\u0982\u09B2\u09BE\u09AF\u09BC \u0989\u09A4\u09CD\u09A4\u09B0 \u09A6\u09C7\u09AC\u0964 \u0986\u09AA\u09A8\u09BE\u09B0 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE\u099F\u09BE \u09A8\u09BF\u099C\u09C7\u09B0 \u09AD\u09BE\u09B7\u09BE\u09AF\u09BC \u09B2\u09BF\u0996\u09C1\u09A8 \u2014 \u0986\u09AE\u09BF \u09B8\u09BE\u09B9\u09BE\u09AF\u09CD\u09AF \u0995\u09B0\u09AC\u0964",
    quick: ["\u09AE\u09C7\u09B0\u09BE\u09AE\u09A4 \u09AC\u09C1\u0995 \u0995\u09B0\u09C1\u09A8", "\u09AB\u09BF\u0995\u09CD\u09B8 \u0997\u09BE\u0987\u09A1", "\u09AA\u09BF\u09B8\u09BF \u09AC\u09BF\u09B2\u09CD\u09A1", "\u09A1\u09C7\u099F\u09BE \u09B0\u09BF\u0995\u09AD\u09BE\u09B0\u09BF", "\u09B8\u09AE\u09DF\u09B8\u09C2\u099A\u09BF"]
  },
  hi: {
    placeholder: "\u092E\u0930\u092E\u094D\u092E\u0924, \u092C\u093F\u0932\u094D\u0921, \u0938\u092E\u092F \u0915\u0947 \u092C\u093E\u0930\u0947 \u092E\u0947\u0902 \u0932\u093F\u0916\u0947\u0902...",
    changed: "\u0920\u0940\u0915 \u0939\u0948, \u0905\u092C \u092E\u0948\u0902 \u0939\u093F\u0928\u094D\u0926\u0940 \u092E\u0947\u0902 \u091C\u0935\u093E\u092C \u0926\u0942\u0901\u0917\u093E\u0964 \u0905\u092A\u0928\u0940 \u0938\u092E\u0938\u094D\u092F\u093E \u0905\u092A\u0928\u0940 \u092D\u093E\u0937\u093E \u092E\u0947\u0902 \u0932\u093F\u0916\u0947\u0902 \u2014 \u092E\u0948\u0902 \u092E\u0926\u0926 \u0915\u0930\u0942\u0901\u0917\u093E\u0964",
    quick: ["\u092E\u0930\u092E\u094D\u092E\u0924 \u092C\u0941\u0915 \u0915\u0930\u0947\u0902", "\u092B\u093F\u0915\u094D\u0938 \u0917\u093E\u0907\u0921", "\u092A\u0940\u0938\u0940 \u092C\u093F\u0932\u094D\u0921", "\u0921\u0947\u091F\u093E \u0930\u093F\u0915\u0935\u0930\u0940", "\u0938\u092E\u092F"]
  }
};

const CHAT_LANG_HINTS = {
  bn: ["bangla","bengali","\u09AC\u09BE\u0982\u09B2\u09BE","kemon","kemon acho","kemn acho","kothay","kotha","koto","amar","apnar","tomar","amar laptop","amar pc","kharap","bhalo","thik korben","korte hobe","lagbe","chai","dorkar","keno","kivabe","kibhabe","kokhon","somoy","koto taka","dam koto","pc ta","laptop ta","kaj korche na","bondho hoye geche","khulbe","khola","somossa"],
  hi: ["hindi","\u0939\u093F\u0928\u094D\u0926\u0940","kaise","kaisa","kaisi","kya","kyun","kyu","kitna","kitne","kahan","kab","mera","meri","mere","aapka","aapki","tumhara","theek","kharab","nahi","nahin","chahiye","karo","kijiye","batao","bataiye","karna hai","ho gaya","kitna paisa","kitna kharcha","kaam nahi kar raha","band ho gaya","samay","khula"]
};
const CHAT_INTENTS = [
  { id:"greeting", keywords:["hi","hello","hey","namaste","namaskar","hola","good morning","good evening","yo","help","suno","bhai","kaise ho","kemon acho","kemn acho"], text: CHAT_GREETING.text, quick:["Book a repair","Fix guides","Build a PC","Data recovery","Hours"], actions:[CHAT_ACTIONS.repair, CHAT_ACTIONS.guides, CHAT_ACTIONS.build] },
  { id:"hours", keywords:["hours","open","close","timing","time","when open","schedule","available","availability","working hours","khula","kab khulta","kab khule","samay","somoy","koto baje","kokhon khole","khola"], text:"Workshop hours (local time):\nMon–Sat: 10:00 AM – 3:00 PM\nMon–Sat: 6:00 PM – 10:00 PM\nSunday: Closed\n\nRepairs, builds and security work are by appointment. Send a request and the team will confirm a slot.", quick:["Book a diagnostic","WhatsApp","Send a request"], actions:[CHAT_ACTIONS.request("Something else"), CHAT_ACTIONS.whatsapp] },
  { id:"contact", keywords:["contact","email","phone","whatsapp","call","address","location","reach","where","map","number","kothay","kotha","thikana","address kothay","kahan","pata","number kya"], text:"You can reach Cybersertex here:\n\nEmail: cybersertex@outlook.com\nWhatsApp: +91 70765 01101\nHours: Mon–Sat, 10:00 AM–3:00 PM and 6:00 PM–10:00 PM\nAddress: Baidikpara Road, Radhabazar, Nabadwip, Nadia, West Bengal 741302\n\nFor the fastest diagnosis, send a service request with the device and symptom.", quick:["Book a diagnostic","WhatsApp","Email"], actions:[CHAT_ACTIONS.request("Something else"), CHAT_ACTIONS.whatsapp] },
  { id:"warranty", keywords:["warranty","guarantee","guaranty","waranti","guarantee ache"], text:"Warranty depends on the service and the part. If a repair includes a replaced part, the applicable warranty is explained before you confirm the job. For exact coverage, share the device and the work needed.", quick:["Talk to a person","Get a quote","WhatsApp"], actions:[CHAT_ACTIONS.whatsapp, CHAT_ACTIONS.request("Something else")] },
  { id:"repair", keywords:["repair","fix","broken","laptop","desktop","computer","pc","screen","keyboard","battery","charging","not turning on","no power","motherboard","chip level","overheating","slow","hang","not working","problem","issue","marammat","thik","kharap","nsto","bhenge","bandh","on hochhe na","start hochhe na","garam"], text:"Cybersertex handles chip-level laptop and desktop repair — no power, display issues, overheating, battery/charging faults, motherboard work, upgrades and performance problems.\n\nBest next step: book a diagnostic and describe the symptom, model, and when it started.", quick:["Book a repair","Fix guides","PC health check","WhatsApp"], actions:[CHAT_ACTIONS.repair, CHAT_ACTIONS.guides] },
  { id:"build", keywords:["build","custom pc","gaming pc","pc build","workstation","upgrade","ram","ssd","graphics card","gpu","new pc","banate","banana","pc chai","pc banano"], text:"Custom PC builds and upgrades are planned around your use case, budget and upgrade path — gaming, creator, workstation or everyday use. Parts are selected for balance (no bottlenecks) and the system is stress-tested before handover.\n\nShare your budget, software/games and preferred form factor for a quote.", quick:["Plan a build","PC upgrade","Get a quote"], actions:[CHAT_ACTIONS.build, CHAT_ACTIONS.request("Computer Upgrade")] },
  { id:"recovery", keywords:["data recovery","recover data","deleted","lost files","hard drive","ssd failed","pendrive","corrupted","not detected","data hariye","data udhar","photo recover","file recover","data wapas"], text:"Data recovery is handled carefully: stop using the affected drive if possible, don't reinstall or write new data, and get a diagnosis. SSD/HDD, USB drives and accidental deletion cases can be evaluated.\n\nSend the device type and what happened for the safest next step.", quick:["Start data recovery","Book a diagnostic","WhatsApp"], actions:[CHAT_ACTIONS.recovery, CHAT_ACTIONS.whatsapp] },
  { id:"security", keywords:["security","cybersecurity","hacked","virus","malware","phishing","scam","account recovery","password","2fa","hack hoyeche","account hack","virus asche","suraksha"], text:"Cybersecurity help covers hacked accounts, phishing/scams, malware cleanup, password/2FA setup, email security and device hardening.\n\nUse the on-page Security Scan/Security Audit for a quick check, or message the team for hands-on help.", quick:["Security check","Account recovery","Talk to a person"], actions:[CHAT_ACTIONS.security, CHAT_ACTIONS.whatsapp] },
  { id:"software", keywords:["software","app","website","web app","android app","development","developer","automation","tool","banaben","banana hai","software chai"], text:"Cybersertex builds practical software — Windows/Android tools, websites and small business workflows. Share what you need, who will use it, and your timeline to get a scope/quote.", quick:["Discuss software","Get a quote","WhatsApp"], actions:[CHAT_ACTIONS.software, CHAT_ACTIONS.whatsapp] },
  { id:"diagnostics", keywords:["diagnostic","diagnostics","os install","windows install","linux install","format","drivers","slow pc","bsod","blue screen","windows lagbe","format korte","install"], text:"Diagnostics covers the root cause first — hardware and software checks before replacing parts or reinstalling. OS install, drivers, updates and performance tuning are available too.", quick:["Book a diagnostic","Fix guides","Health check"], actions:[CHAT_ACTIONS.diagnostics, CHAT_ACTIONS.guides] },
  { id:"support", keywords:["it support","support","network","wifi","printer","setup","install","troubleshoot","remote","wifi kaj korche na","printer cholche na"], text:"IT support includes setup, troubleshooting, Wi‑Fi/printer issues, network help and practical guidance. Tell us the device and the issue and we'll suggest the quickest path.", quick:["Get IT support","WhatsApp","Book a diagnostic"], actions:[CHAT_ACTIONS.support, CHAT_ACTIONS.whatsapp] },
  { id:"accessories", keywords:["accessories","accessory","parts","component","mouse","keyboard","monitor","adapter","cable","ssd","ram buy","kinte chai"], text:"Accessories and components can be matched to your device and budget. Share the model and what you need it for so the recommendation actually fits.", quick:["Ask for parts","Plan an upgrade","WhatsApp"], actions:[CHAT_ACTIONS.accessories, CHAT_ACTIONS.request("Computer Upgrade")] },
  { id:"speed", keywords:["speed","internet speed","download","upload","latency","ping","bandwidth","speed test","wifi slow","internet slow","net slow"], text:"Use the on-page Internet Speed Meter to test download, upload, latency and jitter. Results depend on your device, Wi‑Fi, server distance and network load.", quick:["Open speed meter","Fix guides","Talk to a person"], actions:[CHAT_ACTIONS.speed, CHAT_ACTIONS.guides] },
  { id:"health", keywords:["health check","pc health","system health","battery health","temperature","storage health","checkup"], text:"The PC Health Check runs a read-only browser check for device, battery, storage, memory and performance signals. For a deeper report, use the diagnostic script/downloaded report and share it for review.", quick:["Open health check","Book a diagnostic","WhatsApp"], actions:[CHAT_ACTIONS.health, CHAT_ACTIONS.diagnostics] },
  { id:"guides", keywords:["guide","guides","fix guide","how to fix","tutorial","steps","troubleshooting guide","kivabe thik","kaise thik"], text:"The Fix Guides section has step-by-step checks for common problems like no power, overheating, blue screen, slow PC, Wi‑Fi drops, data loss and more. Open a guide or tell me the symptom.", quick:["No power","Blue screen","Slow PC","Wi-Fi drops","Data recovery"], actions:[CHAT_ACTIONS.guides, CHAT_ACTIONS.request("Something else")] },
  { id:"process", keywords:["process","how it works","steps","workflow","what happens next","kivabe kaj kore","kaise kaam karta"], text:"How it works:\n1. Listen and diagnose the symptoms.\n2. Explain options and cost before work starts.\n3. Fix/build/protect.\n4. Test and hand over with a walkthrough.\n\nNo mystery charges.", quick:["Book a diagnostic","Send a request","WhatsApp"], actions:[CHAT_ACTIONS.process, CHAT_ACTIONS.request("Something else")] },
  { id:"pricing", keywords:["price","pricing","cost","charge","quote","estimate","how much","budget","fee","koto taka","dam","kharcha","kitna"], text:"Pricing depends on the diagnosis and parts. You get a clear diagnosis, recommended fix and cost before work starts. For builds, the quote follows a requirements consultation.", quick:["Get a quote","Book a diagnostic","WhatsApp"], actions:[CHAT_ACTIONS.request("Something else"), CHAT_ACTIONS.whatsapp] },
  { id:"turnaround", keywords:["turnaround","how long","time taken","days","when ready","eta","urgent","same day","koto somoy","koto din","kitna time"], text:"Turnaround depends on the fault, parts and queue. After diagnosis you'll get an estimate before work starts. For urgent cases, message the symptom and device model on WhatsApp.", quick:["WhatsApp","Book a diagnostic","Talk to a person"], actions:[CHAT_ACTIONS.whatsapp, CHAT_ACTIONS.diagnostics] },
  { id:"about", keywords:["who are you","what are you","are you ai","robot","bot","assistant","human","tumi ke","aap kaun"], text:"I'm the Cybersertex site assistant. I can answer common questions and guide you to the right service. For a real diagnosis, the team can help via WhatsApp or a service request.", quick:["Send a request","WhatsApp","Hours"], actions:[CHAT_ACTIONS.request("Something else"), CHAT_ACTIONS.whatsapp] },
  { id:"human", keywords:["talk to human","real person","agent","call me","person","manush","insan se baat"], text:"Sure — for a direct reply, message the team on WhatsApp or email, or send a service request with your details.", quick:["WhatsApp","Email","Send a request"], actions:[CHAT_ACTIONS.whatsapp, CHAT_ACTIONS.email, CHAT_ACTIONS.request("Something else")] },
  { id:"thanks", keywords:["thanks","thank you","thx","great","nice","perfect","helpful","ok","okay","dhonnobad","shukriya"], text:"You're welcome. If you need help with a device or project, I'm here.", quick:["Send a request","WhatsApp","Hours"], actions:[CHAT_ACTIONS.request("Something else"), CHAT_ACTIONS.whatsapp] },
  { id:"bye", keywords:["bye","goodbye","see you","later","tata"], text:"Take care. When you're ready, the request form and WhatsApp are both available.", quick:["Send a request","WhatsApp"], actions:[CHAT_ACTIONS.request("Something else"), CHAT_ACTIONS.whatsapp] },
  { id:"fallback", keywords:[], text:CHAT_FALLBACK.text, quick:CHAT_FALLBACK.quick, actions:[CHAT_ACTIONS.request("Something else"), CHAT_ACTIONS.whatsapp] }
];
const CHAT_TRANSLATIONS = {
  fallback: {
    bn: { text: "\u0986\u09AE\u09BF \u09B0\u09BF\u09AA\u09C7\u09DF\u09BE\u09B0, \u09AA\u09BF\u09B8\u09BF \u09AC\u09BF\u09B2\u09CD\u09A1, \u09A1\u09C7\u099F\u09BE \u09B0\u09BF\u0995\u09AD\u09BE\u09B0\u09BF, \u09B8\u09BE\u0987\u09AC\u09BE\u09B0 \u09B8\u09BF\u0995\u09BF\u0989\u09B0\u09BF\u099F\u09BF, \u09B8\u09AB\u099F\u0993\u09DF\u09CD\u09AF\u09BE\u09B0, \u09A1\u09BE\u09DF\u09BE\u0997\u09A8\u09B8\u09CD\u099F\u09BF\u0995\u09B8, \u0986\u0987\u099F\u09BF \u09B8\u09BE\u09AA\u09CB\u09B0\u09CD\u099F, \u09B8\u09CD\u09AA\u09BF\u09A1/\u09B9\u09C7\u09B2\u09A5 \u099A\u09C7\u0995, \u09AB\u09BF\u0995\u09CD\u09B8 \u0997\u09BE\u0987\u09A1 \u09AC\u09BE \u09AF\u09CB\u0997\u09BE\u09AF\u09CB\u0997 \u09AC\u09BF\u09B7\u09DF\u09C7 \u09B8\u09BE\u09B9\u09BE\u09AF\u09CD\u09AF \u0995\u09B0\u09A4\u09C7 \u09AA\u09BE\u09B0\u09BF\u0964\n\n\u0986\u09AA\u09A8\u09BE\u09B0 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE\u099F\u09BE \u09A8\u09BF\u099C\u09C7\u09B0 \u09AD\u09BE\u09B7\u09BE\u09DF \u09B2\u09BF\u0996\u09C1\u09A8 \u2014 \u0986\u09AE\u09BF \u09AC\u09C1\u099D\u09C7 \u0997\u09BE\u0987\u09A1 \u0995\u09B0\u09AC\u0964", quick: ["\u09AE\u09C7\u09B0\u09BE\u09AE\u09A4 \u09AC\u09C1\u0995 \u0995\u09B0\u09C1\u09A8","\u09AB\u09BF\u0995\u09CD\u09B8 \u0997\u09BE\u0987\u09A1","\u09AA\u09BF\u09B8\u09BF \u09AC\u09BF\u09B2\u09CD\u09A1","\u09A1\u09C7\u099F\u09BE \u09B0\u09BF\u0995\u09AD\u09BE\u09B0\u09BF","\u09B8\u09AE\u09DF\u09B8\u09C2\u099A\u09BF"] },
    hi: { text: "\u092E\u0948\u0902 \u092E\u0930\u092E\u094D\u092E\u0924, \u092A\u0940\u0938\u0940 \u092C\u093F\u0932\u094D\u0921, \u0921\u0947\u091F\u093E \u0930\u093F\u0915\u0935\u0930\u0940, \u0938\u093E\u0907\u092C\u0930 \u0938\u0941\u0930\u0915\u094D\u0937\u093E, \u0938\u0949\u092B\u094D\u091F\u0935\u0947\u092F\u0930, \u0921\u093E\u092F\u0917\u094D\u0928\u094B\u0938\u094D\u091F\u093F\u0915\u094D\u0938, \u0906\u0908\u091F\u0940 \u0938\u092A\u094B\u0930\u094D\u091F, \u0938\u094D\u092A\u0940\u0921/\u0939\u0947\u0932\u094D\u0925 \u091A\u0947\u0915, \u092B\u093F\u0915\u094D\u0938 \u0917\u093E\u0907\u0921 \u092F\u093E \u0938\u0902\u092A\u0930\u094D\u0915 \u092E\u0947\u0902 \u092E\u0926\u0926 \u0915\u0930 \u0938\u0915\u0924\u093E \u0939\u0942\u0901\u0964\n\n\u0905\u092A\u0928\u0940 \u0938\u092E\u0938\u094D\u092F\u093E \u0905\u092A\u0928\u0940 \u092D\u093E\u0937\u093E \u092E\u0947\u0902 \u0932\u093F\u0916\u0947\u0902 \u2014 \u092E\u0948\u0902 \u0938\u092E\u091D\u0915\u0930 \u0917\u093E\u0907\u0921 \u0915\u0930\u0942\u0901\u0917\u093E\u0964", quick: ["\u092E\u0930\u092E\u094D\u092E\u0924 \u092C\u0941\u0915 \u0915\u0930\u0947\u0902","\u092B\u093F\u0915\u094D\u0938 \u0917\u093E\u0907\u0921","\u092A\u0940\u0938\u0940 \u092C\u093F\u0932\u094D\u0921","\u0921\u0947\u091F\u093E \u0930\u093F\u0915\u0935\u0930\u0940","\u0938\u092E\u092F"] }
  },
  greeting: {
    bn: { text: "\u09A8\u09AE\u09B8\u09CD\u0995\u09BE\u09B0! \u0986\u09AE\u09BF Cybersertex \u09B8\u09BE\u0987\u099F \u0985\u09CD\u09AF\u09BE\u09B8\u09BF\u09B8\u09CD\u099F\u09CD\u09AF\u09BE\u09A8\u09CD\u099F\u0964 \u0986\u09AE\u09BF English, \u09AC\u09BE\u0982\u09B2\u09BE \u09AC\u09BE \u0939\u093F\u0928\u094D\u0926\u0940-\u09A4\u09C7 \u0989\u09A4\u09CD\u09A4\u09B0 \u09A6\u09BF\u09A4\u09C7 \u09AA\u09BE\u09B0\u09BF\u0964\n\n\u0986\u09AA\u09A8\u09BF \u0995\u09C0\u09AD\u09BE\u09AC\u09C7 \u09B8\u09BE\u09B9\u09BE\u09AF\u09CD\u09AF \u099A\u09BE\u09A8?", quick: ["\u09AE\u09C7\u09B0\u09BE\u09AE\u09A4 \u09AC\u09C1\u0995 \u0995\u09B0\u09C1\u09A8","\u09AB\u09BF\u0995\u09CD\u09B8 \u0997\u09BE\u0987\u09A1","\u09AA\u09BF\u09B8\u09BF \u09AC\u09BF\u09B2\u09CD\u09A1","\u09A1\u09C7\u099F\u09BE \u09B0\u09BF\u0995\u09AD\u09BE\u09B0\u09BF","\u09B8\u09AE\u09DF\u09B8\u09C2\u099A\u09BF"] },
    hi: { text: "\u0928\u092E\u0938\u094D\u0924\u0947! \u092E\u0948\u0902 Cybersertex \u0938\u093E\u0907\u091F \u0905\u0938\u093F\u0938\u094D\u091F\u0947\u0902\u091F \u0939\u0942\u0901\u0964 \u092E\u0948\u0902 English, \u09AC\u09BE\u0982\u09B2\u09BE \u092F\u093E \u0939\u093F\u0928\u094D\u0926\u0940 \u092E\u0947\u0902 \u091C\u0935\u093E\u092C \u0926\u0947 \u0938\u0915\u0924\u093E \u0939\u0942\u0901\u0964\n\n\u092E\u0948\u0902 \u0906\u092A\u0915\u0940 \u0915\u0948\u0938\u0947 \u092E\u0926\u0926 \u0915\u0930 \u0938\u0915\u0924\u093E \u0939\u0942\u0901?", quick: ["\u092E\u0930\u092E\u094D\u092E\u0924 \u092C\u0941\u0915 \u0915\u0930\u0947\u0902","\u092B\u093F\u0915\u094D\u0938 \u0917\u093E\u0907\u0921","\u092A\u0940\u0938\u0940 \u092C\u093F\u0932\u094D\u0921","\u0921\u0947\u091F\u093E \u0930\u093F\u0915\u0935\u0930\u0940","\u0938\u092E\u092F"] }
  },
  hours: {
    bn: { text: "\u0993\u09DF\u09BE\u09B0\u09CD\u0995\u09B6\u09AA\u09C7\u09B0 \u09B8\u09AE\u09DF (\u09B2\u09CB\u0995\u09BE\u09B2):\n\u09B8\u09CB\u09AE\u2013\u09B6\u09A8\u09BF: \u09B8\u0995\u09BE\u09B2 10:00 \u2013 \u09A6\u09C1\u09AA\u09C1\u09B0 3:00\n\u09B8\u09CB\u09AE\u2013\u09B6\u09A8\u09BF: \u09B8\u09A8\u09CD\u09A7\u09CD\u09AF\u09BE 6:00 \u2013 \u09B0\u09BE\u09A4 10:00\n\u09B0\u09AC\u09BF\u09AC\u09BE\u09B0: \u09AC\u09A8\u09CD\u09A7\n\n\u09AE\u09C7\u09B0\u09BE\u09AE\u09A4, \u09AC\u09BF\u09B2\u09CD\u09A1 \u0993 \u09B8\u09BF\u0995\u09BF\u0989\u09B0\u09BF\u099F\u09BF \u0995\u09BE\u099C \u0985\u09CD\u09AF\u09BE\u09AA\u09AF\u09BC\u09C7\u09A8\u09CD\u099F\u09AE\u09C7\u09A8\u09CD\u099F\u09C7 \u09B9\u09DF\u0964 \u09B0\u09BF\u0995\u09CB\u09DF\u09C7\u09B8\u09CD\u099F \u09AA\u09BE\u09A0\u09BE\u09B2\u09C7 \u099F\u09BF\u09AE \u09B8\u09AE\u09DF \u0995\u09A8\u09AB\u09BE\u09B0\u09CD\u09AE \u0995\u09B0\u09AC\u09C7\u0964", quick: ["\u09A1\u09BE\u09DF\u09BE\u0997\u09A8\u09B8\u09CD\u099F\u09BF\u0995 \u09AC\u09C1\u0995 \u0995\u09B0\u09C1\u09A8","WhatsApp","\u09B0\u09BF\u0995\u09CB\u09DF\u09C7\u09B8\u09CD\u099F \u09AA\u09BE\u09A0\u09BE\u09A8"] },
    hi: { text: "\u0935\u0930\u094D\u0915\u0936\u0949\u092A \u0915\u093E \u0938\u092E\u092F (\u0932\u094B\u0915\u0932):\n\u0938\u094B\u092E\u2013\u0936\u0928\u093F: \u0938\u0941\u092C\u0939 10:00 \u2013 \u0926\u094B\u092A\u0939\u0930 3:00\n\u0938\u094B\u092E\u2013\u0936\u0928\u093F: \u0936\u093E\u092E 6:00 \u2013 \u0930\u093E\u0924 10:00\n\u0930\u0935\u093F\u0935\u093E\u0930: \u092C\u0902\u0926\n\n\u092E\u0930\u092E\u094D\u092E\u0924, \u092C\u093F\u0932\u094D\u0921 \u0914\u0930 \u0938\u0941\u0930\u0915\u094D\u0937\u093E \u0915\u093E\u092E \u0905\u092A\u0949\u0907\u0902\u091F\u092E\u0947\u0902\u091F \u0938\u0947 \u0939\u094B\u0924\u0947 \u0939\u0948\u0902\u0964 \u0930\u093F\u0915\u094D\u0935\u0947\u0938\u094D\u091F \u092D\u0947\u091C\u0947\u0902, \u091F\u0940\u092E \u0938\u092E\u092F \u0915\u0928\u094D\u092B\u0930\u094D\u092E \u0915\u0930\u0947\u0917\u0940\u0964", quick: ["\u0921\u093E\u092F\u0917\u094D\u0928\u094B\u0938\u094D\u091F\u093F\u0915 \u092C\u0941\u0915 \u0915\u0930\u0947\u0902","WhatsApp","\u0930\u093F\u0915\u094D\u0935\u0947\u0938\u094D\u091F \u092D\u0947\u091C\u0947\u0902"] }
  },
  contact: {
    bn: { text: "Cybersertex-\u098F\u09B0 \u09B8\u09BE\u09A5\u09C7 \u09AF\u09CB\u0997\u09BE\u09AF\u09CB\u0997:\n\n\u0987\u09AE\u09C7\u0987\u09B2: cybersertex@outlook.com\nWhatsApp: +91 70765 01101\n\u09B8\u09AE\u09DF: \u09B8\u09CB\u09AE\u2013\u09B6\u09A8\u09BF, \u09B8\u0995\u09BE\u09B2 10:00\u2013\u09A6\u09C1\u09AA\u09C1\u09B0 3:00 \u098F\u09AC\u0982 \u09B8\u09A8\u09CD\u09A7\u09CD\u09AF\u09BE 6:00\u2013\u09B0\u09BE\u09A4 10:00\n\u09A0\u09BF\u0995\u09BE\u09A8\u09BE: \u09AC\u09C8\u09A6\u09BF\u0995\u09AA\u09BE\u09DC\u09BE \u09B0\u09CB\u09A1, \u09B0\u09BE\u09A7\u09BE\u09AC\u09BE\u099C\u09BE\u09B0, \u09A8\u09AC\u09A6\u09CD\u09AC\u09C0\u09AA, \u09A8\u09A6\u09C0\u09DF\u09BE, \u09AA\u09B6\u09CD\u099A\u09BF\u09AE\u09AC\u0999\u09CD\u0997 741302\n\n\u09A6\u09CD\u09B0\u09C1\u09A4 \u09A1\u09BE\u09DF\u09BE\u0997\u09A8\u09CB\u09B8\u09BF\u09B8\u09C7\u09B0 \u099C\u09A8\u09CD\u09AF \u09A1\u09BF\u09AD\u09BE\u0987\u09B8 \u0993 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE\u09B0 \u09AC\u09BF\u09AC\u09B0\u09A3 \u09A6\u09BF\u09DF\u09C7 \u09B8\u09BE\u09B0\u09CD\u09AD\u09BF\u09B8 \u09B0\u09BF\u0995\u09CB\u09DF\u09C7\u09B8\u09CD\u099F \u09AA\u09BE\u09A0\u09BE\u09A8\u0964", quick: ["\u09A1\u09BE\u09DF\u09BE\u0997\u09A8\u09B8\u09CD\u099F\u09BF\u0995 \u09AC\u09C1\u0995 \u0995\u09B0\u09C1\u09A8","WhatsApp","\u0987\u09AE\u09C7\u0987\u09B2"] },
    hi: { text: "Cybersertex \u0938\u0947 \u0938\u0902\u092A\u0930\u094D\u0915:\n\n\u0908\u092E\u0947\u0932: cybersertex@outlook.com\nWhatsApp: +91 70765 01101\n\u0938\u092E\u092F: \u0938\u094B\u092E\u2013\u0936\u0928\u093F, \u0938\u0941\u092C\u0939 10:00\u2013\u0926\u094B\u092A\u0939\u0930 3:00 \u0914\u0930 \u0936\u093E\u092E 6:00\u2013\u0930\u093E\u0924 10:00\n\u092A\u0924\u093E: \u092C\u0948\u0926\u093F\u0915\u092A\u093E\u0921\u093C\u093E \u0930\u094B\u0921, \u0930\u093E\u0927\u093E\u092C\u093E\u091C\u093C\u093E\u0930, \u0928\u0935\u0926\u094D\u0935\u0940\u092A, \u0928\u0926\u093F\u092F\u093E, \u092A\u0936\u094D\u091A\u093F\u092E \u092C\u0902\u0917\u093E\u0932 741302\n\n\u0924\u0947\u091C\u093C \u0921\u093E\u092F\u0917\u094D\u0928\u094B\u0938\u093F\u0938 \u0915\u0947 \u0932\u093F\u090F \u0921\u093F\u0935\u093E\u0907\u0938 \u0914\u0930 \u0938\u092E\u0938\u094D\u092F\u093E \u0915\u093E \u0935\u093F\u0935\u0930\u0923 \u0926\u0947\u0915\u0930 \u0938\u0930\u094D\u0935\u093F\u0938 \u0930\u093F\u0915\u094D\u0935\u0947\u0938\u094D\u091F \u092D\u0947\u091C\u0947\u0902\u0964", quick: ["\u0921\u093E\u092F\u0917\u094D\u0928\u094B\u0938\u094D\u091F\u093F\u0915 \u092C\u0941\u0915 \u0915\u0930\u0947\u0902","WhatsApp","\u0908\u092E\u0947\u0932"] }
  },
  warranty: {
    bn: { text: "\u0993\u09DF\u09BE\u09B0\u09C7\u09A8\u09CD\u099F\u09BF \u09B8\u09BE\u09B0\u09CD\u09AD\u09BF\u09B8 \u0993 \u09AA\u09BE\u09B0\u09CD\u099F\u09B8\u09C7\u09B0 \u0989\u09AA\u09B0 \u09A8\u09BF\u09B0\u09CD\u09AD\u09B0 \u0995\u09B0\u09C7\u0964 \u0995\u09CB\u09A8\u09CB \u09B0\u09BF\u09AA\u09C7\u09DF\u09BE\u09B0\u09C7 \u09AA\u09BE\u09B0\u09CD\u099F \u09AC\u09A6\u09B2\u09BE\u09A8\u09CB \u09B9\u09B2\u09C7 \u0995\u09BE\u099C \u0995\u09A8\u09AB\u09BE\u09B0\u09CD\u09AE \u0995\u09B0\u09BE\u09B0 \u0986\u0997\u09C7 \u0993\u09DF\u09BE\u09B0\u09C7\u09A8\u09CD\u099F\u09BF \u099C\u09BE\u09A8\u09BE\u09A8\u09CB \u09B9\u09DF\u0964 \u09B8\u09A0\u09BF\u0995 \u0995\u09AD\u09BE\u09B0\u09C7\u099C \u099C\u09BE\u09A8\u09A4\u09C7 \u09A1\u09BF\u09AD\u09BE\u0987\u09B8 \u0993 \u0995\u09BE\u099C\u09C7\u09B0 \u09AC\u09BF\u09AC\u09B0\u09A3 \u09A6\u09BF\u09A8\u0964", quick: ["\u099F\u09BF\u09AE\u09C7\u09B0 \u09B8\u09BE\u09A5\u09C7 \u0995\u09A5\u09BE \u09AC\u09B2\u09C1\u09A8","\u0995\u09CB\u099F \u099A\u09BE\u09A8","WhatsApp"] },
    hi: { text: "\u0935\u093E\u0930\u0902\u091F\u0940 \u0938\u0930\u094D\u0935\u093F\u0938 \u0914\u0930 \u092A\u093E\u0930\u094D\u091F \u092A\u0930 \u0928\u093F\u0930\u094D\u092D\u0930 \u0915\u0930\u0924\u0940 \u0939\u0948\u0964 \u0905\u0917\u0930 \u092E\u0930\u092E\u094D\u092E\u0924 \u092E\u0947\u0902 \u092A\u093E\u0930\u094D\u091F \u092C\u0926\u0932\u093E \u091C\u093E\u0924\u093E \u0939\u0948, \u0924\u094B \u0915\u093E\u092E \u0915\u0928\u094D\u092B\u0930\u094D\u092E \u0915\u0930\u0928\u0947 \u0938\u0947 \u092A\u0939\u0932\u0947 \u0935\u093E\u0930\u0902\u091F\u0940 \u092C\u0924\u093E\u0908 \u091C\u093E\u0924\u0940 \u0939\u0948\u0964 \u0938\u0939\u0940 \u0915\u0935\u0930\u0947\u091C \u0915\u0947 \u0932\u093F\u090F \u0921\u093F\u0935\u093E\u0907\u0938 \u0914\u0930 \u0915\u093E\u092E \u0915\u093E \u0935\u093F\u0935\u0930\u0923 \u0926\u0947\u0902\u0964", quick: ["\u091F\u0940\u092E \u0938\u0947 \u092C\u093E\u0924 \u0915\u0930\u0947\u0902","\u0915\u094B\u091F \u0932\u0947\u0902","WhatsApp"] }
  },
  repair: {
    bn: { text: "Cybersertex \u09B2\u09CD\u09AF\u09BE\u09AA\u099F\u09AA \u0993 \u09A1\u09C7\u09B8\u09CD\u0995\u099F\u09AA\u09C7\u09B0 \u099A\u09BF\u09AA-\u09B2\u09C7\u09AD\u09C7\u09B2 \u09B0\u09BF\u09AA\u09C7\u09DF\u09BE\u09B0 \u0995\u09B0\u09C7 \u2014 \u09AA\u09BE\u0993\u09DF\u09BE\u09B0 \u09A8\u09BE \u0986\u09B8\u09BE, \u09A1\u09BF\u09B8\u09AA\u09CD\u09B2\u09C7 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE, \u0993\u09AD\u09BE\u09B0\u09B9\u09BF\u099F\u09BF\u0982, \u09AC\u09CD\u09AF\u09BE\u099F\u09BE\u09B0\u09BF/\u099A\u09BE\u09B0\u09CD\u099C\u09BF\u0982, \u09AE\u09BE\u09A6\u09BE\u09B0\u09AC\u09CB\u09B0\u09CD\u09A1, \u0986\u09AA\u0997\u09CD\u09B0\u09C7\u09A1 \u0993 \u09AA\u09BE\u09B0\u09AB\u09B0\u09AE\u09CD\u09AF\u09BE\u09A8\u09CD\u09B8 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE\u0964\n\n\u09B8\u09C7\u09B0\u09BE \u09AA\u09B0\u09AC\u09B0\u09CD\u09A4\u09C0 \u09A7\u09BE\u09AA: \u09A1\u09BE\u09DF\u09BE\u0997\u09A8\u09B8\u09CD\u099F\u09BF\u0995 \u09AC\u09C1\u0995 \u0995\u09B0\u09C1\u09A8 \u098F\u09AC\u0982 \u09B2\u0995\u09CD\u09B7\u09A3, \u09AE\u09A1\u09C7\u09B2 \u0993 \u0995\u09AC\u09C7 \u09A5\u09C7\u0995\u09C7 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE \u09B6\u09C1\u09B0\u09C1 \u09A4\u09BE \u09B2\u09BF\u0996\u09C1\u09A8\u0964", quick: ["\u09AE\u09C7\u09B0\u09BE\u09AE\u09A4 \u09AC\u09C1\u0995 \u0995\u09B0\u09C1\u09A8","\u09AB\u09BF\u0995\u09CD\u09B8 \u0997\u09BE\u0987\u09A1","\u09AA\u09BF\u09B8\u09BF \u09B9\u09C7\u09B2\u09A5 \u099A\u09C7\u0995","WhatsApp"] },
    hi: { text: "Cybersertex \u0932\u0948\u092A\u091F\u0949\u092A \u0914\u0930 \u0921\u0947\u0938\u094D\u0915\u091F\u0949\u092A \u0915\u0940 \u091A\u093F\u092A-\u0932\u0947\u0935\u0932 \u092E\u0930\u092E\u094D\u092E\u0924 \u0915\u0930\u0924\u093E \u0939\u0948 \u2014 \u092A\u093E\u0935\u0930 \u0928\u0939\u0940\u0902 \u0906\u0928\u093E, \u0921\u093F\u0938\u094D\u092A\u094D\u0932\u0947 \u0938\u092E\u0938\u094D\u092F\u093E, \u0913\u0935\u0930\u0939\u0940\u091F\u093F\u0902\u0917, \u092C\u0948\u091F\u0930\u0940/\u091A\u093E\u0930\u094D\u091C\u093F\u0902\u0917, \u092E\u0926\u0930\u092C\u094B\u0930\u094D\u0921, \u0905\u092A\u0917\u094D\u0930\u0947\u0921 \u0914\u0930 \u092A\u0930\u092B\u0949\u0930\u094D\u092E\u0947\u0902\u0938 \u0938\u092E\u0938\u094D\u092F\u093E\u090F\u0901\u0964\n\n\u0938\u092C\u0938\u0947 \u0905\u091A\u094D\u091B\u093E \u0905\u0917\u0932\u093E \u0915\u0926\u092E: \u0921\u093E\u092F\u0917\u094D\u0928\u094B\u0938\u094D\u091F\u093F\u0915 \u092C\u0941\u0915 \u0915\u0930\u0947\u0902 \u0914\u0930 \u0932\u0915\u094D\u0937\u0923, \u092E\u0949\u0921\u0932 \u0935 \u0938\u092E\u0938\u094D\u092F\u093E \u0915\u092C \u0936\u0941\u0930\u0942 \u0939\u0941\u0908 \u092C\u0924\u093E\u090F\u0902\u0964", quick: ["\u092E\u0930\u092E\u094D\u092E\u0924 \u092C\u0941\u0915 \u0915\u0930\u0947\u0902","\u092B\u093F\u0915\u094D\u0938 \u0917\u093E\u0907\u0921","\u092A\u0940\u0938\u0940 \u0939\u0947\u0932\u094D\u0925 \u091A\u0947\u0915","WhatsApp"] }
  },
  build: {
    bn: { text: "\u0995\u09BE\u09B8\u09CD\u099F\u09AE \u09AA\u09BF\u09B8\u09BF \u09AC\u09BF\u09B2\u09CD\u09A1 \u0993 \u0986\u09AA\u0997\u09CD\u09B0\u09C7\u09A1 \u0986\u09AA\u09A8\u09BE\u09B0 \u0995\u09BE\u099C, \u09AC\u09BE\u099C\u09C7\u099F \u0993 \u09AD\u09AC\u09BF\u09B7\u09CD\u09AF\u09CE \u0986\u09AA\u0997\u09CD\u09B0\u09C7\u09A1 \u09AA\u09CD\u09B2\u09CD\u09AF\u09BE\u09A8 \u0985\u09A8\u09C1\u09AF\u09BE\u09DF\u09C0 \u0995\u09B0\u09BE \u09B9\u09DF\u0964 \u09AA\u09BE\u09B0\u09CD\u099F\u09B8 \u09AC\u09CD\u09AF\u09BE\u09B2\u09C7\u09A8\u09CD\u09B8 \u0995\u09B0\u09C7 \u09AC\u09BE\u099B\u09BE\u0987 \u0995\u09B0\u09BE \u09B9\u09DF \u098F\u09AC\u0982 \u09B9\u09CD\u09AF\u09BE\u09A8\u09CD\u09A1\u0993\u09AD\u09BE\u09B0\u09C7\u09B0 \u0986\u0997\u09C7 \u09B8\u09CD\u099F\u09CD\u09B0\u09C7\u09B8-\u099F\u09C7\u09B8\u09CD\u099F \u0995\u09B0\u09BE \u09B9\u09DF\u0964\n\n\u0995\u09CB\u099F\u09C7\u09B0 \u099C\u09A8\u09CD\u09AF \u09AC\u09BE\u099C\u09C7\u099F, \u0995\u09CB\u09A8 \u09B8\u09AB\u099F\u0993\u09DF\u09CD\u09AF\u09BE\u09B0/\u0997\u09C7\u09AE \u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0 \u0995\u09B0\u09AC\u09C7\u09A8 \u098F\u09AC\u0982 \u09AA\u099B\u09A8\u09CD\u09A6\u09C7\u09B0 \u09B8\u09BE\u0987\u099C \u099C\u09BE\u09A8\u09BE\u09A8\u0964", quick: ["\u09AC\u09BF\u09B2\u09CD\u09A1 \u09AA\u09CD\u09B2\u09CD\u09AF\u09BE\u09A8 \u0995\u09B0\u09C1\u09A8","\u09AA\u09BF\u09B8\u09BF \u0986\u09AA\u0997\u09CD\u09B0\u09C7\u09A1","\u0995\u09CB\u099F \u099A\u09BE\u09A8"] },
    hi: { text: "\u0915\u0938\u094D\u091F\u092E \u092A\u0940\u0938\u0940 \u092C\u093F\u0932\u094D\u0921 \u0914\u0930 \u0905\u092A\u0917\u094D\u0930\u0947\u0921 \u0906\u092A\u0915\u0947 \u0915\u093E\u092E, \u092C\u091C\u091F \u0914\u0930 \u092D\u0935\u093F\u0937\u094D\u092F \u0915\u0947 \u0905\u092A\u0917\u094D\u0930\u0947\u0921 \u092A\u094D\u0932\u093E\u0928 \u0915\u0947 \u0939\u093F\u0938\u093E\u092C \u0938\u0947 \u0915\u093F\u092F\u093E \u091C\u093E\u0924\u093E \u0939\u0948\u0964 \u092A\u093E\u0930\u094D\u091F\u094D\u0938 \u0938\u0902\u0924\u0941\u0932\u093F\u0924 \u0924\u0930\u0940\u0915\u0947 \u0938\u0947 \u091A\u0941\u0928\u0947 \u091C\u093E\u0924\u0947 \u0939\u0948\u0902 \u0914\u0930 \u0939\u0948\u0902\u0921\u0913\u0935\u0930 \u0938\u0947 \u092A\u0939\u0932\u0947 \u0938\u094D\u091F\u094D\u0930\u0947\u0938-\u091F\u0947\u0938\u094D\u091F \u0915\u093F\u092F\u093E \u091C\u093E\u0924\u093E \u0939\u0948\u0964\n\n\u0915\u094B\u091F \u0915\u0947 \u0932\u093F\u090F \u092C\u091C\u091F, \u0915\u094C\u0928 \u0938\u093E \u0938\u0949\u092B\u094D\u091F\u0935\u0947\u092F\u0930/\u0917\u0947\u092E \u091A\u0932\u093E\u0928\u093E \u0939\u0948 \u0914\u0930 \u092A\u0938\u0902\u0926\u0940\u0926\u093E \u0938\u093E\u0907\u091C\u093C \u092C\u0924\u093E\u090F\u0902\u0964", quick: ["\u092C\u093F\u0932\u094D\u0921 \u092A\u094D\u0932\u093E\u0928 \u0915\u0930\u0947\u0902","\u092A\u0940\u0938\u0940 \u0905\u092A\u0917\u094D\u0930\u0947\u0921","\u0915\u094B\u091F \u0932\u0947\u0902"] }
  },
  recovery: {
    bn: { text: "\u09A1\u09C7\u099F\u09BE \u09B0\u09BF\u0995\u09AD\u09BE\u09B0\u09BF \u09B8\u09A4\u09B0\u09CD\u0995\u09AD\u09BE\u09AC\u09C7 \u0995\u09B0\u09BE \u09B9\u09DF: \u09B8\u09AE\u09CD\u09AD\u09AC \u09B9\u09B2\u09C7 \u09A1\u09CD\u09B0\u09BE\u0987\u09AD \u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0 \u09AC\u09A8\u09CD\u09A7 \u0995\u09B0\u09C1\u09A8, \u09A8\u09A4\u09C1\u09A8 \u09A1\u09C7\u099F\u09BE \u09B2\u09BF\u0996\u09AC\u09C7\u09A8 \u09A8\u09BE \u09AC\u09BE \u09B0\u09BF\u0987\u09A8\u09B8\u09CD\u099F\u09B2 \u0995\u09B0\u09AC\u09C7\u09A8 \u09A8\u09BE\u0964 SSD/HDD, \u09AA\u09C7\u09A8\u09A1\u09CD\u09B0\u09BE\u0987\u09AD \u0993 \u09AD\u09C1\u09B2\u09C7 \u09A1\u09BF\u09B2\u09BF\u099F \u09B9\u0993\u09DF\u09BE \u09AB\u09BE\u0987\u09B2 \u09AE\u09C2\u09B2\u09CD\u09AF\u09BE\u09DF\u09A8 \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u0964\n\n\u09A1\u09BF\u09AD\u09BE\u0987\u09B8\u09C7\u09B0 \u09A7\u09B0\u09A8 \u098F\u09AC\u0982 \u0995\u09C0 \u09B9\u09DF\u09C7\u099B\u09BF\u09B2 \u09B2\u09BF\u0996\u09C7 \u09AA\u09BE\u09A0\u09BE\u09A8\u0964", quick: ["\u09A1\u09C7\u099F\u09BE \u09B0\u09BF\u0995\u09AD\u09BE\u09B0\u09BF \u09B6\u09C1\u09B0\u09C1 \u0995\u09B0\u09C1\u09A8","\u09A1\u09BE\u09DF\u09BE\u0997\u09A8\u09B8\u09CD\u099F\u09BF\u0995 \u09AC\u09C1\u0995 \u0995\u09B0\u09C1\u09A8","WhatsApp"] },
    hi: { text: "\u0921\u0947\u091F\u093E \u0930\u093F\u0915\u0935\u0930\u0940 \u0938\u093E\u0935\u0927\u093E\u0928\u0940 \u0938\u0947 \u0915\u0940 \u091C\u093E\u0924\u0940 \u0939\u0948: \u0938\u0902\u092D\u0935 \u0939\u094B \u0924\u094B \u0921\u094D\u0930\u093E\u0907\u0935 \u0915\u093E \u0909\u092A\u092F\u094B\u0917 \u092C\u0902\u0926 \u0915\u0930\u0947\u0902, \u0928\u092F\u093E \u0921\u0947\u091F\u093E \u0928 \u0932\u093F\u0916\u0947\u0902 \u0914\u0930 \u0930\u0940\u0907\u0902\u0938\u094D\u091F\u0949\u0932 \u0928 \u0915\u0930\u0947\u0902\u0964 SSD/HDD, \u092A\u0947\u0928\u0921\u094D\u0930\u093E\u0907\u0935 \u0914\u0930 \u0917\u0932\u0924\u0940 \u0938\u0947 \u0921\u093F\u0932\u0940\u091F \u0939\u0941\u090F \u0921\u0947\u091F\u093E \u0915\u093E \u092E\u0942\u0932\u094D\u092F\u093E\u0902\u0915\u0928 \u0915\u093F\u092F\u093E \u091C\u093E \u0938\u0915\u0924\u093E \u0939\u0948\u0964\n\n\u0921\u093F\u0935\u093E\u0907\u0938 \u0915\u093E \u092A\u094D\u0930\u0915\u093E\u0930 \u0914\u0930 \u0915\u094D\u092F\u093E \u0939\u0941\u0906 \u092C\u0924\u093E\u090F\u0902\u0964", quick: ["\u0921\u0947\u091F\u093E \u0930\u093F\u0915\u0935\u0930\u0940 \u0936\u0941\u0930\u0942 \u0915\u0930\u0947\u0902","\u0921\u093E\u092F\u0917\u094D\u0928\u094B\u0938\u094D\u091F\u093F\u0915 \u092C\u0941\u0915 \u0915\u0930\u0947\u0902","WhatsApp"] }
  },
  security: {
    bn: { text: "\u09B8\u09BE\u0987\u09AC\u09BE\u09B0 \u09B8\u09BF\u0995\u09BF\u0989\u09B0\u09BF\u099F\u09BF \u09B8\u09BE\u09B9\u09BE\u09AF\u09CD\u09AF\u09C7\u09B0 \u09AE\u09A7\u09CD\u09AF\u09C7 \u0986\u099B\u09C7 \u09B9\u09CD\u09AF\u09BE\u0995\u09A1 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F, \u09AB\u09BF\u09B6\u09BF\u0982/\u09B8\u09CD\u0995\u09CD\u09AF\u09BE\u09AE, \u09AE\u09BE\u09B2\u0993\u09DF\u09CD\u09AF\u09BE\u09B0 \u0995\u09CD\u09B2\u09BF\u09A8\u0986\u09AA, \u09AA\u09BE\u09B8\u0993\u09DF\u09BE\u09B0\u09CD\u09A1/2FA \u09B8\u09C7\u099F\u0986\u09AA, \u0987\u09AE\u09C7\u0987\u09B2 \u09B8\u09BF\u0995\u09BF\u0989\u09B0\u09BF\u099F\u09BF \u0993 \u09A1\u09BF\u09AD\u09BE\u0987\u09B8 \u09B9\u09BE\u09B0\u09CD\u09A1\u09C7\u09A8\u09BF\u0982\u0964\n\n\u09A6\u09CD\u09B0\u09C1\u09A4 \u099A\u09C7\u0995\u09C7\u09B0 \u099C\u09A8\u09CD\u09AF \u09AA\u09C7\u099C\u09C7\u09B0 Security Scan \u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0 \u0995\u09B0\u09C1\u09A8, \u09AC\u09BE \u09B8\u09B0\u09BE\u09B8\u09B0\u09BF \u09B8\u09BE\u09B9\u09BE\u09AF\u09CD\u09AF\u09C7\u09B0 \u099C\u09A8\u09CD\u09AF \u09AE\u09C7\u09B8\u09C7\u099C \u0995\u09B0\u09C1\u09A8\u0964", quick: ["\u09B8\u09BF\u0995\u09BF\u0989\u09B0\u09BF\u099F\u09BF \u099A\u09C7\u0995","\u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F \u09B0\u09BF\u0995\u09AD\u09BE\u09B0\u09BF","\u099F\u09BF\u09AE\u09C7\u09B0 \u09B8\u09BE\u09A5\u09C7 \u0995\u09A5\u09BE \u09AC\u09B2\u09C1\u09A8"] },
    hi: { text: "\u0938\u093E\u0907\u092C\u0930 \u0938\u0941\u0930\u0915\u094D\u0937\u093E \u092E\u0926\u0926 \u092E\u0947\u0902 \u0939\u0948\u0915\u094D\u0921 \u0905\u0915\u093E\u0909\u0902\u091F, \u092B\u093F\u0936\u093F\u0902\u0917/\u0938\u094D\u0915\u0948\u092E, \u092E\u093E\u0932\u0935\u0947\u092F\u0930 \u0915\u094D\u0932\u0940\u0928\u0905\u092A, \u092A\u093E\u0938\u0935\u0930\u094D\u0921/2FA \u0938\u0947\u091F\u0905\u092A, \u0908\u092E\u0947\u0932 \u0938\u0941\u0930\u0915\u094D\u0937\u093E \u0914\u0930 \u0921\u093F\u0935\u093E\u0907\u0938 \u0939\u093E\u0930\u094D\u0921\u0928\u093F\u0902\u0917 \u0936\u093E\u092E\u093F\u0932 \u0939\u0948\u0964\n\n\u091C\u0932\u094D\u0926\u0940 \u091C\u093E\u0902\u091A \u0915\u0947 \u0932\u093F\u090F \u092A\u0947\u091C \u0915\u093E Security Scan \u0909\u092A\u092F\u094B\u0917 \u0915\u0930\u0947\u0902, \u092F\u093E \u0938\u0940\u0927\u0947 \u092E\u0926\u0926 \u0915\u0947 \u0932\u093F\u090F \u092E\u0948\u0938\u0947\u091C \u0915\u0930\u0947\u0902\u0964", quick: ["\u0938\u093F\u0915\u094D\u092F\u094B\u0930\u093F\u091F\u0940 \u091A\u0947\u0915","\u0905\u0915\u093E\u0909\u0902\u091F \u0930\u093F\u0915\u0935\u0930\u0940","\u091F\u0940\u092E \u0938\u0947 \u092C\u093E\u0924 \u0915\u0930\u0947\u0902"] }
  },
  software: {
    bn: { text: "Cybersertex \u09AA\u09CD\u09B0\u09DF\u09CB\u099C\u09A8\u09AE\u09A4\u09CB \u09B8\u09AB\u099F\u0993\u09DF\u09CD\u09AF\u09BE\u09B0 \u09AC\u09BE\u09A8\u09BE\u09DF \u2014 Windows/Android \u099F\u09C1\u09B2, \u0993\u09DF\u09C7\u09AC\u09B8\u09BE\u0987\u099F \u0993 \u099B\u09CB\u099F \u09AC\u09BF\u099C\u09A8\u09C7\u09B8 \u0993\u09DF\u09BE\u09B0\u09CD\u0995\u09AB\u09CD\u09B2\u09CB\u0964 \u0995\u09C0 \u09A6\u09B0\u0995\u09BE\u09B0, \u0995\u09C7 \u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0 \u0995\u09B0\u09AC\u09C7 \u098F\u09AC\u0982 \u09B8\u09AE\u09DF\u09B8\u09C0\u09AE\u09BE \u0995\u09A4 \u2014 \u098F\u0997\u09C1\u09B2\u09CB \u099C\u09BE\u09A8\u09BE\u09B2\u09C7 \u09B8\u09CD\u0995\u09CB\u09AA/\u0995\u09CB\u099F \u09A6\u09C7\u0993\u09DF\u09BE \u09AF\u09BE\u09AC\u09C7\u0964", quick: ["\u09B8\u09AB\u099F\u0993\u09DF\u09CD\u09AF\u09BE\u09B0 \u09A8\u09BF\u09DF\u09C7 \u0995\u09A5\u09BE \u09AC\u09B2\u09C1\u09A8","\u0995\u09CB\u099F \u099A\u09BE\u09A8","WhatsApp"] },
    hi: { text: "Cybersertex \u091C\u0930\u0942\u0930\u0924 \u0915\u0947 \u0939\u093F\u0938\u093E\u092C \u0938\u0947 \u0938\u0949\u092B\u094D\u091F\u0935\u0947\u092F\u0930 \u092C\u0928\u093E\u0924\u093E \u0939\u0948 \u2014 Windows/Android \u091F\u0942\u0932, \u0935\u0947\u092C\u0938\u093E\u0907\u091F \u0914\u0930 \u091B\u094B\u091F\u0947 \u092C\u093F\u091C\u093C\u0928\u0947\u0938 \u0935\u0930\u094D\u0915\u092B\u093C\u094D\u0932\u094B\u0964 \u0915\u094D\u092F\u093E \u091A\u093E\u0939\u093F\u090F, \u0915\u094C\u0928 \u0909\u092A\u092F\u094B\u0917 \u0915\u0930\u0947\u0917\u093E \u0914\u0930 \u0938\u092E\u092F-\u0938\u0940\u092E\u093E \u0915\u094D\u092F\u093E \u0939\u0948 \u2014 \u092C\u0924\u093E\u090F\u0902 \u0924\u094B \u0938\u094D\u0915\u094B\u092A/\u0915\u094B\u091F \u0926\u093F\u092F\u093E \u091C\u093E \u0938\u0915\u0924\u093E \u0939\u0948\u0964", quick: ["\u0938\u0949\u092B\u094D\u091F\u0935\u0947\u092F\u0930 \u092A\u0930 \u092C\u093E\u0924 \u0915\u0930\u0947\u0902","\u0915\u094B\u091F \u0932\u0947\u0902","WhatsApp"] }
  },
  diagnostics: {
    bn: { text: "\u09A1\u09BE\u09DF\u09BE\u0997\u09A8\u09B8\u09CD\u099F\u09BF\u0995\u09B8\u09C7 \u0986\u0997\u09C7 \u09AE\u09C2\u09B2 \u0995\u09BE\u09B0\u09A3 \u09A7\u09B0\u09BE \u09B9\u09DF \u2014 \u09AA\u09BE\u09B0\u09CD\u099F\u09B8 \u09AC\u09A6\u09B2\u09BE\u09A8\u09CB \u09AC\u09BE \u09B0\u09BF\u0987\u09A8\u09B8\u09CD\u099F\u09B2\u09C7\u09B0 \u0986\u0997\u09C7 \u09B9\u09BE\u09B0\u09CD\u09A1\u0993\u09DF\u09CD\u09AF\u09BE\u09B0 \u0993 \u09B8\u09AB\u099F\u0993\u09DF\u09CD\u09AF\u09BE\u09B0 \u099A\u09C7\u0995\u0964 OS \u0987\u09A8\u09B8\u09CD\u099F\u09B2, \u09A1\u09CD\u09B0\u09BE\u0987\u09AD\u09BE\u09B0, \u0986\u09AA\u09A1\u09C7\u099F \u0993 \u09AA\u09BE\u09B0\u09AB\u09B0\u09AE\u09CD\u09AF\u09BE\u09A8\u09CD\u09B8 \u099F\u09BF\u0989\u09A8\u09BF\u0982\u0993 \u0995\u09B0\u09BE \u09B9\u09DF\u0964", quick: ["\u09A1\u09BE\u09DF\u09BE\u0997\u09A8\u09B8\u09CD\u099F\u09BF\u0995 \u09AC\u09C1\u0995 \u0995\u09B0\u09C1\u09A8","\u09AB\u09BF\u0995\u09CD\u09B8 \u0997\u09BE\u0987\u09A1","\u09B9\u09C7\u09B2\u09A5 \u099A\u09C7\u0995"] },
    hi: { text: "\u0921\u093E\u092F\u0917\u094D\u0928\u094B\u0938\u094D\u091F\u093F\u0915\u094D\u0938 \u092E\u0947\u0902 \u092A\u0939\u0932\u0947 \u0905\u0938\u0932\u0940 \u0915\u093E\u0930\u0923 \u092A\u0924\u093E \u0915\u093F\u092F\u093E \u091C\u093E\u0924\u093E \u0939\u0948 \u2014 \u092A\u093E\u0930\u094D\u091F \u092C\u0926\u0932\u0928\u0947 \u092F\u093E \u0930\u0940\u0907\u0902\u0938\u094D\u091F\u0949\u0932 \u0915\u0930\u0928\u0947 \u0938\u0947 \u092A\u0939\u0932\u0947 \u0939\u093E\u0930\u094D\u0921\u0935\u0947\u092F\u0930 \u0914\u0930 \u0938\u0949\u092B\u094D\u091F\u0935\u0947\u092F\u0930 \u091C\u093E\u0902\u091A\u0964 OS \u0907\u0902\u0938\u094D\u091F\u0949\u0932, \u0921\u094D\u0930\u093E\u0907\u0935\u0930, \u0905\u092A\u0921\u0947\u091F \u0914\u0930 \u092A\u0930\u092B\u0949\u0930\u094D\u092E\u0947\u0902\u0938 \u091F\u094D\u092F\u0942\u0928\u093F\u0902\u0917 \u092D\u0940 \u0909\u092A\u0932\u092C\u094D\u0927 \u0939\u0948\u0964", quick: ["\u0921\u093E\u092F\u0917\u094D\u0928\u094B\u0938\u094D\u091F\u093F\u0915 \u092C\u0941\u0915 \u0915\u0930\u0947\u0902","\u092B\u093F\u0915\u094D\u0938 \u0917\u093E\u0907\u0921","\u0939\u0947\u0932\u094D\u0925 \u091A\u0947\u0915"] }
  },
  support: {
    bn: { text: "\u0986\u0987\u099F\u09BF \u09B8\u09BE\u09AA\u09CB\u09B0\u09CD\u099F\u09C7\u09B0 \u09AE\u09A7\u09CD\u09AF\u09C7 \u0986\u099B\u09C7 \u09B8\u09C7\u099F\u0986\u09AA, \u099F\u09CD\u09B0\u09BE\u09AC\u09B2\u09B6\u09C1\u099F\u09BF\u0982, Wi\u2011Fi/\u09AA\u09CD\u09B0\u09BF\u09A8\u09CD\u099F\u09BE\u09B0 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE, \u09A8\u09C7\u099F\u0993\u09DF\u09BE\u09B0\u09CD\u0995 \u09B9\u09C7\u09B2\u09CD\u09AA \u0993 \u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0\u09BF\u0995 \u0997\u09BE\u0987\u09A1\u09C7\u09A8\u09CD\u09B8\u0964 \u09A1\u09BF\u09AD\u09BE\u0987\u09B8 \u0993 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE\u099F\u09BE \u09AC\u09B2\u09C1\u09A8, \u09B8\u09AC\u099A\u09C7\u09DF\u09C7 \u09A6\u09CD\u09B0\u09C1\u09A4 \u09B8\u09AE\u09BE\u09A7\u09BE\u09A8\u09C7\u09B0 \u09AA\u09A5 \u09AC\u09B2\u09AC\u0964", quick: ["\u0986\u0987\u099F\u09BF \u09B8\u09BE\u09AA\u09CB\u09B0\u09CD\u099F \u09A8\u09BF\u09A8","WhatsApp","\u09A1\u09BE\u09DF\u09BE\u0997\u09A8\u09B8\u09CD\u099F\u09BF\u0995 \u09AC\u09C1\u0995 \u0995\u09B0\u09C1\u09A8"] },
    hi: { text: "\u0906\u0908\u091F\u0940 \u0938\u092A\u094B\u0930\u094D\u091F \u092E\u0947\u0902 \u0938\u0947\u091F\u0905\u092A, \u091F\u094D\u0930\u092C\u0932\u0936\u0942\u091F\u093F\u0902\u0917, Wi\u2011Fi/\u092A\u094D\u0930\u093F\u0902\u091F\u0930 \u0938\u092E\u0938\u094D\u092F\u093E, \u0928\u0947\u091F\u0935\u0930\u094D\u0915 \u092E\u0926\u0926 \u0914\u0930 \u0935\u094D\u092F\u093E\u0935\u0939\u093E\u0930\u093F\u0915 \u0917\u093E\u0907\u0921\u0947\u0902\u0938 \u0936\u093E\u092E\u093F\u0932 \u0939\u0948\u0964 \u0921\u093F\u0935\u093E\u0907\u0938 \u0914\u0930 \u0938\u092E\u0938\u094D\u092F\u093E \u092C\u0924\u093E\u090F\u0902, \u0938\u092C\u0938\u0947 \u0924\u0947\u091C\u093C \u0930\u093E\u0938\u094D\u0924\u093E \u0938\u0941\u091D\u093E\u090A\u0901\u0917\u093E\u0964", quick: ["\u0906\u0908\u091F\u0940 \u0938\u092A\u094B\u0930\u094D\u091F \u0932\u0947\u0902","WhatsApp","\u0921\u093E\u092F\u0917\u094D\u0928\u094B\u0938\u094D\u091F\u093F\u0915 \u092C\u0941\u0915 \u0915\u0930\u0947\u0902"] }
  },
  accessories: {
    bn: { text: "\u0985\u09CD\u09AF\u09BE\u0995\u09CD\u09B8\u09C7\u09B8\u09B0\u09BF\u099C \u0993 \u0995\u09AE\u09CD\u09AA\u09CB\u09A8\u09C7\u09A8\u09CD\u099F \u0986\u09AA\u09A8\u09BE\u09B0 \u09A1\u09BF\u09AD\u09BE\u0987\u09B8 \u0993 \u09AC\u09BE\u099C\u09C7\u099F \u0985\u09A8\u09C1\u09AF\u09BE\u09DF\u09C0 \u09AE\u09BF\u09B2\u09BF\u09DF\u09C7 \u09A6\u09C7\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u0964 \u09AE\u09A1\u09C7\u09B2 \u098F\u09AC\u0982 \u0995\u09C0 \u0995\u09BE\u099C\u09C7 \u09B2\u09BE\u0997\u09AC\u09C7 \u09AC\u09B2\u09C1\u09A8, \u09AF\u09BE\u09A4\u09C7 \u09B8\u09A0\u09BF\u0995 \u09B8\u09BE\u099C\u09C7\u09B6\u09A8 \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u0964", quick: ["\u09AA\u09BE\u09B0\u09CD\u099F\u09B8 \u099C\u09BF\u099C\u09CD\u099E\u09C7\u09B8 \u0995\u09B0\u09C1\u09A8","\u0986\u09AA\u0997\u09CD\u09B0\u09C7\u09A1 \u09AA\u09CD\u09B2\u09CD\u09AF\u09BE\u09A8 \u0995\u09B0\u09C1\u09A8","WhatsApp"] },
    hi: { text: "\u090F\u0915\u094D\u0938\u0947\u0938\u0930\u0940\u091C\u093C \u0914\u0930 \u0915\u0902\u092A\u094B\u0928\u0947\u0902\u091F \u0906\u092A\u0915\u0947 \u0921\u093F\u0935\u093E\u0907\u0938 \u0914\u0930 \u092C\u091C\u091F \u0915\u0947 \u0905\u0928\u0941\u0938\u093E\u0930 \u092E\u0948\u091A \u0915\u093F\u090F \u091C\u093E \u0938\u0915\u0924\u0947 \u0939\u0948\u0902\u0964 \u092E\u0949\u0921\u0932 \u0914\u0930 \u0909\u092A\u092F\u094B\u0917 \u092C\u0924\u093E\u090F\u0902, \u0924\u093E\u0915\u093F \u0938\u0939\u0940 \u0938\u0941\u091D\u093E\u0935 \u092E\u093F\u0932\u0947\u0964", quick: ["\u092A\u093E\u0930\u094D\u091F\u094D\u0938 \u092A\u0942\u091B\u0947\u0902","\u0905\u092A\u0917\u094D\u0930\u0947\u0921 \u092A\u094D\u0932\u093E\u0928 \u0915\u0930\u0947\u0902","WhatsApp"] }
  },
  speed: {
    bn: { text: "\u09AA\u09C7\u099C\u09C7\u09B0 Internet Speed Meter \u09A6\u09BF\u09DF\u09C7 \u09A1\u09BE\u0989\u09A8\u09B2\u09CB\u09A1, \u0986\u09AA\u09B2\u09CB\u09A1, \u09B2\u09C7\u099F\u09C7\u09A8\u09CD\u09B8\u09BF \u0993 \u099C\u09BF\u099F\u09BE\u09B0 \u09AA\u09B0\u09C0\u0995\u09CD\u09B7\u09BE \u0995\u09B0\u09C1\u09A8\u0964 \u09AB\u09B2\u09BE\u09AB\u09B2 \u0986\u09AA\u09A8\u09BE\u09B0 \u09A1\u09BF\u09AD\u09BE\u0987\u09B8, Wi\u2011Fi, \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0 \u09A6\u09C2\u09B0\u09A4\u09CD\u09AC \u0993 \u09A8\u09C7\u099F\u0993\u09DF\u09BE\u09B0\u09CD\u0995 \u09B2\u09CB\u09A1\u09C7\u09B0 \u0989\u09AA\u09B0 \u09A8\u09BF\u09B0\u09CD\u09AD\u09B0 \u0995\u09B0\u09C7\u0964", quick: ["\u09B8\u09CD\u09AA\u09BF\u09A1 \u09AE\u09BF\u099F\u09BE\u09B0 \u0996\u09C1\u09B2\u09C1\u09A8","\u09AB\u09BF\u0995\u09CD\u09B8 \u0997\u09BE\u0987\u09A1","\u099F\u09BF\u09AE\u09C7\u09B0 \u09B8\u09BE\u09A5\u09C7 \u0995\u09A5\u09BE \u09AC\u09B2\u09C1\u09A8"] },
    hi: { text: "\u092A\u0947\u091C \u0915\u0947 Internet Speed Meter \u0938\u0947 \u0921\u093E\u0909\u0928\u0932\u094B\u0921, \u0905\u092A\u0932\u094B\u0921, \u0932\u0947\u091F\u0947\u0902\u0938\u0940 \u0914\u0930 \u091C\u093F\u091F\u0930 \u091C\u093E\u0902\u091A\u0947\u0902\u0964 \u092A\u0930\u093F\u0923\u093E\u092E \u0906\u092A\u0915\u0947 \u0921\u093F\u0935\u093E\u0907\u0938, Wi\u2011Fi, \u0938\u0930\u094D\u0935\u0930 \u0926\u0942\u0930\u0940 \u0914\u0930 \u0928\u0947\u091F\u0935\u0930\u094D\u0915 \u0932\u094B\u0921 \u092A\u0930 \u0928\u093F\u0930\u094D\u092D\u0930 \u0915\u0930\u0924\u0947 \u0939\u0948\u0902\u0964", quick: ["\u0938\u094D\u092A\u0940\u0921 \u092E\u0940\u091F\u0930 \u0916\u094B\u0932\u0947\u0902","\u092B\u093F\u0915\u094D\u0938 \u0917\u093E\u0907\u0921","\u091F\u0940\u092E \u0938\u0947 \u092C\u093E\u0924 \u0915\u0930\u0947\u0902"] }
  },
  health: {
    bn: { text: "PC Health Check \u09AC\u09CD\u09B0\u09BE\u0989\u099C\u09BE\u09B0\u09C7 read-only \u099A\u09C7\u0995 \u099A\u09BE\u09B2\u09BE\u09DF \u2014 \u09A1\u09BF\u09AD\u09BE\u0987\u09B8, \u09AC\u09CD\u09AF\u09BE\u099F\u09BE\u09B0\u09BF, \u09B8\u09CD\u099F\u09CB\u09B0\u09C7\u099C, \u09AE\u09C7\u09AE\u09B0\u09BF \u0993 \u09AA\u09BE\u09B0\u09AB\u09B0\u09AE\u09CD\u09AF\u09BE\u09A8\u09CD\u09B8 \u09B8\u09BF\u0997\u09A8\u09CD\u09AF\u09BE\u09B2 \u09A6\u09C7\u0996\u09C7\u0964 \u0997\u09AD\u09C0\u09B0 \u09B0\u09BF\u09AA\u09CB\u09B0\u09CD\u099F\u09C7\u09B0 \u099C\u09A8\u09CD\u09AF \u09A1\u09BE\u09DF\u09BE\u0997\u09A8\u09B8\u09CD\u099F\u09BF\u0995 \u09B0\u09BF\u09AA\u09CB\u09B0\u09CD\u099F \u09B6\u09C7\u09DF\u09BE\u09B0 \u0995\u09B0\u09A4\u09C7 \u09AA\u09BE\u09B0\u09C7\u09A8\u0964", quick: ["\u09B9\u09C7\u09B2\u09A5 \u099A\u09C7\u0995 \u0996\u09C1\u09B2\u09C1\u09A8","\u09A1\u09BE\u09DF\u09BE\u0997\u09A8\u09B8\u09CD\u099F\u09BF\u0995 \u09AC\u09C1\u0995 \u0995\u09B0\u09C1\u09A8","WhatsApp"] },
    hi: { text: "PC Health Check \u092C\u094D\u0930\u093E\u0909\u091C\u093C\u0930 \u092E\u0947\u0902 read-only \u091C\u093E\u0902\u091A \u091A\u0932\u093E\u0924\u093E \u0939\u0948 \u2014 \u0921\u093F\u0935\u093E\u0907\u0938, \u092C\u0948\u091F\u0930\u0940, \u0938\u094D\u091F\u094B\u0930\u0947\u091C, \u092E\u0947\u092E\u094B\u0930\u0940 \u0914\u0930 \u092A\u0930\u092B\u0949\u0930\u094D\u092E\u0947\u0902\u0938 \u0938\u093F\u0917\u094D\u0928\u0932 \u0926\u0947\u0916\u0924\u093E \u0939\u0948\u0964 \u0917\u0939\u0930\u0940 \u0930\u093F\u092A\u094B\u0930\u094D\u091F \u0915\u0947 \u0932\u093F\u090F \u0921\u093E\u092F\u0917\u094D\u0928\u094B\u0938\u094D\u091F\u093F\u0915 \u0930\u093F\u092A\u094B\u0930\u094D\u091F \u0936\u0947\u092F\u0930 \u0915\u0930 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902\u0964", quick: ["\u0939\u0947\u0932\u094D\u0925 \u091A\u0947\u0915 \u0916\u094B\u0932\u0947\u0902","\u0921\u093E\u092F\u0917\u094D\u0928\u094B\u0938\u094D\u091F\u093F\u0915 \u092C\u0941\u0915 \u0915\u0930\u0947\u0902","WhatsApp"] }
  },
  guides: {
    bn: { text: "Fix Guides \u09B8\u09C7\u0995\u09B6\u09A8\u09C7 \u09AA\u09BE\u0993\u09DF\u09BE\u09B0 \u09A8\u09BE \u0986\u09B8\u09BE, \u0993\u09AD\u09BE\u09B0\u09B9\u09BF\u099F\u09BF\u0982, \u09AC\u09CD\u09B2\u09C1 \u09B8\u09CD\u0995\u09CD\u09B0\u09BF\u09A8, \u09B8\u09CD\u09B2\u09CB \u09AA\u09BF\u09B8\u09BF, Wi\u2011Fi \u09A1\u09CD\u09B0\u09AA, \u09A1\u09C7\u099F\u09BE \u09B2\u09B8 \u0987\u09A4\u09CD\u09AF\u09BE\u09A6\u09BF \u09B8\u09BE\u09A7\u09BE\u09B0\u09A3 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE\u09B0 \u09A7\u09BE\u09AA\u09C7-\u09A7\u09BE\u09AA\u09C7 \u09B8\u09AE\u09BE\u09A7\u09BE\u09A8 \u0986\u099B\u09C7\u0964 \u0997\u09BE\u0987\u09A1 \u0996\u09C1\u09B2\u09C1\u09A8 \u09AC\u09BE \u0986\u09AA\u09A8\u09BE\u09B0 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE\u099F\u09BE \u09B2\u09BF\u0996\u09C1\u09A8\u0964", quick: ["\u09AA\u09BE\u0993\u09DF\u09BE\u09B0 \u09A8\u09C7\u0987","\u09AC\u09CD\u09B2\u09C1 \u09B8\u09CD\u0995\u09CD\u09B0\u09BF\u09A8","\u09B8\u09CD\u09B2\u09CB \u09AA\u09BF\u09B8\u09BF","Wi\u2011Fi \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE","\u09A1\u09C7\u099F\u09BE \u09B0\u09BF\u0995\u09AD\u09BE\u09B0\u09BF"] },
    hi: { text: "Fix Guides \u0938\u0947\u0915\u094D\u0936\u0928 \u092E\u0947\u0902 \u092A\u093E\u0935\u0930 \u0928 \u0906\u0928\u093E, \u0913\u0935\u0930\u0939\u0940\u091F\u093F\u0902\u0917, \u092C\u094D\u0932\u0942 \u0938\u094D\u0915\u094D\u0930\u0940\u0928, \u0927\u0940\u092E\u093E \u092A\u0940\u0938\u0940, Wi\u2011Fi \u0921\u094D\u0930\u0949\u092A, \u0921\u0947\u091F\u093E \u0932\u0949\u0938 \u091C\u0948\u0938\u0940 \u0906\u092E \u0938\u092E\u0938\u094D\u092F\u093E\u0913\u0902 \u0915\u0947 \u0938\u094D\u091F\u0947\u092A-\u092C\u093E\u092F-\u0938\u094D\u091F\u0947\u092A \u0938\u092E\u093E\u0927\u093E\u0928 \u0939\u0948\u0902\u0964 \u0917\u093E\u0907\u0921 \u0916\u094B\u0932\u0947\u0902 \u092F\u093E \u0905\u092A\u0928\u0940 \u0938\u092E\u0938\u094D\u092F\u093E \u0932\u093F\u0916\u0947\u0902\u0964", quick: ["\u092A\u093E\u0935\u0930 \u0928\u0939\u0940\u0902","\u092C\u094D\u0932\u0942 \u0938\u094D\u0915\u094D\u0930\u0940\u0928","\u0927\u0940\u092E\u093E \u092A\u0940\u0938\u0940","Wi\u2011Fi \u0938\u092E\u0938\u094D\u092F\u093E","\u0921\u0947\u091F\u093E \u0930\u093F\u0915\u0935\u0930\u0940"] }
  },
  process: {
    bn: { text: "\u0995\u09BE\u099C\u09C7\u09B0 \u09A7\u09BE\u09AA:\n1. \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE \u09B6\u09C1\u09A8\u09C7 \u09A1\u09BE\u09DF\u09BE\u0997\u09A8\u09CB\u09B8\u09BF\u09B8\u0964\n2. \u0995\u09BE\u099C \u09B6\u09C1\u09B0\u09C1 \u0995\u09B0\u09BE\u09B0 \u0986\u0997\u09C7 \u0985\u09AA\u09B6\u09A8 \u0993 \u0996\u09B0\u099A \u09B8\u09CD\u09AA\u09B7\u09CD\u099F \u0995\u09B0\u09BE\u0964\n3. \u09B0\u09BF\u09AA\u09C7\u09DF\u09BE\u09B0/\u09AC\u09BF\u09B2\u09CD\u09A1/\u09B8\u09C1\u09B0\u0995\u09CD\u09B7\u09BE \u0995\u09BE\u099C \u0995\u09B0\u09BE\u0964\n4. \u099F\u09C7\u09B8\u09CD\u099F \u0995\u09B0\u09C7 \u09B9\u09CD\u09AF\u09BE\u09A8\u09CD\u09A1\u0993\u09AD\u09BE\u09B0 \u0993 \u09AC\u09C1\u099D\u09BF\u09DF\u09C7 \u09A6\u09C7\u0993\u09DF\u09BE\u0964", quick: ["\u09A1\u09BE\u09DF\u09BE\u0997\u09A8\u09B8\u09CD\u099F\u09BF\u0995 \u09AC\u09C1\u0995 \u0995\u09B0\u09C1\u09A8","\u09B0\u09BF\u0995\u09CB\u09DF\u09C7\u09B8\u09CD\u099F \u09AA\u09BE\u09A0\u09BE\u09A8","WhatsApp"] },
    hi: { text: "\u0915\u093E\u092E \u0915\u0947 \u091A\u0930\u0923:\n1. \u0938\u092E\u0938\u094D\u092F\u093E \u0938\u0941\u0928\u0915\u0930 \u0921\u093E\u092F\u0917\u094D\u0928\u094B\u0938\u093F\u0938\u0964\n2. \u0915\u093E\u092E \u0936\u0941\u0930\u0942 \u0915\u0930\u0928\u0947 \u0938\u0947 \u092A\u0939\u0932\u0947 \u0935\u093F\u0915\u0932\u094D\u092A \u0914\u0930 \u0916\u0930\u094D\u091A \u0938\u094D\u092A\u0937\u094D\u091F \u0915\u0930\u0928\u093E\u0964\n3. \u0930\u093F\u092A\u0947\u092F\u0930/\u092C\u093F\u0932\u094D\u0921/\u0938\u0941\u0930\u0915\u094D\u0937\u093E \u0915\u093E\u092E\u0964\n4. \u091F\u0947\u0938\u094D\u091F \u0915\u0930\u0915\u0947 \u0939\u0948\u0902\u0921\u0913\u0935\u0930 \u0914\u0930 \u0938\u092E\u091D\u093E\u0928\u093E\u0964", quick: ["\u0921\u093E\u092F\u0917\u094D\u0928\u094B\u0938\u094D\u091F\u093F\u0915 \u092C\u0941\u0915 \u0915\u0930\u0947\u0902","\u0930\u093F\u0915\u094D\u0935\u0947\u0938\u094D\u091F \u092D\u0947\u091C\u0947\u0902","WhatsApp"] }
  },
  pricing: {
    bn: { text: "\u0996\u09B0\u099A \u09A1\u09BE\u09DF\u09BE\u0997\u09A8\u09CB\u09B8\u09BF\u09B8 \u0993 \u09AA\u09BE\u09B0\u09CD\u099F\u09B8\u09C7\u09B0 \u0989\u09AA\u09B0 \u09A8\u09BF\u09B0\u09CD\u09AD\u09B0 \u0995\u09B0\u09C7\u0964 \u0995\u09BE\u099C \u09B6\u09C1\u09B0\u09C1 \u0995\u09B0\u09BE\u09B0 \u0986\u0997\u09C7 \u09AA\u09B0\u09BF\u09B7\u09CD\u0995\u09BE\u09B0 \u09A1\u09BE\u09DF\u09BE\u0997\u09A8\u09CB\u09B8\u09BF\u09B8, \u09AA\u09CD\u09B0\u09B8\u09CD\u09A4\u09BE\u09AC\u09BF\u09A4 \u09B8\u09AE\u09BE\u09A7\u09BE\u09A8 \u0993 \u0996\u09B0\u099A \u099C\u09BE\u09A8\u09BE\u09A8\u09CB \u09B9\u09DF\u0964", quick: ["\u0995\u09CB\u099F \u099A\u09BE\u09A8","\u09A1\u09BE\u09DF\u09BE\u0997\u09A8\u09B8\u09CD\u099F\u09BF\u0995 \u09AC\u09C1\u0995 \u0995\u09B0\u09C1\u09A8","WhatsApp"] },
    hi: { text: "\u0916\u0930\u094D\u091A \u0921\u093E\u092F\u0917\u094D\u0928\u094B\u0938\u093F\u0938 \u0914\u0930 \u092A\u093E\u0930\u094D\u091F\u094D\u0938 \u092A\u0930 \u0928\u093F\u0930\u094D\u092D\u0930 \u0915\u0930\u0924\u093E \u0939\u0948\u0964 \u0915\u093E\u092E \u0936\u0941\u0930\u0942 \u0939\u094B\u0928\u0947 \u0938\u0947 \u092A\u0939\u0932\u0947 \u0938\u093E\u092B \u0921\u093E\u092F\u0917\u094D\u0928\u094B\u0938\u093F\u0938, \u0938\u0941\u091D\u093E\u092F\u093E \u0917\u092F\u093E \u0938\u092E\u093E\u0927\u093E\u0928 \u0914\u0930 \u0916\u0930\u094D\u091A \u092C\u0924\u093E\u092F\u093E \u091C\u093E\u0924\u093E \u0939\u0948\u0964", quick: ["\u0915\u094B\u091F \u0932\u0947\u0902","\u0921\u093E\u092F\u0917\u094D\u0928\u094B\u0938\u094D\u091F\u093F\u0915 \u092C\u0941\u0915 \u0915\u0930\u0947\u0902","WhatsApp"] }
  },
  turnaround: {
    bn: { text: "\u0995\u09A4 \u09B8\u09AE\u09DF \u09B2\u09BE\u0997\u09AC\u09C7 \u09A4\u09BE \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE\u09B0 \u09A7\u09B0\u09A8, \u09AA\u09BE\u09B0\u09CD\u099F\u09B8 \u0993 \u0995\u09BF\u0989-\u098F\u09B0 \u0989\u09AA\u09B0 \u09A8\u09BF\u09B0\u09CD\u09AD\u09B0 \u0995\u09B0\u09C7\u0964 \u09A1\u09BE\u09DF\u09BE\u0997\u09A8\u09CB\u09B8\u09BF\u09B8\u09C7\u09B0 \u09AA\u09B0 \u0986\u09A8\u09C1\u09AE\u09BE\u09A8\u09BF\u0995 \u09B8\u09AE\u09DF \u099C\u09BE\u09A8\u09BE\u09A8\u09CB \u09B9\u09DF\u0964 \u099C\u09B0\u09C1\u09B0\u09BF \u09B9\u09B2\u09C7 WhatsApp-\u098F \u09AE\u09A1\u09C7\u09B2 \u0993 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE \u09B2\u09BF\u0996\u09C1\u09A8\u0964", quick: ["WhatsApp","\u09A1\u09BE\u09DF\u09BE\u0997\u09A8\u09B8\u09CD\u099F\u09BF\u0995 \u09AC\u09C1\u0995 \u0995\u09B0\u09C1\u09A8","\u099F\u09BF\u09AE\u09C7\u09B0 \u09B8\u09BE\u09A5\u09C7 \u0995\u09A5\u09BE \u09AC\u09B2\u09C1\u09A8"] },
    hi: { text: "\u0915\u093F\u0924\u0928\u093E \u0938\u092E\u092F \u0932\u0917\u0947\u0917\u093E \u092F\u0939 \u0938\u092E\u0938\u094D\u092F\u093E, \u092A\u093E\u0930\u094D\u091F\u094D\u0938 \u0914\u0930 \u0915\u094D\u092F\u0942 \u092A\u0930 \u0928\u093F\u0930\u094D\u092D\u0930 \u0915\u0930\u0924\u093E \u0939\u0948\u0964 \u0921\u093E\u092F\u0917\u094D\u0928\u094B\u0938\u093F\u0938 \u0915\u0947 \u092C\u093E\u0926 \u0905\u0928\u0941\u092E\u093E\u0928\u093F\u0924 \u0938\u092E\u092F \u092C\u0924\u093E\u092F\u093E \u091C\u093E\u0924\u093E \u0939\u0948\u0964 \u091C\u0930\u0942\u0930\u0940 \u0939\u094B \u0924\u094B WhatsApp \u092A\u0930 \u092E\u0949\u0921\u0932 \u0914\u0930 \u0938\u092E\u0938\u094D\u092F\u093E \u0932\u093F\u0916\u0947\u0902\u0964", quick: ["WhatsApp","\u0921\u093E\u092F\u0917\u094D\u0928\u094B\u0938\u094D\u091F\u093F\u0915 \u092C\u0941\u0915 \u0915\u0930\u0947\u0902","\u091F\u0940\u092E \u0938\u0947 \u092C\u093E\u0924 \u0915\u0930\u0947\u0902"] }
  },
  about: {
    bn: { text: "\u0986\u09AE\u09BF Cybersertex \u09B8\u09BE\u0987\u099F \u0985\u09CD\u09AF\u09BE\u09B8\u09BF\u09B8\u09CD\u099F\u09CD\u09AF\u09BE\u09A8\u09CD\u099F\u0964 \u0986\u09AE\u09BF \u09B8\u09BE\u09A7\u09BE\u09B0\u09A3 \u09AA\u09CD\u09B0\u09B6\u09CD\u09A8\u09C7\u09B0 \u0989\u09A4\u09CD\u09A4\u09B0 \u09A6\u09BF\u09A4\u09C7 \u09AA\u09BE\u09B0\u09BF \u098F\u09AC\u0982 \u09B8\u09A0\u09BF\u0995 \u09B8\u09BE\u09B0\u09CD\u09AD\u09BF\u09B8\u09C7 \u09A8\u09BF\u09A4\u09C7 \u09B8\u09BE\u09B9\u09BE\u09AF\u09CD\u09AF \u0995\u09B0\u09BF\u0964 \u0986\u09B8\u09B2 \u09A1\u09BE\u09DF\u09BE\u0997\u09A8\u09CB\u09B8\u09BF\u09B8\u09C7\u09B0 \u099C\u09A8\u09CD\u09AF \u099F\u09BF\u09AE WhatsApp \u09AC\u09BE \u09B8\u09BE\u09B0\u09CD\u09AD\u09BF\u09B8 \u09B0\u09BF\u0995\u09CB\u09DF\u09C7\u09B8\u09CD\u099F\u09C7 \u09B8\u09BE\u09B9\u09BE\u09AF\u09CD\u09AF \u0995\u09B0\u09AC\u09C7\u0964", quick: ["\u09B0\u09BF\u0995\u09CB\u09DF\u09C7\u09B8\u09CD\u099F \u09AA\u09BE\u09A0\u09BE\u09A8","WhatsApp","\u09B8\u09AE\u09DF\u09B8\u09C2\u099A\u09BF"] },
    hi: { text: "\u092E\u0948\u0902 Cybersertex \u0938\u093E\u0907\u091F \u0905\u0938\u093F\u0938\u094D\u091F\u0947\u0902\u091F \u0939\u0942\u0901\u0964 \u092E\u0948\u0902 \u0938\u093E\u092E\u093E\u0928\u094D\u092F \u0938\u0935\u093E\u0932\u094B\u0902 \u0915\u0947 \u091C\u0935\u093E\u092C \u0926\u0947 \u0938\u0915\u0924\u093E \u0939\u0942\u0901 \u0914\u0930 \u0938\u0939\u0940 \u0938\u0930\u094D\u0935\u093F\u0938 \u0924\u0915 \u0932\u0947 \u091C\u093E \u0938\u0915\u0924\u093E \u0939\u0942\u0901\u0964 \u0905\u0938\u0932\u0940 \u0921\u093E\u092F\u0917\u094D\u0928\u094B\u0938\u093F\u0938 \u0915\u0947 \u0932\u093F\u090F \u091F\u0940\u092E WhatsApp \u092F\u093E \u0938\u0930\u094D\u0935\u093F\u0938 \u0930\u093F\u0915\u094D\u0935\u0947\u0938\u094D\u091F \u092A\u0930 \u092E\u0926\u0926 \u0915\u0930\u0947\u0917\u0940\u0964", quick: ["\u0930\u093F\u0915\u094D\u0935\u0947\u0938\u094D\u091F \u092D\u0947\u091C\u0947\u0902","WhatsApp","\u0938\u092E\u092F"] }
  },
  human: {
    bn: { text: "\u09A0\u09BF\u0995 \u0986\u099B\u09C7 \u2014 \u09B8\u09B0\u09BE\u09B8\u09B0\u09BF \u0995\u09A5\u09BE \u09AC\u09B2\u09A4\u09C7 WhatsApp \u09AC\u09BE \u0987\u09AE\u09C7\u0987\u09B2\u09C7 \u09AE\u09C7\u09B8\u09C7\u099C \u0995\u09B0\u09C1\u09A8, \u0985\u09A5\u09AC\u09BE \u0986\u09AA\u09A8\u09BE\u09B0 \u09AC\u09BF\u09AC\u09B0\u09A3 \u09A6\u09BF\u09DF\u09C7 \u09B8\u09BE\u09B0\u09CD\u09AD\u09BF\u09B8 \u09B0\u09BF\u0995\u09CB\u09DF\u09C7\u09B8\u09CD\u099F \u09AA\u09BE\u09A0\u09BE\u09A8\u0964", quick: ["WhatsApp","\u0987\u09AE\u09C7\u0987\u09B2","\u09B0\u09BF\u0995\u09CB\u09DF\u09C7\u09B8\u09CD\u099F \u09AA\u09BE\u09A0\u09BE\u09A8"] },
    hi: { text: "\u0920\u0940\u0915 \u0939\u0948 \u2014 \u0938\u0940\u0927\u0947 \u092C\u093E\u0924 \u0915\u0930\u0928\u0947 \u0915\u0947 \u0932\u093F\u090F WhatsApp \u092F\u093E \u0908\u092E\u0947\u0932 \u092A\u0930 \u092E\u0948\u0938\u0947\u091C \u0915\u0930\u0947\u0902, \u092F\u093E \u0935\u093F\u0935\u0930\u0923 \u0915\u0947 \u0938\u093E\u0925 \u0938\u0930\u094D\u0935\u093F\u0938 \u0930\u093F\u0915\u094D\u0935\u0947\u0938\u094D\u091F \u092D\u0947\u091C\u0947\u0902\u0964", quick: ["WhatsApp","\u0908\u092E\u0947\u0932","\u0930\u093F\u0915\u094D\u0935\u0947\u0938\u094D\u091F \u092D\u0947\u091C\u0947\u0902"] }
  },
  thanks: {
    bn: { text: "\u0986\u09AA\u09A8\u09BE\u0995\u09C7\u0993 \u09A7\u09A8\u09CD\u09AF\u09AC\u09BE\u09A6\u0964 \u09A1\u09BF\u09AD\u09BE\u0987\u09B8 \u09AC\u09BE \u09AA\u09CD\u09B0\u099C\u09C7\u0995\u09CD\u099F \u09A8\u09BF\u09DF\u09C7 \u09B8\u09BE\u09B9\u09BE\u09AF\u09CD\u09AF \u09B2\u09BE\u0997\u09B2\u09C7 \u0986\u09AE\u09BF \u0986\u099B\u09BF\u0964", quick: ["\u09B0\u09BF\u0995\u09CB\u09DF\u09C7\u09B8\u09CD\u099F \u09AA\u09BE\u09A0\u09BE\u09A8","WhatsApp","\u09B8\u09AE\u09DF\u09B8\u09C2\u099A\u09BF"] },
    hi: { text: "\u0906\u092A\u0915\u093E \u092D\u0940 \u0927\u0928\u094D\u092F\u0935\u093E\u0926\u0964 \u0921\u093F\u0935\u093E\u0907\u0938 \u092F\u093E \u092A\u094D\u0930\u094B\u091C\u0947\u0915\u094D\u091F \u092E\u0947\u0902 \u092E\u0926\u0926 \u091A\u093E\u0939\u093F\u090F \u0939\u094B \u0924\u094B \u092E\u0948\u0902 \u0939\u0942\u0901\u0964", quick: ["\u0930\u093F\u0915\u094D\u0935\u0947\u0938\u094D\u091F \u092D\u0947\u091C\u0947\u0902","WhatsApp","\u0938\u092E\u092F"] }
  },
  bye: {
    bn: { text: "\u09AD\u09BE\u09B2\u09CB \u09A5\u09BE\u0995\u09AC\u09C7\u09A8\u0964 \u09AA\u09CD\u09B0\u09B8\u09CD\u09A4\u09C1\u09A4 \u09B9\u09B2\u09C7 \u09B0\u09BF\u0995\u09CB\u09DF\u09C7\u09B8\u09CD\u099F \u09AB\u09B0\u09CD\u09AE \u09AC\u09BE WhatsApp \u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0 \u0995\u09B0\u09A4\u09C7 \u09AA\u09BE\u09B0\u09C7\u09A8\u0964", quick: ["\u09B0\u09BF\u0995\u09CB\u09DF\u09C7\u09B8\u09CD\u099F \u09AA\u09BE\u09A0\u09BE\u09A8","WhatsApp"] },
    hi: { text: "\u0927\u094D\u092F\u093E\u0928 \u0930\u0916\u093F\u090F\u0964 \u091C\u092C \u0924\u0948\u092F\u093E\u0930 \u0939\u094B\u0902, \u0930\u093F\u0915\u094D\u0935\u0947\u0938\u094D\u091F \u092B\u0949\u0930\u094D\u092E \u092F\u093E WhatsApp \u0907\u0938\u094D\u0924\u0947\u092E\u093E\u0932 \u0915\u0930 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902\u0964", quick: ["\u0930\u093F\u0915\u094D\u0935\u0947\u0938\u094D\u091F \u092D\u0947\u091C\u0947\u0902","WhatsApp"] }
  }
};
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
      if (action.showGuideList) {
        link.addEventListener("click", (event) => {
          event.preventDefault();
          sendChatMessage("Fix guides");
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

function loadChatLanguage() {
  try {
    const saved = localStorage.getItem(CHAT_LANG_STORAGE_KEY);
    if (saved && CHAT_LANG_LABELS[saved]) return saved;
  } catch (error) {}
  // Default to browser language hint, else English.
  const nav = (Array.isArray(navigator.languages) && navigator.languages[0]) || navigator.language || "";
  if (/^bn/i.test(nav)) return "bn";
  if (/^hi/i.test(nav)) return "hi";
  return "en";
}

function saveChatLanguage(lang) {
  try { localStorage.setItem(CHAT_LANG_STORAGE_KEY, lang); } catch (error) {}
}

function loadChatLanguageManual() {
  try { return localStorage.getItem(CHAT_LANG_MANUAL_KEY) === "1"; } catch (error) { return false; }
}

function saveChatLanguageManual(value) {
  try { localStorage.setItem(CHAT_LANG_MANUAL_KEY, value ? "1" : "0"); } catch (error) {}
}

function updateChatLanguageUi() {
  document.querySelectorAll("[data-chat-lang]").forEach((btn) => {
    const active = btn.dataset.chatLang === chatLanguage;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
  const ui = CHAT_LANG_UI[chatLanguage] || CHAT_LANG_UI.en;
  if (chatInput && ui && ui.placeholder) chatInput.placeholder = ui.placeholder;
  const label = document.querySelector(".chat-language-label");
  if (label) {
    label.textContent = chatLanguage === "bn" ? "ভাষা" : chatLanguage === "hi" ? "भाषा" : "Reply in";
  }
}

function setChatLanguage(lang, options = {}) {
  if (!CHAT_LANG_LABELS[lang]) return;
  const changed = chatLanguage !== lang;
  chatLanguage = lang;
  if (options.manual) {
    chatLanguageManual = true;
    saveChatLanguageManual(true);
  }
  saveChatLanguage(lang);
  updateChatLanguageUi();

  const ui = CHAT_LANG_UI[lang] || CHAT_LANG_UI.en;
  if (options.announce && options.manual) {
    addChatMessage({ role: "bot", text: ui.changed, quick: ui.quick, actions: [] }, { type: true });
    return;
  }
  if (changed || options.announce) {
    setChatQuickReplies(ui.quick || CHAT_LANG_UI.en.quick);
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
    // Ignore backend "unsupported language" or empty/error placeholders so local reply is used.
    if (!reply) return "";
    if (/unsupported\s+language|language\s+not\s+supported/i.test(reply)) return "";
    // If the backend ignored the requested language, fall back to the localized
    // built-in reply instead of showing English to a Bengali/Hindi user.
    if (lang === "bn" && !/[\u0980-\u09FF]/.test(reply)) return "";
    if (lang === "hi" && !/[\u0900-\u097F]/.test(reply)) return "";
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
    const wantsGuideList = isFixGuideListRequest(text);
    const localReply = wantsGuideList && !guide
      ? buildFixGuideListReply(lang)
      : guide
        ? buildGuideReply(guide, lang)
        : wantsGuideList
          ? buildFixGuideListReply(lang)
          : localizeChatReply(intent, lang);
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

function initFooterSignature() {
  const signature = document.getElementById("footerSignature");
  if (!signature) return;

  const name = document.getElementById("footerSignatureName") || signature.querySelector(".footer-signature-name");
  if (name && !name.dataset.signatureReady) {
    const text = name.textContent || "";
    const fragment = document.createDocumentFragment();
    [...text].forEach((char, index) => {
      const span = document.createElement("span");
      span.className = "footer-signature-letter";
      span.textContent = char === " " ? "\u00a0" : char;
      span.style.setProperty("--signature-delay", `${index * 75}ms`);
      fragment.append(span);
    });
    name.replaceChildren(fragment);
    name.dataset.signatureReady = "true";
  }

  if (prefersReducedMotion || !("IntersectionObserver" in window)) {
    signature.classList.add("is-visible");
    return;
  }

  signature.classList.add("is-animated");

  const replay = () => {
    signature.classList.remove("is-visible");
    // Force style recalc so the hidden state is committed before revealing.
    void signature.getBoundingClientRect();
    const show = () => signature.classList.add("is-visible");
    requestAnimationFrame(() => {
      requestAnimationFrame(show);
    });
    // Fallback for throttled rAF (background/tab automation).
    window.setTimeout(show, 120);
  };

  const hide = () => {
    signature.classList.remove("is-visible");
  };

  if (!("IntersectionObserver" in window)) {
    signature.classList.add("is-visible");
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) replay();
        else hide();
      });
    },
    { threshold: 0.2 }
  );

  observer.observe(signature);
  signature.addEventListener("click", replay);

  // Fallback for environments where IntersectionObserver is unreliable.
  let hasRevealed = false;
  const revealIfVisible = () => {
    if (hasRevealed) return;
    const rect = signature.getBoundingClientRect();
    const inView = rect.top < window.innerHeight * 0.95 && rect.bottom > 0;
    if (inView) {
      hasRevealed = true;
      replay();
    }
  };
  window.addEventListener("scroll", revealIfVisible, { passive: true });
  window.setTimeout(revealIfVisible, 400);
  window.setTimeout(revealIfVisible, 1200);
}

/* ============================================================
   Automatic festival banners & animated decorations (whole site)
   Dates follow India Standard Time (IST, UTC+5:30). Fixed solar
   dates repeat every year; movable lunar/Hijri dates carry verified
   2026/2027 values, and Easter uses the Computus rule. When no
   festival is active, all theming is removed and the normal design
   returns automatically.
   ============================================================ */

/* Festival celebration copy is always English, independent of chat language. */
const HERO_FESTIVAL_UI = {
  sub: "Warm festive wishes from the Cybersertex workshop",
  badge: "Today's celebration"
};

const HERO_FESTIVAL_MOTIFS = {
  christmas: { emblem: "★", particles: ["❄", "✦", "❅", "★"], floaters: ["❄", "✧", "❅", "★"] },
  newyear: { emblem: "✺", particles: ["✦", "✧", "★", "✺"], floaters: ["✺", "✦", "★", "✧"] },
  lights: { emblem: "✦", particles: ["✦", "✧", "✺", "•"], floaters: ["✦", "✧", "✺", "❋"] },
  colors: { emblem: "✿", particles: ["✿", "❋", "✦", "✧"], floaters: ["✿", "❋", "✺", "✧"] },
  eid: { emblem: "☾", particles: ["☾", "✦", "✧", "★"], floaters: ["☾", "✦", "✧", "❋"] },
  patriotic: { emblem: "✦", particles: ["✦", "★", "✧", "•"], floaters: ["✦", "★", "✺", "✧"] },
  spring: { emblem: "✧", particles: ["✿", "✧", "✦", "❋"], floaters: ["✿", "✧", "✦", "❋"] }
};

/* Ordered by display priority when two observances share a date. */
const HERO_FESTIVALS = [
  { id: "christmas-day", theme: "christmas", fixed: "12-25", greeting: "Merry Christmas!" },
  { id: "new-year-day", theme: "newyear", fixed: "01-01", greeting: "Happy New Year!" },
  { id: "new-year-eve", theme: "newyear", fixed: "12-31", greeting: "Happy New Year's Eve!" },
  { id: "diwali", theme: "lights", dates: { 2026: "11-08", 2027: "10-28" }, duration: 4, greeting: "Happy Diwali!" },
  { id: "kali-puja", theme: "lights", dates: { 2026: "11-08", 2027: "10-28" }, greeting: "Happy Kali Puja!" },
  { id: "chhath-puja", theme: "lights", dates: { 2026: "11-04", 2027: "11-04" }, duration: 4, greeting: "Happy Chhath Puja!" },
  { id: "durga-puja", theme: "lights", dates: { 2026: "10-17", 2027: "10-06" }, duration: 5, greeting: "Shubho Durga Puja!" },
  { id: "dussehra", theme: "lights", dates: { 2026: "10-20", 2027: "10-08" }, duration: 2, greeting: "Happy Dussehra!" },
  { id: "sharad-navratri", theme: "lights", dates: { 2026: "10-11", 2027: "10-02" }, duration: 9, greeting: "Happy Navratri!" },
  { id: "mahalaya", theme: "lights", dates: { 2026: "10-10", 2027: "09-29" }, greeting: "Happy Mahalaya!" },
  { id: "eid-ul-fitr", theme: "eid", dates: { 2026: "03-20", 2027: "03-10" }, duration: 2, greeting: "Eid Mubarak!" },
  { id: "eid-ul-adha", theme: "eid", dates: { 2026: "05-28", 2027: "05-17" }, duration: 3, greeting: "Eid Mubarak — Happy Bakrid!" },
  { id: "eid-e-milad", theme: "eid", dates: { 2026: "08-28", 2027: "08-14" }, greeting: "Happy Eid-e-Milad!" },
  { id: "shab-e-barat", theme: "eid", dates: { 2026: "02-04", 2027: "01-24" }, greeting: "Happy Shab e-Barat!" },
  { id: "shab-e-qadr", theme: "eid", dates: { 2026: "03-17", 2027: "03-06" }, greeting: "Ramadan Mubarak — Shab-e-Qadr!" },
  { id: "muharram", theme: "eid", dates: { 2026: "06-26", 2027: "06-15" }, greeting: "Happy Muharram!" },
  { id: "republic-day", theme: "patriotic", fixed: "01-26", greeting: "Happy Republic Day!" },
  { id: "independence-day", theme: "patriotic", fixed: "08-15", greeting: "Happy Independence Day!" },
  { id: "gandhi-jayanti", theme: "patriotic", fixed: "10-02", greeting: "Happy Gandhi Jayanti!" },
  { id: "ambedkar-jayanti", theme: "patriotic", fixed: "04-14", greeting: "Happy Ambedkar Jayanti!" },
  { id: "netaji-jayanti", theme: "patriotic", fixed: "01-23", greeting: "Happy Netaji Jayanti!" },
  { id: "shivaji-jayanti", theme: "patriotic", fixed: "02-19", greeting: "Happy Shivaji Maharaj Jayanti!" },
  { id: "vivekananda-jayanti", theme: "patriotic", fixed: "01-12", greeting: "Happy Swami Vivekananda Jayanti!" },
  { id: "holi", theme: "colors", dates: { 2026: "03-03", 2027: "03-21" }, duration: 2, greeting: "Happy Holi!" },
  { id: "makar-sankranti", theme: "colors", fixed: "01-14", greeting: "Happy Makar Sankranti!" },
  { id: "lohri", theme: "colors", fixed: "01-13", greeting: "Happy Lohri!" },
  { id: "pongal", theme: "colors", fixed: "01-15", duration: 2, greeting: "Happy Pongal!" },
  { id: "magh-bihu", theme: "colors", fixed: "01-15", greeting: "Happy Magh Bihu!" },
  { id: "ugadi-gudi-padwa", theme: "colors", dates: { 2026: "03-19", 2027: "04-07" }, greeting: "Happy Ugadi & Gudi Padwa!" },
  { id: "pohela-boishakh", theme: "colors", fixed: "04-15", greeting: "Shubho Noboborsho — Happy Bengali New Year!" },
  { id: "bohag-bihu", theme: "colors", fixed: "04-14", duration: 3, greeting: "Happy Rongali Bihu!" },
  { id: "vishu", theme: "spring", fixed: "04-15", greeting: "Happy Vishu!" },
  { id: "onam", theme: "colors", dates: { 2026: "08-25", 2027: "09-11" }, duration: 2, greeting: "Happy Onam!" },
  { id: "vaisakhi", theme: "spring", fixed: "04-14", greeting: "Happy Vaisakhi!" },
  { id: "vasant-panchami", theme: "spring", dates: { 2026: "01-23", 2027: "02-11" }, greeting: "Happy Vasant Panchami!" },
  { id: "maha-shivratri", theme: "lights", dates: { 2026: "02-15", 2027: "03-06" }, greeting: "Happy Maha Shivratri!" },
  { id: "ram-navami", theme: "lights", dates: { 2026: "03-26", 2027: "04-15" }, greeting: "Happy Ram Navami!" },
  { id: "ganesh-chaturthi", theme: "lights", dates: { 2026: "09-14", 2027: "09-04" }, duration: 2, greeting: "Happy Ganesh Chaturthi!" },
  { id: "janmashtami", theme: "lights", dates: { 2026: "09-04", 2027: "08-24" }, greeting: "Happy Janmashtami!" },
  { id: "buddha-purnima", theme: "spring", dates: { 2026: "05-01", 2027: "05-20" }, greeting: "Happy Buddha Purnima!" },
  { id: "mahavir-jayanti", theme: "spring", dates: { 2026: "03-31", 2027: "04-18" }, greeting: "Happy Mahavir Jayanti!" },
  { id: "guru-nanak-jayanti", theme: "spring", dates: { 2026: "11-24", 2027: "11-14" }, greeting: "Happy Guru Nanak Jayanti!" },
  { id: "guru-gobind-singh-jayanti", theme: "spring", dates: { 2026: "01-05", 2027: "01-15" }, greeting: "Happy Guru Gobind Singh Jayanti!" },
  { id: "raksha-bandhan", theme: "spring", dates: { 2026: "08-28", 2027: "08-17" }, greeting: "Happy Raksha Bandhan!" },
  { id: "navroz", theme: "spring", fixed: "03-21", greeting: "Happy Navroz!" },
  { id: "losar", theme: "spring", dates: { 2026: "02-18", 2027: "02-07" }, greeting: "Happy Losar!" },
  { id: "samvatsari", theme: "spring", dates: { 2026: "09-15", 2027: "09-04" }, greeting: "Happy Samvatsari!" },
  { id: "easter", theme: "spring", easterOffset: 0, greeting: "Happy Easter!" },
  { id: "good-friday", theme: "spring", easterOffset: -2, greeting: "Blessed Good Friday" }
];

let heroFestivalTimer = null;
let newYearCountdownTimer = null;
let newYearAlignTimer = null;
let newYearProgressFrame = null;
let newYearTriggerTimer = null;
let newYearTriggered = false;
let newYearCountdownMode = null;
let newYearCountdownYear = null;

function heroIstDateParts() {
  const ist = new Date(Date.now() + 330 * 60000);
  return {
    iso: ist.toISOString().slice(0, 10),
    year: ist.getUTCFullYear(),
    month: ist.getUTCMonth(),
    day: ist.getUTCDate()
  };
}

function heroAddDays(iso, days) {
  const parts = iso.split("-").map(Number);
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days));
  return d.toISOString().slice(0, 10);
}

function heroEasterIso(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return year + "-" + String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0");
}

function heroFestivalStartDate(festival, year) {
  if (festival.fixed) return year + "-" + festival.fixed;
  if (festival.dates && festival.dates[year]) return year + "-" + festival.dates[year];
  if (typeof festival.easterOffset === "number") {
    return heroAddDays(heroEasterIso(year), festival.easterOffset);
  }
  return null;
}

function heroFindActiveFestival(todayIso, year) {
  for (const festival of HERO_FESTIVALS) {
    const start = heroFestivalStartDate(festival, year);
    if (!start) continue;
    const end = heroAddDays(start, (festival.duration || 1) - 1);
    if (todayIso >= start && todayIso <= end) return festival;
    // A multi-day window can cross into January from late December.
    if (start.slice(5) > "12-25" && todayIso.slice(0, 4) !== year) {
      const prevStart = heroFestivalStartDate(festival, year - 1);
      if (prevStart) {
        const prevEnd = heroAddDays(prevStart, (festival.duration || 1) - 1);
        if (todayIso >= prevStart && todayIso <= prevEnd) return festival;
      }
    }
  }
  return null;
}

function setupChristmasSectionLights() {
  const bulbs = Array.from({ length: 16 }, () => "<i></i>").join("");
  Array.from(document.querySelectorAll(".section")).forEach((section) => {
    if (section.querySelector(":scope > .christmas-section-lights")) return;
    const lights = document.createElement("span");
    lights.className = "christmas-section-lights";
    lights.setAttribute("aria-hidden", "true");
    lights.innerHTML = bulbs;
    section.insertBefore(lights, section.firstChild);
  });
}

function setupFestiveDecorPositions() {
  const groups = [
    { selector: ".festive-garland > i", seed: 1, count: 11 },
    { selector: "#festiveParticles > i", seed: 2, count: 16 },
    { selector: "#festiveFloaters > i", seed: 3, count: 8 },
    { selector: "#festiveAmbient > i", seed: 4, count: 24 },
    { selector: ".tree-lights > i", seed: 5, count: 18, tree: true, yMin: 0.08, yMax: 0.88, durMin: 1.6, durMax: 2.8, delayMax: 4 },
    { selector: ".tree-ornaments > i", seed: 6, count: 8, tree: true, yMin: 0.3, yMax: 0.8, durMin: 2.8, durMax: 4.4, delayMax: 4 },
    { selector: "#christmasSnowfall > i", seed: 7, count: 20, snow: true },
    { selector: ".christmas-header-lights > i", seed: 8, count: 14, bulb: true },
    { selector: ".christmas-footer-lights > i", seed: 9, count: 16, bulb: true },
    { selector: ".christmas-section-lights > i", seed: 10, count: 16, bulb: true }
  ];
  groups.forEach((group) => {
    Array.from(document.querySelectorAll(group.selector)).forEach((el, idx) => {
      const r = (n) => {
        const x = Math.sin((idx + 1) * 12.9898 + (group.seed + n) * 78.233) * 43758.5453;
        return x - Math.floor(x);
      };
      el.style.setProperty("--i", String(idx));
      if (group.tree) {
        const y = group.yMin + r(2) * (group.yMax - group.yMin);
        const halfWidth = 0.25 + y * 0.23;
        el.style.setProperty("--x", (50 + (r(1) - 0.5) * 2 * halfWidth * 100).toFixed(1) + "%");
        el.style.setProperty("--y", (y * 100).toFixed(1) + "%");
        el.style.setProperty("--dur", (group.durMin + r(4) * (group.durMax - group.durMin)).toFixed(1) + "s");
        el.style.setProperty("--delay", (-Math.round(r(5) * group.delayMax * 10) / 10) + "s");
        return;
      }
      if (group.bulb) {
        const x = 2 + (idx / Math.max(1, group.count - 1)) * 96;
        const arc = 1 - Math.pow((x - 50) / 50, 2);
        el.style.setProperty("--x", x.toFixed(1) + "%");
        el.style.setProperty("--y", (4 + arc * 17 + (r(1) - 0.5) * 2).toFixed(1) + "px");
        el.style.setProperty("--dur", (2.6 + r(2) * 1.8).toFixed(1) + "s");
        el.style.setProperty("--twinkle", (1.1 + r(3) * 1.4).toFixed(1) + "s");
        el.style.setProperty("--delay", (-Math.round(r(4) * 40) / 10) + "s");
        return;
      }
      if (group.snow) {
        el.style.setProperty("--x", (2 + r(1) * 96).toFixed(1) + "%");
        el.style.setProperty("--size", (8 + Math.round(r(3) * 12)) + "px");
        el.style.setProperty("--dur", (13 + Math.round(r(4) * 14)) + "s");
        el.style.setProperty("--delay", (-Math.round(r(5) * 26)) + "s");
        el.style.setProperty("--drift", Math.round((r(6) - 0.5) * 110) + "px");
        return;
      }
      el.style.setProperty("--x", (2 + r(1) * 94).toFixed(1) + "%");
      el.style.setProperty("--y", (6 + r(2) * 68).toFixed(1) + "%");
      el.style.setProperty("--size", (10 + Math.round(r(3) * 14)) + "px");
      el.style.setProperty("--dur", (9 + Math.round(r(4) * 11)) + "s");
      el.style.setProperty("--delay", (-Math.round(r(5) * 18)) + "s");
      el.style.setProperty("--drift", Math.round((r(6) - 0.5) * 90) + "px");
    });
  });
}

function setupNewYearDecor() {
  const bursts = Array.from(document.querySelectorAll("#newYearFireworks .ny-burst"));
  const presets = [
    { bx: "16%", by: "22%", dist: 64, color: "#ffd97a", delay: "0s" },
    { bx: "78%", by: "18%", dist: 82, color: "#b9e1ff", delay: "1.1s" },
    { bx: "52%", by: "36%", dist: 96, color: "#fff2c9", delay: "2.2s" },
    { bx: "28%", by: "68%", dist: 72, color: "#ffb98a", delay: "3.3s" },
    { bx: "84%", by: "64%", dist: 68, color: "#ffe3a3", delay: "4.3s" }
  ];
  bursts.forEach((burst, idx) => {
    const p = presets[idx % presets.length];
    burst.style.setProperty("--bx", p.bx);
    burst.style.setProperty("--by", p.by);
    burst.style.setProperty("--dist", p.dist + "px");
    burst.style.setProperty("--ny-color", p.color);
    burst.style.setProperty("--delay", p.delay);
  });

  const colors = ["#ffd97a", "#fff5d6", "#b9e1ff", "#ffb98a", "#8fdcff", "#ff9ec4"];
  Array.from(document.querySelectorAll("#newYearConfetti > i")).forEach((el, idx) => {
    const r = (n) => {
      const x = Math.sin((idx + 1) * 78.233 + (n + 11) * 12.9898) * 43758.5453;
      return x - Math.floor(x);
    };
    el.style.setProperty("--x", (1 + r(1) * 96).toFixed(1) + "%");
    el.style.setProperty("--w", (5 + Math.round(r(2) * 5)) + "px");
    el.style.setProperty("--h", (7 + Math.round(r(3) * 8)) + "px");
    el.style.setProperty("--c", colors[idx % colors.length]);
    el.style.setProperty("--dur", (9 + r(4) * 8).toFixed(1) + "s");
    el.style.setProperty("--delay", (-Math.round(r(5) * 16 * 10) / 10) + "s");
    el.style.setProperty("--drift", Math.round((r(6) - 0.5) * 120) + "px");
  });
}

/* Live IST countdown to 1 January 2027; the New Year effect is unlocked
   only when this countdown reaches zero (midnight IST, 1 Jan 2027). */
function heroIstNewYearTimestamp(year) {
  return Date.UTC(year, 0, 1) - 330 * 60000;
}

const NEW_YEAR_COUNTDOWN_YEAR = 2027;
const NEW_YEAR_START_UTC = heroIstNewYearTimestamp(NEW_YEAR_COUNTDOWN_YEAR);
const NEW_YEAR_END_UTC = NEW_YEAR_START_UTC + 24 * 3600 * 1000;

function newYearCelebrationActive() {
  const now = Date.now();
  return now >= NEW_YEAR_START_UTC && now < NEW_YEAR_END_UTC;
}

function clearNewYearCountdownTimers() {
  if (newYearCountdownTimer) {
    window.clearInterval(newYearCountdownTimer);
    newYearCountdownTimer = null;
  }
  if (newYearAlignTimer) {
    window.clearTimeout(newYearAlignTimer);
    newYearAlignTimer = null;
  }
  if (newYearProgressFrame) {
    window.cancelAnimationFrame(newYearProgressFrame);
    newYearProgressFrame = null;
  }
  if (newYearTriggerTimer) {
    window.clearTimeout(newYearTriggerTimer);
    newYearTriggerTimer = null;
  }
}

function setupNewYearCountdownReels() {
  const reelCounts = { nyCdDays: 3, nyCdHours: 2, nyCdMinutes: 2, nyCdSeconds: 2 };
  Object.keys(reelCounts).forEach((id) => {
    const host = document.getElementById(id);
    if (!host || host.children.length) return;
    for (let slot = 0; slot < reelCounts[id]; slot++) {
      const reel = document.createElement("span");
      reel.className = "ny-cd-reel";
      reel.dataset.digit = "0";
      reel.style.setProperty("--d", "0");
      // Rightmost digit rolls first; higher place values carry right after it.
      reel.style.setProperty("--slot", String(reelCounts[id] - 1 - slot));
      reel.innerHTML = Array.from({ length: 20 }, (_, n) => "<i>" + (n % 10) + "</i>").join("");
      host.appendChild(reel);
    }
  });
}

function ensureInlineReels(host, value) {
  if (!host) return null;
  if (host.children.length !== value.length) {
    host.innerHTML = "";
    for (let slot = 0; slot < value.length; slot++) {
      const reel = document.createElement("span");
      reel.className = "ny-cd-reel";
      reel.dataset.digit = "0";
      reel.style.setProperty("--d", "0");
      reel.style.setProperty("--slot", String(value.length - 1 - slot));
      reel.innerHTML = Array.from({ length: 20 }, (_, n) => "<i>" + (n % 10) + "</i>").join("");
      host.appendChild(reel);
    }
  }
  return host.querySelectorAll(".ny-cd-reel");
}

function setInlineDigits(host, value) {
  const reels = ensureInlineReels(host, value);
  if (!reels) return;
  reels.forEach((reel, idx) => setReelDigit(reel, Number(value[idx])));
}

function setReelDigit(reel, digit) {
  const prev = Number(reel.dataset.digit || 0);
  const next = Number(digit);
  if (prev === next) return;
  if (reel._snapTimer) {
    window.clearTimeout(reel._snapTimer);
    reel._snapTimer = null;
  }
  if (!prefersReducedMotion && next < prev) {
    // Roll forward through 9 -> 0, then snap to the matching digit without a reverse slide.
    const steps = 10 + next - prev;
    const duration = 550 + Number(reel.style.getPropertyValue("--slot") || 0) * 35;
    reel.style.setProperty("--d", String(prev + steps));
    reel.dataset.digit = String(next);
    const current = next;
    reel._snapTimer = window.setTimeout(() => {
      reel._snapTimer = null;
      reel.classList.add("ny-cd-snap");
      reel.style.setProperty("--d", String(current));
      void reel.offsetHeight;
      reel.classList.remove("ny-cd-snap");
    }, duration + 60);
  } else {
    reel.style.setProperty("--d", String(next));
    reel.dataset.digit = String(next);
  }
}

function updateNewYearCountdown(mode, year) {
  const panel = document.getElementById("newYearCountdown");
  if (!panel || panel.hidden) {
    clearNewYearCountdownTimers();
    return;
  }
  newYearCountdownMode = mode;
  newYearCountdownYear = year;
  const now = Date.now();
  const target = heroIstNewYearTimestamp(year);
  if (mode === "celebrate" && now >= NEW_YEAR_END_UTC) {
    stopNewYearCountdown();
    applyHeroFestival();
    return;
  }
  if (now >= target && !newYearTriggered) {
    newYearTriggered = true;
    applyHeroFestival();
    return;
  }
  const pad = (n, len = 2) => String(n).padStart(len, "0");
  const clock = document.getElementById("nyCdClock");
  if (clock) {
    const ist = new Date(now + 330 * 60000);
    const clockH = pad(ist.getUTCHours());
    const clockM = pad(ist.getUTCMinutes());
    const clockS = pad(ist.getUTCSeconds());
    setInlineDigits(document.getElementById("nyCdClockH"), clockH);
    setInlineDigits(document.getElementById("nyCdClockM"), clockM);
    setInlineDigits(document.getElementById("nyCdClockS"), clockS);
    clock.setAttribute("aria-label", "IST " + clockH + ":" + clockM + ":" + clockS);
  }
  const sweep = document.getElementById("nyCdSecondSweep");
  if (sweep && prefersReducedMotion) sweep.style.width = ((1 - (now % 1000) / 1000) * 100).toFixed(2) + "%";
  const celebrating = mode === "celebrate" || now >= target;
  const diff = Math.max(0, celebrating ? now - target : target - now);
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const values = {
    nyCdDays: pad(days, 3),
    nyCdHours: pad(hours),
    nyCdMinutes: pad(minutes),
    nyCdSeconds: pad(seconds)
  };
  Object.keys(values).forEach((id) => {
    const host = document.getElementById(id);
    if (!host) return;
    const reels = host.querySelectorAll(".ny-cd-reel");
    reels.forEach((reel, idx) => {
      const char = values[id][values[id].length - reels.length + idx] || "0";
      setReelDigit(reel, Number(char));
    });
  });
  const timer = document.querySelector(".ny-cd-grid");
  const sr = document.getElementById("nyCdAccessible");
  const readable = days + " days, " + hours + " hours, " + minutes + " minutes, " + seconds + " seconds";
  if (timer) timer.setAttribute("aria-label", celebrating ? year + " began " + readable + " ago" : readable + " until New Year " + year);
  if (sr) sr.textContent = readable;
  const label = document.getElementById("newYearCountdownLabel");
  const todayEl = document.getElementById("nyCdTodayDate");
  const suffixEl = document.getElementById("nyCdFootSuffix");
  if (label) label.textContent = celebrating ? year + " is here — since midnight IST" : "Countdown to " + year;
  if (todayEl) {
    const today = heroIstDateParts();
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    todayEl.textContent = today.day + " " + months[today.month] + " " + today.year;
  }
  const summary = {
    nyCdSumDays: String(days),
    nyCdSumHours: pad(hours),
    nyCdSumMinutes: pad(minutes),
    nyCdSumSeconds: pad(seconds)
  };
  Object.keys(summary).forEach((id) => setInlineDigits(document.getElementById(id), summary[id]));
  const unitLive = {
    nyCdUnitDays: String(days),
    nyCdUnitHours: pad(hours),
    nyCdUnitMinutes: pad(minutes),
    nyCdUnitSeconds: pad(seconds)
  };
  Object.keys(unitLive).forEach((id) => setInlineDigits(document.getElementById(id), unitLive[id]));
  const direction = celebrating ? " ago" : " left";
  document.querySelectorAll(".ny-cd-unit-dir").forEach((el) => {
    if (el.textContent !== direction) el.textContent = direction;
  });
  if (suffixEl) suffixEl.textContent = celebrating ? "since midnight IST" : "to 1 January " + year + ", 00:00 IST";
  const progress = document.getElementById("newYearCountdownProgress");
  if (progress) {
    const pct = celebrating
      ? 100
      : Math.min(100, Math.max(0, (1 - (target - now) / (365 * 86400 * 1000)) * 100));
    progress.style.width = pct.toFixed(1) + "%";
  }
}

// Continuous realtime sweep of the progress line so it moves smoothly every frame.
function runNewYearLiveProgress() {
  const panel = document.getElementById("newYearCountdown");
  const bar = document.getElementById("newYearCountdownProgress");
  const sweep = document.getElementById("nyCdSecondSweep");
  if (!panel || panel.hidden || !bar || !newYearCountdownMode) {
    newYearProgressFrame = null;
    return;
  }
  const now = Date.now();
  const target = heroIstNewYearTimestamp(newYearCountdownYear);
  if (now >= target && !newYearTriggered) {
    newYearProgressFrame = null;
    updateNewYearCountdown(newYearCountdownMode, newYearCountdownYear);
    return;
  }
  const celebrating = newYearCountdownMode === "celebrate" || now >= target;
  const pct = celebrating
    ? 100
    : Math.min(100, Math.max(0, (1 - (target - now) / (365 * 86400 * 1000)) * 100));
  bar.style.width = pct.toFixed(5) + "%";
  if (sweep) sweep.style.width = ((1 - (now % 1000) / 1000) * 100).toFixed(2) + "%";
  newYearProgressFrame = prefersReducedMotion ? null : window.requestAnimationFrame(runNewYearLiveProgress);
}

function startNewYearCountdown(mode, year) {
  const panel = document.getElementById("newYearCountdown");
  if (!panel || Date.now() >= NEW_YEAR_END_UTC) {
    stopNewYearCountdown();
    return;
  }
  newYearCountdownMode = mode;
  newYearCountdownYear = year;
  panel.hidden = false;
  updateNewYearCountdown(mode, year);
  if (panel.hidden || newYearCountdownMode !== mode) return;
  clearNewYearCountdownTimers();

  // Tick on each real second boundary and recompute from the absolute IST target.
  const tick = () => updateNewYearCountdown(newYearCountdownMode, newYearCountdownYear);
  const align = () => {
    tick();
    if (newYearCountdownTimer) window.clearInterval(newYearCountdownTimer);
    newYearCountdownTimer = window.setInterval(tick, 1000);
  };
  const msToNextSecond = 1000 - (Date.now() % 1000) + 15;
  newYearAlignTimer = window.setTimeout(align, msToNextSecond);

  if (mode !== "celebrate" && !newYearTriggered) {
    const msLeft = heroIstNewYearTimestamp(year) - Date.now();
    if (msLeft > 0 && msLeft <= 2147483647) {
      newYearTriggerTimer = window.setTimeout(() => applyHeroFestival(), msLeft + 60);
    }
  }
  runNewYearLiveProgress();
}

function stopNewYearCountdown() {
  const panel = document.getElementById("newYearCountdown");
  if (panel) panel.hidden = true;
  newYearCountdownMode = null;
  clearNewYearCountdownTimers();
}

// Resync immediately whenever the page wakes up so the countdown continues from exact now.
let newYearLastSync = 0;
function resyncNewYearCountdown() {
  if (!newYearCountdownMode || document.hidden) return;
  const now = Date.now();
  if (now - newYearLastSync < 600) return;
  newYearLastSync = now;
  startNewYearCountdown(newYearCountdownMode, newYearCountdownYear);
}
document.addEventListener("visibilitychange", resyncNewYearCountdown);
window.addEventListener("pageshow", resyncNewYearCountdown);
window.addEventListener("focus", resyncNewYearCountdown);

function setFestiveMotifs(theme, clear) {
  const motifs = HERO_FESTIVAL_MOTIFS[theme] || HERO_FESTIVAL_MOTIFS.lights;
  const lists = [
    { selector: "#festiveParticles > i", glyphs: motifs.particles },
    { selector: "#festiveFloaters > i", glyphs: motifs.floaters },
    { selector: "#festiveAmbient > i", glyphs: motifs.particles },
    { selector: "#christmasSnowfall > i", glyphs: ["❄", "❅", "✧", "❄"] }
  ];
  lists.forEach((list) => {
    Array.from(document.querySelectorAll(list.selector)).forEach((el, idx) => {
      el.textContent = clear ? "" : list.glyphs[idx % list.glyphs.length];
    });
  });
}

function applyHeroFestival() {
  const hero = document.getElementById("top");
  const banner = document.getElementById("heroFestivalBanner");
  const decor = document.getElementById("heroFestivalDecor");
  const siteDecor = document.getElementById("festiveSiteDecor");
  const headerLights = document.getElementById("christmasHeaderLights");
  const footerLights = document.getElementById("christmasFooterLights");
  const glyphEl = document.getElementById("heroFestivalGlyph");
  const greetingEl = document.getElementById("heroFestivalGreeting");
  const subEl = document.getElementById("heroFestivalSub");
  const badgeEl = document.getElementById("heroFestivalBadge");
  const emblemEl = decor && decor.querySelector(".festive-emblem");
  const newYearFireworks = document.getElementById("newYearFireworks");
  const newYearConfetti = document.getElementById("newYearConfetti");
  const newYearYear = document.getElementById("newYearYear");
  const newYearBannerExtra = document.getElementById("newYearBannerExtra");
  stopNewYearCountdown();
  const root = document.documentElement;

  if (!hero || !banner) return;

  // Always remove previous theming so the normal design returns between festivals.
  [hero, root].forEach((el) => {
    Array.from(el.classList).forEach((cls) => {
      if (cls === "is-festive" || cls.startsWith("festive-")) el.classList.remove(cls);
    });
  });
  banner.hidden = true;
  if (decor) decor.hidden = true;
  if (siteDecor) siteDecor.hidden = true;
  if (headerLights) headerLights.hidden = true;
  if (footerLights) footerLights.hidden = true;
  if (emblemEl) emblemEl.textContent = "";
  banner.classList.remove("is-newyear");
  if (newYearFireworks) newYearFireworks.hidden = true;
  if (newYearConfetti) newYearConfetti.hidden = true;
  if (newYearYear) newYearYear.hidden = true;
  if (newYearBannerExtra) newYearBannerExtra.hidden = true;
  setFestiveMotifs("", true);

  const today = heroIstDateParts();
  let active = heroFindActiveFestival(today.iso, today.year);
  // The New Year effect stays locked until the countdown reaches 1 Jan 2027, 00:00 IST.
  if (active && active.theme === "newyear" && !newYearCelebrationActive()) active = null;

  if (!newYearCelebrationActive() && Date.now() < NEW_YEAR_START_UTC && !active) {
    startNewYearCountdown("countdown", NEW_YEAR_COUNTDOWN_YEAR);
  }

  if (active) {
    const motifs = HERO_FESTIVAL_MOTIFS[active.theme] || HERO_FESTIVAL_MOTIFS.lights;
    const glyph = motifs.emblem;
    const greeting = active.greeting;
    const isChristmas = active.theme === "christmas";
    const isNewYear = active.theme === "newyear";
    const newYearNum = NEW_YEAR_COUNTDOWN_YEAR;

    hero.classList.add("is-festive", "festive-" + active.theme);
    root.classList.add("is-festive", "festive-" + active.theme);
    if (decor) decor.hidden = false;
    if (siteDecor) siteDecor.hidden = false;
    if (headerLights) headerLights.hidden = !isChristmas;
    if (footerLights) footerLights.hidden = !isChristmas;
    if (emblemEl) emblemEl.textContent = glyph;
    if (glyphEl) glyphEl.textContent = glyph;

    if (isNewYear) {
      const displayGreeting = greeting.replace("!", " " + newYearNum + "!");
      if (greetingEl) greetingEl.textContent = displayGreeting;
      banner.classList.add("is-newyear");
      if (newYearFireworks) newYearFireworks.hidden = false;
      if (newYearConfetti) newYearConfetti.hidden = false;
      if (newYearYear) {
        newYearYear.textContent = String(newYearNum);
        newYearYear.hidden = false;
      }
      if (newYearBannerExtra) newYearBannerExtra.hidden = false;
      if (subEl) {
        subEl.textContent = active.id === "new-year-eve"
          ? "Countdown to a brilliant " + newYearNum + " — new builds, new fixes, new possibilities"
          : "Wishing you a bright, secure and successful " + newYearNum;
      }
      if (badgeEl) {
        badgeEl.textContent = active.id === "new-year-eve" ? "Welcome " + newYearNum : "Happy " + newYearNum;
      }
      newYearTriggered = true;
      startNewYearCountdown("celebrate", newYearNum);
      banner.setAttribute("aria-label", displayGreeting + " — " + (subEl ? subEl.textContent : HERO_FESTIVAL_UI.sub));
    } else {
      if (greetingEl) greetingEl.textContent = greeting;
      if (subEl) subEl.textContent = HERO_FESTIVAL_UI.sub;
      if (badgeEl) badgeEl.textContent = HERO_FESTIVAL_UI.badge;
      banner.setAttribute("aria-label", greeting + " — " + (subEl ? subEl.textContent : HERO_FESTIVAL_UI.sub));
    }
    banner.hidden = false;
    setFestiveMotifs(active.theme, false);
  }

  // Re-check automatically at the next India Standard Time midnight.
  if (heroFestivalTimer) window.clearTimeout(heroFestivalTimer);
  const nextMidnightUtc = Date.UTC(today.year, today.month, today.day + 1) - 330 * 60000;
  const delay = Math.max(1000, Math.min(nextMidnightUtc - Date.now() + 1000, 86400000));
  heroFestivalTimer = window.setTimeout(applyHeroFestival, delay);
}

function initHeroFestival() {
  setupChristmasSectionLights();
  setupFestiveDecorPositions();
  setupNewYearDecor();
  setupNewYearCountdownReels();
  applyHeroFestival();
}

initFooterSignature();
initDeviceCheckTabs();
initPlatformSwitches();
initScanShortcuts();
initChatWidget();
initHeroFestival();


















