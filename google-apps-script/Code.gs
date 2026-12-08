/**
 * Cybersertex — service request intake
 * ====================================
 *
 * Receives service requests from the website, appends them to a Google Sheet
 * and regenerates a CSV copy in Google Drive on every submission.
 *
 * Setup
 * -----
 * 1. Open https://script.google.com and create a new project.
 * 2. Replace the contents of Code.gs with this file.
 * 3. (Optional) Fill in CONFIG below. Leave the IDs blank to let the script
 *    create the spreadsheet / CSV in your Drive automatically.
 * 4. Run the `setup` function once and approve the permissions.
 * 5. Deploy > New deployment > Web app.
 *      - Execute as: Me
 *      - Who has access: Anyone
 * 6. Copy the Web app URL and paste it into FORM_ENDPOINT in script.js.
 *
 * The same Web app also handles the website chat's WhatsApp handoff events and
 * stores their auto-selected topics in the Chat Handoffs tab. It also receives
 * the visitor connection card's snapshots and appends them to the Visitors tab.
 * Redeploy after replacing this file so those routes are live.
 *
 * The website sends a JSON body as `text/plain` so browsers skip the CORS
 * preflight that Apps Script cannot answer. doPost handles both JSON and
 * form-encoded bodies.
 */

var CONFIG = {
  // Leave blank to use / create a spreadsheet named SPREADSHEET_NAME.
  SPREADSHEET_ID: '',
  SPREADSHEET_NAME: 'Cybersertex Service Requests',

  // Tab that stores the requests.
  SHEET_NAME: 'Requests',

  // Optional: stores the auto-selected topic each time a visitor opens WhatsApp
  // from the website chat. The topic is logged before WhatsApp opens, so it is
  // still recorded even if the sender edits or clears the message text.
  CHAT_SHEET_NAME: 'Chat Handoffs',

  // Stores the visitor connection card snapshots (IP, approximate location,
  // provider, VPN status, device and page) that the website forwards.
  VISITOR_SHEET_NAME: 'Visitors',

  // Leave blank to use / create the CSV in your Drive root.
  CSV_FOLDER_ID: '',
  CSV_FILE_NAME: 'cybersertex-service-requests.csv',

  // Optional: receive an email for every new request. Leave blank to disable.
  NOTIFY_EMAIL: '',

  // Optional: receive a WhatsApp alert for every new request.
  // CallMeBot is the simplest free option. Message the bot once to get an API
  // key, then paste it below: https://www.callmebot.com/blog/free-api-whatsapp-messages/
  WHATSAPP_PHONE: '+917076501101',
  WHATSAPP_CALLMEBOT_API_KEY: '',

  // Used for timestamps in the sheet and notification emails.
  TIMEZONE: 'Asia/Kolkata',

  // Safety cap for the free-text message field.
  MAX_MESSAGE_LENGTH: 5000,
};

var HEADERS = [
  'Request ID',
  'Submitted At',
  'Name',
  'Email',
  'Phone',
  'Service',
  'Device / Platform',
  'Urgency',
  'Message',
  'Consent',
  'Status',
  'Owner Notes',
  'Source',
  'User Agent',
];

var STATUS_CHOICES = ['New', 'Contacted', 'Quoted', 'In progress', 'Completed', 'Closed'];

var CHAT_HEADERS = ['Reference', 'Logged At', 'Topic', 'Page', 'User Agent'];

var VISITOR_HEADERS = [
  'Snapshot ID',
  'Visited At',
  'IPv4',
  'IPv6',
  'Location',
  'Region',
  'Provider',
  'Organization',
  'VPN',
  'VPN Detail',
  'VPN Score',
  'Platform',
  'Browser',
  'Language',
  'Timezone',
  'Screen',
  'Viewport',
  'Page',
  'Referrer',
  'User Agent',
];


/* ------------------------------------------------------------------
   Web app entry points
   ------------------------------------------------------------------ */

function doGet() {
  return json_({
    ok: true,
    service: 'Cybersertex service request, chat handoff and visitor snapshot intake',
    time: new Date().toISOString(),
  });
}

function doPost(e) {
  try {
    var payload = parsePayload_(e);

    // Honeypot: quietly accept and discard obvious bot submissions.
    if (clean_(payload.website, 200)) {
      return json_({ ok: true, ignored: true });
    }

    // Website-chat WhatsApp handoff: log the auto-selected topic before the
    // visitor's WhatsApp composer opens. The message text there stays editable,
    // but the topic is already stored and can be alerted separately.
    if (clean_(payload.type, 40).toLowerCase() === 'chat-handoff') {
      return handleChatHandoff_(payload);
    }

    // Visitor connection card: append a compact snapshot to the Visitors tab.
    if (clean_(payload.type, 40).toLowerCase() === 'visitor') {
      return handleVisitor_(payload);
    }

    var request = validateRequest_(payload);

    var spreadsheet = getSpreadsheet_();
    var sheet = getSheet_(spreadsheet);

    // Idempotency: a retried submission returns the existing reference.
    var existingRow = findRequestRow_(sheet, request.requestId);
    if (existingRow) {
      return json_({
        ok: true,
        duplicate: true,
        requestId: request.requestId,
        submittedAt: sheet.getRange(existingRow, 2).getDisplayValue(),
      });
    }

    var row = [
      request.requestId,
      request.submittedAt,
      request.name,
      request.email,
      request.phone,
      request.service,
      request.device,
      request.urgency,
      request.message,
      request.consent,
      'New',
      '',
      request.source,
      request.userAgent,
    ];

    sheet.appendRow(row);
    var rowNumber = sheet.getLastRow();
    styleDataRow_(sheet, rowNumber);

    // The row is the source of truth. A failed CSV refresh or notification
    // should not lose an otherwise valid request.
    var csvUpdated = true;
    try {
      updateCsv_(spreadsheet);
    } catch (csvError) {
      csvUpdated = false;
      Logger.log('CSV refresh failed for ' + request.requestId + ': ' + csvError);
    }

    if (CONFIG.NOTIFY_EMAIL) {
      try {
        notifyOwner_(request);
      } catch (mailError) {
        Logger.log('Notification failed for ' + request.requestId + ': ' + mailError);
      }
    }

    var whatsappSent = false;
    if (CONFIG.WHATSAPP_CALLMEBOT_API_KEY) {
      try {
        notifyWhatsApp_(request);
        whatsappSent = true;
      } catch (whatsappError) {
        Logger.log('WhatsApp notification failed for ' + request.requestId + ': ' + whatsappError);
      }
    }

    return json_({
      ok: true,
      requestId: request.requestId,
      submittedAt: request.submittedAt,
      row: rowNumber,
      csvUpdated: csvUpdated,
      whatsappSent: whatsappSent,
    });
  } catch (error) {
    return json_({
      ok: false,
      error: error && error.message ? error.message : 'Unable to save the request.',
    });
  }
}

/* ------------------------------------------------------------------
   Website-chat WhatsApp handoff
   ------------------------------------------------------------------ */

function handleChatHandoff_(payload) {
  var ref = clean_(payload.ref, 60);
  if (!/^CH-[A-Z0-9-]{4,50}$/i.test(ref)) {
    ref = makeChatRef_();
  }

  var topic = clean_(payload.topic, 160);
  if (!topic) throw new Error('A chat topic is required.');

  var spreadsheet = getSpreadsheet_();
  var sheet = getChatSheet_(spreadsheet);

  var existingRow = findRequestRow_(sheet, ref);
  if (existingRow) {
    return json_({ ok: true, duplicate: true, ref: ref, topic: topic });
  }

  sheet.appendRow([
    ref,
    Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss'),
    topic,
    clean_(payload.source, 500),
    clean_(payload.userAgent, 400),
  ]);
  sheet.getRange(sheet.getLastRow(), 1, 1, CHAT_HEADERS.length)
    .setVerticalAlignment('top')
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);

  var whatsappSent = false;
  if (CONFIG.WHATSAPP_CALLMEBOT_API_KEY) {
    try {
      notifyChatWhatsApp_(ref, topic);
      whatsappSent = true;
    } catch (whatsappError) {
      Logger.log('Chat handoff WhatsApp notification failed for ' + ref + ': ' + whatsappError);
    }
  }

  return json_({ ok: true, ref: ref, topic: topic, whatsappSent: whatsappSent });
}

function getChatSheet_(spreadsheet) {
  var sheet = spreadsheet.getSheetByName(CONFIG.CHAT_SHEET_NAME);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(CONFIG.CHAT_SHEET_NAME);
  }

  if (sheet.getLastRow() === 0 || sheet.getRange(1, 1).getValue() === '') {
    sheet.getRange(1, 1, 1, CHAT_HEADERS.length).setValues([CHAT_HEADERS]);
    sheet.getRange(1, 1, 1, CHAT_HEADERS.length)
      .setFontWeight('bold')
      .setFontColor('#ffffff')
      .setBackground('#0b1a29')
      .setVerticalAlignment('middle');
    sheet.setFrozenRows(1);
    sheet.setRowHeight(1, 34);

    [160, 150, 260, 360, 300].forEach(function (width, index) {
      sheet.setColumnWidth(index + 1, width);
    });
  }

  return sheet;
}

function makeChatRef_() {
  var stamp = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyMMdd');
  var random = Utilities.getUuid().replace(/-/g, '').slice(0, 6).toUpperCase();
  return 'CH-' + stamp + '-' + random;
}

/* ------------------------------------------------------------------
   Visitor connection snapshots
   ------------------------------------------------------------------ */

function handleVisitor_(payload) {
  var snapshotId = clean_(payload.snapshotId, 60);
  if (!/^VS-[A-Z0-9-]{4,50}$/i.test(snapshotId)) {
    snapshotId = makeVisitorRef_();
  }

  var visitedAt = clean_(payload.visitedAt, 40);
  var parsedVisitedAt = visitedAt ? new Date(visitedAt) : null;
  if (!parsedVisitedAt || isNaN(parsedVisitedAt.getTime())) {
    parsedVisitedAt = new Date();
  }

  var spreadsheet = getSpreadsheet_();
  var sheet = getVisitorSheet_(spreadsheet);

  var existingRow = findRequestRow_(sheet, snapshotId);
  if (existingRow) {
    return json_({ ok: true, duplicate: true, snapshotId: snapshotId });
  }

  sheet.appendRow([
    snapshotId,
    Utilities.formatDate(parsedVisitedAt, CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss'),
    clean_(payload.ipv4, 80),
    clean_(payload.ipv6, 80),
    clean_(payload.location, 160),
    clean_(payload.region, 200),
    clean_(payload.provider, 160),
    clean_(payload.org, 160),
    clean_(payload.vpnBadge, 60),
    clean_(payload.vpnDetail, 400),
    clean_(payload.vpnScore, 20),
    clean_(payload.platform, 60),
    clean_(payload.browser, 60),
    clean_(payload.language, 40),
    clean_(payload.timezone, 80),
    clean_(payload.screen, 40),
    clean_(payload.viewport, 40),
    clean_(payload.page, 500),
    clean_(payload.referrer, 500),
    clean_(payload.userAgent, 400),
  ]);

  var rowNumber = sheet.getLastRow();
  sheet.getRange(rowNumber, 1, 1, VISITOR_HEADERS.length)
    .setVerticalAlignment('top')
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);

  return json_({ ok: true, snapshotId: snapshotId, row: rowNumber });
}

function getVisitorSheet_(spreadsheet) {
  var sheet = spreadsheet.getSheetByName(CONFIG.VISITOR_SHEET_NAME);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(CONFIG.VISITOR_SHEET_NAME);
  }

  if (sheet.getLastRow() === 0 || sheet.getRange(1, 1).getValue() === '') {
    sheet.getRange(1, 1, 1, VISITOR_HEADERS.length).setValues([VISITOR_HEADERS]);
    sheet.getRange(1, 1, 1, VISITOR_HEADERS.length)
      .setFontWeight('bold')
      .setFontColor('#ffffff')
      .setBackground('#0b1a29')
      .setVerticalAlignment('middle');
    sheet.setFrozenRows(1);
    sheet.setRowHeight(1, 34);

    [170, 150, 130, 150, 170, 220, 170, 170, 90, 320, 80, 80, 80, 80, 100, 90, 100, 380, 320, 300]
      .forEach(function (width, index) {
        sheet.setColumnWidth(index + 1, width);
      });
  }

  return sheet;
}

function makeVisitorRef_() {
  var stamp = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyMMdd');
  var random = Utilities.getUuid().replace(/-/g, '').slice(0, 6).toUpperCase();
  return 'VS-' + stamp + '-' + random;
}

/* ------------------------------------------------------------------
   One-time setup (run from the Apps Script editor)
   ------------------------------------------------------------------ */

function setup() {
  var spreadsheet = getSpreadsheet_();
  var sheet = getSheet_(spreadsheet);
  getChatSheet_(spreadsheet);
  getVisitorSheet_(spreadsheet);
  updateCsv_(spreadsheet);

  Logger.log('Spreadsheet: ' + spreadsheet.getUrl());
  Logger.log('CSV file: ' + getCsvFile_().getUrl());
  Logger.log('Web app: deploy this project as a Web app and copy the URL.');

  return {
    spreadsheetUrl: spreadsheet.getUrl(),
    csvUrl: getCsvFile_().getUrl(),
  };
}

/* ------------------------------------------------------------------
   Payload handling
   ------------------------------------------------------------------ */

function parsePayload_(e) {
  if (e && e.postData && e.postData.contents) {
    var raw = e.postData.contents;
    try {
      return JSON.parse(raw);
    } catch (error) {
      return parseFormEncoded_(raw);
    }
  }

  if (e && e.parameter) return e.parameter;
  return {};
}

function parseFormEncoded_(raw) {
  var out = {};
  String(raw)
    .split('&')
    .forEach(function (pair) {
      if (!pair) return;
      var index = pair.indexOf('=');
      var key = index === -1 ? pair : pair.slice(0, index);
      var value = index === -1 ? '' : pair.slice(index + 1);
      out[decodeURIComponent(key.replace(/\+/g, ' '))] = decodeURIComponent(value.replace(/\+/g, ' '));
    });
  return out;
}

function validateRequest_(payload) {
  var name = clean_(payload.name, 120);
  var email = clean_(payload.email, 200);
  var message = clean_(payload.message, CONFIG.MAX_MESSAGE_LENGTH);
  var service = clean_(payload.service, 120);
  var consent = String(payload.consent || '').toLowerCase();

  if (!name) throw new Error('Please enter your name.');
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new Error('Please enter a valid email address.');
  }
  if (!service) throw new Error('Please choose a service.');
  if (!message) throw new Error('Please describe what is happening.');
  if (consent !== 'yes' && consent !== 'true' && consent !== 'on' && consent !== '1') {
    throw new Error('Please accept the contact consent.');
  }

  var requestId = clean_(payload.requestId, 60);
  if (!/^CS-[A-Z0-9-]{4,50}$/i.test(requestId)) {
    requestId = makeRequestId_();
  }

  var submittedAt = clean_(payload.submittedAt, 40);
  var parsedDate = submittedAt ? new Date(submittedAt) : null;
  if (!parsedDate || isNaN(parsedDate.getTime())) {
    parsedDate = new Date();
  }

  return {
    requestId: requestId,
    submittedAt: Utilities.formatDate(parsedDate, CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss'),
    name: name,
    email: email,
    phone: clean_(payload.phone, 60),
    service: service,
    device: clean_(payload.device, 160),
    urgency: clean_(payload.urgency, 80) || 'Standard',
    message: message,
    consent: 'Yes',
    source: clean_(payload.source, 500),
    userAgent: clean_(payload.userAgent, 400),
  };
}

function makeRequestId_() {
  var stamp = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyMMdd');
  var random = Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase();
  return 'CS-' + stamp + '-' + random;
}

function clean_(value, maxLength) {
  var text = value == null ? '' : String(value);
  // Strip control characters except tab/newline, then collapse excessive blank lines.
  text = text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  text = text.replace(/\r\n?/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim();
  if (maxLength && text.length > maxLength) {
    text = text.slice(0, maxLength);
  }
  return text;
}

/* ------------------------------------------------------------------
   Spreadsheet helpers
   ------------------------------------------------------------------ */

function getSpreadsheet_() {
  if (CONFIG.SPREADSHEET_ID) {
    return SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  }

  var files = DriveApp.getFilesByName(CONFIG.SPREADSHEET_NAME);
  while (files.hasNext()) {
    var file = files.next();
    if (!file.isTrashed() && file.getMimeType() === MimeType.GOOGLE_SHEETS) {
      return SpreadsheetApp.openById(file.getId());
    }
  }

  return SpreadsheetApp.create(CONFIG.SPREADSHEET_NAME);
}

function getSheet_(spreadsheet) {
  var sheet = spreadsheet.getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(CONFIG.SHEET_NAME);
  }

  if (sheet.getLastRow() === 0 || sheet.getRange(1, 1).getValue() === '') {
    writeHeaders_(sheet);
  }

  return sheet;
}

function writeHeaders_(sheet) {
  sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  sheet.getRange(1, 1, 1, HEADERS.length)
    .setFontWeight('bold')
    .setFontColor('#ffffff')
    .setBackground('#0b1a29')
    .setVerticalAlignment('middle');
  sheet.setFrozenRows(1);
  sheet.setRowHeight(1, 34);

  var widths = [170, 150, 150, 220, 140, 190, 180, 120, 380, 90, 110, 200, 260, 260];
  widths.forEach(function (width, index) {
    sheet.setColumnWidth(index + 1, width);
  });

  var statusRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(STATUS_CHOICES, true)
    .setAllowInvalid(false)
    .build();
  sheet.getRange(2, 11, Math.max(sheet.getMaxRows() - 1, 1), 1).setDataValidation(statusRule);
}

function styleDataRow_(sheet, rowNumber) {
  sheet.getRange(rowNumber, 1, 1, HEADERS.length)
    .setVerticalAlignment('top')
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
  sheet.getRange(rowNumber, 11).setValue('New');
}

function findRequestRow_(sheet, requestId) {
  if (!requestId || sheet.getLastRow() < 2) return 0;

  var finder = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, 1)
    .createTextFinder(requestId)
    .matchEntireCell(true)
    .findNext();

  return finder ? finder.getRow() : 0;
}

/* ------------------------------------------------------------------
   CSV mirror
   ------------------------------------------------------------------ */

function updateCsv_(spreadsheet) {
  var sheet = getSheet_(spreadsheet);
  var values = sheet.getDataRange().getDisplayValues();
  var csv = '\ufeff' + values.map(function (row) {
    return row.map(csvCell_).join(',');
  }).join('\r\n');

  var file = getCsvFile_();
  file.setContent(csv);
}

function getCsvFile_() {
  var folder = CONFIG.CSV_FOLDER_ID
    ? DriveApp.getFolderById(CONFIG.CSV_FOLDER_ID)
    : DriveApp.getRootFolder();

  var files = folder.getFilesByName(CONFIG.CSV_FILE_NAME);
  while (files.hasNext()) {
    var file = files.next();
    if (!file.isTrashed()) return file;
  }

  return folder.createFile(CONFIG.CSV_FILE_NAME, '', MimeType.CSV);
}

function csvCell_(value) {
  var text = value == null ? '' : String(value);
  if (/[",\r\n]/.test(text)) {
    return '"' + text.replace(/"/g, '""') + '"';
  }
  return text;
}

/* ------------------------------------------------------------------
   Notifications
   ------------------------------------------------------------------ */

function notifyOwner_(request) {
  var subject = 'New Cybersertex request — ' + request.service + ' (' + request.requestId + ')';
  var body = [
    'New service request received.',
    '',
    'Reference: ' + request.requestId,
    'Submitted: ' + request.submittedAt,
    'Name: ' + request.name,
    'Email: ' + request.email,
    'Phone: ' + request.phone,
    'Service: ' + request.service,
    'Device: ' + request.device,
    'Urgency: ' + request.urgency,
    '',
    'Message:',
    request.message,
    '',
    'Open the sheet for the full record.',
  ].join('\n');

  MailApp.sendEmail(CONFIG.NOTIFY_EMAIL, subject, body);
}

/**
 * Sends a WhatsApp alert through CallMeBot when an API key is configured.
 * The key stays in Apps Script (server side), never in the public website.
 */
function notifyWhatsApp_(request) {
  var message = [
    'New Cybersertex request',
    'Ref: ' + request.requestId,
    'Name: ' + request.name,
    'Phone: ' + (request.phone || 'not provided'),
    'Service: ' + request.service,
    'Urgency: ' + request.urgency,
    '',
    request.message,
  ].join('\n');

  if (message.length > 900) {
    message = message.slice(0, 897) + '...';
  }

  var url = 'https://api.callmebot.com/whatsapp.php'
    + '?phone=' + encodeURIComponent(CONFIG.WHATSAPP_PHONE)
    + '&text=' + encodeURIComponent(message)
    + '&apikey=' + encodeURIComponent(CONFIG.WHATSAPP_CALLMEBOT_API_KEY);

  var response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (response.getResponseCode() >= 300) {
    throw new Error('CallMeBot returned HTTP ' + response.getResponseCode());
  }
}

/**
 * Sends the logged chat topic through CallMeBot. This is the copy that cannot
 * be erased by the visitor, because it leaves the website before WhatsApp opens.
 */
function notifyChatWhatsApp_(ref, topic) {
  var message = [
    'Cybersertex chat handoff',
    'Ref: ' + ref,
    'Topic: ' + topic,
    '',
    'A visitor opened WhatsApp from this topic. The WhatsApp message text is editable by the sender; the website logged this topic separately.',
  ].join('\n');

  var url = 'https://api.callmebot.com/whatsapp.php'
    + '?phone=' + encodeURIComponent(CONFIG.WHATSAPP_PHONE)
    + '&text=' + encodeURIComponent(message)
    + '&apikey=' + encodeURIComponent(CONFIG.WHATSAPP_CALLMEBOT_API_KEY);

  var response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (response.getResponseCode() >= 300) {
    throw new Error('CallMeBot returned HTTP ' + response.getResponseCode());
  }
}

/* ------------------------------------------------------------------
   Response helper
   ------------------------------------------------------------------ */

function json_(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
