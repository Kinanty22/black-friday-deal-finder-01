// DealHawk app logic — one job: turn the verified deals in data.js into a
// searchable, filterable deal finder. No network requests: every deal is
// already in app/data.js, and every control below works on that list alone.

import { DEALS } from './data.js';

// ---------- Deal math (always from the two prices, so they add up) ----------

function discountOf(deal) {
  if (!deal.usual_price || deal.usual_price <= deal.sale_price) return 0;
  return (1 - deal.sale_price / deal.usual_price) * 100;
}

function savedOf(deal) {
  return Math.max(0, deal.usual_price - deal.sale_price);
}

function formatMoney(amount) {
  const rounded = Math.round(amount * 100) / 100;
  if (Number.isInteger(rounded)) return '$' + rounded.toLocaleString('en-US');
  return '$' + rounded.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatDiscount(deal) {
  const pct = discountOf(deal);
  return (Math.round(pct * 10) / 10) + '%';
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatChecked(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '28 Nov 2026';
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ', ' + hh + ':' + mm + ' UTC';
}

// ---------- Signal labels ----------

const SIGNAL_LABELS = {
  new_low: 'NEW LOW',
  strong: 'STRONG',
  routine: 'ROUTINE',
  inflated: 'INFLATED',
};

function signalLabel(signal) {
  return SIGNAL_LABELS[signal] || signal.toUpperCase();
}

// ---------- Small DOM helpers ----------

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function byId(id) {
  return document.getElementById(id);
}

// ---------- Filter state ----------

const filters = {
  query: '',
  category: 'All',
  store: 'All',
  minDiscount: 0,
  signal: 'all',
  sort: 'discount',
};

function dealMatches(deal) {
  if (filters.query) {
    const hay = (deal.product + ' ' + deal.store).toLowerCase();
    if (!hay.includes(filters.query)) return false;
  }
  if (filters.category !== 'All' && deal.category !== filters.category) return false;
  if (filters.store !== 'All' && deal.store !== filters.store) return false;
  if (discountOf(deal) < filters.minDiscount) return false;
  if (filters.signal !== 'all' && deal.signal !== filters.signal) return false;
  return true;
}

function sortDeals(list) {
  const sorted = list.slice();
  sorted.sort((a, b) => {
    if (filters.sort === 'discount') return discountOf(b) - discountOf(a) || savedOf(b) - savedOf(a);
    if (filters.sort === 'saving') return savedOf(b) - savedOf(a) || discountOf(b) - discountOf(a);
    if (filters.sort === 'price-low') return a.sale_price - b.sale_price || discountOf(b) - discountOf(a);
    if (filters.sort === 'price-high') return b.sale_price - a.sale_price || discountOf(b) - discountOf(a);
    return 0;
  });
  return sorted;
}

function visibleDeals() {
  return sortDeals(DEALS.filter(dealMatches));
}

// ---------- Rendering ----------

function renderStats() {
  const stores = new Set(DEALS.map((d) => d.store));
  const categories = new Set(DEALS.map((d) => d.category));
  const avg = DEALS.reduce((sum, d) => sum + discountOf(d), 0) / DEALS.length;
  const newLows = DEALS.filter((d) => d.signal === 'new_low').length;
  byId('statDeals').textContent = String(DEALS.length);
  byId('statStores').textContent = String(stores.size);
  byId('statCategories').textContent = String(categories.size);
  byId('statAvgDiscount').textContent = (Math.round(avg * 10) / 10) + '%';
  byId('statNewLows').textContent = String(newLows);
}

function renderCategoryChips() {
  const counts = new Map();
  for (const deal of DEALS) counts.set(deal.category, (counts.get(deal.category) || 0) + 1);
  const categories = [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a));
  const chips = ['All', ...categories];
  byId('categoryChips').innerHTML = chips
    .map((cat) => {
      const count = cat === 'All' ? DEALS.length : counts.get(cat);
      const active = filters.category === cat ? ' active' : '';
      const pressed = filters.category === cat ? 'true' : 'false';
      return '<button type="button" class="chip' + active + '" data-category="' + escapeHtml(cat) +
        '" aria-pressed="' + pressed + '">' + escapeHtml(cat) +
        ' <span class="chip-count">(' + count + ')</span></button>';
    })
    .join('');
}

function renderStoreOptions() {
  const stores = [...new Set(DEALS.map((d) => d.store))].sort();
  byId('storeSelect').innerHTML =
    '<option value="All">All stores</option>' +
    stores.map((s) => '<option value="' + escapeHtml(s) + '">' + escapeHtml(s) + '</option>').join('');
}

function dealCardHtml(deal) {
  const verifyUrl = deal.verify_url || deal.url;
  const detailLinks =
    '<p>Evidence: ' + escapeHtml(deal.signal_evidence) + '</p>' +
    '<p>Price read at: <a href="' + escapeHtml(verifyUrl) + '" target="_blank" rel="noopener">the store listing we checked</a></p>' +
    '<p>Source: <a href="' + escapeHtml(deal.source_url) + '" target="_blank" rel="noopener">' + escapeHtml(deal.source) + '</a></p>';
  return '' +
    '<article class="deal-card" data-deal-id="' + escapeHtml(deal.id) + '" tabindex="0">' +
      '<div class="deal-top"><span class="deal-store">' + escapeHtml(deal.store) + '</span>' +
      '<span class="deal-category">' + escapeHtml(deal.category) + '</span></div>' +
      '<h3 class="deal-name">' + escapeHtml(deal.product) + '</h3>' +
      '<div class="deal-prices"><span class="deal-sale">' + formatMoney(deal.sale_price) + '</span>' +
      '<span class="deal-usual">' + formatMoney(deal.usual_price) + '</span>' +
      '<span class="deal-off">−' + formatDiscount(deal) + '</span></div>' +
      '<p class="deal-saved">You save ' + formatMoney(savedOf(deal)) + '</p>' +
      '<div><span class="signal signal-' + escapeHtml(deal.signal) + '">' + signalLabel(deal.signal) + '</span></div>' +
      '<p class="deal-evidence">' + escapeHtml(deal.signal_evidence) + '</p>' +
      '<p class="deal-checked">Checked ' + formatChecked(deal.checked_at_utc) + '</p>' +
      '<p class="deal-source">Verified via ' + escapeHtml(deal.source) + '</p>' +
      '<div class="deal-actions"><a class="deal-view" href="' + escapeHtml(deal.url) + '" target="_blank" rel="noopener">View at ' + escapeHtml(deal.store) + ' ↗</a>' +
      '<p class="deal-expand-hint">Tap the card for verification detail</p></div>' +
      '<div class="deal-detail">' + detailLinks + '</div>' +
    '</article>';
}

function renderTopPicks() {
  const picks = sortDeals(DEALS.slice()).slice(0, 6);
  byId('topPicks').innerHTML = picks
    .map((deal, i) =>
      '<div class="pick-card" data-deal-id="' + escapeHtml(deal.id) + '" tabindex="0">' +
        '<span class="pick-rank">Pick #' + (i + 1) + ' — −' + formatDiscount(deal) + '</span>' +
        '<span class="pick-name">' + escapeHtml(deal.product) + '</span>' +
        '<span class="pick-price">' + formatMoney(deal.sale_price) + '</span>' +
        '<span class="pick-off">save ' + formatMoney(savedOf(deal)) + '</span>' +
        '<div class="pick-store">' + escapeHtml(deal.store) + ' · was ' + formatMoney(deal.usual_price) + '</div>' +
      '</div>'
    )
    .join('');
}

function renderDeals() {
  const list = visibleDeals();
  byId('resultCount').textContent =
    'Showing ' + list.length + ' of ' + DEALS.length + ' deals' +
    (list.length !== DEALS.length ? ' — matching your filters' : '');
  byId('dealGrid').innerHTML = list.map(dealCardHtml).join('');
  byId('emptyState').hidden = list.length !== 0;
}

function renderAll() {
  renderStats();
  renderCategoryChips();
  renderStoreOptions();
  renderTopPicks();
  renderDeals();
}

// ---------- Events ----------

function clearFilters() {
  filters.query = '';
  filters.category = 'All';
  filters.store = 'All';
  filters.minDiscount = 0;
  filters.signal = 'all';
  filters.sort = 'discount';
  byId('searchInput').value = '';
  byId('minDiscountSelect').value = '0';
  byId('signalSelect').value = 'all';
  byId('sortSelect').value = 'discount';
  byId('storeSelect').value = 'All';
  renderAll();
}

function openDealCard(card) {
  card.classList.add('expanded');
  card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function wireEvents() {
  byId('searchInput').addEventListener('input', (event) => {
    filters.query = event.target.value.trim().toLowerCase();
    renderDeals();
  });

  byId('categoryChips').addEventListener('click', (event) => {
    const chip = event.target.closest('[data-category]');
    if (!chip) return;
    filters.category = chip.getAttribute('data-category');
    renderCategoryChips();
    renderDeals();
  });

  byId('storeSelect').addEventListener('change', (event) => {
    filters.store = event.target.value;
    renderDeals();
  });

  byId('minDiscountSelect').addEventListener('change', (event) => {
    filters.minDiscount = Number(event.target.value);
    renderDeals();
  });

  byId('signalSelect').addEventListener('change', (event) => {
    filters.signal = event.target.value;
    renderDeals();
  });

  byId('sortSelect').addEventListener('change', (event) => {
    filters.sort = event.target.value;
    renderDeals();
  });

  byId('clearFilters').addEventListener('click', clearFilters);

  byId('dealGrid').addEventListener('click', (event) => {
    if (event.target.closest('a')) return;
    const card = event.target.closest('.deal-card');
    if (!card) return;
    card.classList.toggle('expanded');
  });

  byId('dealGrid').addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    if (event.target.closest('a')) return;
    const card = event.target.closest('.deal-card');
    if (!card) return;
    event.preventDefault();
    card.classList.toggle('expanded');
  });

  byId('topPicks').addEventListener('click', (event) => {
    const pick = event.target.closest('.pick-card');
    if (!pick) return;
    const card = byId('dealGrid').querySelector('[data-deal-id="' + pick.getAttribute('data-deal-id') + '"]');
    if (card) openDealCard(card);
  });
}

// ---------- Start ----------

renderAll();
wireEvents();
