/*
 * Cybersertex Live Monitor — full-page browser console for real-time
 * automatic vulnerability detection, category-wise TP/FP/TN/FN triage,
 * history and printable branded reports. All DOM writes use safe APIs.
 */
(function () {
  'use strict';

  const ns = self.CybersertexScan;
  const $ = (id) => document.getElementById(id);
  const VERDICT_KEYS = ns.VERDICT_KEYS || ['true_positive', 'false_positive', 'true_negative', 'false_negative'];
  const VERDICTS = ns.VERDICTS || {};
  const VIEW_TITLES = {
    overview: ['Overview', 'Real-time website vulnerability intelligence'],
    findings: ['Findings', 'Verify every indicator and classify TP / FP'],
    matrix: ['Results matrix', 'Category-wise True Positive / False Positive / True Negative / False Negative'],
    owasp: ['OWASP Top 10:2021', 'Coverage and findings by OWASP category'],
    report: ['Assessment report', 'Printable executive report with full evidence'],
    history: ['History', 'Last 20 automatic and manual scans'],
    settings: ['Settings', 'Authorization, auto-detection and scope'],
    about: ['About', 'Cybersertex Deep Website Vulnerability Scanner']
  };

  const state = {
    view: 'overview',
    settings: { authorizationConfirmed: false, autoScan: true, reloadBeforeScan: true, safeProbes: false, allowlist: [] },
    triage: {},
    matrixEntries: {},
    history: [],
    tabs: [],
    activeTabId: null,
    scan: null,
    verdict: 'all', severity: 'all', category: 'all', search: '',
    matrixScope: 'owasp', matrixVerdict: 'all',
    owaspTab: null,
    expanded: {}
  };

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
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
  function btn(cls, text, onClick) {
    const b = el('button', cls, text);
    b.type = 'button';
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }
  function verdictShort(status) {
    return (VERDICTS[status] && VERDICTS[status].short) ||
      (status === 'confirmed' ? 'TP' : status === 'false_positive' ? 'FP' :
        status === 'review' ? 'Review' : status);
  }
  function verdictLabel(status) {
    return ({
      true_positive: 'True Positive', confirmed: 'True Positive', false_positive: 'False Positive',
      true_negative: 'True Negative', false_negative: 'False Negative', review: 'Needs review'
    })[status] || 'Needs review';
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
    const s = $('statusLine');
    s.textContent = text || '';
    s.style.color = kind === 'error' ? 'var(--critical)' : kind === 'ok' ? 'var(--ok)' : '';
  }
  function nowLabel() {
    return 'Updated ' + new Date().toLocaleTimeString();
  }

  /* ---------- data loading ---------- */

  async function refreshStatus() {
    const [perm, settings] = await Promise.all([
      send({ action: 'HAS_PERMISSION' }),
      send({ action: 'GET_SETTINGS' })
    ]);
    state.settings = Object.assign({ authorizationConfirmed: false, autoScan: true }, settings.settings || {});
    const badge = $('permBadge');
    badge.textContent = perm.granted ? 'Host access: Granted' : 'Host access: Not granted';
    badge.className = 'badge ' + (perm.granted ? 'badge-ok' : 'badge-warn');
    $('grantBtn').textContent = perm.granted ? 'Revoke access' : 'Grant access';
    const auth = $('authBadge');
    auth.textContent = state.settings.authorizationConfirmed ? 'Authorization confirmed' : 'Authorization pending';
    auth.className = 'badge ' + (state.settings.authorizationConfirmed ? 'badge-ok' : 'badge-warn');
    const auto = $('autoBadge');
    const autoOn = state.settings.autoScan !== false && state.settings.authorizationConfirmed && perm.granted;
    auto.innerHTML = '';
    if (autoOn) auto.appendChild(el('i', 'pulse-dot'));
    auto.appendChild(document.createTextNode(autoOn ? ' Auto-detect ON' : ' Auto-detect paused'));
    auto.className = 'badge ' + (autoOn ? 'badge-info' : 'badge-muted');
    loadSettings();
  }

  async function refreshTabs() {
    const tabs = await chrome.tabs.query({});
    state.tabs = (tabs || []).filter(t => /^https?:\/\//i.test(t.url || ''));
    const active = await chrome.tabs.query({ active: true, currentWindow: true });
    state.activeTabId = active[0] && active[0].id;
    const picker = $('tabPicker');
    const previous = picker.value;
    picker.textContent = '';
    if (!state.tabs.length) {
      const opt = el('option', '', 'No http/https tabs open');
      opt.value = '';
      picker.appendChild(opt);
    } else {
      state.tabs.forEach(t => {
        const opt = el('option', '', (t.title ? t.title.slice(0, 50) + ' — ' : '') + t.url);
        opt.value = String(t.id);
        picker.appendChild(opt);
      });
      picker.value = state.tabs.some(t => String(t.id) === previous)
        ? previous
        : String(state.activeTabId && state.tabs.some(t => t.id === state.activeTabId)
          ? state.activeTabId : state.tabs[0].id);
    }
    const current = state.tabs.find(t => t.id === state.activeTabId) || state.tabs[0];
    $('targetUrl').textContent = current ? current.url : 'No http/https website is open';
    return current;
  }

  async function loadData() {
    const [triageRes, matrixRes, histRes] = await Promise.all([
      send({ action: 'GET_TRIAGE' }), send({ action: 'GET_MATRIX' }), send({ action: 'GET_HISTORY' })
    ]);
    state.triage = triageRes.triage || {};
    state.matrixEntries = matrixRes.matrix || {};
    state.history = histRes.history || [];
  }

  function applyScan(scan) {
    if (!scan) return;
    let findings = scan.findings || [];
    if (Object.keys(state.triage).length) findings = ns.Engine.applyTriage(findings, state.triage);
    const metrics = ns.Engine.score(findings);
    state.scan = Object.assign({}, scan, {
      findings, score: metrics.score, grade: metrics.grade,
      counts: Object.assign({ true_positive: 0, false_positive: 0, true_negative: 0, false_negative: 0, confirmed: 0, review: 0 }, metrics.counts)
    });
    state.expanded = {};
    renderAll();
  }

  async function loadLatestFor(tabId) {
    const res = await send({ action: 'GET_LATEST_SCAN', tabId });
    if (res.scan) applyScan(res.scan);
    else { state.scan = null; renderAll(); }
  }

  /* ---------- rendering ---------- */

  function renderAll() {
    renderOverview();
    renderFindings();
    renderMatrix();
    renderOwasp();
    renderReport();
    renderHistory();
    $('navCount').textContent = state.scan ? state.scan.findings.length : 0;
    $('updatedAt').textContent = nowLabel();
  }

  function currentMatrix() {
    return ns.Engine.buildMatrix(
      state.scan ? state.scan.findings : [], state.matrixEntries,
      state.scan ? state.scan.url : '', state.matrixScope
    );
  }
  function reportPayload() {
    const matrix = currentMatrix();
    return Object.assign({}, state.scan, { matrix, matrixTotals: matrix.totals });
  }

  function renderOverview() {
    const s = state.scan;
    const c = (s && s.counts) || {};
    const kpis = [
      ['Risk score', s ? s.score : '—', s ? 'Grade ' + s.grade : 'No scan', 'kpi-score'],
      ['Findings', s ? s.findings.length : 0, 'indicators', 'kpi-rev'],
      ['True Positive', c.true_positive || c.confirmed || 0, 'verified', 'kpi-tp'],
      ['False Positive', c.false_positive || 0, 'ruled out', 'kpi-fp'],
      ['True Negative', c.true_negative || 0, 'verified safe', 'kpi-tn'],
      ['False Negative', c.false_negative || 0, 'missed manually', 'kpi-fn'],
      ['Needs review', c.review || 0, 'unclassified', 'kpi-rev']
    ];
    const row = $('kpiRow');
    row.textContent = '';
    kpis.forEach(([label, value, sub, cls]) => {
      const k = el('div', 'kpi ' + cls);
      k.appendChild(el('span', '', label));
      k.appendChild(el('strong', '', value));
      // Only render the small caption when there is meaningful text.
      k.appendChild(el('small', '', sub));
      row.appendChild(k);
    });

    const mode = $('overviewMode');
    mode.textContent = !s ? 'Idle' : s.auto ? 'Auto-detected' : 'Manual scan';
    mode.className = 'badge ' + (s ? 'badge-info' : 'badge-muted');
    $('targetMeta').textContent = s
      ? 'Scanned ' + s.scannedAt.replace('T', ' ').slice(0, 19) + ' · ' + s.findings.length + ' indicators · ' +
        s.score + '/100 (Grade ' + s.grade + ')'
      : 'No scan recorded for this tab yet. Automatic detection runs on page load.';

    const bars = $('owaspBars');
    bars.textContent = '';
    const groups = ns.Engine.groupByOwasp ? ns.Engine.groupByOwasp(s ? s.findings : []) : {};
    const total = s ? s.findings.length : 0;
    (ns.OWASP_TOP10 || []).forEach(o => {
      const count = (groups[o.code] && groups[o.code].findings.length) || 0;
      const line = el('div', 'owasp-bar');
      line.appendChild(el('b', '', o.code));
      line.appendChild(el('span', '', o.name));
      const track = el('div', 'track');
      const fill = el('i');
      fill.style.width = (total ? Math.round(count / total * 100) : 0) + '%';
      fill.style.background = o.color || '#0284c7';
      track.appendChild(fill);
      line.appendChild(track);
      line.appendChild(el('em', '', count));
      bars.appendChild(line);
    });

    const tech = $('techList');
    tech.textContent = '';
    const items = (s && s.techStack) || [];
    $('techCount').textContent = items.length;
    if (!items.length) tech.appendChild(el('span', 'muted', 'No technologies identified on the current scan.'));
    items.slice(0, 16).forEach(t => {
      const chip = el('span', 'tech-item' + (t.version ? ' is-versioned' : ''));
      chip.appendChild(icon(t.icon || 'code', 'ico-sm'));
      chip.appendChild(el('span', '', t.name));
      if (t.version) chip.appendChild(el('span', 'tech-ver', 'v' + t.version));
      chip.title = (t.sources || []).join('\n');
      tech.appendChild(chip);
    });

    const feed = $('liveFeed');
    feed.textContent = '';
    if (!state.history.length) {
      feed.appendChild(el('div', 'empty', 'No scans saved yet. Open an authorized website to begin live monitoring.'));
    } else {
      state.history.slice(0, 6).forEach(item => {
        const rowEl = el('div', 'feed-row');
        rowEl.appendChild(el('span', 'pill ' + gradePill(item.grade), item.score + '/100'));
        rowEl.appendChild(el('span', 'feed-url', item.url));
        rowEl.appendChild(el('span', 'feed-meta', (item.auto ? 'Auto' : 'Manual') + ' · ' +
          item.scannedAt.replace('T', ' ').slice(11, 19)));
        rowEl.title = 'Load this saved scan';
        rowEl.addEventListener('click', () => loadHistoryScan(item));
        feed.appendChild(rowEl);
      });
    }
  }
  function gradePill(grade) {
    return { A: 'sev-low', B: 'sev-low', C: 'sev-medium', D: 'sev-high', F: 'sev-critical' }[grade] || 'sev-info';
  }

  function renderFindings() {
    const list = $('findingsList');
    list.textContent = '';
    const findings = state.scan ? state.scan.findings : [];
    if (!findings.length) {
      list.appendChild(el('div', 'empty', 'No findings on the current scan. Open an authorized website or click Deep scan.'));
      return;
    }
    const q = state.search.toLowerCase();
    const filtered = findings.filter(f => {
      if (state.verdict !== 'all') {
        const st = ns.Engine.normalizeVerdict ? ns.Engine.normalizeVerdict(f.status) : (f.status || 'review');
        if (state.verdict === 'review') {
          if (st === 'true_positive' || st === 'false_positive') return false;
        } else if (st !== state.verdict) return false;
      }
      if (state.severity !== 'all' && f.severity !== state.severity) return false;
      if (state.category !== 'all' && f.category !== state.category) return false;
      if (q && !JSON.stringify([f.title, f.ruleId, f.cwe, f.why, f.evidence]).toLowerCase().includes(q)) return false;
      return true;
    });
    if (!filtered.length) {
      list.appendChild(el('div', 'empty', 'No findings match the current filters.'));
      return;
    }
    filtered.forEach(f => {
      const card = el('article', 'finding-card sev-' + String(f.severity || 'info').toLowerCase());
      const top = el('div', 'finding-top');
      top.appendChild(el('span', 'pill sev-' + f.severity, f.severity));
      top.appendChild(el('span', 'v-badge v-' + (ns.Engine.normalizeVerdict ? ns.Engine.normalizeVerdict(f.status) : f.status), verdictLabel(f.status)));
      top.appendChild(el('span', 'pill', (f.confidence || 'medium') + ' confidence'));
      top.appendChild(el('div', 'finding-title', f.title));
      card.appendChild(top);
      const meta = el('div', 'finding-meta');
      meta.appendChild(document.createTextNode((ns.owaspCodeOf ? ns.owaspCodeOf(f) : '') + ' · ' + f.category + ' · ' + f.cwe + ' · ' + f.owasp + ' · '));
      meta.appendChild(el('code', '', f.ruleId));
      card.appendChild(meta);
      card.appendChild(el('p', 'finding-why', f.why));

      const actions = el('div', 'finding-actions');
      const note = el('input');
      note.type = 'text'; note.placeholder = 'Reviewer note…'; note.value = (state.triage[f.id] && state.triage[f.id].note) || '';
      note.style.flex = '1'; note.style.minWidth = '140px';
      actions.appendChild(note);
      actions.appendChild(btn('btn btn-xs btn-tp', '✓ True positive', () => setTriage(f, 'true_positive', note.value)));
      actions.appendChild(btn('btn btn-xs btn-fp', '✗ False positive', () => setTriage(f, 'false_positive', note.value)));
      actions.appendChild(btn('btn btn-xs btn-rev', 'Reset review', () => setTriage(f, 'review', '')));
      actions.appendChild(btn('btn btn-xs btn-ghost', state.expanded[f.id] ? '▾ Hide verification' : '▸ How to verify',
        () => { state.expanded[f.id] = !state.expanded[f.id]; renderFindings(); }));
      card.appendChild(actions);

      if (state.expanded[f.id]) {
        const v = el('div', 'finding-verify');
        v.appendChild(el('h4', '', 'Evidence captured'));
        const ev = el('div', 'evidence-box');
        (f.evidence || []).forEach(x => ev.appendChild(el('div', '', x)));
        if (!(f.evidence || []).length) ev.appendChild(el('div', 'muted', 'No evidence captured.'));
        v.appendChild(ev);
        const sections = [
          ['Confirmed positive if', f.positive], ['Likely false positive if', f.falsePositive],
          ['How to verify (manual steps)', f.howToCheck], ['References', f.refs]
        ];
        sections.forEach(([title, items]) => {
          if (!(items || []).length) return;
          v.appendChild(el('h4', '', title));
          const ul = el('ul');
          items.forEach(x => ul.appendChild(el('li', '', x)));
          v.appendChild(ul);
        });
        v.appendChild(el('h4', '', 'Remediation'));
        v.appendChild(el('p', '', f.fix));
        card.appendChild(v);
      }
      list.appendChild(card);
    });
  }

  async function setTriage(f, status, note) {
    const res = await send({ action: 'SET_TRIAGE', id: f.id, status, note: note || '' });
    state.triage = res.triage || {};
    await loadData();
    applyScan(state.scan);
    setStatus(f.ruleId + ' classified as ' + verdictLabel(status) + '.', 'ok');
  }

  function matrixRowIcon(row) {
    if (state.matrixScope === 'category') {
      const idx = (ns.CATEGORIES || []).indexOf(row.name);
      return ['shield', 'lock', 'sliders', 'globe', 'code', 'box'][idx] || 'box';
    }
    const o = (ns.OWASP_TOP10 || []).find(x => x.code === row.code);
    return o ? o.icon : 'box';
  }

  function renderMatrix() {
    const matrix = currentMatrix();
    const tiles = $('matrixTiles');
    tiles.textContent = '';
    [['TP', 'v-tp', 'True Positive'], ['FP', 'v-fp', 'False Positive'],
     ['TN', 'v-tn', 'True Negative'], ['FN', 'v-fn', 'False Negative']].forEach(([short, cls, label]) => {
      const key = { TP: 'true_positive', FP: 'false_positive', TN: 'true_negative', FN: 'false_negative' }[short];
      const t = el('div', 'v-tile ' + cls);
      t.appendChild(el('span', 'v-short', short));
      t.appendChild(el('strong', '', matrix.totals[key]));
      t.appendChild(el('small', '', label));
      tiles.appendChild(t);
    });

    const list = $('matrixList');
    list.textContent = '';
    const rows = matrix.rows.filter(r =>
      (state.matrixVerdict === 'all' ? r.entries : r.entries.filter(e => e.verdict === state.matrixVerdict)).length > 0);
    if (!rows.length) {
      list.appendChild(el('div', 'empty', 'Nothing classified yet. Classify findings as TP/FP on Findings, or mark TN/FN per category below.'));
      return;
    }
    rows.forEach(row => {
      const entries = state.matrixVerdict === 'all' ? row.entries : row.entries.filter(e => e.verdict === state.matrixVerdict);
      const card = el('div', 'matrix-row');
      const head = el('div', 'matrix-row-head');
      const title = el('div', 'matrix-row-title');
      title.appendChild(icon(matrixRowIcon(row)));
      title.appendChild(el('strong', '', row.code + ' · ' + row.name));
      head.appendChild(title);
      const tally = el('div', 'matrix-tally');
      VERDICT_KEYS.forEach(k => tally.appendChild(el('span', 'tally v-' + k, verdictShort(k) + ' ' + row.counts[k])));
      head.appendChild(tally);
      card.appendChild(head);
      const body = el('div', 'matrix-entries');
      entries.forEach(entry => {
        const line = el('div', 'matrix-entry v-' + entry.verdict);
        line.appendChild(el('span', 'v-badge v-' + entry.verdict, verdictShort(entry.verdict)));
        const copy = el('div', 'matrix-entry-copy');
        copy.appendChild(el('div', 'matrix-entry-title', entry.title));
        if (entry.evidence) copy.appendChild(el('div', 'matrix-entry-evidence', String(entry.evidence).slice(0, 220)));
        if (entry.note) copy.appendChild(el('div', 'matrix-entry-note', 'Note: ' + entry.note));
        line.appendChild(copy);
        if (entry.type === 'manual') line.appendChild(btn('matrix-remove', '×', () => removeMatrix(entry.id)));
        body.appendChild(line);
      });
      card.appendChild(body);
      const actions = el('div', 'matrix-actions');
      const note = el('input');
      note.type = 'text'; note.placeholder = 'Optional verification note…';
      actions.appendChild(note);
      actions.appendChild(btn('btn btn-xs btn-primary', 'Mark TN', () => saveMatrix(row, 'true_negative', note.value)));
      actions.appendChild(btn('btn btn-xs btn-danger-ghost', 'Report FN', () => saveMatrix(row, 'false_negative', note.value)));
      card.appendChild(actions);
      list.appendChild(card);
    });
  }

  async function saveMatrix(row, status, note) {
    const origin = state.scan ? state.scan.origin : '';
    const id = [origin, state.matrixScope, row.code || row.name].join('::');
    const res = await send({
      action: 'SET_MATRIX', id, origin, scope: state.matrixScope,
      code: row.code, categoryName: row.name, status,
      title: status === 'true_negative' ? 'Verified safe: ' + row.name : 'Missed vulnerability reported: ' + row.name,
      evidence: '', note: note || ''
    });
    state.matrixEntries = res.matrix || {};
    await loadData();
    renderAll();
    setStatus((status === 'true_negative' ? 'True Negative' : 'False Negative') + ' recorded for ' + row.name + '.', 'ok');
  }
  async function removeMatrix(id) {
    const res = await send({ action: 'SET_MATRIX', id, remove: true });
    state.matrixEntries = res.matrix || {};
    await loadData();
    renderAll();
  }

  function renderOwasp() {
    const grid = $('owaspGrid');
    const detail = $('owaspDetail');
    grid.textContent = ''; detail.textContent = '';
    const groups = ns.Engine.groupByOwasp ? ns.Engine.groupByOwasp(state.scan ? state.scan.findings : []) : {};
    (ns.OWASP_TOP10 || []).forEach(o => {
      const hits = (groups[o.code] && groups[o.code].findings.length) || 0;
      const card = btn('owasp-card' + (state.owaspTab === o.code ? ' active' : ''), '', () => {
        state.owaspTab = state.owaspTab === o.code ? null : o.code;
        renderOwasp();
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
      detail.appendChild(el('div', 'empty', 'Select an OWASP Top 10 category to inspect its findings and verification steps.'));
      return;
    }
    const o = (ns.OWASP_TOP10 || []).find(x => x.code === state.owaspTab);
    const g = groups[state.owaspTab] || { findings: [] };
    const box = el('div', 'card');
    const head = el('div', 'card-head');
    head.appendChild(icon(o ? o.icon : 'shield'));
    head.appendChild(el('strong', '', state.owaspTab + ' · ' + (o ? o.name : '')));
    head.appendChild(el('span', 'badge badge-muted', g.findings.length + ' findings'));
    box.appendChild(head);
    if (!g.findings.length) {
      box.appendChild(el('p', 'muted', 'No client-observable indicators for this category. Server-side testing and code review are still required.'));
    } else {
      const holder = el('div');
      g.findings.forEach(f => holder.appendChild(el('p', '', f.title)));
      box.appendChild(holder);
    }
    detail.appendChild(box);
  }

  function renderReport() {
    const frame = $('reportFrame');
    const meta = $('reportMeta');
    if (!state.scan) {
      meta.textContent = 'No scan loaded';
      frame.srcdoc = '<!doctype html><html><body style="font:14px Segoe UI,sans-serif;color:#5c7186;padding:32px">No scan data yet. Open an authorized website or run a deep scan to generate a branded assessment report.</body></html>';
      return;
    }
    const s = state.scan;
    meta.textContent = s.url + ' · ' + s.scannedAt.replace('T', ' ').slice(0, 19) + ' · ' +
      s.score + '/100 (Grade ' + s.grade + ') · ' + (s.auto ? 'Auto-detected' : 'Manual');
    frame.srcdoc = ns.Report.toHTML(reportPayload());
  }

  function loadHistoryScan(item) {
    (async () => {
      await loadData();
      const findings = ns.Engine.applyTriage(item.findings || [], state.triage);
      const metrics = ns.Engine.score(findings);
      applyScan(Object.assign({}, item, { findings, score: metrics.score, grade: metrics.grade, counts: metrics.counts }));
      setStatus('Loaded saved scan: ' + item.url, 'ok');
    })().catch(() => {});
  }

  function renderHistory() {
    const table = $('historyTable');
    table.textContent = '';
    if (!state.history.length) {
      table.appendChild(el('div', 'empty', 'No saved scans yet.'));
      return;
    }
    state.history.forEach(item => {
      const row = el('div', 'history-row');
      row.appendChild(el('span', 'pill ' + gradePill(item.grade), item.score + '/100 · ' + item.grade));
      const main = el('div', 'h-main');
      main.appendChild(el('div', 'h-url', item.url));
      main.appendChild(el('div', 'h-meta', item.scannedAt.replace('T', ' ').slice(0, 19) + ' · ' +
        (item.auto ? 'Auto-detected' : 'Manual') + ' · ' + (item.findings || []).length + ' findings · ' +
        ((item.counts && item.counts.true_positive) || 0) + ' TP'));
      row.appendChild(main);
      row.appendChild(btn('btn btn-xs btn-primary', 'Load', () => loadHistoryScan(item)));
      row.appendChild(btn('btn btn-xs btn-danger-ghost', 'Remove', async () => {
        await send({ action: 'DELETE_HISTORY_ITEM', scannedAt: item.scannedAt });
        await loadData(); renderAll();
      }));
      table.appendChild(row);
    });
  }

  function loadSettings() {
    const s = state.settings;
    $('authCheck').checked = Boolean(s.authorizationConfirmed);
    $('autoScanCheck').checked = s.autoScan !== false;
    $('reloadCheck').checked = s.reloadBeforeScan !== false;
    $('probeCheck').checked = Boolean(s.safeProbes);
    $('allowlistInput').value = (s.allowlist || []).join('\n');
  }
  async function saveSettings() {
    const settings = {
      authorizationConfirmed: $('authCheck').checked,
      autoScan: $('autoScanCheck').checked,
      reloadBeforeScan: $('reloadCheck').checked,
      safeProbes: $('probeCheck').checked,
      allowlist: $('allowlistInput').value.split(/\r?\n/).map(x => x.trim()).filter(Boolean)
    };
    const res = await send({ action: 'SET_SETTINGS', settings });
    state.settings = res.settings || settings;
    $('settingsStatus').textContent = 'Saved.';
    await refreshStatus();
    setStatus('Settings saved. Auto-detect is ' + (state.settings.autoScan ? 'ON' : 'OFF') + '.', 'ok');
  }

  function download(filename, content, mime) {
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const a = el('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function exportReport(kind) {
    if (!state.scan) { setStatus('Run a scan before exporting a report.', 'error'); return; }
    const stamp = state.scan.scannedAt.replace(/[:.]/g, '-').slice(0, 19);
    const host = (ns.Engine.hostOf(state.scan.url) || 'site').replace(/[^a-z0-9.-]/gi, '_');
    const base = 'cybersertex-vuln-' + host + '-' + stamp;
    const payload = reportPayload();
    if (kind === 'json') download(base + '.json', ns.Report.toJSON(payload), 'application/json');
    if (kind === 'csv') download(base + '.csv', ns.Report.toCSV(payload), 'text/csv;charset=utf-8');
    if (kind === 'html') download(base + '.html', ns.Report.toHTML(payload), 'text/html;charset=utf-8');
  }
  function viewReport() {
    if (!state.scan) { setStatus('Run a scan before viewing a report.', 'error'); return; }
    const url = URL.createObjectURL(new Blob([ns.Report.toHTML(reportPayload())], { type: 'text/html;charset=utf-8' }));
    chrome.tabs.create({ url }, () => setTimeout(() => URL.revokeObjectURL(url), 60000));
  }

  async function runScan(tabId) {
    if (!state.settings.authorizationConfirmed) {
      setStatus('Confirm authorization in Settings first.', 'error');
      switchView('settings');
      return;
    }
    const perm = await send({ action: 'REQUEST_PERMISSION' });
    await refreshStatus();
    if (!perm.granted) { setStatus('Host access denied.', 'error'); return; }
    const targetId = tabId != null ? tabId : ($('tabPicker').value ? Number($('tabPicker').value) : state.activeTabId);
    const picked = state.tabs.find(t => t.id === targetId);
    if (!picked) { setStatus('Open an http/https website first.', 'error'); return; }
    $('scanBtn').disabled = true;
    setStatus('Scanning ' + picked.url + ' …');
    try {
      const res = await send({ action: 'RUN_SCAN', tabId: targetId, fromPopup: true });
      if (!res.ok) { setStatus(res.error || 'Scan failed.', 'error'); return; }
      await loadData();
      applyScan(res.scan);
      setStatus('Scan complete: ' + res.scan.findings.length + ' indicators on ' + picked.url, 'ok');
    } catch (e) {
      setStatus('Scan failed: ' + (e && e.message || e), 'error');
    } finally {
      $('scanBtn').disabled = false;
    }
  }

  function switchView(name) {
    state.view = name;
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === name));
    document.querySelectorAll('.panel').forEach(p => {
      const active = p.id === 'view-' + name;
      p.classList.toggle('active', active);
      p.hidden = !active;
    });
    const t = VIEW_TITLES[name] || ['Cybersertex', ''];
    $('viewTitle').textContent = t[0];
    $('viewSubtitle').textContent = t[1];
    if (name === 'overview') renderOverview();
    if (name === 'findings') renderFindings();
    if (name === 'matrix') renderMatrix();
    if (name === 'owasp') renderOwasp();
    if (name === 'report') renderReport();
    if (name === 'history') renderHistory();
    if (name === 'settings') loadSettings();
  }

  function bind() {
    document.querySelectorAll('.nav-btn').forEach(b => b.addEventListener('click', () => switchView(b.dataset.view)));
    $('grantBtn').addEventListener('click', async () => {
      const res = await send({ action: 'HAS_PERMISSION' });
      await send({ action: res.granted ? 'REVOKE_PERMISSION' : 'REQUEST_PERMISSION' });
      await refreshStatus();
    });
    $('scanBtn').addEventListener('click', () => runScan());
    $('scanPickedBtn').addEventListener('click', () => runScan(Number($('tabPicker').value)));
    $('goHistoryBtn').addEventListener('click', () => switchView('history'));
    $('verdictSeg').addEventListener('click', e => {
      const b = e.target.closest('[data-verdict]'); if (!b) return;
      state.verdict = b.dataset.verdict;
      $('verdictSeg').querySelectorAll('.seg-btn').forEach(x => x.classList.toggle('active', x === b));
      renderFindings();
    });
    $('scopeSeg').addEventListener('click', e => {
      const b = e.target.closest('[data-mscope]'); if (!b) return;
      state.matrixScope = b.dataset.mscope;
      $('scopeSeg').querySelectorAll('.seg-btn').forEach(x => x.classList.toggle('active', x === b));
      renderAll();
    });
    $('matrixVerdictSeg').addEventListener('click', e => {
      const b = e.target.closest('[data-mverdict]'); if (!b) return;
      state.matrixVerdict = b.dataset.mverdict;
      $('matrixVerdictSeg').querySelectorAll('.seg-btn').forEach(x => x.classList.toggle('active', x === b));
      renderMatrix();
    });
    $('severityFilter').addEventListener('change', e => { state.severity = e.target.value; renderFindings(); });
    $('categoryFilter').addEventListener('change', e => { state.category = e.target.value; renderFindings(); });
    $('searchInput').addEventListener('input', e => { state.search = e.target.value; renderFindings(); });
    $('exportHtmlBtn').addEventListener('click', () => exportReport('html'));
    $('exportJsonBtn').addEventListener('click', () => exportReport('json'));
    $('exportCsvBtn').addEventListener('click', () => exportReport('csv'));
    $('viewReportBtn').addEventListener('click', viewReport);
    $('clearHistoryBtn').addEventListener('click', async () => {
      await send({ action: 'CLEAR_HISTORY' });
      await loadData(); renderAll();
    });
    $('saveSettingsBtn').addEventListener('click', saveSettings);
    $('revokeBtn').addEventListener('click', async () => {
      await send({ action: 'REVOKE_PERMISSION' });
      await refreshStatus();
      setStatus('Host access revoked. Auto-detect paused.', 'ok');
    });
    $('tabPicker').addEventListener('change', () => loadLatestFor(Number($('tabPicker').value)));

    // Live refresh whenever the service worker publishes a new automatic scan or triage change.
    let refreshPending = false;
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (!changes.latestScans && !changes.history && !changes.triage && !changes.matrix && !changes.settings) return;
      if (refreshPending) return;
      refreshPending = true;
      setTimeout(async () => {
        refreshPending = false;
        await loadData();
        await refreshStatus();
        const tabId = $('tabPicker').value ? Number($('tabPicker').value) : state.activeTabId;
        await loadLatestFor(tabId);
        if (changes.latestScans) {
          const map = changes.latestScans.newValue || {};
          const latest = map[String(tabId)];
          if (latest) setStatus('Auto-detected: ' + latest.findings.length + ' indicators on ' + latest.url, 'ok');
        }
      }, 120);
    });
    chrome.tabs.onUpdated.addListener(() => refreshTabs().catch(() => {}));
    chrome.tabs.onActivated.addListener(() => refreshTabs().catch(() => {}));
    chrome.tabs.onRemoved.addListener(() => refreshTabs().catch(() => {}));
  }

  async function init() {
    const version = chrome.runtime.getManifest().version;
    $('sideVersion').textContent = 'v' + version;
    $('aboutVersion').textContent = version;
    $('aboutRules').textContent = Object.keys(ns.RULES || {}).length + ' rules';
    (ns.CATEGORIES || []).forEach(c => {
      const opt = el('option', '', c); opt.value = c;
      $('categoryFilter').appendChild(opt);
    });
    bind();
    await Promise.all([loadData(), refreshStatus(), refreshTabs()]);
    await loadLatestFor(state.activeTabId);
    setStatus('Live Monitor ready. Automatic detection is active for authorized websites.', 'ok');
  }

  init();
})();
