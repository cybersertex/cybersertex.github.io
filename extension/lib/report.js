/*
 * Report builders for JSON, CSV and standalone professional assessment dossier (shared with popup/monitor).
 */
(function (root) {
  'use strict';
  const ns = (root.CybersertexScan = root.CybersertexScan || {});
  const VERDICT_KEYS = ns.VERDICT_KEYS || ['true_positive', 'false_positive', 'true_negative', 'false_negative'];

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function csvCell(s) {
    const v = String(s == null ? '' : s).replace(/\r?\n/g, ' ');
    return /[",;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }

  function verdictLabel(s) {
    return ({
      true_positive: 'TRUE POSITIVE', confirmed: 'TRUE POSITIVE',
      false_positive: 'FALSE POSITIVE', true_negative: 'TRUE NEGATIVE',
      false_negative: 'FALSE NEGATIVE', review: 'NEEDS REVIEW'
    }[s]) || String(s || '');
  }

  function toCSV(scan) {
    const cols = ['Timestamp', 'URL', 'Rule ID', 'Title', 'Category', 'OWASP Code', 'Severity', 'Confidence',
      'Verdict', 'CWE', 'OWASP', 'Evidence', 'Positive Criteria', 'False Positive Criteria',
      'How To Verify', 'Remediation', 'Reviewer Note'];
    const rows = [cols.map(csvCell).join(',')];
    for (const f of scan.findings || []) {
      rows.push([
        scan.scannedAt, scan.url, f.ruleId, f.title, f.category,
        ns.owaspCodeOf ? ns.owaspCodeOf(f) : (f.owaspCode || ''),
        f.severity, f.confidence,
        verdictLabel(f.status), f.cwe, f.owasp, (f.evidence || []).join(' | '),
        (f.positive || []).join(' | '), (f.falsePositive || []).join(' | '),
        (f.howToCheck || []).join(' | '), f.fix, f.note
      ].map(csvCell).join(','));
    }
    return '\uFEFF' + rows.join('\r\n');
  }

  function toJSON(scan) {
    return JSON.stringify({
      tool: 'Cybersertex Deep Website Vulnerability Scanner',
      version: '1.5.0',
      developer: 'Sumit Ghosh',
      contact: 'cybersertex@outlook.com',
      scannedAt: scan.scannedAt,
      url: scan.url,
      score: scan.score,
      grade: scan.grade,
      counts: scan.counts,
      autoDetected: Boolean(scan.auto),
      techStack: scan.techStack || [],
      owaspSummary: buildOwaspSummary(scan.findings),
      matrix: scan.matrix || null,
      matrixTotals: scan.matrixTotals || null,
      findings: scan.findings,
      note: 'Findings are indicators with verification steps. Confirm TP/FP and record TN/FN per category before treating as an exploitable vulnerability.'
    }, null, 2);
  }

  function buildOwaspSummary(findings) {
    const groups = ns.Engine && ns.Engine.groupByOwasp ? ns.Engine.groupByOwasp(findings) : {};
    return Object.keys(groups).map(code => ({
      code, name: groups[code].name, count: groups[code].findings.length
    }));
  }

  function list(items) {
    return '<ul>' + (items || []).map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>';
  }

  function markSvg() {
    return '<svg class="mark" viewBox="0 0 40 40" aria-hidden="true">' +
      '<path d="M20 1.5 4 7.5v11.8c0 9.6 6.7 17.7 16 20.2 9.3-2.5 16-10.6 16-20.2V7.5L20 1.5z" ' +
      'fill="none" stroke="#22d3ee" stroke-width="2"/>' +
      '<path d="M13.4 20.2 18 24.8 27 15.2" fill="none" stroke="#e0f7ff" stroke-width="2.8" ' +
      'stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  function toHTML(scan) {
    const c = scan.counts || {};
    const total = (scan.findings || []).length;
    const owaspGroups = ns.Engine && ns.Engine.groupByOwasp ? ns.Engine.groupByOwasp(scan.findings) : {};
    const owaspRows = (ns.OWASP_TOP10 || []).map((o, i) => {
      const count = (owaspGroups[o.code] && owaspGroups[o.code].findings.length) || 0;
      const pct = total ? Math.round(count / total * 100) : 0;
      return `<tr><td class="mono">${esc(o.code)}</td><td>${esc(o.name)}</td>` +
        `<td class="barcell"><span class="bar"><i style="width:${pct}%;background:${esc(o.color || '#0284c7')}"></i></span></td>` +
        `<td class="num">${count}</td><td class="num muted">${pct}%</td></tr>`;
    }).join('');

    const matrix = scan.matrix || (ns.Engine && ns.Engine.buildMatrix
      ? ns.Engine.buildMatrix(scan.findings, {}, scan.url, 'owasp') : null);
    const matrixRows = matrix && matrix.rows ? matrix.rows.filter(r =>
      VERDICT_KEYS.some(k => r.counts[k] > 0)).map(r =>
      `<tr><td><span class="mcode">${esc(r.code)}</span>${esc(r.name)}</td>` +
      VERDICT_KEYS.map(k => `<td class="num m-${k}">${r.counts[k]}</td>`).join('') + '</tr>').join('') : '';
    const matrixSection = matrixRows
      ? `<section><h2><span class="sec-no">02</span>Category-wise results matrix</h2>
         <p class="sec-desc">Only verified TP, FP, TN and FN classifications appear in this matrix. Unreviewed alerts remain in the findings register.</p>
         <table class="grid"><thead><tr><th>OWASP Top 10 category</th><th class="num">TP</th><th class="num">FP</th><th class="num">TN</th><th class="num">FN</th></tr></thead>
         <tbody>${matrixRows}</tbody></table></section>` : '';

    const techRows = (scan.techStack || []).map(t =>
      `<tr><td>${esc(t.name)}</td><td class="mono">${esc(t.version || '—')}</td>` +
      `<td class="muted">${esc((t.sources || []).join(', ') || 'Detected')}</td></tr>`).join('');

    const kpis = [
      ['Critical', c.critical, 'k-crit'], ['High', c.high, 'k-high'], ['Medium', c.medium, 'k-med'],
      ['Low / Info', (c.low || 0) + (c.info || 0), 'k-low'], ['Findings', total, ''], ['Grade', esc(scan.grade), 'k-grade']
    ].map(([label, val, cls]) =>
      `<div class="kpi ${cls}"><span>${label}</span><strong>${esc(val)}</strong></div>`).join('');
    const verdicts = [
      ['True Positive', c.true_positive || c.confirmed || 0, 'v-tp'],
      ['False Positive', c.false_positive || 0, 'v-fp'],
      ['True Negative', c.true_negative || 0, 'v-tn'],
      ['False Negative', c.false_negative || 0, 'v-fn'],
      ['Needs review', c.review || 0, 'v-rev']
    ].map(([label, val, cls]) =>
      `<div class="vcell ${cls}"><strong>${val}</strong><span>${label}</span></div>`).join('');

    const cards = (scan.findings || []).map((f, i) => {
      const norm = ns.Engine && ns.Engine.normalizeVerdict ? ns.Engine.normalizeVerdict(f.status) : f.status;
      return `<article class="entry sev-${esc(String(f.severity || 'info').toLowerCase())}">
        <div class="entry-head">
          <span class="num-tag">${String(i + 1).padStart(2, '0')}</span>
          <h3>${esc(f.title)}</h3>
          <span class="tag t-${esc(String(f.severity || 'info').toLowerCase())}">${esc(f.severity)}</span>
          <span class="tag t-${esc(String(norm || 'review'))}">${esc(verdictLabel(f.status))}</span>
        </div>
        <table class="meta"><tr>
          <th>Rule</th><td class="mono">${esc(f.ruleId)}</td>
          <th>OWASP</th><td>${esc(ns.owaspCodeOf ? ns.owaspCodeOf(f) : '')}</td>
          <th>Category</th><td>${esc(f.category)}</td>
          <th>Confidence</th><td>${esc(f.confidence)}</td>
        </tr><tr>
          <th>CWE</th><td>${esc(f.cwe)}</td>
          <th>Reference</th><td colspan="5">${esc(f.owasp)}</td>
        </tr></table>
        <p class="why">${esc(f.why)}</p>
        <div class="checklist">
          <div class="col"><h4>Evidence captured</h4><div class="code-box">${(f.evidence || []).map(esc).join('<br>') || 'No evidence captured'}</div></div>
          <div class="col"><h4>Confirmed positive if</h4>${list(f.positive)}</div>
          <div class="col"><h4>Likely false positive if</h4>${list(f.falsePositive)}</div>
        </div>
        <h4>How to verify (manual steps)</h4>${list(f.howToCheck)}
        <h4>Remediation</h4><p>${esc(f.fix)}</p>
        ${f.note ? '<h4>Reviewer note</h4><p>' + esc(f.note) + '</p>' : ''}
        ${(f.refs || []).length ? '<h4>References</h4>' + list(f.refs) : ''}
      </article>`;
    }).join('');

    return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Cybersertex Assessment Dossier - ${esc(scan.url)}</title>
<style>
  :root{--graphite:#0a111c;--slate:#101b2b;--ink:#172b40;--muted:#5c7186;--line:#dae4ee;--bg:#eef2f7;--cyan:#06b6d4;--blue:#0369a1}
  *{box-sizing:border-box}
  body{font:13.5px/1.55 "Segoe UI Variable","Segoe UI",Arial,sans-serif;color:var(--ink);background:var(--bg);margin:0;padding:26px 18px}
  .sheet{max-width:1020px;margin:0 auto;background:#fff;border:1px solid #cfdbe6;border-top:4px solid var(--graphite);box-shadow:0 12px 36px rgba(10,17,28,.12)}
  .masthead{display:grid;grid-template-columns:1fr auto;gap:18px;padding:24px 30px 20px;border-bottom:1px solid var(--line)}
  .brand{display:flex;align-items:center;gap:12px}
  .mark{width:44px;height:44px;flex:none}
  .wordmark{font-size:22px;font-weight:900;letter-spacing:2px;color:var(--graphite);line-height:1}
  .wordmark span{color:var(--blue)}
  .sub{font-size:9.5px;font-weight:800;letter-spacing:1.6px;color:var(--muted);margin-top:5px}
  .doc-title{font-size:18px;font-weight:800;color:var(--graphite);margin:16px 0 3px;letter-spacing:-.3px}
  .doc-sub{font-size:12px;color:var(--muted)}
  .control{background:#f6f9fc;border:1px solid var(--line);border-radius:6px;padding:10px 14px;min-width:230px;font-size:11px}
  .control h4{margin:0 0 7px;font-size:9.5px;letter-spacing:1px;color:var(--blue);text-transform:uppercase}
  .control div{display:flex;justify-content:space-between;gap:12px;padding:3px 0;border-top:1px solid #e6edf4}
  .control span{color:var(--muted)}.control strong{color:var(--ink);text-align:right;overflow-wrap:anywhere}
  .target-band{background:var(--slate);color:#dbeafe;padding:12px 30px;display:grid;grid-template-columns:80px 1fr auto;gap:14px;align-items:center}
  .target-band small{font-size:9px;font-weight:800;letter-spacing:1.2px;color:#67e8f9}
  .target-band .url{font-family:"Cascadia Mono",Consolas,monospace;font-size:12.5px;color:#f8fdff;overflow-wrap:anywhere;word-break:break-word}
  .target-band .mode{font-size:10px;font-weight:800;border:1px solid rgba(103,232,249,.45);color:#a5f3fc;border-radius:99px;padding:3px 10px;white-space:nowrap}
  .body{padding:24px 30px 30px}
  section{margin:0 0 28px}
  h2{font-size:15px;font-weight:800;color:var(--graphite);margin:0 0 4px;padding-bottom:7px;border-bottom:2px solid var(--slate);display:flex;align-items:center;gap:10px}
  .sec-no{font-size:10px;font-weight:900;color:#fff;background:var(--slate);padding:2px 7px;border-radius:4px;letter-spacing:.5px}
  .sec-desc{font-size:11.5px;color:var(--muted);margin:7px 0 12px}
  .meter{display:flex;align-items:center;gap:16px;background:#f6f9fc;border:1px solid var(--line);border-radius:7px;padding:14px 16px;margin:12px 0}
  .meter-score{font-size:40px;font-weight:900;line-height:1;color:var(--slate);min-width:110px}
  .meter-score small{display:block;font-size:9px;font-weight:800;letter-spacing:1.2px;color:var(--muted);margin-top:4px}
  .meter-right{flex:1}
  .meter-track{height:10px;border-radius:99px;background:#dbe6f0;overflow:hidden;margin-bottom:7px}
  .meter-track i{display:block;height:100%;background:linear-gradient(90deg,#15803d,#ca8a04 55%,#c21f30)}
  .meter-labels{display:flex;justify-content:space-between;font-size:10px;font-weight:700;color:var(--muted)}
  .grade-box{text-align:center;border-left:1px solid var(--line);padding-left:16px}
  .grade-box strong{display:block;font-size:26px;color:var(--blue)}.grade-box span{font-size:9px;font-weight:800;letter-spacing:1px;color:var(--muted)}
  .kpis{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin-bottom:10px}
  .kpi{background:#fff;border:1px solid var(--line);border-top:3px solid var(--blue);padding:9px 11px;border-radius:5px}
  .kpi span{display:block;font-size:9.5px;font-weight:800;letter-spacing:.6px;text-transform:uppercase;color:var(--muted)}
  .kpi strong{display:block;font-size:21px;line-height:1.2;color:var(--graphite)}
  .k-crit{border-top-color:#c21f30}.k-high{border-top-color:#d25a0c}.k-med{border-top-color:#a66a07}.k-low{border-top-color:#0369a1}.k-grade{border-top-color:#0a111c}
  .verdicts{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}
  .vcell{border:1px solid var(--line);border-bottom:3px solid var(--line);border-radius:5px;padding:8px 10px;background:#f8fafc}
  .vcell strong{display:block;font-size:20px;line-height:1.15;color:var(--graphite)}
  .vcell span{font-size:9.5px;font-weight:800;letter-spacing:.4px;text-transform:uppercase;color:var(--muted)}
  .v-tp{border-bottom-color:#15803d}.v-fp{border-bottom-color:#64748b}.v-tn{border-bottom-color:#0284c7}.v-fn{border-bottom-color:#c21f30}.v-rev{border-bottom-color:#a66a07}
  .note{background:#f6f9fc;border-left:3px solid var(--blue);padding:10px 14px;font-size:11.5px;color:#435b70;margin-top:12px}
  table.grid{width:100%;border-collapse:collapse;font-size:12px}
  table.grid th,table.grid td{padding:8px 10px;border-bottom:1px solid var(--line);text-align:left}
  table.grid thead th{background:var(--slate);color:#e0f2fe;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.5px;border-bottom:0}
  table.grid tbody tr:nth-child(even){background:#f8fafc}
  .num{text-align:right!important;font-weight:800}
  .mono{font-family:"Cascadia Mono",Consolas,monospace;font-size:11.5px}
  .muted{color:var(--muted)}
  .mcode{display:inline-block;background:var(--slate);color:#a5f3fc;font-size:10px;font-weight:800;padding:1px 6px;border-radius:3px;margin-right:6px}
  .m-true_positive{color:#15803d}.m-false_positive{color:#64748b}.m-true_negative{color:#0369a1}.m-false_negative{color:#c21f30}
  .bar{display:block;height:6px;background:#e2ecf5;border-radius:99px;overflow:hidden}
  .bar i{display:block;height:100%;border-radius:99px}
  .barcell{width:34%}
  .entry{border:1px solid var(--line);border-left:4px solid #7dd3fc;border-radius:6px;padding:15px 17px;margin:12px 0;break-inside:avoid}
  .entry.sev-critical,.entry.sev-high{border-left-color:#c21f30}.entry.sev-medium{border-left-color:#d25a0c}
  .entry-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  .entry-head h3{font-size:14.5px;margin:0;flex:1;min-width:220px;color:var(--graphite)}
  .num-tag{font-family:Consolas,monospace;font-size:11px;font-weight:800;color:#fff;background:var(--slate);padding:2px 7px;border-radius:4px}
  .tag{font-size:9.5px;font-weight:800;text-transform:uppercase;letter-spacing:.4px;padding:2px 8px;border-radius:99px;background:#e7f2fb;color:#075985}
  .t-critical,.t-high{background:#fee2e2;color:#991b1b}.t-medium{background:#fef3c7;color:#92400e}
  .t-true_positive,.t-confirmed{background:#dcfce7;color:#166534}.t-false_positive{background:#f1f5f9;color:#475569}
  .t-true_negative{background:#e0f2fe;color:#0369a1}.t-false_negative{background:#fee2e2;color:#991b1b}.t-review{background:#fef3c7;color:#92400e}
  table.meta{width:100%;border-collapse:collapse;margin:10px 0;font-size:11.5px;background:#f8fafc}
  table.meta th,table.meta td{border:1px solid var(--line);padding:5px 8px;text-align:left}
  table.meta th{width:85px;background:#eef4f9;color:var(--muted);font-size:10px;text-transform:uppercase;letter-spacing:.4px}
  .why{margin:10px 0}
  .checklist{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
  .checklist .col{background:#f8fafc;border:1px solid var(--line);border-radius:5px;padding:9px 11px}
  .code-box{font-family:"Cascadia Mono",Consolas,monospace;font-size:10.5px;background:#fff;border:1px solid #e3ecf4;border-radius:4px;padding:7px 9px;overflow-wrap:anywhere;word-break:break-word}
  h4{margin:12px 0 4px;font-size:10.5px;text-transform:uppercase;letter-spacing:.6px;color:var(--blue)}
  ul{margin:4px 0;padding-left:18px}li{margin:3px 0}
  footer{border-top:1px solid var(--line);padding:14px 30px;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;font-size:11px;color:var(--muted)}
  footer a{color:var(--blue)}
  @media(max-width:760px){.masthead{grid-template-columns:1fr}.kpis{grid-template-columns:repeat(3,1fr)}.verdicts{grid-template-columns:repeat(3,1fr)}.checklist{grid-template-columns:1fr}.target-band{grid-template-columns:1fr}}
  @media print{body{background:#fff;padding:0}.sheet{border:0;box-shadow:none;max-width:none}section{page-break-inside:auto}.entry{page-break-inside:avoid}header,.target-band,.masthead{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body>
<div class="sheet">
  <header class="masthead">
    <div>
      <div class="brand">${markSvg()}<div><div class="wordmark">CYBER<span>SERTEX</span></div><div class="sub">DEEP WEBSITE VULNERABILITY SCANNER</div></div></div>
      <div class="doc-title">Website Security Assessment Dossier</div>
      <div class="doc-sub">OWASP Top 10:2021 · Passive client-side assessment · Authorized testing only</div>
    </div>
    <div class="control">
      <h4>Document control</h4>
      <div><span>Generated</span><strong>${esc(scan.scannedAt)}</strong></div>
      <div><span>Detection</span><strong>${scan.auto ? 'Automatic (page load)' : 'Manual deep scan'}</strong></div>
      <div><span>Framework</span><strong>OWASP Top 10:2021</strong></div>
      <div><span>Version</span><strong>1.5.0</strong></div>
      <div><span>Developer</span><strong>Sumit Ghosh</strong></div>
      <div><span>Contact</span><strong><a href="mailto:cybersertex@outlook.com">cybersertex@outlook.com</a></strong></div>
    </div>
  </header>
  <div class="target-band"><small>TARGET</small><div class="url">${esc(scan.url)}</div><span class="mode">${scan.auto ? 'AUTO-DETECTED' : 'MANUAL SCAN'}</span></div>
  <div class="body">
    <section>
      <h2><span class="sec-no">01</span>Executive summary</h2>
      <div class="meter">
        <div class="meter-score">${esc(scan.score)}<small>RISK / 100</small></div>
        <div class="meter-right">
          <div class="meter-track"><i style="width:${Math.max(0, Math.min(100, Number(scan.score) || 0))}%"></i></div>
          <div class="meter-labels"><span>0 · Strong</span><span>50 · Moderate</span><span>100 · Critical</span></div>
        </div>
        <div class="grade-box"><strong>${esc(scan.grade)}</strong><span>GRADE</span></div>
      </div>
      <div class="kpis">${kpis}</div>
      <div class="verdicts">${verdicts}</div>
      <p class="note"><b>Interpretation:</b> each entry is an indicator requiring manual verification, not proof of exploitability.
      Use the evidence, positive criteria, false-positive criteria and numbered verification steps on a site you own or are
      authorized to assess. TP/FP classify emitted alerts; TN/FN are recorded per category after manual checks. No exploitation,
      payload delivery, brute-force or uploads were performed.</p>
    </section>
    ${matrixSection}
    <section>
      <h2><span class="sec-no">${matrixRows ? '03' : '02'}</span>OWASP Top 10:2021 coverage</h2>
      <table class="grid"><thead><tr><th>Code</th><th>Category</th><th>Distribution</th><th class="num">Findings</th><th class="num">Share</th></tr></thead><tbody>${owaspRows}</tbody></table>
    </section>
    ${techRows ? `<section><h2><span class="sec-no">${matrixRows ? '04' : '03'}</span>Detected elements &amp; version inventory</h2>
      <table class="grid"><thead><tr><th>Technology / element</th><th>Version</th><th>Detection source</th></tr></thead><tbody>${techRows}</tbody></table></section>` : ''}
    <section>
      <h2><span class="sec-no">${matrixRows ? '05' : '04'}</span>Findings register (${total})</h2>
      ${cards || '<p class="muted">No findings recorded for this assessment.</p>'}
    </section>
  </div>
  <footer>
    <span>Generated locally by Cybersertex Deep Website Vulnerability Scanner v1.5.0 · Developer: Sumit Ghosh · <a href="mailto:cybersertex@outlook.com">cybersertex@outlook.com</a></span>
    <span>Authorized use only · 100% local · No data uploaded</span>
  </footer>
</div>
</body></html>`;
  }

  ns.Report = { toCSV, toJSON, toHTML };
})(typeof self !== 'undefined' ? self : this);
