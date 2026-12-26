/*
 * Cybersertex Deep Website Vulnerability Scanner - popup UI.
 * Uses safe DOM APIs (textContent / createElement) throughout.
 * Automatic detection runs in the service worker; this popup displays the
 * latest auto or manual scan and the category-wise TP/FP/TN/FN matrix.
 */
(function () {
  'use strict';

  const ns = self.CybersertexScan;
  const $ = (id) => document.getElementById(id);
  const VERDICT_KEYS = ns.VERDICT_KEYS || ['true_positive', 'false_positive', 'true_negative', 'false_negative'];
  const VERDICTS = ns.VERDICTS || {};

  const state = {
    tab: null,
    settings: { authorizationConfirmed: false, autoScan: true, reloadBeforeScan: true, safeProbes: false, allowlist: [] },
    triage: {},
    matrixEntries: {},
    scan: null,
    verdict: 'all',
    severity: 'all',
    category: 'all',
    owasp: 'all',
    owaspTab: null,
    search: '',
    expanded: {},
    matrixScope: 'owasp',
    matrixVerdict: 'all'
  };

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function icon(name, cls) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'ico' + (cls ? ' ' + cls : ''));
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#ic-' + (name || 'shield'));
    svg.appendChild(use);
    return svg;
  }

  function owaspInfo(code) {
    return (ns.OWASP_TOP10 || []).find(x => x.code === code) ||
      { code: code || 'A05', name: 'Security Misconfiguration', icon: 'shield', color: '#0284c7' };
  }

  function verdictShort(status) {
    return (VERDICTS[status] && VERDICTS[status].short) ||
      (status === 'confirmed' ? 'TP' : (status === 'false_positive' ? 'FP' : (status === 'review' ? 'Review' : status)));
  }

  function verdictLabel(status) {
    if (status === 'true_positive' || status === 'confirmed') return 'True Positive';
    if (status === 'false_positive') return 'False Positive';
    if (status === 'true_negative') return 'True Negative';
    if (status === 'false_negative') return 'False Negative';
    return 'Needs review';
  }

  function button(label, cls, onClick) {
    const b = el('button', cls, label);
    b.type = 'button';
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }

  function send(msg) {
    return new Promise((resolve, reject) => {
      try {
        chrome.runtime.sendMessage(msg, res => {
          if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
          else resolve(res || {});
        });
      } catch (e) { reject(e); }
    });
  }

  function setStatus(text, kind) {
    const s = $('scanStatus');
    s.textContent = text || '';
    s.className = 'scan-status' + (kind ? ' ' + kind : '');
  }

  function isScannableUrl(url) {
    return /^https?:\/\//i.test(url || '');
  }

  function setAutoChip() {
    const on = state.settings.autoScan !== false &&
      state.settings.authorizationConfirmed &&
      !$('permissionChip').classList.contains('chip-warn');
    $('autoChip').hidden = !on;
  }

  async function refreshPermissionChip() {
    const res = await send({ action: 'HAS_PERMISSION' });
    const chip = $('permissionChip');
    if (res.granted) {
      chip.textContent = 'Host access: Granted';
      chip.className = 'chip chip-ok';
      $('grantBtn').textContent = 'Revoke';
    } else {
      chip.textContent = 'Host access: Not granted';
      chip.className = 'chip chip-warn';
      $('grantBtn').textContent = 'Grant access';
    }
    setAutoChip();
  }

  function switchTab(name) {
    document.querySelectorAll('.tab').forEach(t => {
      const active = t.dataset.tab === name;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.querySelectorAll('.view').forEach(p => {
      const active = p.id === 'tab-' + name;
      p.classList.toggle('active', active);
      p.hidden = !active;
    });
    if (name === 'matrix') renderMatrix();
    if (name === 'report') renderReport();
    if (name === 'history') loadHistory();
    if (name === 'settings') loadSettings();
    if (name === 'owasp') renderOwaspTab();
  }

  /* ---------- centralized scan pipeline ---------- */

  function applyScan(scan) {
    if (!scan) return;
    state.scan = scan;
    if (scan.counts) {
      state.scan.counts = Object.assign({
        true_positive: 0, false_positive: 0, true_negative: 0, false_negative: 0,
        confirmed: 0, review: 0
      }, scan.counts);
    }
    state.expanded = {};
    state.owasp = 'all';
    state.owaspTab = null;
    renderSummary();
    renderTechPanel();
    renderOwaspQuick();
    renderOwaspTab();
    renderFindings();
    if (!$('tab-matrix').hidden) renderMatrix();
    if (!$('tab-report').hidden) renderReport();
    $('scanMode').hidden = !scan.auto;
    $('scanMode').textContent = scan.auto ? 'Auto-detected' : 'Manual scan';
  }

  async function runScan() {
    if (!state.tab || !isScannableUrl(state.tab.url)) {
      setStatus('Open an http:// or https:// website before scanning.', 'error');
      return;
    }
    if (!state.settings.authorizationConfirmed) {
      setStatus('Confirm authorized testing in Settings before scanning.', 'error');
      switchTab('settings');
      return;
    }
    const tabId = state.tab.id;
    $('scanBtn').disabled = true;
    $('scanBtn').classList.add('scanning');
    setStatus('Starting deep OWASP Top 10 assessment…');
    try {
      const perm = await send({ action: 'REQUEST_PERMISSION' });
      await refreshPermissionChip();
      if (!perm.granted) {
        setStatus('Site access was denied. Grant <all_urls> permission to capture headers and TLS details.', 'error');
        return;
      }
      const res = await send({ action: 'RUN_SCAN', tabId, fromPopup: true });
      await refreshPermissionChip();
      if (!res.ok) {
        setStatus(res.error || 'Scan failed.', 'error');
        if (res.needsSettings) switchTab('settings');
        if (res.needsPermission) $('grantBtn').click();
        return;
      }
      const triageRes = await send({ action: 'GET_TRIAGE' });
      state.triage = triageRes.triage || {};
      applyScan(res.scan);
      switchTab('findings');
      setStatus('Scan complete: ' + res.scan.findings.length + ' indicators. Verify each one below.', 'ok');
    } catch (e) {
      setStatus('Scan failed: ' + (e && e.message || e), 'error');
    } finally {
      $('scanBtn').disabled = false;
      $('scanBtn').classList.remove('scanning');
    }
  }

  /* ---------- summary & panels ---------- */

  function iconHeading(label, iconName) {
    const wrap = el('span');
    wrap.appendChild(icon(iconName, 'ico-sm'));
    wrap.appendChild(document.createTextNode(' ' + label));
    return wrap;
  }

  function renderTechPanel() {
    const panel = $('techPanel');
    const list = $('techList');
    list.textContent = '';
    const items = (state.scan && state.scan.techStack) || [];
    panel.hidden = !items.length;
    if (!items.length) return;
    $('techCount').textContent = items.length + ' detected';
    items.forEach(t => {
      const chip = el('span', 'tech-item' + (t.version ? ' is-versioned' : ''));
      chip.appendChild(icon(t.icon || 'code', 'ico-sm'));
      chip.appendChild(el('span', '', t.name));
      if (t.version) chip.appendChild(el('span', 'tech-ver', 'v' + t.version));
      chip.title = (t.sources || []).join('\n') || 'Detected via headers, markup or scripts';
      list.appendChild(chip);
    });
  }

  function owaspGroups() {
    return ns.Engine.groupByOwasp ? ns.Engine.groupByOwasp(state.scan ? state.scan.findings : []) : {};
  }

  function renderOwaspQuick() {
    const box = $('owaspQuick');
    const list = $('owaspQuickList');
    list.textContent = '';
    if (!state.scan || !state.scan.findings.length) { box.hidden = true; return; }
    box.hidden = false;
    const groups = owaspGroups();
    (ns.OWASP_TOP10 || []).forEach(o => {
      const hits = (groups[o.code] && groups[o.code].findings.length) || 0;
      const chip = button('', 'owasp-chip' + (hits ? ' has-findings' : '') + (state.owasp === o.code ? ' active' : ''), () => {
        state.owasp = state.owasp === o.code ? 'all' : o.code;
        state.verdict = 'all';
        document.querySelectorAll('#tab-findings .seg-btn').forEach(x => x.classList.toggle('active', x.dataset.verdict === 'all'));
        renderOwaspQuick();
        renderFindings();
      });
      chip.style.setProperty('--chip-color', o.color);
      chip.appendChild(icon(o.icon, 'ico-sm'));
      chip.appendChild(el('span', '', o.code));
      chip.appendChild(el('b', '', hits ? '(' + hits + ')' : '✓'));
      chip.title = o.code + ': ' + o.name;
      list.appendChild(chip);
    });
    $('clearOwaspBtn').hidden = state.owasp === 'all';
  }

  function renderOwaspTab() {
    const grid = $('owaspGrid');
    const detail = $('owaspDetail');
    grid.textContent = '';
    detail.textContent = '';
    const groups = owaspGroups();
    (ns.OWASP_TOP10 || []).forEach(o => {
      const hits = (groups[o.code] && groups[o.code].findings.length) || 0;
      const card = button('', 'owasp-card' + (state.owaspTab === o.code ? ' active' : ''), () => {
        state.owaspTab = state.owaspTab === o.code ? null : o.code;
        renderOwaspTab();
      });
      card.style.setProperty('--card-color', o.color);
      const top = el('div', 'owasp-card-top');
      top.appendChild(icon(o.icon));
      top.appendChild(el('span', 'owasp-code', o.code));
      top.appendChild(el('span', 'owasp-count' + (hits ? ' hit' : ''), hits ? hits + ' found' : '0'));
      card.appendChild(top);
      card.appendChild(el('div', 'owasp-card-name', o.name));
      card.appendChild(el('div', 'owasp-card-sub', o.summary));
      grid.appendChild(card);
    });
    if (!state.owaspTab) {
      detail.appendChild(el('div', 'empty', 'Select an OWASP Top 10:2021 category to inspect its findings, evidence and manual verification steps.'));
      return;
    }
    const info = owaspInfo(state.owaspTab);
    const g = groups[state.owaspTab] || { findings: [] };
    const head = el('div', 'section-head');
    head.appendChild(icon(info.icon));
    head.appendChild(el('strong', '', info.code + ' · ' + info.name));
    head.appendChild(el('span', 'section-count', g.findings.length + ' findings'));
    detail.appendChild(head);
    if (!g.findings.length) {
      detail.appendChild(el('p', 'muted', 'No client-observable indicators for this category on the current scan. Server-side testing and code review are still required to rule it out.'));
      return;
    }
    const sub = el('div', 'owasp-detail');
    const list = el('div', 'findings-list');
    g.findings.forEach(f => list.appendChild(renderFindingCard(f)));
    sub.appendChild(list);
    detail.appendChild(sub);
  }

  function renderSummary() {
    const s = state.scan;
    if (!s) { $('summary').hidden = true; return; }
    $('summary').hidden = false;
    $('scoreNum').textContent = s.score;
    $('gradeLabel').textContent = s.grade;
    const ring = $('scoreRing');
    ring.className = 'score-ring grade-' + String(s.grade).toLowerCase();
    ring.style.setProperty('--score-pct', Math.max(0, Math.min(100, s.score)) + '%');
    $('cCritical').textContent = s.counts.critical;
    $('cHigh').textContent = s.counts.high;
    $('cMedium').textContent = s.counts.medium;
    $('cLow').textContent = s.counts.low + s.counts.info;
    $('cTruePositive').textContent = s.counts.true_positive || s.counts.confirmed || 0;
    $('cFalsePositive').textContent = s.counts.false_positive || 0;
    $('cTrueNegative').textContent = s.counts.true_negative || 0;
    $('cFalseNegative').textContent = s.counts.false_negative || 0;
    $('cReview').textContent = s.counts.review || 0;
    $('findingsTabCount').textContent = s.findings.length;
    $('findingsFilters').hidden = false;
  }

  /* ---------- findings ---------- */

  function addUList(parent, title, items, boxClass, iconName) {
    if (!items || !items.length) return;
    const h = el('h5');
    h.appendChild(iconHeading(title, iconName || 'log'));
    parent.appendChild(h);
    const box = el('div', boxClass || '');
    const ul = el('ul');
    items.forEach(item => ul.appendChild(el('li', '', item)));
    box.appendChild(ul);
    parent.appendChild(box);
  }

  function buildVerifyPanel(f) {
    const panel = el('div', 'verify-panel');
    panel.appendChild(el('p', 'why', f.why));
    const ev = el('div');
    addUList(ev, 'Evidence captured', f.evidence, '', 'log');
    panel.appendChild(ev);
    if (f.advisories && f.advisories.length) {
      const box = el('div', 'advisory');
      box.appendChild(iconHeading('Advisory match (confirm exact build)', 'alert'));
      const ul = el('ul');
      f.advisories.forEach(a => ul.appendChild(el('li', '',
        a.library + ' ' + a.version + ' → fixed in ' + a.fixedIn + ' (' + a.cves.join(', ') + '): ' + a.impact)));
      box.appendChild(ul);
      panel.appendChild(box);
    }
    addUList(panel, 'Confirmed positive if', f.positive, 'positive-box', 'checklist');
    addUList(panel, 'Likely false positive if', f.falsePositive, 'negative-box', 'alert');
    addUList(panel, 'How to check (manual verification)', f.howToCheck, '', 'search');
    const h = el('h5');
    h.appendChild(iconHeading('Remediation', 'sliders'));
    panel.appendChild(h);
    panel.appendChild(el('p', '', f.fix));
    const meta = el('p', 'f-meta', [f.cwe, f.owasp].filter(Boolean).join(' · '));
    panel.appendChild(meta);
    if (f.refs && f.refs.length) {
      const h2 = el('h5', '', 'References');
      panel.appendChild(h2);
      const ul = el('ul');
      f.refs.forEach(url => {
        const li = el('li');
        const a = el('a', '', url);
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        li.appendChild(a);
        ul.appendChild(li);
      });
      panel.appendChild(ul);
    }
    const noteRow = el('div', 'note-row');
    const noteInput = el('input');
    noteInput.type = 'text';
    noteInput.placeholder = 'Private reviewer note…';
    noteInput.value = f.note || '';
    noteInput.addEventListener('change', () => saveTriage(f.id, f.status, noteInput.value));
    noteRow.appendChild(noteInput);
    noteRow.appendChild(button('Save note', 'btn btn-tiny btn-ghost', () => saveTriage(f.id, f.status, noteInput.value)));
    panel.appendChild(noteRow);
    return panel;
  }

  function renderFindingCard(f) {
    const info = owaspInfo(ns.owaspCodeOf ? ns.owaspCodeOf(f) : f.owaspCode);
    const status = ns.Engine.normalizeVerdict ? ns.Engine.normalizeVerdict(f.status) : f.status;
    const card = el('article', 'finding sev-' + f.severity + (status === 'false_positive' ? ' is-fp' : ''));
    const head = el('div', 'f-head');
    head.appendChild(el('span', 'pill sev-' + f.severity, f.severity));
    head.appendChild(el('span', 'pill ' + status, verdictLabel(status)));
    head.appendChild(el('span', 'pill', f.confidence + ' confidence'));
    const owaspTag = el('span', 'f-owasp');
    owaspTag.style.setProperty('--owasp-color', info.color);
    owaspTag.appendChild(icon(info.icon, 'ico-sm'));
    owaspTag.appendChild(document.createTextNode(' ' + info.code));
    head.appendChild(owaspTag);
    card.appendChild(head);

    const titleRow = el('div', 'f-title-row');
    const badge = el('div', 'f-icon');
    badge.style.setProperty('--owasp-color', info.color);
    badge.appendChild(icon(info.icon));
    titleRow.appendChild(badge);
    const titleWrap = el('div');
    titleWrap.appendChild(el('div', 'f-title', f.title));
    titleWrap.appendChild(el('div', 'f-meta', f.category + (f.cwe ? ' · ' + f.cwe : '')));
    titleRow.appendChild(titleWrap);
    card.appendChild(titleRow);
    card.appendChild(el('div', 'f-evidence', (f.evidence || []).slice(0, 3).join('\n')));

    const actions = el('div', 'f-actions');
    actions.appendChild(button('✓ True positive', 'verdict-btn' + (status === 'true_positive' ? ' active-confirmed' : ''),
      () => saveTriage(f.id, 'true_positive', f.note)));
    actions.appendChild(button('✗ False positive', 'verdict-btn' + (status === 'false_positive' ? ' active-fp' : ''),
      () => saveTriage(f.id, 'false_positive', f.note)));
    actions.appendChild(button('• Needs review', 'verdict-btn' + (status === 'review' ? ' active-review' : ''),
      () => saveTriage(f.id, 'review', f.note)));
    const isOpen = Boolean(state.expanded[f.id]);
    actions.appendChild(button((isOpen ? '▾ Hide guide' : '▸ How to verify'), 'verify-toggle', () => {
      state.expanded[f.id] = !state.expanded[f.id];
      renderFindings();
      if (state.owaspTab) renderOwaspTab();
    }));
    card.appendChild(actions);
    if (isOpen) card.appendChild(buildVerifyPanel(f));
    return card;
  }

  function renderFindings() {
    const list = $('findingsList');
    list.textContent = '';
    if (!state.scan || !state.scan.findings.length) {
      list.appendChild(el('div', 'empty', 'No findings for the current scan.'));
      return;
    }
    const q = state.search.toLowerCase();
    const visible = state.scan.findings.filter(f => {
      const status = ns.Engine.normalizeVerdict ? ns.Engine.normalizeVerdict(f.status) : f.status;
      if (state.verdict !== 'all' && status !== state.verdict) return false;
      if (state.severity !== 'all' && f.severity !== state.severity) return false;
      if (state.category !== 'all' && f.category !== state.category) return false;
      if (state.owasp !== 'all' && (ns.owaspCodeOf ? ns.owaspCodeOf(f) : f.owaspCode) !== state.owasp) return false;
      if (q) {
        const hay = [f.title, f.ruleId, f.category, f.owasp, (f.evidence || []).join(' '), f.cwe].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
    if (!visible.length) {
      list.appendChild(el('div', 'empty', 'No findings match these filters.'));
      return;
    }
    visible.forEach(f => list.appendChild(renderFindingCard(f)));
  }

  async function saveTriage(id, status, note) {
    const res = await send({ action: 'SET_TRIAGE', id, status, note });
    state.triage = res.triage || {};
    if (!state.scan) return;
    state.scan.findings = ns.Engine.applyTriage(state.scan.findings, state.triage);
    const metrics = ns.Engine.score(state.scan.findings);
    state.scan.counts = metrics.counts;
    state.scan.score = metrics.score;
    state.scan.grade = metrics.grade;
    await send(Object.assign({ action: 'SAVE_SCAN', tabId: state.tab && state.tab.id }, state.scan));
    renderSummary();
    renderOwaspQuick();
    renderOwaspTab();
    renderFindings();
    if (!$('tab-matrix').hidden) renderMatrix();
  }

  /* ---------- category-wise TP / FP / TN / FN matrix ---------- */

  function currentMatrix() {
    const url = state.scan ? state.scan.url : (state.tab ? state.tab.url : '');
    return ns.Engine.buildMatrix(
      state.scan ? state.scan.findings : [],
      state.matrixEntries,
      url,
      state.matrixScope
    );
  }

  function matrixRowIcon(row) {
    if (state.matrixScope === 'category') {
      const idx = (ns.CATEGORIES || []).indexOf(row.name);
      return ['shield', 'lock', 'sliders', 'globe', 'code', 'box'][idx] || 'box';
    }
    const ow = (ns.OWASP_TOP10 || []).find(o => o.code === row.code);
    return ow ? ow.icon : 'box';
  }

  function renderMatrix() {
    const list = $('matrixList');
    list.textContent = '';
    const matrix = currentMatrix();
    VERDICT_KEYS.forEach(k => {
      const id = 'm' + k.split('_').map(s => s[0].toUpperCase() + s.slice(1)).join('');
      $(id).textContent = matrix.totals[k];
    });
    const filter = state.matrixVerdict;
    const rows = matrix.rows.filter(r => {
      const entries = filter === 'all' ? r.entries : r.entries.filter(e => e.verdict === filter);
      return entries.length > 0;
    });
    if (!rows.length) {
      list.appendChild(el('div', 'empty',
        'Nothing classified yet. Classify findings as TP or FP on the Findings tab, or mark True Negative / False Negative per category below.'));
      return;
    }
    rows.forEach(row => {
      const entries = filter === 'all' ? row.entries : row.entries.filter(e => e.verdict === filter);
      const card = el('div', 'matrix-row');
      const head = el('div', 'matrix-row-head');
      const title = el('div', 'matrix-row-title');
      title.appendChild(icon(matrixRowIcon(row), 'ico-sm'));
      title.appendChild(el('strong', '', row.code + ' · ' + row.name));
      head.appendChild(title);
      const tally = el('div', 'matrix-tally');
      VERDICT_KEYS.forEach(k => tally.appendChild(el('span', 'tally v-' + k, verdictShort(k) + ' ' + row.counts[k])));
      head.appendChild(tally);
      card.appendChild(head);

      const body = el('div', 'matrix-entries');
      entries.forEach(entry => {
        const line = el('div', 'matrix-entry v-' + entry.verdict);
        const tag = el('span', 'v-badge v-' + entry.verdict, verdictShort(entry.verdict));
        line.appendChild(tag);
        const copy = el('div', 'matrix-entry-copy');
        copy.appendChild(el('div', 'matrix-entry-title', entry.title));
        if (entry.evidence) copy.appendChild(el('div', 'matrix-entry-evidence', String(entry.evidence).slice(0, 180)));
        if (entry.note) copy.appendChild(el('div', 'matrix-entry-note', 'Note: ' + entry.note));
        line.appendChild(copy);
        if (entry.type === 'manual') {
          line.appendChild(button('×', 'matrix-remove', () => removeMatrixEntry(entry.id)));
        }
        body.appendChild(line);
      });
      card.appendChild(body);

      const actions = el('div', 'matrix-actions');
      const noteInput = el('input');
      noteInput.type = 'text';
      noteInput.placeholder = 'Optional verification note…';
      actions.appendChild(noteInput);
      actions.appendChild(button('Mark TN', 'verdict-btn matrix-tn', () =>
        saveMatrixEntry(row, 'true_negative', noteInput.value)));
      actions.appendChild(button('Report FN', 'verdict-btn matrix-fn', () =>
        saveMatrixEntry(row, 'false_negative', noteInput.value)));
      card.appendChild(actions);
      list.appendChild(card);
    });
  }

  async function saveMatrixEntry(row, status, note) {
    const origin = state.scan ? state.scan.origin : ns.Engine.originOf(state.tab && state.tab.url || '');
    const id = [origin, state.matrixScope, row.code || row.name].join('::');
    const res = await send({
      action: 'SET_MATRIX', id, origin, scope: state.matrixScope,
      code: row.code, categoryName: row.name, status,
      title: status === 'true_negative'
        ? 'Verified safe: ' + row.name
        : 'Missed vulnerability reported: ' + row.name,
      evidence: '', note: note || ''
    });
    state.matrixEntries = res.matrix || {};
    renderMatrix();
    setStatus(status === 'true_negative' ? 'True Negative recorded for ' + row.name : 'False Negative recorded for ' + row.name, 'ok');
  }

  async function removeMatrixEntry(id) {
    const res = await send({ action: 'SET_MATRIX', id, remove: true });
    state.matrixEntries = res.matrix || {};
    renderMatrix();
  }

  /* ---------- exports & history ---------- */

  function download(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = el('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function reportPayload() {
    const matrix = currentMatrix();
    return Object.assign({}, state.scan, { matrix, matrixTotals: matrix.totals });
  }

  function exportReport(kind) {
    if (!state.scan) return;
    const stamp = state.scan.scannedAt.replace(/[:.]/g, '-').slice(0, 19);
    const host = ns.Engine.hostOf(state.scan.url).replace(/[^a-z0-9.-]/gi, '_') || 'site';
    const name = 'cybersertex-vuln-' + host + '-' + stamp;
    const payload = reportPayload();
    if (kind === 'json') download(name + '.json', ns.Report.toJSON(payload), 'application/json');
    if (kind === 'csv') download(name + '.csv', ns.Report.toCSV(payload), 'text/csv;charset=utf-8');
    if (kind === 'html') download(name + '.html', ns.Report.toHTML(payload), 'text/html;charset=utf-8');
  }

  function viewReport() {
    if (!state.scan) return;
    const html = ns.Report.toHTML(reportPayload());
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    chrome.tabs.create({ url }, () => {
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    });
  }

  function sectionCard(iconName, title) {
    const card = el('div', 'rp-card');
    const head = el('div', 'rp-head');
    head.appendChild(icon(iconName, 'ico-sm'));
    head.appendChild(el('span', '', title));
    card.appendChild(head);
    return card;
  }

  function renderReport() {
    const preview = $('reportPreview');
    const line = $('reportSummaryLine');
    preview.textContent = '';
    if (!state.scan) {
      line.textContent = 'No scan data yet. Open an authorized website to auto-detect vulnerabilities.';
      preview.appendChild(el('div', 'empty', 'Run a scan or open an authorized site to generate a printable branded assessment report.'));
      return;
    }
    const s = state.scan;
    const c = s.counts || {};
    const tp = c.true_positive || c.confirmed || 0;
    const count = (s.findings || []).length;
    line.textContent = count + ' indicators · ' + s.score + '/100 (Grade ' + s.grade + ') · ' +
      (s.auto ? 'Auto-detected' : 'Manual scan') + ' · ' + s.scannedAt.replace('T', ' ').slice(0, 19);

    const exec = sectionCard('chart', 'Executive summary');
    const scoreRow = el('div', 'rp-score-row');
    const big = el('div', 'rp-score-big', String(s.score));
    big.appendChild(el('small', '', 'RISK / 100'));
    scoreRow.appendChild(big);
    const kv = el('div', 'rp-kv');
    [['Grade', s.grade], ['Findings', count], ['Mode', s.auto ? 'Auto' : 'Manual'],
     ['Scanned', s.scannedAt.replace('T', ' ').slice(0, 16)]].forEach(([k, v]) => {
      const row = el('div');
      row.appendChild(el('span', '', k));
      row.appendChild(el('strong', '', v));
      kv.appendChild(row);
    });
    scoreRow.appendChild(kv);
    exec.appendChild(scoreRow);
    exec.appendChild(el('div', 'rp-url', s.url));
    const vgrid = el('div', 'rp-verdict-grid');
    [['TP', tp, 'v-true_positive'], ['FP', c.false_positive || 0, 'v-false_positive'],
     ['TN', c.true_negative || 0, 'v-true_negative'], ['FN', c.false_negative || 0, 'v-false_negative']]
      .forEach(([short, val, cls]) => {
        const cell = el('div', 'rp-vcell ' + cls);
        cell.appendChild(el('strong', '', val));
        cell.appendChild(el('small', '', short));
        vgrid.appendChild(cell);
      });
    exec.appendChild(vgrid);
    preview.appendChild(exec);

    const dist = sectionCard('shield', 'OWASP Top 10 distribution');
    const groups = owaspGroups();
    const bars = el('div', 'rp-bars');
    (ns.OWASP_TOP10 || []).forEach(o => {
      const hits = (groups[o.code] && groups[o.code].findings.length) || 0;
      const row = el('div', 'rp-bar-row');
      row.appendChild(el('b', '', o.code));
      const track = el('div', 'rp-bar-track');
      const fill = el('div', 'rp-bar-fill');
      fill.style.width = (count ? Math.round(hits / count * 100) : 0) + '%';
      fill.style.setProperty('--bar-color', o.color);
      track.appendChild(fill);
      row.appendChild(track);
      row.appendChild(el('em', '', hits));
      bars.appendChild(row);
    });
    dist.appendChild(bars);
    preview.appendChild(dist);

    const top = sectionCard('alert', 'Highest-priority indicators');
    const list = el('div', 'rp-list');
    const priority = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
    const ranked = (s.findings || []).slice().sort((a, b) =>
      (priority[a.severity] || 9) - (priority[b.severity] || 9)).slice(0, 5);
    if (!ranked.length) list.appendChild(el('p', 'muted', 'No indicators recorded.'));
    ranked.forEach(f => {
      const row = el('div', 'rp-item');
      row.appendChild(el('span', 'pill sev-' + f.severity, f.severity));
      row.appendChild(el('span', '', f.title));
      list.appendChild(row);
    });
    top.appendChild(list);
    preview.appendChild(top);

    const tech = (s.techStack || []).slice(0, 8);
    if (tech.length) {
      const tec = sectionCard('layers', 'Detected elements & versions');
      const chips = el('div', 'tech-list');
      tech.forEach(t => {
        const chip = el('span', 'tech-item' + (t.version ? ' is-versioned' : ''));
        chip.appendChild(icon(t.icon || 'code', 'ico-sm'));
        chip.appendChild(el('span', '', t.name));
        if (t.version) chip.appendChild(el('span', 'tech-ver', 'v' + t.version));
        chips.appendChild(chip);
      });
      tec.appendChild(chips);
      preview.appendChild(tec);
    }
  }

  async function loadHistory() {
    const res = await send({ action: 'GET_HISTORY' });
    const list = $('historyList');
    list.textContent = '';
    const items = res.history || [];
    if (!items.length) {
      list.appendChild(el('div', 'empty', 'No saved scans yet. Open a website to auto-detect vulnerabilities.'));
      return;
    }
    items.forEach(item => {
      const row = el('div', 'history-item');
      const top = el('div', 'history-top');
      top.appendChild(el('div', 'history-url', item.url));
      top.appendChild(el('span', 'pill', item.score + '/100 (' + item.grade + ')'));
      row.appendChild(top);
      row.appendChild(el('div', 'history-meta',
        item.scannedAt.replace('T', ' ').slice(0, 19) + ' · ' +
        (item.auto ? 'Auto-detected · ' : 'Manual · ') +
        (item.findings || []).length + ' findings · ' +
        ((item.counts && item.counts.true_positive) || 0) + ' TP'));
      const actions = el('div', 'history-actions');
      actions.appendChild(button('Load findings', 'btn btn-tiny btn-ghost', async () => {
        const t = await send({ action: 'GET_TRIAGE' });
        state.triage = t.triage || {};
        const findings = ns.Engine.applyTriage(item.findings || [], state.triage);
        const metrics = ns.Engine.score(findings);
        state.scan = Object.assign({}, item, { findings, score: metrics.score, grade: metrics.grade, counts: metrics.counts });
        renderSummary();
        renderTechPanel();
        renderOwaspQuick();
        renderOwaspTab();
        renderFindings();
        if (!$('tab-matrix').hidden) renderMatrix();
        switchTab('findings');
        setStatus('Loaded saved scan from ' + item.scannedAt.replace('T', ' ').slice(0, 19), 'ok');
      }));
      actions.appendChild(button('Remove', 'btn btn-tiny btn-danger-ghost', async () => {
        await send({ action: 'DELETE_HISTORY_ITEM', scannedAt: item.scannedAt });
        loadHistory();
      }));
      row.appendChild(actions);
      list.appendChild(row);
    });
  }

  /* ---------- settings & events ---------- */

  async function loadSettings() {
    const res = await send({ action: 'GET_SETTINGS' });
    state.settings = Object.assign(
      { authorizationConfirmed: false, autoScan: true, reloadBeforeScan: true, safeProbes: false, allowlist: [] },
      res.settings || {}
    );
    $('authCheck').checked = Boolean(state.settings.authorizationConfirmed);
    $('autoScanCheck').checked = state.settings.autoScan !== false;
    $('reloadCheck').checked = state.settings.reloadBeforeScan !== false;
    $('probeCheck').checked = Boolean(state.settings.safeProbes);
    $('allowlistInput').value = (state.settings.allowlist || []).join('\n');
    setAutoChip();
  }

  async function saveSettings() {
    state.settings = {
      authorizationConfirmed: $('authCheck').checked,
      autoScan: $('autoScanCheck').checked,
      reloadBeforeScan: $('reloadCheck').checked,
      safeProbes: $('probeCheck').checked,
      allowlist: $('allowlistInput').value.split(/\r?\n/).map(s => s.trim()).filter(Boolean)
    };
    await send({ action: 'SET_SETTINGS', settings: state.settings });
    setAutoChip();
    setStatus('Settings saved. Auto-detect is ' + (state.settings.autoScan ? 'ON' : 'OFF') + '.', 'ok');
  }

  function openMonitor() {
    chrome.tabs.create({ url: chrome.runtime.getURL('monitor/monitor.html') });
  }

  function bind() {
    $('scanBtn').addEventListener('click', runScan);
    $('openMonitorBtn').addEventListener('click', openMonitor);
    $('openMonitorBtn2').addEventListener('click', openMonitor);
    $('grantBtn').addEventListener('click', async () => {
      const res = await send({ action: 'HAS_PERMISSION' });
      if (res.granted) await send({ action: 'REVOKE_PERMISSION' });
      else await send({ action: 'REQUEST_PERMISSION' });
      await refreshPermissionChip();
    });
    document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => switchTab(t.dataset.tab)));
    document.querySelectorAll('#tab-findings .seg-btn').forEach(b => b.addEventListener('click', () => {
      state.verdict = b.dataset.verdict;
      document.querySelectorAll('#tab-findings .seg-btn').forEach(x => x.classList.toggle('active', x === b));
      renderFindings();
    }));
    document.querySelectorAll('[data-mscope]').forEach(b => b.addEventListener('click', () => {
      state.matrixScope = b.dataset.mscope;
      document.querySelectorAll('[data-mscope]').forEach(x => x.classList.toggle('active', x === b));
      renderMatrix();
    }));
    document.querySelectorAll('[data-mverdict]').forEach(b => b.addEventListener('click', () => {
      state.matrixVerdict = b.dataset.mverdict;
      document.querySelectorAll('[data-mverdict]').forEach(x => x.classList.toggle('active', x === b));
      renderMatrix();
    }));
    $('severityFilter').addEventListener('change', e => { state.severity = e.target.value; renderFindings(); });
    $('categoryFilter').addEventListener('change', e => { state.category = e.target.value; renderFindings(); });
    $('searchInput').addEventListener('input', e => { state.search = e.target.value; renderFindings(); });
    $('exportJson').addEventListener('click', () => exportReport('json'));
    $('exportCsv').addEventListener('click', () => exportReport('csv'));
    $('exportHtml').addEventListener('click', () => exportReport('html'));
    $('tabExportJson').addEventListener('click', () => exportReport('json'));
    $('tabExportCsv').addEventListener('click', () => exportReport('csv'));
    $('tabExportHtml').addEventListener('click', () => exportReport('html'));
    $('viewReport').addEventListener('click', viewReport);
    $('tabViewReport').addEventListener('click', viewReport);
    $('clearOwaspBtn').addEventListener('click', () => {
      state.owasp = 'all';
      renderOwaspQuick();
      renderFindings();
    });
    $('clearHistoryBtn').addEventListener('click', async () => {
      await send({ action: 'CLEAR_HISTORY' });
      loadHistory();
    });
    $('saveSettingsBtn').addEventListener('click', saveSettings);
    $('revokeBtn').addEventListener('click', async () => {
      await send({ action: 'REVOKE_PERMISSION' });
      await refreshPermissionChip();
      setStatus('Site access revoked. Auto-detect paused.', 'ok');
    });
    // Display automatic scan results live if one finishes while the popup is open.
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes.latestScans) return;
      const key = state.tab && String(state.tab.id);
      const next = changes.latestScans.newValue || {};
      if (key && next[key] && (!state.scan || next[key].scannedAt !== state.scan.scannedAt)) {
        applyScan(next[key]);
        setStatus(next[key].auto
          ? 'Auto-detected: ' + next[key].findings.length + ' indicators on page load.'
          : 'Scan complete: ' + next[key].findings.length + ' indicators.', 'ok');
      }
    });
  }

  async function init() {
    const version = chrome.runtime.getManifest().version;
    $('versionLabel').textContent = 'v' + version;
    $('heroVersion').textContent = 'v' + version;
    $('aboutVersion').textContent = version;
    $('aboutRuleCount').textContent = Object.keys(ns.RULES || {}).length + ' rules';
    (ns.CATEGORIES || []).forEach(c => {
      const opt = el('option', '', c);
      opt.value = c;
      $('categoryFilter').appendChild(opt);
    });
    bind();
    const [tabs, triageRes, matrixRes] = await Promise.all([
      chrome.tabs.query({ active: true, currentWindow: true }),
      send({ action: 'GET_TRIAGE' }),
      send({ action: 'GET_MATRIX' })
    ]);
    state.triage = triageRes.triage || {};
    state.matrixEntries = matrixRes.matrix || {};
    state.tab = tabs[0] || null;
    const url = state.tab && state.tab.url || '';
    $('targetUrl').textContent = url || 'No active tab';
    $('targetUrl').title = url;
    if (!isScannableUrl(url)) {
      setStatus('This page cannot be scanned. Open a normal http:// or https:// website.', 'error');
    }
    await Promise.all([refreshPermissionChip(), loadSettings()]);
    const latest = await send({ action: 'GET_LATEST_SCAN', tabId: state.tab && state.tab.id });
    if (latest.scan) {
      applyScan(latest.scan);
      setStatus(latest.scan.auto
        ? 'Auto-detected on page load: ' + latest.scan.findings.length + ' indicators. Verify each one below.'
        : 'Showing the latest scan: ' + latest.scan.findings.length + ' indicators.', 'ok');
    } else if (state.settings.autoScan && state.settings.authorizationConfirmed && isScannableUrl(url)) {
      setStatus('Auto-detect is ON. Scanning this website in the background…');
    } else if (isScannableUrl(url)) {
      setStatus('Auto-detect is off. Click Run deep scan to assess this website.');
    }
    renderMatrix();
  }

  init();
})();
