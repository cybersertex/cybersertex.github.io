/*
 * Cybersertex Deep Website Vulnerability Scanner - version & technology disclosure.
 * Builds a local inventory of software/components and versions leaked by headers,
 * meta tags, script URLs/banners, HTML fingerprints and page globals, with an
 * icon code per element for the popup UI. No network probing, no exploitation.
 */
(function (root) {
  'use strict';
  const ns = (root.CybersertexScan = root.CybersertexScan || {});

  // Icon codes consumed by the popup's inline SVG element icon set.
  const ICONS = {
    server: 'server', php: 'code', nginx: 'server', apache: 'server', iis: 'server',
    wordpress: 'cms', drupal: 'cms', joomla: 'cms', magento: 'shop', shopify: 'shop',
    jquery: 'js', bootstrap: 'ui', react: 'atom', vue: 'atom', angular: 'atom',
    lodash: 'js', moment: 'clock', handlebars: 'template', tinymce: 'editor', ckeditor: 'editor',
    graphql: 'graph', api: 'api', database: 'db', framework: 'layers', js: 'js', tls: 'shield'
  };

  // Map component-specific icon codes to the 27 inline SVG symbols in popup.html.
  const SYMBOL = {
    server: 'server', php: 'code', nginx: 'server', apache: 'server', iis: 'server',
    wordpress: 'cms', drupal: 'cms', joomla: 'cms', magento: 'shop', shopify: 'shop',
    jquery: 'js', bootstrap: 'ui', react: 'atom', vue: 'atom', angular: 'atom',
    lodash: 'js', moment: 'clock', handlebars: 'template', tinymce: 'editor', ckeditor: 'editor',
    graphql: 'graph', api: 'api', database: 'db', framework: 'layers', js: 'js', tls: 'shield',
    cms: 'cms', code: 'code', ui: 'ui', editor: 'editor', clock: 'clock', template: 'template',
    graph: 'graph', layers: 'layers', lock: 'lock'
  };

  const HEADER_RULES = [
    { header: 'server', name: 'Web server', icon: 'server' },
    { header: 'x-powered-by', name: 'Runtime / framework', icon: 'framework' },
    { header: 'x-aspnet-version', name: 'ASP.NET', icon: 'framework' },
    { header: 'x-aspnetmvc-version', name: 'ASP.NET MVC', icon: 'framework' },
    { header: 'x-runtime', name: 'Ruby on Rails / Rack', icon: 'framework' },
    { header: 'x-generator', name: 'Generator', icon: 'cms' },
    { header: 'x-drupal-cache', name: 'Drupal', icon: 'cms' },
    { header: 'x-shopify-stage', name: 'Shopify', icon: 'shop' }
  ];

  const URL_LIBS = [
    { name: 'jQuery', icon: 'jquery', re: /(?:^|[\/_-])jquery(?:[.-](\d+\.\d+(?:\.\d+)?))?/i },
    { name: 'Bootstrap', icon: 'bootstrap', re: /bootstrap(?:[.-](\d+\.\d+(?:\.\d+)?))?/i },
    { name: 'React', icon: 'react', re: /(?:^|[\/_-])react(?:[.-](\d+\.\d+(?:\.\d+)?))?/i },
    { name: 'Vue.js', icon: 'vue', re: /(?:^|[\/_-])(?:vue|vue\.min)(?:[.-](\d+\.\d+(?:\.\d+)?))?/i },
    { name: 'AngularJS', icon: 'angular', re: /(?:^|[\/_-])angular(?:[.-](\d+\.\d+(?:\.\d+)?))?/i },
    { name: 'lodash', icon: 'lodash', re: /(?:^|[\/_-])lodash(?:[.-](\d+\.\d+(?:\.\d+)?))?/i },
    { name: 'Moment.js', icon: 'moment', re: /(?:^|[\/_-])moment(?:[.-](\d+\.\d+(?:\.\d+)?))?/i },
    { name: 'Handlebars', icon: 'handlebars', re: /handlebars(?:[.-](\d+\.\d+(?:\.\d+)?))?/i },
    { name: 'TinyMCE', icon: 'tinymce', re: /tinymce(?:[.-](\d+\.\d+(?:\.\d+)?))?/i },
    { name: 'CKEditor', icon: 'ckeditor', re: /(?:ckeditor|ckfinder)(?:[.-](\d+\.\d+(?:\.\d+)?))?/i },
    { name: 'Chart.js', icon: 'js', re: /chart(?:\.js)?(?:[.-](\d+\.\d+(?:\.\d+)?))?/i },
    { name: 'Swiper', icon: 'ui', re: /swiper(?:[.-](\d+\.\d+(?:\.\d+)?))?/i },
    { name: 'WordPress', icon: 'wordpress', re: /\/wp-(?:includes|content|admin)\/|wordpress(?:[.-](\d+\.\d+(?:\.\d+)?))?/i },
    { name: 'Drupal', icon: 'drupal', re: /\/sites\/(?:default|all)\/|drupal(?:[.-](\d+\.\d+(?:\.\d+)?))?/i },
    { name: 'Joomla', icon: 'joomla', re: /\/media\/joomla\/|joomla(?:[.-](\d+\.\d+(?:\.\d+)?))?/i },
    { name: 'Magento', icon: 'magento', re: /mage\.(?:cookies|storage)|magento(?:[.-](\d+\.\d+(?:\.\d+)?))?/i }
  ];

  const BANNER_LIBS = [
    { name: 'jQuery', icon: 'jquery', re: /jQuery\s+(?:JavaScript\s+Library\s+)?v?(\d+\.\d+(?:\.\d+)?)/i },
    { name: 'Bootstrap', icon: 'bootstrap', re: /Bootstrap\s+v?(\d+\.\d+(?:\.\d+)?)/i },
    { name: 'React', icon: 'react', re: /React\s+v?(\d+\.\d+(?:\.\d+)?)/i },
    { name: 'Vue.js', icon: 'vue', re: /Vue\.js\s+v?(\d+\.\d+(?:\.\d+)?)/i },
    { name: 'AngularJS', icon: 'angular', re: /AngularJS\s+v?(\d+\.\d+(?:\.\d+)?)/i },
    { name: 'lodash', icon: 'lodash', re: /lodash\s+(?:v)?(\d+\.\d+(?:\.\d+)?)/i },
    { name: 'Moment.js', icon: 'moment', re: /Moment\.js\s+(\d+\.\d+(?:\.\d+)?)/i },
    { name: 'Handlebars', icon: 'handlebars', re: /Handlebars\.VERSION\s*=\s*["'](\d+\.\d+(?:\.\d+)?)/i },
    { name: 'TinyMCE', icon: 'tinymce', re: /TinyMCE\s+v?(\d+\.\d+(?:\.\d+)?)/i },
    { name: 'CKEditor', icon: 'ckeditor', re: /CKEditor\s+(\d+\.\d+(?:\.\d+)?)/i }
  ];

  const HTML_FINGERPRINTS = [
    { name: 'WordPress', icon: 'wordpress', re: /wp-content|wp-includes|wp-json/i },
    { name: 'Drupal', icon: 'drupal', re: /drupalSettings|sites\/default\/files/i },
    { name: 'Joomla', icon: 'joomla', re: /Joomla!|com_content|media\/joomla/i },
    { name: 'Magento', icon: 'magento', re: /mage\/cookies|Mage\.Cookies|var\/mage\/cache/i },
    { name: 'Shopify', icon: 'shopify', re: /cdn\.shopify\.com|Shopify\.theme/i },
    { name: 'Laravel', icon: 'framework', re: /laravel\.csrf|XSRF-TOKEN|laravel_session/i },
    { name: 'ASP.NET', icon: 'framework', re: /__VIEWSTATE|__EVENTVALIDATION|ASP\.NET/i },
    { name: 'PHP', icon: 'php', re: /<\?php|\.php(?:\?|"|')|PHPSESSID/i },
    { name: 'GraphQL', icon: 'graphql', re: /\/graphql|graphiql/i }
  ];

  function symbolOf(name) {
    return SYMBOL[String(name || '').toLowerCase()] || 'code';
  }

  function add(items, seen, item) {
    if (!item || !item.name) return;
    const key = item.name.toLowerCase() + '|' + (item.version || '') + '|' + (item.source || '');
    if (seen.has(key)) return;
    seen.add(key);
    item.icon = symbolOf(item.icon || ICONS[String(item.name).toLowerCase()]);
    items.push(item);
  }

  function analyze(input) {
    const items = [];
    const seen = new Set();
    const capture = input.capture || {};
    const dom = input.dom || {};
    const responses = capture.responses || [];
    const main = input.main || responses.filter(r => r.type === 'main_frame').pop() || {};
    const E = ns.Engine;
    const h = name => E ? E.header(main.headers, name) : '';

    // 1. Response headers
    for (const rule of HEADER_RULES) {
      const val = h(rule.header);
      if (!val) continue;
      const version = (val.match(/\d+\.\d+(?:\.\d+)?/) || [])[0] || '';
      let name = rule.name;
      if (/nginx/i.test(val)) name = 'nginx';
      else if (/apache/i.test(val)) name = 'Apache HTTP Server';
      else if (/IIS|Microsoft-IIS/i.test(val)) name = 'Microsoft IIS';
      else if (/PHP\/(\d+\.\d+)/i.test(val)) { name = 'PHP'; }
      else if (/Express/i.test(val)) name = 'Express';
      add(items, seen, {
        name, version, icon: ICONS[name.toLowerCase()] || rule.icon,
        source: 'HTTP header ' + rule.header, type: 'header',
        evidence: rule.header + ': ' + val
      });
    }

    // 2. Meta generator / framework tags
    for (const m of (dom.meta || [])) {
      if (!/^(?:generator|framework|application-name)$/i.test(m.name || '')) continue;
      const version = (String(m.content || '').match(/\d+\.\d+(?:\.\d+)?/) || [])[0] || '';
      add(items, seen, {
        name: String(m.content || '').split(/\s|\//)[0] || 'Meta generator',
        version, icon: 'cms', source: '<meta name="' + m.name + '">', type: 'meta',
        evidence: '<meta name="' + m.name + '" content="' + m.content + '">'
      });
    }

    // 3. Script/style URLs and ?ver= / ?v= query versions
    for (const u of (dom.scriptUrls || []).concat(dom.styleUrls || [])) {
      for (const lib of URL_LIBS) {
        const m = u.match(lib.re);
        if (!m) continue;
        const qv = u.match(/[?&](?:ver|v|version)=(\d+\.\d+(?:\.\d+)?)/i);
        add(items, seen, {
          name: lib.name, version: m[1] || (qv ? qv[1] : ''),
          icon: lib.icon, source: 'asset URL', type: 'library',
          evidence: u.slice(0, 180)
        });
      }
    }

    // 4. Library banners in first-party script text
    for (const s of (dom.sameOriginScripts || [])) {
      const text = String(s.text || '').slice(0, 12000);
      for (const lib of BANNER_LIBS) {
        const m = text.match(lib.re);
        if (m) {
          add(items, seen, {
            name: lib.name, version: m[1] || '', icon: lib.icon,
            source: 'script banner', type: 'library',
            evidence: (m[0] || '').slice(0, 140) + ' (' + s.url + ')'
          });
        }
      }
    }

    // 5. HTML / DOM technology fingerprints
    const htmlSample = (dom.htmlSample || '') + ' ' + (dom.pageText || '').slice(0, 4000);
    for (const fp of HTML_FINGERPRINTS) {
      const m = htmlSample.match(fp.re);
      if (m) {
        add(items, seen, {
          name: fp.name, version: '', icon: fp.icon,
          source: 'HTML fingerprint', type: 'fingerprint',
          evidence: 'Matched "' + m[0].slice(0, 80) + '" in DOM/HTML'
        });
      }
    }

    // 6. Runtime globals (read from MAIN world)
    const g = input.globals || {};
    const globalsList = [
      ['jQuery', g.jQuery, 'jquery'], ['AngularJS', g.AngularJS, 'angular'],
      ['Moment.js', g.moment, 'moment'], ['lodash', g.lodash, 'lodash'],
      ['Handlebars', g.Handlebars, 'handlebars'], ['Bootstrap', g.Bootstrap, 'bootstrap'],
      ['React', g.React, 'react'], ['Vue.js', g.Vue, 'vue']
    ];
    for (const [name, version, icon] of globalsList) {
      if (version) {
        add(items, seen, {
          name, version: String(version), icon, source: 'window global',
          type: 'library', evidence: name + ' version global = ' + version
        });
      }
    }

    // Deduplicate by component+version for the summary inventory; keep distinct sources.
    const inventory = [];
    const invSeen = new Set();
    for (const it of items) {
      const k = it.name.toLowerCase() + '|' + (it.version || '');
      if (invSeen.has(k)) continue;
      invSeen.add(k);
      inventory.push({
        name: it.name, version: it.version, icon: it.icon || 'code',
        sources: items.filter(x => x.name.toLowerCase() === it.name.toLowerCase() && (x.version || '') === (it.version || ''))
          .map(x => x.source)
      });
    }

    return {
      items: items.slice(0, 40),
      inventory: inventory.slice(0, 24),
      versioned: inventory.filter(x => x.version),
      hasVersionDisclosure: items.some(x => x.version)
    };
  }

  ns.VersionCheck = { analyze, ICONS, SYMBOL, HEADER_RULES, URL_LIBS, BANNER_LIBS, HTML_FINGERPRINTS };
})(typeof self !== 'undefined' ? self : this);
