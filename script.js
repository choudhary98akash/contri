/**
 * Alfadev Contribution Form
 * --------------------------
 * Connects to a Google Sheet via a Google Apps Script Web App.
 *
 * SETUP (one-time, free):
 * 1. Create a Google Sheet with headers in row 1:
 *    Timestamp | Name | Email | WhatsApp | Amount | Source
 * 2. Extensions > Apps Script, paste the code from README.md.
 * 3. Deploy > New deployment > Web app > Execute as: Me, Who has access: Anyone.
 * 4. Copy the Web App URL and paste it into GOOGLE_SCRIPT_URL below.
 */
const GOOGLE_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbykv_BKejfa_Q4xA5YMFBOFK44E3t538JieoFohBFl7VGDKBem5juR_D6cesi4XlJVFFg/exec';

const form = document.getElementById('contribution-form');
const submitBtn = document.getElementById('submit-btn');
const btnText = submitBtn.querySelector('.btn-text');
const statusBox = document.getElementById('form-status');
const statusIcon = document.getElementById('status-icon');
const statusTitle = document.getElementById('status-title');
const statusMessage = document.getElementById('status-message');
const resetBtn = document.getElementById('reset-btn');

const FORM_STARTED_AT = Date.now();
const MIN_SUBMIT_MS = 4000;
const SUBMIT_COOLDOWN_MS = 60_000;
const DUPLICATE_WINDOW_MS = 10 * 60_000;
const MAX_ATTEMPTS_PER_SESSION = 5;
const LAST_SUBMIT_KEY = 'alfadev_contribution_last_submit';
const LAST_PAYLOAD_KEY = 'alfadev_contribution_last_payload';
const EMAIL_RE = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
const NAME_RE = /^[A-Za-zÀ-ÖØ-öø-ÿ'’. -]+$/;

let sessionAttempts = 0;
let cooldownTimer = null;

const fields = {
  name: {
    input: document.getElementById('name'),
    error: document.getElementById('name-error'),
    sanitize: (v) => v.replace(/\s+/g, ' ').trim(),
    validate: (v) => {
      if (!v) return 'Please enter your name.';
      if (v.length < 2) return 'Name is too short.';
      if (v.length > 80) return 'Name is too long.';
      if (!NAME_RE.test(v)) return 'Please use letters, spaces, apostrophes, or hyphens only.';
      return '';
    },
  },
  email: {
    input: document.getElementById('email'),
    error: document.getElementById('email-error'),
    sanitize: (v) => v.trim().toLowerCase(),
    validate: (v) => {
      if (!v) return 'Please enter your email address.';
      if (v.length > 254) return 'Email address is too long.';
      if (!EMAIL_RE.test(v)) return 'Please enter a valid email address.';
      return '';
    },
  },
  whatsapp: {
    input: document.getElementById('whatsapp'),
    error: document.getElementById('whatsapp-error'),
    sanitize: (v) => v.replace(/[^\d+\s()-]/g, '').replace(/\s+/g, ' ').trim(),
    validate: (v) => {
      if (!v) return '';
      const digits = v.replace(/\D/g, '');
      if (digits.length < 8 || digits.length > 15) return 'Please enter a valid phone number (8–15 digits).';
      if (!/^\+?[0-9\s()-]+$/.test(v)) return 'Please enter a valid phone number.';
      return '';
    },
  },
  amount: {
    input: document.getElementById('amount'),
    error: document.getElementById('amount-error'),
    sanitize: (v) => v.replace(/[^\d₹$€£.,\s]/g, '').replace(/\s+/g, ' ').trim(),
    validate: (v) => {
      if (!v) return 'Please enter the payment amount.';
      const numeric = v.replace(/[^\d.]/g, '');
      if (!numeric || !/^\d+(\.\d{1,2})?$/.test(numeric) || Number(numeric) <= 0) {
        return 'Please enter a valid amount (e.g., ₹500).';
      }
      return '';
    },
  },
};

function getValue(key) {
  const field = fields[key];
  return field.sanitize(field.input.value);
}

function setFieldError(key, message) {
  const field = fields[key];
  field.error.textContent = message;
  field.input.setAttribute('aria-invalid', message ? 'true' : 'false');
}

function clearErrors() {
  Object.keys(fields).forEach((k) => setFieldError(k, ''));
}

function validate() {
  clearErrors();
  let firstInvalid = null;
  for (const key of ['name', 'email', 'whatsapp', 'amount']) {
    const value = getValue(key);
    const message = fields[key].validate(value);
    if (message) {
      setFieldError(key, message);
      if (!firstInvalid) firstInvalid = fields[key].input;
    }
  }
  if (firstInvalid) {
    firstInvalid.focus();
    return false;
  }
  return true;
}

Object.keys(fields).forEach((key) => {
  const field = fields[key];
  field.input.addEventListener('blur', () => {
    const v = getValue(key);
    if (field.input.value !== v) field.input.value = v;
    setFieldError(key, field.validate(v));
  });
  field.input.addEventListener('input', () => {
    if (field.error.textContent) setFieldError(key, field.validate(getValue(key)));
  });
});

function setLoading(loading) {
  submitBtn.disabled = loading;
  submitBtn.classList.toggle('is-loading', loading);
  btnText.textContent = loading ? 'Submitting...' : 'Submit details';
}

function clearCooldownTimer() {
  if (cooldownTimer) {
    clearTimeout(cooldownTimer);
    cooldownTimer = null;
  }
}

function startCooldown(seconds) {
  clearCooldownTimer();
  let remaining = Math.max(1, Math.ceil(seconds));
  submitBtn.disabled = true;
  submitBtn.classList.remove('is-loading');
  const tick = () => {
    btnText.textContent = `Wait ${remaining}s`;
    if (remaining <= 0) {
      clearCooldownTimer();
      submitBtn.disabled = false;
      btnText.textContent = 'Submit details';
      return;
    }
    remaining -= 1;
    cooldownTimer = setTimeout(tick, 1000);
  };
  tick();
}

function getStoredJSON(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function setStoredJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
}

function showStatus(type, title, message, showReset) {
  form.hidden = true;
  statusBox.hidden = false;
  statusBox.className = 'form-status ' + type;
  statusIcon.className = 'status-icon ' + type;
  statusIcon.innerHTML = type === 'success'
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>'
    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg>';
  statusTitle.textContent = title;
  statusMessage.textContent = message;
  resetBtn.hidden = !showReset;
}

function resetForm() {
  form.reset();
  clearErrors();
  statusBox.hidden = true;
  form.hidden = false;
  const last = getLastSubmit();
  const elapsed = Date.now() - last;
  if (last && elapsed < SUBMIT_COOLDOWN_MS) {
    startCooldown((SUBMIT_COOLDOWN_MS - elapsed) / 1000);
  } else {
    clearCooldownTimer();
    submitBtn.disabled = false;
    submitBtn.classList.remove('is-loading');
    btnText.textContent = 'Submit details';
  }
}

resetBtn.addEventListener('click', resetForm);

function isConfigured() {
  return typeof GOOGLE_SCRIPT_URL === 'string' &&
    /^https:\/\/script\.google(?:usercontent)?\.com\//.test(GOOGLE_SCRIPT_URL) &&
    !GOOGLE_SCRIPT_URL.includes('PASTE_YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL_HERE');
}

function getLastSubmit() {
  try { return Number(localStorage.getItem(LAST_SUBMIT_KEY) || '0'); } catch { return 0; }
}

function setLastSubmit(ts) {
  try { localStorage.setItem(LAST_SUBMIT_KEY, String(ts)); } catch { /* ignore */ }
}

function getLastPayload() {
  return getStoredJSON(LAST_PAYLOAD_KEY);
}

function setLastPayload(payload) {
  setStoredJSON(LAST_PAYLOAD_KEY, { ts: Date.now(), payload });
}

function hasHoneypotValue() {
  return ['company', 'website'].some((id) => {
    const el = document.getElementById(id);
    return el && el.value.trim();
  });
}

function makeFingerprint(payload) {
  return [payload.email, payload.whatsapp.replace(/\D/g, ''), payload.amount]
    .map((v) => String(v || '').toLowerCase().trim())
    .join('|');
}

function normalizeSource() {
  try {
    const url = new URL(window.location.href);
    url.hash = '';
    return url.toString().slice(0, 200);
  } catch {
    return 'unknown';
  }
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();

  if (submitBtn.disabled) return;

  if (hasHoneypotValue()) {
    showStatus('success', 'Thank you!', 'Your details have been recorded.', true);
    return;
  }

  if (Date.now() - FORM_STARTED_AT < MIN_SUBMIT_MS) {
    showStatus('error', 'Please wait a moment', 'Please take a moment to review your details and try again.', true);
    return;
  }

  if (sessionAttempts >= MAX_ATTEMPTS_PER_SESSION) {
    showStatus('error', 'Too many attempts', 'Too many submission attempts in this session. Please refresh the page later.', true);
    return;
  }

  const last = getLastSubmit();
  if (last && Date.now() - last < SUBMIT_COOLDOWN_MS) {
    startCooldown((SUBMIT_COOLDOWN_MS - (Date.now() - last)) / 1000);
    showStatus('error', 'Please wait before submitting again', 'A submission was recently sent from this browser. Please wait for the cooldown to finish.', true);
    return;
  }

  if (!validate()) return;

  const payload = {
    timestamp: new Date().toISOString(),
    name: getValue('name'),
    email: getValue('email'),
    whatsapp: getValue('whatsapp'),
    amount: getValue('amount'),
    source: normalizeSource(),
  };

  const previous = getLastPayload();
  if (previous && Date.now() - previous.ts < DUPLICATE_WINDOW_MS &&
      makeFingerprint(previous.payload) === makeFingerprint(payload)) {
    showStatus('error', 'Duplicate submission detected', 'This same contribution was recently submitted from this browser. Please wait before submitting it again.', true);
    return;
  }

  if (!isConfigured()) {
    showStatus(
      'error',
      'Form not connected yet',
      'The Google Sheets endpoint is not configured. Please add your Apps Script Web App URL in script.js. See README.md for setup steps.',
      true
    );
    return;
  }

  sessionAttempts += 1;

  setLoading(true);

  try {
    const body = new URLSearchParams(payload);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    await fetch(GOOGLE_SCRIPT_URL, {
      method: 'POST',
      mode: 'no-cors',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: body.toString(),
      signal: controller.signal,
    });

    clearTimeout(timeout);
    setLastSubmit(Date.now());
    setLastPayload(payload);
    showStatus(
      'success',
      'Thank you for contributing!',
      'Your details have been recorded. We truly appreciate your support for the Alfadev mission.',
      true
    );
    form.reset();
  } catch (err) {
    console.error('Contribution form submission failed:', err);
    showStatus(
      'error',
      'Something went wrong',
      'We could not record your details right now. Please check your connection and try again.',
      true
    );
  } finally {
    setLoading(false);
  }
});
