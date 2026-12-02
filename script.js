const INDEPENDENT_YARD_RECEIVER_ENDPOINT = "https://script.google.com/macros/s/AKfycbxqmWobRgkeoDUg5P2i-YLpdn8tvlZUoxfbvg7k_kd_yHIaLMYfvnZczTcM-rshEx7l1Q/exec";

const config = {
  phoneDisplay: "(626) 681-5258",
  phoneE164: "+16266815258",
  smsMessage: "Hi, I would like to check availability for a birthday hibachi party.",
  depositLink: "https://buy.stripe.com/bJeeVdbii7Vr4ym6cz7IY00",
  googleMapsLink: "https://maps.app.goo.gl/HuKRDXf7StnUpv5q8?g_st=ic",
  googleReviewLink: "https://maps.app.goo.gl/HuKRDXf7StnUpv5q8?g_st=ic",
  adultPrice: 60,
  kidPrice: 30,
  minimumGuests: 10,
  minimumTotal: 600,
  depositAmount: 100,
  googleTagId: "AW-18300535067",
  googleAdsConversionId: "AW-18300535067",
  googleAdsLeadConversionLabel: "-udBCPKQj8scEJuCsJZE",
  googleAdsPhoneConversionLabel: "ET_PCNLU-8scEJuCsJZE",
  googleAdsSmsConversionLabel: "zPsiCNXU-8scEJuCsJZE",
  ...(window.SIZZLE_YARD_CONFIG || {}),
  formEndpoint: INDEPENDENT_YARD_RECEIVER_ENDPOINT
};
const bookingForm = document.querySelector("#booking-form");
const PENDING_SUBMISSION_KEY = "sizzleYardPendingSubmissionV1";
const MINIMUM_FORM_DWELL_MS = 3000;

const ATTRIBUTION_STORAGE_KEY = "sizzleYardAttributionV1";
const ATTRIBUTION_PARAM_KEYS = [
  "gclid",
  "gbraid",
  "wbraid",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content"
];

function captureAttributionContext() {
  const params = new URLSearchParams(window.location.search);
  let stored = {};

  try {
    stored = JSON.parse(sessionStorage.getItem(ATTRIBUTION_STORAGE_KEY) || "{}") || {};
  } catch (error) {
    stored = {};
  }

  const incoming = Object.fromEntries(
    ATTRIBUTION_PARAM_KEYS.map((key) => [key, String(params.get(key) || "").trim()])
  );
  const hasIncomingAttribution = ATTRIBUTION_PARAM_KEYS.some((key) => incoming[key]);
  const attribution = {
    ...stored,
    ...Object.fromEntries(
      ATTRIBUTION_PARAM_KEYS.map((key) => [key, incoming[key] || stored[key] || ""])
    ),
    landing_page: hasIncomingAttribution || !stored.landing_page
      ? window.location.href
      : stored.landing_page,
    referrer: hasIncomingAttribution || !stored.referrer
      ? document.referrer || ""
      : stored.referrer
  };

  try {
    sessionStorage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify(attribution));
  } catch (error) {
    // The form can still submit when browser storage is unavailable.
  }

  return attribution;
}

const attributionContext = captureAttributionContext();

function createSubmissionId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `yard-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function readPendingSubmission() {
  try {
    const pending = JSON.parse(localStorage.getItem(PENDING_SUBMISSION_KEY) || "null");
    const submissionId = String(pending?.submissionId || pending?.submission_id || "").trim();
    return submissionId ? pending : null;
  } catch (error) {
    return null;
  }
}

function populateGuidedSelects(root = document) {
  const timeOptions = [
    "Not Sure",
    "11:00 AM", "11:30 AM", "12:00 PM", "12:30 PM",
    "1:00 PM", "1:30 PM", "2:00 PM", "2:30 PM",
    "3:00 PM", "3:30 PM", "4:00 PM", "4:30 PM",
    "5:00 PM", "5:30 PM", "6:00 PM", "6:30 PM",
    "7:00 PM", "7:30 PM", "8:00 PM", "8:30 PM", "9:00 PM"
  ];

  root.querySelectorAll("select[data-time-options]").forEach((select) => {
    timeOptions.forEach((label) => select.add(new Option(label, label)));
  });

  root.querySelectorAll("select[data-number-options]").forEach((select) => {
    const min = Number(select.dataset.min || 0);
    const max = Number(select.dataset.max || 50);
    for (let number = min; number <= max; number += 1) {
      select.add(new Option(String(number), String(number)));
    }
  });
}

populateGuidedSelects();

function querySubmissionStatus(submissionId, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const callbackName = `sizzleYardStatus_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const script = document.createElement("script");
    const timeoutId = window.setTimeout(() => cleanup(new Error("Status check timed out")), timeoutMs);

    function cleanup(error, result = false) {
      window.clearTimeout(timeoutId);
      script.remove();
      delete window[callbackName];
      if (error) reject(error);
      else resolve(result);
    }

    window[callbackName] = (response) => {
      cleanup(
        null,
          response?.ok === true &&
          response?.submissionId === submissionId
      );
    };

    script.onerror = () => cleanup(new Error("Status check failed"));
    const statusUrl = new URL(config.formEndpoint);
    statusUrl.searchParams.set("action", "status");
    statusUrl.searchParams.set("submissionId", submissionId);
    statusUrl.searchParams.set("callback", callbackName);
    statusUrl.searchParams.set("_", String(Date.now()));
    script.src = statusUrl.toString();
    document.head.appendChild(script);
  });
}

async function confirmSubmission(submissionId) {
  const attempts = 5;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (attempt > 0) {
      await new Promise((resolve) => window.setTimeout(resolve, 1200));
    }

    try {
      if (await querySubmissionStatus(submissionId)) return true;
    } catch (error) {
      if (attempt === attempts - 1) throw error;
    }
  }

  return false;
}

function loadGoogleTag() {
  if (!config.googleTagId) return;

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(config.googleTagId)}`;
  document.head.appendChild(script);

  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    window.dataLayer.push(arguments);
  };

  window.gtag("js", new Date());
  window.gtag("config", config.googleTagId);

  if (config.googleAdsConversionId && config.googleAdsConversionId !== config.googleTagId) {
    window.gtag("config", config.googleAdsConversionId);
  }

  if (config.googleAdsConversionId && config.googleAdsPhoneConversionLabel && config.phoneDisplay) {
    window.gtag("config", `${config.googleAdsConversionId}/${config.googleAdsPhoneConversionLabel}`, {
      phone_conversion_number: config.phoneDisplay
    });
  }
}

function trackEvent(name, params = {}) {
  if (typeof window.gtag === "function") {
    window.gtag("event", name, params);
  }
}

function trackAdsConversion(label) {
  if (!config.googleAdsConversionId || !label || typeof window.gtag !== "function") return;

  window.gtag("event", "conversion", {
    send_to: `${config.googleAdsConversionId}/${label}`
  });
}

function smsHref() {
  const phone = config.phoneE164 || "+16266815258";
  const message = config.smsMessage || "";
  const separator = phone.includes("?") ? "&" : "?";
  return `sms:${phone}${message ? `${separator}body=${encodeURIComponent(message)}` : ""}`;
}

loadGoogleTag();

const heroBackgroundVideo = document.querySelector(".hero-bg-video");

if (heroBackgroundVideo instanceof HTMLVideoElement) {
  heroBackgroundVideo.muted = true;
  heroBackgroundVideo.defaultMuted = true;
  heroBackgroundVideo.playsInline = true;

  const playHeroBackgroundVideo = () => {
    if (!heroBackgroundVideo.paused) return;
    heroBackgroundVideo.play().catch(() => {
      // iOS Low Power Mode may require the visitor's first touch.
    });
  };

  heroBackgroundVideo.addEventListener("canplay", playHeroBackgroundVideo, { once: true });
  window.addEventListener("pageshow", playHeroBackgroundVideo);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) playHeroBackgroundVideo();
  });
  document.querySelector(".hero-video")?.addEventListener("touchstart", playHeroBackgroundVideo, { once: true, passive: true });
  playHeroBackgroundVideo();
}

document.querySelectorAll(".js-phone-link").forEach((link) => {
  link.href = `tel:${config.phoneE164 || "+16266815258"}`;
  link.addEventListener("click", () => {
    trackEvent("phone_click");
  });
});

document.querySelectorAll(".js-sms-link").forEach((link) => {
  link.href = smsHref();
  link.addEventListener("click", () => {
    trackEvent("sms_click");
    trackAdsConversion(config.googleAdsSmsConversionLabel);
  });
});

document.querySelectorAll(".js-review-link").forEach((link) => {
  if (config.googleReviewLink) link.href = config.googleReviewLink;
});

document.querySelectorAll(".js-deposit-link").forEach((link) => {
  if (config.depositLink) {
    link.href = config.depositLink;
    link.removeAttribute("aria-disabled");
  }
  link.addEventListener("click", () => {
    trackEvent("deposit_link_click", { payment_status: "not_verified" });
  });
});

document.querySelectorAll('a[href="#book"], a[href="index.html#book"]').forEach((link) => {
  link.addEventListener("click", () => {
    trackEvent("check_date_click");
  });
});

if (bookingForm) {
  const submitButton = bookingForm.querySelector('button[type="submit"]');
  const submitButtonLabel = submitButton?.textContent || "Request Availability";
  const submitStatus = document.createElement("p");
  let isSubmitting = false;
  let hasHumanInteraction = false;
  const formStartedAt = Date.now();
  const formStartedInput = bookingForm.elements.form_started_at;

  if (formStartedInput) formStartedInput.value = String(formStartedAt);

  ["input", "change", "pointerdown", "keydown"].forEach((eventName) => {
    bookingForm.addEventListener(eventName, () => {
      hasHumanInteraction = true;
    }, { once: true });
  });

  submitStatus.className = "form-submit-status";
  submitStatus.setAttribute("role", "status");
  submitStatus.setAttribute("aria-live", "polite");
  submitButton?.insertAdjacentElement("afterend", submitStatus);

  const nameInput = bookingForm.elements.name;
  nameInput?.addEventListener("input", () => {
    if (String(nameInput.value || "").trim()) {
      nameInput.setCustomValidity("");
    }
  });

  bookingForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (isSubmitting) return;

    const honeypotValue = String(bookingForm.elements.website?.value || "").trim();
    const formDwellMs = Date.now() - formStartedAt;
    if (honeypotValue || !hasHumanInteraction || formDwellMs < MINIMUM_FORM_DWELL_MS) {
      trackEvent("lead_form_blocked", {
        block_reason: honeypotValue ? "honeypot" : !hasHumanInteraction ? "no_interaction" : "too_fast"
      });
      submitStatus.textContent = "Please review the form and try again.";
      return;
    }

    if (!bookingForm.checkValidity()) {
      bookingForm.reportValidity();
      return;
    }

    const customerName = String(nameInput?.value || "").trim();
    if (!customerName) {
      nameInput?.setCustomValidity("Please enter your name.");
      nameInput?.reportValidity();
      return;
    }
    nameInput.setCustomValidity("");

    isSubmitting = true;
    submitStatus.textContent = "Sending your request...";
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = "Sending...";
    }

    let lead = readPendingSubmission();
    if (!lead) {
      const data = Object.fromEntries(new FormData(bookingForm).entries());
      delete data.website;
      data.name = customerName;
      data.form_started_at = String(formStartedAt);
      data.form_dwell_ms = String(formDwellMs);
      data.human_interaction = "true";
      data.guests = String(Number(data.adults || 0) + Number(data.kids || 0));
      const submissionId = createSubmissionId();
      const submittedAt = new Date().toISOString();
      const operationalDetails = [
        data.tableChairs ? `Complimentary tables, chairs & tablecloths: ${data.tableChairs}` : "",
        data.preferredContact ? `Preferred contact method: ${data.preferredContact}` : "",
        data.notes ? `Customer notes: ${data.notes}` : ""
      ].filter(Boolean).join("\n");
      lead = {
        ...data,
        submissionId,
        submission_id: submissionId,
        ...attributionContext,
        city: String(data.zip || ""),
        guests: String(data.guests || ""),
        "guest-count": String(data.guests || ""),
        customer_notes: String(data.notes || "").trim(),
        notes: operationalDetails,
        submittedAt,
        submitted_at: submittedAt
      };
      localStorage.setItem(PENDING_SUBMISSION_KEY, JSON.stringify(lead));
    }
    const submissionId = String(lead.submissionId || lead.submission_id);

    localStorage.setItem("sizzleYardLastLead", JSON.stringify(lead));

    try {
      if (!config.formEndpoint) throw new Error("Missing form endpoint");

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 15000);

      try {
        await fetch(config.formEndpoint, {
          method: "POST",
          mode: "no-cors",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(lead),
          signal: controller.signal
        });

        const isConfirmed = await confirmSubmission(submissionId);
        if (!isConfirmed) throw new Error("Submission was not confirmed");
      } finally {
        window.clearTimeout(timeoutId);
      }
    } catch (error) {
      console.error("Lead submission failed", error);
      const isUnconfirmed = error?.message?.includes("confirm") || error?.message?.includes("Status check");
      trackEvent("lead_form_error", {
        error_type: error?.name === "AbortError" ? "timeout" : isUnconfirmed ? "unconfirmed" : "network"
      });
      submitStatus.textContent = "We could not send your request. Please try again or text us directly.";
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = submitButtonLabel;
      }
      isSubmitting = false;
      return;
    }

    localStorage.removeItem(PENDING_SUBMISSION_KEY);
    sessionStorage.setItem("sizzleYardLeadSubmitted", "true");
    trackEvent("lead_form_submit");
    window.location.href = "thank-you.html?lead=1";
  });
}

if (document.body.classList.contains("thank-you-page")) {
  trackEvent("lead_thank_you_view");
  const thankYouParams = new URLSearchParams(window.location.search);
  const shouldTrackLead = thankYouParams.get("lead") === "1" || sessionStorage.getItem("sizzleYardLeadSubmitted") === "true";

  if (shouldTrackLead) {
    sessionStorage.removeItem("sizzleYardLeadSubmitted");
    trackAdsConversion(config.googleAdsLeadConversionLabel);
    window.history.replaceState({}, document.title, "thank-you.html");
  }
}
