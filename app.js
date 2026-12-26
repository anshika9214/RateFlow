'use strict';

const API_BASE = 'https://api.frankfurter.dev/v1';
const CACHE_KEY = 'rateflow_rates_cache_v1';
const WATCHLIST_KEY = 'rateflow_watchlist_v1';
const HISTORY_KEY = 'rateflow_history_v1';
const THEME_KEY = 'rateflow_theme_v1';
const PAIR_KEY = 'rateflow_pair_v1';
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

// Country codes (for flagcdn) + symbols for ECB currencies supported by Frankfurter
const CURRENCY_META = {
  USD: { name: 'US Dollar', symbol: '$', country: 'us' },
  EUR: { name: 'Euro', symbol: '€', country: 'eu' },
  GBP: { name: 'British Pound', symbol: '£', country: 'gb' },
  INR: { name: 'Indian Rupee', symbol: '₹', country: 'in' },
  JPY: { name: 'Japanese Yen', symbol: '¥', country: 'jp', decimals: 0 },
  AUD: { name: 'Australian Dollar', symbol: 'A$', country: 'au' },
  CAD: { name: 'Canadian Dollar', symbol: 'C$', country: 'ca' },
  CHF: { name: 'Swiss Franc', symbol: 'CHF', country: 'ch' },
  CNY: { name: 'Chinese Yuan', symbol: '¥', country: 'cn' },
  SGD: { name: 'Singapore Dollar', symbol: 'S$', country: 'sg' },
  NZD: { name: 'New Zealand Dollar', symbol: 'NZ$', country: 'nz' },
  HKD: { name: 'Hong Kong Dollar', symbol: 'HK$', country: 'hk' },
  KRW: { name: 'South Korean Won', symbol: '₩', country: 'kr', decimals: 0 },
  AED: { name: 'UAE Dirham', symbol: 'AED', country: 'ae' },
  BRL: { name: 'Brazilian Real', symbol: 'R$', country: 'br' },
  MXN: { name: 'Mexican Peso', symbol: 'MX$', country: 'mx' },
  SEK: { name: 'Swedish Krona', symbol: 'kr', country: 'se' },
  NOK: { name: 'Norwegian Krone', symbol: 'kr', country: 'no' },
  DKK: { name: 'Danish Krone', symbol: 'kr', country: 'dk' },
  PLN: { name: 'Polish Złoty', symbol: 'zł', country: 'pl' },
  CZK: { name: 'Czech Koruna', symbol: 'Kč', country: 'cz' },
  HUF: { name: 'Hungarian Forint', symbol: 'Ft', country: 'hu', decimals: 0 },
  RON: { name: 'Romanian Leu', symbol: 'lei', country: 'ro' },
  TRY: { name: 'Turkish Lira', symbol: '₺', country: 'tr' },
  ZAR: { name: 'South African Rand', symbol: 'R', country: 'za' },
  ILS: { name: 'Israeli New Shekel', symbol: '₪', country: 'il' },
  IDR: { name: 'Indonesian Rupiah', symbol: 'Rp', country: 'id', decimals: 0 },
  MYR: { name: 'Malaysian Ringgit', symbol: 'RM', country: 'my' },
  PHP: { name: 'Philippine Peso', symbol: '₱', country: 'ph' },
  THB: { name: 'Thai Baht', symbol: '฿', country: 'th' },
  ISK: { name: 'Icelandic Króna', symbol: 'kr', country: 'is', decimals: 0 },
  BGN: { name: 'Bulgarian Lev', symbol: 'лв', country: 'bg' },
};

// Offline fallback rates relative to USD (used only if network & cache are unavailable)
const FALLBACK_RATES_USD = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  INR: 84.5,
  JPY: 154.0,
  AUD: 1.53,
  CAD: 1.39,
  CHF: 0.88,
  CNY: 7.24,
  SGD: 1.34,
  NZD: 1.69,
  HKD: 7.78,
  KRW: 1395.0,
  BRL: 5.75,
  MXN: 20.1,
  SEK: 10.75,
  NOK: 10.95,
  DKK: 6.86,
  PLN: 4.02,
  CZK: 23.3,
  HUF: 376.0,
  RON: 4.58,
  TRY: 34.4,
  ZAR: 18.0,
  ILS: 3.72,
  IDR: 15850.0,
  MYR: 4.44,
  PHP: 58.5,
  THB: 34.2,
  ISK: 137.0,
  BGN: 1.80,
};

const POPULAR_ORDER = ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'AUD', 'CAD', 'CHF', 'CNY', 'SGD'];

const state = {
  currencies: { ...Object.fromEntries(Object.entries(CURRENCY_META).map(([k, v]) => [k, v.name])) },
  ratesUSD: { ...FALLBACK_RATES_USD }, // All rates normalized to 1 USD
  rateDate: '',
  source: 'loading', // 'live' | 'cached' | 'offline'
  from: 'USD',
  to: 'INR',
  amount: 1000,
  watchlist: ['EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'SGD'],
  history: [],
  dropdownContext: null, // 'from' | 'to' | 'watchlist' | null
  highlightedIndex: 0,
  filteredCodes: [],
  swapRotated: false,
  toastTimer: null,
};

// DOM references
const el = {
  statusPill: document.getElementById('statusPill'),
  statusText: document.getElementById('statusText'),
  themeToggle: document.getElementById('themeToggle'),
  fromTrigger: document.getElementById('fromTrigger'),
  toTrigger: document.getElementById('toTrigger'),
  fromFlag: document.getElementById('fromFlag'),
  toFlag: document.getElementById('toFlag'),
  fromCode: document.getElementById('fromCode'),
  toCode: document.getElementById('toCode'),
  fromCurrencyName: document.getElementById('fromCurrencyName'),
  toCurrencyName: document.getElementById('toCurrencyName'),
  fromSymbol: document.getElementById('fromSymbol'),
  toSymbol: document.getElementById('toSymbol'),
  fromAmount: document.getElementById('fromAmount'),
  toAmount: document.getElementById('toAmount'),
  swapBtn: document.getElementById('swapBtn'),
  unitRateForward: document.getElementById('unitRateForward'),
  unitRateReverse: document.getElementById('unitRateReverse'),
  copyBtn: document.getElementById('copyBtn'),
  saveHistoryBtn: document.getElementById('saveHistoryBtn'),
  presetChips: Array.from(document.querySelectorAll('.chip[data-amount]')),
  watchlist: document.getElementById('watchlist'),
  watchlistSubtitle: document.getElementById('watchlistSubtitle'),
  addWatchBtn: document.getElementById('addWatchBtn'),
  historyList: document.getElementById('historyList'),
  clearHistoryBtn: document.getElementById('clearHistoryBtn'),
  dropdown: document.getElementById('currencyDropdown'),
  currencySearch: document.getElementById('currencySearch'),
  currencyOptions: document.getElementById('currencyOptions'),
  toast: document.getElementById('toast'),
};

/* ---------- Utilities ---------- */

function safeLoadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function safeSaveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function getCurrencyMeta(code) {
  return CURRENCY_META[code] || { name: state.currencies[code] || code, symbol: code, country: '' };
}

function renderFlagBadge(targetEl, code) {
  const meta = getCurrencyMeta(code);
  targetEl.innerHTML = '';
  const fallbackText = code.slice(0, 2);
  if (!meta.country) {
    targetEl.textContent = fallbackText;
    return;
  }
  const img = document.createElement('img');
  img.src = `https://flagcdn.com/w40/${meta.country}.png`;
  img.alt = '';
  img.loading = 'lazy';
  img.onerror = () => {
    targetEl.innerHTML = '';
    targetEl.textContent = fallbackText;
  };
  targetEl.appendChild(img);
}

function getRate(from, to) {
  if (from === to) return 1;
  const fromPerUSD = state.ratesUSD[from];
  const toPerUSD = state.ratesUSD[to];
  if (!fromPerUSD || !toPerUSD) return 0;
  return toPerUSD / fromPerUSD;
}

function formatMoney(value, code) {
  if (!Number.isFinite(value)) return '0';
  const meta = getCurrencyMeta(code);
  const abs = Math.abs(value);
  let decimals = meta.decimals !== undefined ? meta.decimals : 2;
  if (abs > 0 && abs < 0.01) decimals = 6;
  else if (abs > 0 && abs < 1 && decimals < 4) decimals = 4;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

function formatRate(rate) {
  if (!Number.isFinite(rate) || rate === 0) return '—';
  if (rate >= 100) return rate.toFixed(2);
  if (rate >= 1) return rate.toFixed(4);
  return rate.toFixed(6);
}

function parseAmountInput(str) {
  const cleaned = String(str).replace(/,/g, '').replace(/[^\d.]/g, '');
  if (!cleaned) return 0;
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

function formatEditableNumber(value, code) {
  if (!Number.isFinite(value)) return '';
  if (value === 0) return '0';
  const meta = getCurrencyMeta(code);
  const decimals = meta.decimals !== undefined ? meta.decimals : (value < 1 ? 4 : 2);
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(value);
}

function showToast(message) {
  el.toast.textContent = message;
  el.toast.hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    el.toast.hidden = true;
  }, 2200);
}

/* ---------- Theme ---------- */

function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  const theme = saved || 'dark';
  document.documentElement.setAttribute('data-theme', theme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    // ignore
  }
}

/* ---------- Data Fetching ---------- */

function setStatus(source, text) {
  state.source = source;
  el.statusPill.classList.remove('is-live', 'is-cached', 'is-offline', 'is-loading');
  if (source === 'loading') el.statusPill.classList.add('is-loading');
  if (source === 'live') el.statusPill.classList.add('is-live');
  if (source === 'cached') el.statusPill.classList.add('is-cached');
  if (source === 'offline') el.statusPill.classList.add('is-offline');
  el.statusText.textContent = text;
}

async function fetchLatestRates(force = false) {
  const cached = safeLoadJSON(CACHE_KEY, null);
  if (!force && cached && cached.ratesUSD && Date.now() - cached.savedAt < CACHE_TTL_MS) {
    state.ratesUSD = cached.ratesUSD;
    state.rateDate = cached.date || '';
    if (cached.currencies) state.currencies = { ...state.currencies, ...cached.currencies };
    setStatus('live', `Live · ${cached.date || 'Today'}`);
    updateAllViews();
    return;
  }

  setStatus('loading', 'Updating rates…');
  try {
    const [ratesRes, currenciesRes] = await Promise.all([
      fetch(`${API_BASE}/latest?base=USD`),
      fetch(`${API_BASE}/currencies`).catch(() => null),
    ]);

    if (!ratesRes.ok) throw new Error(`HTTP ${ratesRes.status}`);
    const data = await ratesRes.json();
    const ratesUSD = { USD: 1, ...data.rates };

    if (currenciesRes && currenciesRes.ok) {
      const currencyMap = await currenciesRes.json();
      state.currencies = { ...state.currencies, ...currencyMap };
    }

    state.ratesUSD = ratesUSD;
    state.rateDate = data.date || '';
    safeSaveJSON(CACHE_KEY, {
      ratesUSD,
      date: state.rateDate,
      currencies: state.currencies,
      savedAt: Date.now(),
    });

    setStatus('live', `Live · ${state.rateDate}`);
    if (force) showToast('Exchange rates refreshed');
  } catch {
    if (cached && cached.ratesUSD) {
      state.ratesUSD = cached.ratesUSD;
      state.rateDate = cached.date || '';
      setStatus('cached', `Cached · ${cached.date || 'stale'}`);
    } else {
      state.ratesUSD = { ...FALLBACK_RATES_USD };
      state.rateDate = 'Reference';
      setStatus('offline', 'Offline reference rates');
    }
  }

  updateAllViews();
}

/* ---------- Rendering ---------- */

function updateConverterUI(sourceField = 'from') {
  const fromMeta = getCurrencyMeta(state.from);
  const toMeta = getCurrencyMeta(state.to);

  el.fromCode.textContent = state.from;
  el.toCode.textContent = state.to;
  el.fromCurrencyName.textContent = fromMeta.name;
  el.toCurrencyName.textContent = toMeta.name;
  el.fromSymbol.textContent = fromMeta.symbol;
  el.toSymbol.textContent = toMeta.symbol;
  renderFlagBadge(el.fromFlag, state.from);
  renderFlagBadge(el.toFlag, state.to);

  const rate = getRate(state.from, state.to);
  const reverse = rate > 0 ? 1 / rate : 0;

  if (sourceField === 'from') {
    const converted = state.amount * rate;
    el.toAmount.value = state.amount === 0 ? '0' : formatEditableNumber(converted, state.to);
  } else if (sourceField === 'both') {
    el.fromAmount.value = state.amount === 0 ? '0' : formatEditableNumber(state.amount, state.from);
    el.toAmount.value = state.amount === 0 ? '0' : formatEditableNumber(state.amount * rate, state.to);
  } else if (sourceField === 'to') {
    el.fromAmount.value = state.amount === 0 ? '0' : formatEditableNumber(state.amount, state.from);
  }

  el.unitRateForward.textContent = `1 ${state.from} = ${formatRate(rate)} ${state.to}`;
  el.unitRateReverse.textContent = `1 ${state.to} = ${formatRate(reverse)} ${state.from}`;

  // Update active preset chip
  el.presetChips.forEach((chip) => {
    chip.classList.toggle('is-active', Number(chip.dataset.amount) === state.amount);
  });
}

function renderWatchlist() {
  const formattedAmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(state.amount);
  el.watchlistSubtitle.textContent = `${formattedAmt} ${state.from} converted live`;

  const visibleCodes = state.watchlist.filter((code) => code !== state.from && state.ratesUSD[code]);
  el.watchlist.innerHTML = '';

  visibleCodes.forEach((code) => {
    const meta = getCurrencyMeta(code);
    const rate = getRate(state.from, code);
    const converted = state.amount * rate;

    const li = document.createElement('li');
    li.className = 'watch-row' + (code === state.to ? ' is-target' : '');
    li.title = `Switch target currency to ${code}`;

    const left = document.createElement('div');
    left.className = 'watch-left';

    const flag = document.createElement('span');
    flag.className = 'flag-badge';
    renderFlagBadge(flag, code);

    const text = document.createElement('div');
    text.className = 'watch-meta';
    text.innerHTML = `<div class="watch-code">${code}</div><div class="watch-name">${meta.name}</div>`;
    left.append(flag, text);

    const right = document.createElement('div');
    right.className = 'watch-right';

    const vals = document.createElement('div');
    vals.className = 'watch-values';
    vals.innerHTML = `<div class="watch-amount">${meta.symbol} ${formatMoney(converted, code)}</div><div class="watch-rate">1 ${state.from} = ${formatRate(rate)}</div>`;

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'watch-remove';
    removeBtn.setAttribute('aria-label', `Remove ${code}`);
    removeBtn.textContent = '×';
    removeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.watchlist = state.watchlist.filter((c) => c !== code);
      safeSaveJSON(WATCHLIST_KEY, state.watchlist);
      renderWatchlist();
    });

    right.append(vals, removeBtn);
    li.append(left, right);

    li.addEventListener('click', () => {
      state.to = code;
      persistPair();
      updateAllViews();
    });

    el.watchlist.appendChild(li);
  });
}

function renderHistory() {
  el.historyList.innerHTML = '';
  if (state.history.length === 0) {
    el.historyList.innerHTML = '<div class="history-empty">No saved calculations yet. Click “Save” above to store one.</div>';
    el.clearHistoryBtn.style.visibility = 'hidden';
    return;
  }

  el.clearHistoryBtn.style.visibility = 'visible';
  state.history.forEach((item, index) => {
    const row = document.createElement('div');
    row.className = 'history-item';
    row.role = 'button';
    row.tabIndex = 0;

    const when = new Date(item.timestamp).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });

    const body = document.createElement('div');
    body.className = 'history-body';
    body.innerHTML = `
      <span class="history-main">${formatMoney(item.amount, item.from)} ${item.from} → ${formatMoney(item.result, item.to)} ${item.to}</span>
      <span class="history-sub">Rate ${formatRate(item.rate)} · ${when}</span>
    `;

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'history-remove';
    removeBtn.setAttribute('aria-label', 'Delete saved calculation');
    removeBtn.textContent = '×';
    removeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.history.splice(index, 1);
      safeSaveJSON(HISTORY_KEY, state.history);
      renderHistory();
    });

    const restore = () => {
      state.from = item.from;
      state.to = item.to;
      state.amount = item.amount;
      persistPair();
      updateConverterUI('both');
      renderWatchlist();
    };

    row.addEventListener('click', restore);
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        restore();
      }
    });

    row.append(body, removeBtn);
    el.historyList.appendChild(row);
  });
}

function updateAllViews() {
  updateConverterUI('from');
  renderWatchlist();
}

function persistPair() {
  safeSaveJSON(PAIR_KEY, { from: state.from, to: state.to });
}

/* ---------- Searchable Currency Dropdown ---------- */

function getSortedCodes() {
  const available = Object.keys(state.ratesUSD);
  return available.sort((a, b) => {
    const ia = POPULAR_ORDER.indexOf(a);
    const ib = POPULAR_ORDER.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });
}

function openDropdown(context, anchorEl) {
  if (state.dropdownContext === context && !el.dropdown.hidden) {
    closeDropdown();
    return;
  }
  state.dropdownContext = context;
  el.currencySearch.value = '';
  el.dropdown.hidden = false;

  const rect = anchorEl.getBoundingClientRect();
  const dropdownW = 290;
  let left = rect.left;
  if (left + dropdownW > window.innerWidth - 12) {
    left = window.innerWidth - dropdownW - 12;
  }
  if (left < 12) left = 12;

  let top = rect.bottom + 8;
  const maxH = 360;
  if (top + maxH > window.innerHeight - 12 && rect.top > maxH) {
    top = rect.top - maxH - 8;
  }

  el.dropdown.style.left = `${left}px`;
  el.dropdown.style.top = `${top}px`;

  if (context === 'from') el.fromTrigger.setAttribute('aria-expanded', 'true');
  if (context === 'to') el.toTrigger.setAttribute('aria-expanded', 'true');

  renderDropdownOptions('');
  setTimeout(() => el.currencySearch.focus(), 0);
}

function closeDropdown() {
  el.dropdown.hidden = true;
  state.dropdownContext = null;
  el.fromTrigger.setAttribute('aria-expanded', 'false');
  el.toTrigger.setAttribute('aria-expanded', 'false');
}

function renderDropdownOptions(query) {
  const q = query.trim().toLowerCase();
  const all = getSortedCodes().filter((code) => {
    if (state.dropdownContext === 'watchlist') {
      return code !== state.from && !state.watchlist.includes(code);
    }
    return true;
  });

  const filtered = q
    ? all.filter((code) => {
        const meta = getCurrencyMeta(code);
        return code.toLowerCase().includes(q) || meta.name.toLowerCase().includes(q);
      })
    : all;

  state.filteredCodes = filtered;
  state.highlightedIndex = 0;
  el.currencyOptions.innerHTML = '';

  if (filtered.length === 0) {
    el.currencyOptions.innerHTML = '<li class="dropdown-empty">No matching currencies</li>';
    return;
  }

  const currentCode =
    state.dropdownContext === 'from' ? state.from : state.dropdownContext === 'to' ? state.to : null;

  filtered.forEach((code, idx) => {
    const meta = getCurrencyMeta(code);
    const li = document.createElement('li');
    li.role = 'option';
    li.className = 'dropdown-option' +
      (code === currentCode ? ' is-selected' : '') +
      (idx === 0 ? ' is-highlighted' : '');

    const flag = document.createElement('span');
    flag.className = 'flag-badge';
    renderFlagBadge(flag, code);

    const info = document.createElement('div');
    info.className = 'option-info';
    info.innerHTML = `<div class="option-code">${code}</div><div class="option-name">${meta.name}</div>`;

    const sym = document.createElement('span');
    sym.className = 'option-symbol';
    sym.textContent = meta.symbol;

    li.append(flag, info, sym);
    li.addEventListener('click', () => selectCurrency(code));
    el.currencyOptions.appendChild(li);
  });
}

function selectCurrency(code) {
  const ctx = state.dropdownContext;
  closeDropdown();
  if (!ctx) return;

  if (ctx === 'from') {
    if (code === state.to) {
      state.to = state.from;
    }
    state.from = code;
    persistPair();
    updateAllViews();
  } else if (ctx === 'to') {
    if (code === state.from) {
      state.from = state.to;
    }
    state.to = code;
    persistPair();
    updateAllViews();
  } else if (ctx === 'watchlist') {
    if (!state.watchlist.includes(code)) {
      state.watchlist.push(code);
      safeSaveJSON(WATCHLIST_KEY, state.watchlist);
      renderWatchlist();
      showToast(`Added ${code} to comparison`);
    }
  }
}

/* ---------- Actions ---------- */

function swapCurrencies() {
  state.swapRotated = !state.swapRotated;
  el.swapBtn.classList.toggle('is-rotated', state.swapRotated);
  [state.from, state.to] = [state.to, state.from];
  persistPair();
  updateAllViews();
}

function saveToHistory() {
  const rate = getRate(state.from, state.to);
  const result = state.amount * rate;
  if (state.amount <= 0 || rate <= 0) {
    showToast('Enter an amount greater than 0 to save');
    return;
  }

  const entry = {
    from: state.from,
    to: state.to,
    amount: state.amount,
    result,
    rate,
    timestamp: Date.now(),
  };

  const top = state.history[0];
  if (top && top.from === entry.from && top.to === entry.to && top.amount === entry.amount) {
    top.timestamp = entry.timestamp;
    top.result = entry.result;
    top.rate = entry.rate;
  } else {
    state.history.unshift(entry);
    state.history = state.history.slice(0, 12);
  }

  safeSaveJSON(HISTORY_KEY, state.history);
  renderHistory();
  showToast('Calculation saved to history');
}

async function copyResult() {
  const rate = getRate(state.from, state.to);
  const result = state.amount * rate;
  const text = `${formatMoney(state.amount, state.from)} ${state.from} = ${formatMoney(result, state.to)} ${state.to}`;
  try {
    await navigator.clipboard.writeText(text);
    showToast(`Copied: ${text}`);
  } catch {
    showToast('Copy failed — select the result manually');
  }
}

/* ---------- Events ---------- */

function bindEvents() {
  el.themeToggle.addEventListener('click', toggleTheme);
  el.statusPill.addEventListener('click', () => fetchLatestRates(true));

  el.fromTrigger.addEventListener('click', () => openDropdown('from', el.fromTrigger));
  el.toTrigger.addEventListener('click', () => openDropdown('to', el.toTrigger));
  el.addWatchBtn.addEventListener('click', () => openDropdown('watchlist', el.addWatchBtn));

  el.fromAmount.addEventListener('input', (e) => {
    const val = parseAmountInput(e.target.value);
    state.amount = val;
    updateConverterUI('from');
    renderWatchlist();
  });

  el.fromAmount.addEventListener('blur', () => {
    el.fromAmount.value = state.amount === 0 ? '0' : formatEditableNumber(state.amount, state.from);
  });

  el.toAmount.addEventListener('input', (e) => {
    const targetVal = parseAmountInput(e.target.value);
    const rate = getRate(state.from, state.to);
    state.amount = rate > 0 ? targetVal / rate : 0;
    updateConverterUI('to');
    renderWatchlist();
  });

  el.toAmount.addEventListener('blur', () => {
    const rate = getRate(state.from, state.to);
    el.toAmount.value = state.amount === 0 ? '0' : formatEditableNumber(state.amount * rate, state.to);
  });

  el.swapBtn.addEventListener('click', swapCurrencies);

  el.presetChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      state.amount = Number(chip.dataset.amount);
      updateConverterUI('both');
      renderWatchlist();
    });
  });

  el.copyBtn.addEventListener('click', copyResult);
  el.saveHistoryBtn.addEventListener('click', saveToHistory);

  el.clearHistoryBtn.addEventListener('click', () => {
    state.history = [];
    safeSaveJSON(HISTORY_KEY, []);
    renderHistory();
    showToast('Saved history cleared');
  });

  el.currencySearch.addEventListener('input', (e) => {
    renderDropdownOptions(e.target.value);
  });

  el.currencySearch.addEventListener('keydown', (e) => {
    const items = el.currencyOptions.querySelectorAll('.dropdown-option');
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!items.length) return;
      state.highlightedIndex = (state.highlightedIndex + 1) % items.length;
      items.forEach((it, idx) => it.classList.toggle('is-highlighted', idx === state.highlightedIndex));
      items[state.highlightedIndex].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!items.length) return;
      state.highlightedIndex = (state.highlightedIndex - 1 + items.length) % items.length;
      items.forEach((it, idx) => it.classList.toggle('is-highlighted', idx === state.highlightedIndex));
      items[state.highlightedIndex].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const code = state.filteredCodes[state.highlightedIndex];
      if (code) selectCurrency(code);
    } else if (e.key === 'Escape') {
      closeDropdown();
    }
  });

  document.addEventListener('pointerdown', (e) => {
    if (el.dropdown.hidden) return;
    if (
      el.dropdown.contains(e.target) ||
      el.fromTrigger.contains(e.target) ||
      el.toTrigger.contains(e.target) ||
      el.addWatchBtn.contains(e.target)
    ) {
      return;
    }
    closeDropdown();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !el.dropdown.hidden) {
      closeDropdown();
      return;
    }
    if (e.altKey && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      swapCurrencies();
    }
  });

  window.addEventListener('scroll', (e) => {
    if (el.dropdown.hidden) return;
    if (el.dropdown.contains(e.target)) return;
    closeDropdown();
  }, true);

  window.addEventListener('resize', () => {
    if (!el.dropdown.hidden) closeDropdown();
  });
}

/* ---------- Init ---------- */

function init() {
  initTheme();

  const savedPair = safeLoadJSON(PAIR_KEY, null);
  if (savedPair && savedPair.from && savedPair.to) {
    state.from = savedPair.from;
    state.to = savedPair.to;
  }

  const savedWatch = safeLoadJSON(WATCHLIST_KEY, null);
  if (Array.isArray(savedWatch) && savedWatch.length) {
    state.watchlist = savedWatch;
  }

  const savedHistory = safeLoadJSON(HISTORY_KEY, null);
  if (Array.isArray(savedHistory)) {
    state.history = savedHistory;
  }

  bindEvents();
  updateConverterUI('both');
  renderWatchlist();
  renderHistory();
  fetchLatestRates(false);
}

init();
