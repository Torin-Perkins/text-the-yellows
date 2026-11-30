/**
 * Prospect Texter <-> Google Sheet sync.
 *
 * Paste this whole file into the tracker sheet: Extensions → Apps Script.
 * 1. Change PASSCODE below to something only your team knows.
 * 2. Deploy → New deployment → type "Web app"
 *      Execute as: Me      Who has access: Anyone
 * 3. Copy the Web app URL and paste it (and the passcode) into the
 *    Prospect Texter page under "Google Sheet sync".
 *
 * The page sends every request with the passcode; without it the script
 * returns nothing, so the URL alone doesn't expose the sheet.
 */
const PASSCODE = 'change-me';
const SHEET_NAME = 'Prospects';

// Header names in the Prospects tab. Columns are found by name, so you can
// reorder columns or add your own; missing ones are added at the end.
const H = {
  status: 'Status', name: 'Prospect', phone: 'Phone', added: 'Added date',
  outcome: 'Original outcome', crm: 'CRM stage', rep: 'Assigned rep',
  textedBy: 'Texted by', lastTexted: 'Last texted', times: 'Times texted',
  notes: 'Reply / notes', history: 'Fit Start history', email: 'Email',
  leadId: 'ClubReady lead ID', tab: 'Month tab', club: 'Club'
};
const STATUSES = ['Hot', 'Texted', 'Replied', 'Booked/Bought', 'Cold', 'Showed'];

function doGet() {
  return out_({ ok: true, msg: 'Prospect Texter sync is running. Use it from the Prospect Texter page.' });
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'Bad request' }); }
  if (!req || req.passcode !== PASSCODE) return out_({ ok: false, error: 'Wrong passcode' });
  try {
    if (req.action === 'list') return out_({ ok: true, rows: list_() });
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (req.action === 'update') return out_(update_(req));
      if (req.action === 'import') return out_(import_(req));
    } finally { lock.releaseLock(); }
    return out_({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return out_({ ok: false, error: String(err && err.message || err) });
  }
}

/* ---------- helpers ---------- */
function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function sheet_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(SHEET_NAME);
  if (!sh) throw new Error('No tab named "' + SHEET_NAME + '"');
  return sh;
}
// Map of field -> 0-based column index; adds any missing header columns.
function cols_(sh) {
  const lastCol = Math.max(sh.getLastColumn(), 1);
  const head = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); });
  const idx = {};
  Object.keys(H).forEach(function (k) {
    let i = head.indexOf(H[k]);
    if (i < 0) {
      head.push(H[k]);
      i = head.length - 1;
      if (sh.getMaxColumns() < head.length) sh.insertColumnsAfter(sh.getMaxColumns(), head.length - sh.getMaxColumns());
      sh.getRange(1, i + 1).setValue(H[k]);
    }
    idx[k] = i;
  });
  idx._width = head.length;
  return idx;
}
function digits_(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.length === 11 && d[0] === '1') d = d.slice(1);
  return d.length === 10 ? d : '';
}
function keyOf_(leadId, name, phone) {
  leadId = String(leadId || '').trim();
  return leadId ? 'id:' + leadId : 'n:' + String(name || '').trim().toLowerCase() + '|' + digits_(phone);
}
function iso_(v) {
  if (v instanceof Date && !isNaN(v)) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(v || '').trim();
}
function stamp_(v) {
  return v instanceof Date && !isNaN(v) ? v.toISOString() : String(v || '');
}
function readAll_(sh, c) {
  const n = sh.getLastRow() - 1;
  return n > 0 ? sh.getRange(2, 1, n, c._width).getValues() : [];
}

/* ---------- actions ---------- */
function list_() {
  const sh = sheet_(), c = cols_(sh);
  const fallbackClub = SpreadsheetApp.getActive().getName().split(/[–-]/)[0].trim();
  return readAll_(sh, c).filter(function (r) { return String(r[c.name]).trim(); }).map(function (r, i) {
    return {
      row: i + 2,
      key: keyOf_(r[c.leadId], r[c.name], r[c.phone]),
      status: String(r[c.status] || 'Hot'), name: String(r[c.name]).trim(), phone: digits_(r[c.phone]),
      added: iso_(r[c.added]), outcome: String(r[c.outcome] || ''), crm: String(r[c.crm] || ''),
      rep: String(r[c.rep] || ''), textedBy: String(r[c.textedBy] || ''), lastTexted: stamp_(r[c.lastTexted]),
      times: Number(r[c.times]) || 0, notes: String(r[c.notes] || ''), history: String(r[c.history] || ''),
      email: String(r[c.email] || ''), leadId: String(r[c.leadId] || ''), tab: String(r[c.tab] || ''),
      club: String(r[c.club] || '') || fallbackClub
    };
  });
}

// { key, status, textedBy?, lastTexted? (ISO or ''), times? }
function update_(req) {
  if (STATUSES.indexOf(req.status) < 0) return { ok: false, error: 'Bad status' };
  const sh = sheet_(), c = cols_(sh);
  const rows = readAll_(sh, c);
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (keyOf_(r[c.leadId], r[c.name], r[c.phone]) !== req.key) continue;
    const rowNum = i + 2;
    sh.getRange(rowNum, c.status + 1).setValue(req.status);
    if ('textedBy' in req) sh.getRange(rowNum, c.textedBy + 1).setValue(req.textedBy || '');
    if ('lastTexted' in req) sh.getRange(rowNum, c.lastTexted + 1).setValue(req.lastTexted ? new Date(req.lastTexted) : '');
    if ('times' in req) sh.getRange(rowNum, c.times + 1).setValue(req.times || '');
    return { ok: true, row: rowNum };
  }
  return { ok: false, error: 'Prospect not found in sheet' };
}

// { rows: [{ status, name, phone, added, outcome, crm, rep, history, email, leadId, tab, club, notes }] }
// Adds prospects that aren't in the sheet yet. Existing rows are left alone
// so nobody's Status / texting history gets overwritten.
function import_(req) {
  const sh = sheet_(), c = cols_(sh);
  const have = {};
  readAll_(sh, c).forEach(function (r) { have[keyOf_(r[c.leadId], r[c.name], r[c.phone])] = true; });
  const add = [];
  (req.rows || []).forEach(function (p) {
    const k = keyOf_(p.leadId, p.name, p.phone);
    if (!String(p.name || '').trim() || have[k]) return;
    have[k] = true;
    const row = new Array(c._width).fill('');
    const d = digits_(p.phone);
    row[c.status] = STATUSES.indexOf(p.status) >= 0 ? p.status : 'Hot';
    row[c.name] = p.name; row[c.phone] = d ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : '';
    row[c.added] = /^\d{4}-\d{2}-\d{2}$/.test(p.added || '') ? new Date(p.added + 'T12:00:00') : (p.added || '');
    row[c.outcome] = p.outcome || ''; row[c.crm] = p.crm || ''; row[c.rep] = p.rep || '';
    row[c.history] = p.history || ''; row[c.email] = p.email || ''; row[c.leadId] = p.leadId || '';
    row[c.tab] = p.tab || ''; row[c.club] = p.club || ''; row[c.notes] = p.notes || '';
    add.push(row);
  });
  if (add.length) {
    sh.getRange(sh.getLastRow() + 1, 1, add.length, c._width).setValues(add);
    // Keep newest prospects on top.
    sh.getRange(2, 1, sh.getLastRow() - 1, c._width).sort({ column: c.added + 1, ascending: false });
  }
  return { ok: true, added: add.length, skipped: (req.rows || []).length - add.length };
}
