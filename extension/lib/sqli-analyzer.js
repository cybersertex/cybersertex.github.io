/*
 * Cybersertex Deep Website Vulnerability Scanner - SQL injection indicators.
 * Passive analysis of exposed error messages, query/parameter shapes and
 * client-side query construction. No SQL payloads, UNION clauses, stacked
 * queries or data extraction are ever sent.
 */
(function (root) {
  'use strict';
  const ns = (root.CybersertexScan = root.CybersertexScan || {});

  const SQL_ERRORS = [
    { engine: 'MySQL', re: /you have an error in your sql syntax|mysql_fetch_(?:array|assoc|object|row)|mysql_query\s*\(|supplied argument is not a valid mysql|warning:\s*mysql_/i },
    { engine: 'PostgreSQL', re: /PG::[A-Za-z]+Error|ERROR:\s+syntax error at or near|unterminated quoted string|invalid input syntax for (?:type|integer)|pq:\s+/i },
    { engine: 'Microsoft SQL Server', re: /Microsoft OLE DB Provider for (?:ODBC|SQL Server)|Unclosed quotation mark after the character string|Incorrect syntax near|System\.Data\.SqlClient\.SqlException/i },
    { engine: 'Oracle', re: /\bORA-\d{5}\b|oracle\.jdbc\.driver|ORA-00933|ORA-01756/i },
    { engine: 'SQLite', re: /SQLite3?::?\s*(?:Error|Exception)|near\s+["'][^"']+["']:\s*syntax error|no such column|no such table/i },
    { engine: 'Generic SQL / PDO', re: /SQLSTATE\[\d{5}\]|PDOException|SQL syntax error|unknown column\s+["'`]|column\s+["'`][^"'`]+["']\s+does not exist|table\s+["'`][^"'`]+["']\s+(?:doesn't|does not) exist/i }
  ];

  const SQL_PARAM = /^(?:id|cat(?:egory|id)?|product(?:id)?|item|user(?:id|name)?|order|sort(?:by)?|by|where|filter|query|sql|q|s|search|page|limit|offset|table|col(?:umn)?|field|lang|file|path|report|view)$/i;
  const SQL_TOKEN = /\b(?:SELECT|UNION|INSERT|UPDATE|DELETE|DROP|ALTER|OR\s+1\s*=\s*1|SLEEP\s*\(|WAITFOR\s+DELAY|BENCHMARK\s*\(|information_schema)\b|(?:'\s*--|\/\*|\*\/|;\s*--)/i;

  const QUERY_BUILD_PATTERNS = [
    { name: 'concatenated SQL identifier', re: /\b(?:SELECT|INSERT|UPDATE|DELETE|ORDER\s+BY|GROUP\s+BY|WHERE)\b[^;\n]{0,120}(?:\+|`|\$\{|concat\()/i },
    { name: 'SQL clause built from request parameter', re: /\b(?:sql|query|where|orderBy|sortBy|filter)\s*(?:\+=|=)[^;\n]{0,120}(?:req\.|params\.|input\.|userInput|formData|location\.search|URLSearchParams)/i },
    { name: 'SQL string sent to API', re: /(?:fetch|XMLHttpRequest|\$\.ajax|\$\.get|\$\.post)\s*\([^)]{0,200}\b(?:query|sql|where|filter|sort)\s*[:=]/i }
  ];

  function clip(s, n) {
    return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
  }

  function scanTextForSqlErrors(text, source) {
    const out = [];
    const body = String(text || '').slice(0, 120000);
    if (!body) return out;
    for (const sig of SQL_ERRORS) {
      sig.re.lastIndex = 0;
      const m = body.match(sig.re);
      if (!m) continue;
      const start = Math.max(0, (m.index || 0) - 70);
      const snippet = clip(body.slice(start, start + 220), 220);
      out.push({ engine: sig.engine, signature: clip(m[0], 120), source, snippet });
      if (out.length >= 6) break;
    }
    return out;
  }

  function paramInventory(url) {
    const params = [];
    try {
      const u = new URL(url);
      u.searchParams.forEach((value, name) => {
        params.push({
          name,
          valueShape: /^\d+$/.test(value) ? 'numeric' : (SQL_TOKEN.test(value) ? 'sql-like' : 'text'),
          sqlNamed: SQL_PARAM.test(name),
          sqlToken: SQL_TOKEN.test(value)
        });
      });
    } catch (_) {}
    return params;
  }

  function analyzeQueryConstruction(scripts) {
    const hits = [];
    const seen = new Set();
    for (const entry of (scripts || [])) {
      const text = String(entry.text || '');
      if (!text) continue;
      for (const p of QUERY_BUILD_PATTERNS) {
        p.re.lastIndex = 0;
        const m = text.match(p.re);
        if (!m) continue;
        const key = entry.source + '|' + p.name;
        if (seen.has(key)) continue;
        seen.add(key);
        hits.push({ pattern: p.name, file: entry.source, snippet: clip(m[0], 220) });
      }
    }
    return hits.slice(0, 10);
  }

  function analyzeRequests(capture) {
    const requests = (capture && capture.requests) || [];
    const riskyParams = new Set();
    const sqlLikeValues = [];
    const graphql = [];
    for (const r of requests) {
      if (/\/(?:graphql|gql)(?:\?|$)/i.test(r.url || '') || /application\/graphql/i.test(r.contentType || '')) {
        if (graphql.length < 5) graphql.push(r.url);
      }
      for (const p of paramInventory(r.url || '')) {
        if (p.sqlNamed) riskyParams.add(p.name);
        if (p.sqlToken && sqlLikeValues.length < 5) sqlLikeValues.push(p.name + ' in ' + r.url.split('?')[0]);
      }
    }
    const bodyKeys = (capture && capture.bodyKeys) || [];
    for (const k of bodyKeys) if (SQL_PARAM.test(k)) riskyParams.add(k);
    return {
      riskyParams: Array.from(riskyParams).slice(0, 15),
      sqlLikeValues,
      graphql: Array.from(new Set(graphql)),
      bodyKeys: bodyKeys.slice(0, 20)
    };
  }

  ns.SqliAnalyzer = {
    SQL_ERRORS,
    scanTextForSqlErrors,
    paramInventory,
    analyzeQueryConstruction,
    analyzeRequests
  };
})(typeof self !== 'undefined' ? self : this);
