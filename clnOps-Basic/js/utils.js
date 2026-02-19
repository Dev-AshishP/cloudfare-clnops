/**
 * utils.js — ALL helper functions live here and ONLY here.
 * No helper functions in any API file. No duplicates anywhere.
 */

// ── Date helpers ─────────────────────────────────────────────────────────────

function todayISO() {
  const d = new Date();
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatDateShort(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function monthRangeISO(offset = 0) {
  const d = new Date();
  const y = d.getFullYear();
  const m = d.getMonth() + offset;
  const from = new Date(y, m, 1);
  const to   = new Date(y, m + 1, 0);
  return {
    from: from.toISOString().split('T')[0],
    to:   to.toISOString().split('T')[0]
  };
}

function calcAge(dob) {
  if (!dob) return null;
  const b = new Date(dob);
  const n = new Date();
  let age = n.getFullYear() - b.getFullYear();
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) age--;
  return age;
}

// ── Time helpers ─────────────────────────────────────────────────────────────

function formatTime(timeStr) {
  if (!timeStr) return '';
  const [h, m] = timeStr.split(':').map(Number);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h > 12 ? h - 12 : h === 0 ? 12 : h;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

function parseTimeToMinutes(t) {
  if (!t) return 0;
  const [h, m] = String(t).split(':').map(Number);
  return h * 60 + (m || 0);
}

function minutesToHHMM(mins) {
  const h = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

// ── Currency ──────────────────────────────────────────────────────────────────

function formatCurrency(amount) {
  return '₹' + new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(amount || 0);
}

// ── Name / display helpers ────────────────────────────────────────────────────

function getInitials(firstName, lastName) {
  return ((firstName || '').charAt(0) + (lastName || '').charAt(0)).toUpperCase();
}

function fullName(p) {
  if (!p) return '—';
  return ((p.first_name || '') + ' ' + (p.last_name || '')).trim();
}

function getWalletColor(balance) {
  if (balance >= 1000) return 'text-emerald-600';
  if (balance >= 500)  return 'text-amber-500';
  return 'text-red-500';
}

function getWalletBg(balance) {
  if (balance >= 1000) return 'bg-emerald-50 text-emerald-700';
  if (balance >= 500)  return 'bg-amber-50 text-amber-700';
  return 'bg-red-50 text-red-600';
}

function statusBadgeClass(status) {
  const map = {
    'Scheduled':  'bg-blue-100 text-blue-700',
    'Completed':  'bg-emerald-100 text-emerald-700',
    'Cancelled':  'bg-red-100 text-red-600',
    'Present':    'bg-emerald-100 text-emerald-700',
    'Absent':     'bg-red-100 text-red-600',
  };
  return map[status] || 'bg-gray-100 text-gray-600';
}

// ── UHID generation helper ────────────────────────────────────────────────────

function makeUHIDPrefix(clinicName) {
  if (!clinicName) return 'LS';
  const words = clinicName.trim().split(/\s+/);
  return words.map(w => w.charAt(0).toUpperCase()).join('').slice(0, 4);
}

// ── WhatsApp link ─────────────────────────────────────────────────────────────

function waLink(mobile, message) {
  if (!mobile) return '#';
  let phone = String(mobile).replace(/\D/g, '');
  if (phone.length === 10) phone = '91' + phone;
  return 'https://wa.me/' + phone + (message ? '?text=' + encodeURIComponent(message) : '');
}

// ── Recurring session date builder ────────────────────────────────────────────

/**
 * Returns array of ISO date strings for a recurring pattern.
 * @param {string} startDate - YYYY-MM-DD
 * @param {string} endDate   - YYYY-MM-DD
 * @param {string} pattern   - 'daily' | '3xweek' | 'biweekly' | 'monthly'
 */
function buildRecurringDates(startDate, endDate, pattern) {
  const dates = [];
  const start = new Date(startDate + 'T00:00:00');
  const end   = new Date(endDate   + 'T00:00:00');
  let cur = new Date(start);

  // 3xweek: Mon(1), Wed(3), Fri(5)
  const threeXDays = [1, 3, 5];

  while (cur <= end) {
    const dow = cur.getDay();
    let include = false;

    if (pattern === 'daily')    include = dow >= 1 && dow <= 5; // Mon-Fri
    if (Array.isArray(pattern)) include = pattern.includes(dow);
    if (pattern === '3xweek')   include = threeXDays.includes(dow);
    if (pattern === 'biweekly') {
      const diffDays = Math.round((cur - start) / 86400000);
      include = diffDays % 14 === 0;
    }
    if (pattern === 'monthly') {
      include = cur.getDate() === start.getDate();
    }

    if (include) {
      dates.push(cur.toISOString().split('T')[0]);
    }

    cur.setDate(cur.getDate() + 1);
    if (dates.length > 200) break; // safety cap
  }

  return dates;
}

// ── Export all ────────────────────────────────────────────────────────────────

window.todayISO            = todayISO;
window.formatDate          = formatDate;
window.formatDateShort     = formatDateShort;
window.monthRangeISO       = monthRangeISO;
window.calcAge             = calcAge;
window.formatTime          = formatTime;
window.parseTimeToMinutes  = parseTimeToMinutes;
window.minutesToHHMM       = minutesToHHMM;
window.formatCurrency      = formatCurrency;
window.getInitials         = getInitials;
window.fullName            = fullName;
window.getWalletColor      = getWalletColor;
window.getWalletBg         = getWalletBg;
window.statusBadgeClass    = statusBadgeClass;
window.makeUHIDPrefix      = makeUHIDPrefix;
window.waLink              = waLink;
window.buildRecurringDates = buildRecurringDates;

console.log('✅ utils.js loaded');
