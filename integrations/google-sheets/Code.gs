/**
 * PB3D backend on Google Sheets (Google Apps Script web app).
 *
 * The website's server (never the browser) POSTs { secret, action, ... } here.
 * Data lives in tabs of this spreadsheet:
 *   Orders    – one row per order
 *   Products  – Shopee product links shown on the home page
 *   Consent   – cookie consent log (PDPA)
 *   Admins    – who can sign in to /admin (email + password, edit here directly)
 *   Settings  – saved settings of the admin tools (e.g. the selling-price calculator)
 *   MarketPrices – reference selling prices per product category (edit freely)
 *   Documents – quotations (QT…) and receipts (RE…) made in admin → "เอกสารขาย"
 * Payment slips are files in a private Google Drive folder ("PB3D Payment Slips").
 *
 * Columns are found by their title in row 1, so you may reorder columns or add
 * your own columns. Do not rename the titles listed below.
 *
 * Setup: see README.md in this folder. Run setup() once: it creates the secret
 * (Project Settings → Script properties → WEBHOOK_SECRET), never stored in this file.
 */

var TABLES = {
  orders: {
    sheet: 'Orders',
    cols: [
      ['id', 'Order ID'],
      ['created_at', 'วันที่สั่ง'],
      ['status', 'สถานะ'],
      ['customer_name', 'ชื่อลูกค้า'],
      ['customer_phone', 'เบอร์โทร'],
      ['customer_email', 'อีเมล'],
      ['customer_address', 'ที่อยู่'],
      ['file_name', 'ไฟล์'],
      ['technology', 'เทคโนโลยี'],
      ['material', 'วัสดุ'],
      ['color', 'สี'],
      ['quantity', 'จำนวน'],
      ['infill', 'Infill (%)'],
      ['layer_height', 'Layer (mm)'],
      ['notes', 'หมายเหตุ'],
      ['volume_cm3', 'ปริมาตร (cm³)'],
      ['weight_g', 'น้ำหนัก (g)'],
      ['print_time_min', 'เวลาพิมพ์ (นาที)'],
      ['base_price', 'ราคาชิ้นงาน (บาท)'],
      ['total_price', 'ยอดรวม (บาท)'],
      ['tracking_number', 'เลขพัสดุ'],
      ['slip_file_id', 'สลิป (Drive file ID)'],
      ['updated_at', 'อัปเดตล่าสุด'],
      // quote → shop confirms the price → customer pays
      ['estimate_price', 'ราคาประมาณการ (บาท)'],
      ['price_items', 'รายการราคา'],
      ['shop_note', 'ข้อความจากร้าน'],
      ['expected_date', 'วันที่คาดว่าจะได้รับ'],
      ['rush', 'งานด่วน'],
      ['addons', 'บริการเสริม'],
      ['shipping_method', 'การรับสินค้า'],
      ['payment_method', 'วิธีชำระ'],
      ['shopee_ref', 'เลขคำสั่งซื้อ Shopee'],
      ['file_warnings', 'คำเตือนไฟล์'],
      ['model_files', 'ไฟล์งาน (Google Drive)'],
    ],
    numbers: ['quantity', 'infill', 'layer_height', 'volume_cm3', 'weight_g', 'print_time_min', 'base_price', 'total_price', 'estimate_price'],
    booleans: ['rush'],
  },
  // "ไม่มีไฟล์ 3D": customers send photos / a description to get a design or scan quote
  requests: {
    sheet: 'NoFileRequests',
    cols: [
      ['id', 'Request ID'],
      ['created_at', 'วันที่ส่ง'],
      ['status', 'สถานะ'],
      ['name', 'ชื่อ'],
      ['phone', 'เบอร์โทร'],
      ['email', 'อีเมล'],
      ['line_id', 'LINE ID'],
      ['service', 'ต้องการ'],
      ['description', 'รายละเอียด'],
      ['size', 'ขนาดโดยประมาณ'],
      ['quantity', 'จำนวน'],
      ['photo_ids', 'รูป (Drive file IDs)'],
      ['shop_note', 'บันทึกร้าน'],
    ],
    numbers: ['quantity'],
  },
  products: {
    sheet: 'Products',
    cols: [
      ['id', 'Product ID'],
      ['created_at', 'วันที่เพิ่ม'],
      ['name', 'ชื่อสินค้า'],
      ['url', 'ลิงก์ Shopee'],
      ['price', 'ราคา (บาท)'],
      ['image_url', 'ลิงก์รูป'],
      ['description', 'คำอธิบาย'],
      ['active', 'แสดงบนเว็บ'],
      ['sort_order', 'ลำดับ'],
    ],
    numbers: ['price', 'sort_order'],
    booleans: ['active'],
  },
  // Admin sign-in. Edit this tab to add/remove admins or change a password.
  // Passwords are checked inside this script and never sent back to the website.
  admins: {
    sheet: 'Admins',
    cols: [
      ['email', 'อีเมล'],
      ['password', 'รหัสผ่าน'],
      ['name', 'ชื่อ'],
      ['disabled', 'ปิดใช้งาน'],
    ],
    booleans: ['disabled'],
  },
  settings: {
    sheet: 'Settings',
    cols: [
      ['key', 'คีย์'],
      ['value', 'ค่า (JSON)'],
      ['updated_at', 'อัปเดตล่าสุด'],
    ],
  },
  market: {
    sheet: 'MarketPrices',
    cols: [
      ['category', 'หมวดสินค้า'],
      ['example', 'ตัวอย่างสินค้า'],
      ['typicalWeightG', 'น้ำหนักทั่วไป (g)'],
      ['low', 'ราคาต่ำ (บาท)'],
      ['typical', 'ราคาทั่วไป (บาท)'],
      ['high', 'ราคาสูง (บาท)'],
      ['source', 'แหล่งที่มา'],
      ['updated', 'วันที่สำรวจ'],
    ],
    numbers: ['typicalWeightG', 'low', 'typical', 'high'],
  },
  // products priced in the admin calculator ("บันทึกลง Google Sheet")
  catalog: {
    sheet: 'PB3D Product 2027',
    cols: [
      ['id', 'ID'],
      ['saved_at', 'บันทึกเมื่อ'],
      ['name', 'ชื่อสินค้า'],
      ['category', 'หมวดสินค้า'],
      ['material', 'วัสดุ'],
      ['material_rate', 'เรทวัสดุ (฿/g)'],
      ['grams', 'น้ำหนัก (g)'],
      ['print_hours', 'เวลาพิมพ์ (ชม.)'],
      ['material_cost', 'ค่าวัสดุ'],
      ['electricity', 'ค่าไฟ'],
      ['depreciation', 'ค่าเสื่อมเครื่อง'],
      ['packaging', 'ค่าแพ็กเกจ'],
      ['other', 'ค่าอื่น ๆ'],
      ['cost_items', 'ต้นทุนที่นับรวม'],
      ['total_cost', 'ต้นทุนรวม/ชิ้น'],
      ['min_profit', 'กำไรขั้นต่ำ'],
      ['shopee_min', 'Shopee ราคาต่ำสุด'],
      ['shopee_recommended', 'Shopee ราคาแนะนำ'],
      ['shopee_launch', 'Shopee ราคาเปิดตัว'],
      ['channel_prices', 'ราคาแนะนำทุกช่องทาง'],
      ['market_typical', 'ราคาตลาดทั่วไป'],
      ['title', 'ชื่อสำหรับลงขาย'],
      ['short_description', 'คำโปรย'],
      ['description', 'รายละเอียดสินค้า'],
      ['hashtags', 'แฮชแท็ก'],
      ['package_weight_kg', 'น้ำหนักพัสดุ (kg)'],
      ['saved_by', 'บันทึกโดย'],
    ],
    numbers: ['material_rate', 'grams', 'print_hours', 'material_cost', 'electricity', 'depreciation', 'packaging',
      'other', 'total_cost', 'shopee_min', 'shopee_recommended', 'shopee_launch', 'market_typical', 'package_weight_kg'],
  },
  // ใบเสนอราคา / ใบเสร็จรับเงิน. The id is the document number (QT2569-0001), given out here.
  documents: {
    sheet: 'Documents',
    cols: [
      ['id', 'เลขที่'],
      ['type', 'ประเภท'],
      ['date', 'วันที่'],
      ['status', 'สถานะ'],
      ['ref', 'อ้างอิงใบเสนอราคา'],
      ['customer_name', 'ลูกค้า'],
      ['customer_address', 'ที่อยู่ลูกค้า'],
      ['customer_tax', 'เลขผู้เสียภาษี/บัตรประชาชน'],
      ['customer_tel', 'โทร'],
      ['items', 'รายการ (JSON)'],
      ['discount', 'ส่วนลด (บาท)'],
      ['total', 'ยอดสุทธิ (บาท)'],
      ['valid_days', 'ยืนราคา (วัน)'],
      ['pay_method', 'ชำระโดย'],
      ['note', 'หมายเหตุ/เงื่อนไข'],
      ['opts', 'เงื่อนไขเพิ่มเติม (JSON)'],
      ['created_at', 'สร้างเมื่อ'],
      ['updated_at', 'อัปเดตล่าสุด'],
    ],
    numbers: ['discount', 'total', 'valid_days'],
  },
  consent: {
    sheet: 'Consent',
    cols: [
      ['created_at', 'เวลา'],
      ['necessary', 'จำเป็น'],
      ['analytics', 'Analytics'],
      ['marketing', 'Marketing'],
      ['user_agent', 'User agent'],
    ],
    booleans: ['necessary', 'analytics', 'marketing'],
  },
};

// reviewing: the shop checks the file and confirms the price · pending: waiting for payment
var ORDER_STATUSES = ['reviewing', 'pending', 'awaiting_verification', 'confirmed', 'printing', 'finishing', 'shipped', 'delivered', 'cancelled'];
var STATUS_RULE_VERSION = '2';
var SLIP_FOLDER_NAME = 'PB3D Payment Slips';
var MODEL_FOLDER_NAME = 'PB3D Customer Files';   // customers' 3D files (private)
var MAX_FILE_PARTS = 14;                          // 14 × 3 MB ≈ 40 MB per file

// ─── Entry points ────────────────────────────────────────────────────────────

function doPost(e) {
  var body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply_({ ok: false, error: 'bad json' });
  }
  var secret = PropertiesService.getScriptProperties().getProperty('WEBHOOK_SECRET');
  if (!secret || !body || body.secret !== secret) return reply_({ ok: false, error: 'unauthorized' });

  var fn = ACTIONS[body.action];
  if (!fn) return reply_({ ok: false, error: 'unknown action' });

  var write = WRITE_ACTIONS[body.action];
  var lock = write ? LockService.getScriptLock() : null;
  if (lock) lock.waitLock(25000); // writes are serialized: no duplicate rows, no lost updates
  try {
    var result = fn(body);
    result.ok = result.ok !== false;
    return reply_(result);
  } catch (err) {
    return reply_({ ok: false, error: String(err && err.message || err) });
  } finally {
    if (lock) lock.releaseLock();
  }
}

/**
 * Run this ONCE from the Apps Script editor (select "setup" → ▶ Run).
 * It asks for permission, creates the tabs and the private slip folder, makes a
 * random secret, and prints the secret in the Execution log for Vercel.
 * Running it again is safe: it keeps the existing secret.
 */
function setup() {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('WEBHOOK_SECRET');
  if (!secret) {
    secret = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
    props.setProperty('WEBHOOK_SECRET', secret);
  }
  table_('orders'); table_('products'); table_('consent'); table_('requests');
  modelFolder_();
  // asks Google for permission to send e-mail (order notifications) the first time setup runs
  Logger.log('E-mail quota left today: ' + MailApp.getRemainingDailyQuota());
  var admins = table_('admins');
  if (admins.sheet.getLastRow() < 2) {
    // starter rows: fill in the passwords in the sheet (blank password = cannot sign in)
    writeRow_(admins, 2, { email: 'tansika.p1998@gmail.com', password: '', name: '', disabled: false });
    writeRow_(admins, 3, { email: 'supapol_111213@hotmail.com', password: '', name: '', disabled: false });
  }
  slipFolder_();
  Logger.log('✅ Setup done. Put this in Vercel as GOOGLE_SHEETS_WEBHOOK_SECRET:');
  Logger.log(secret);
  Logger.log('Next: Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone)');
  return secret;
}

/** Opening the web app URL in a browser just confirms it is deployed. */
function doGet() {
  return reply_({ ok: true, service: 'pb3d-sheets-backend' });
}

var ACTIONS = {
  ping: function () { return {}; },

  // ── orders ──
  'orders.create': function (b) {
    var t = table_('orders');
    if (!b.order || !b.order.id) return { ok: false, error: 'missing order' };
    if (findRow_(t, b.order.id) !== -1) return { ok: false, error: 'duplicate id' };
    var o = assign_({}, b.order, { updated_at: b.now || b.order.created_at || '' });
    writeRow_(t, t.sheet.getLastRow() + 1, o);
    return { order: o };
  },
  'orders.get': function (b) {
    var t = table_('orders');
    var r = findRow_(t, b.id);
    return { order: r === -1 ? null : readRow_(t, r) };
  },
  'orders.list': function () {
    var rows = readAll_(table_('orders'));
    rows.sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); });
    return { orders: rows };
  },
  // patch fields; with ifStatusIn the update only happens when the current status is listed
  'orders.update': function (b) {
    var t = table_('orders');
    var r = findRow_(t, b.id);
    if (r === -1) return { order: null };
    var cur = readRow_(t, r);
    if (b.ifStatusIn && b.ifStatusIn.indexOf(cur.status) === -1) return { order: null, conflict: true, status: cur.status };
    if (b.patch && b.patch.status && ORDER_STATUSES.indexOf(b.patch.status) === -1) return { ok: false, error: 'bad status' };
    var o = assign_(cur, b.patch || {}, { id: cur.id, updated_at: b.now || '' });
    writeRow_(t, r, o);
    return { order: o };
  },
  // store the slip file and mark the order as paid, in one locked step
  'orders.submitSlip': function (b) {
    var t = table_('orders');
    var r = findRow_(t, b.id);
    if (r === -1) return { order: null };
    var cur = readRow_(t, r);
    if (cur.status !== 'pending' && cur.status !== 'awaiting_verification') return { order: null, conflict: true, status: cur.status };
    var blob = Utilities.newBlob(Utilities.base64Decode(b.base64), b.mimeType, cur.id + '-' + Date.now() + '.' + b.ext);
    var file = slipFolder_().createFile(blob);
    var o = assign_(cur, { status: 'awaiting_verification', slip_file_id: file.getId(), payment_method: 'promptpay', updated_at: b.now || '' });
    writeRow_(t, r, o);
    return { order: o };
  },
  // migration: attach an existing slip file without touching the status
  'slips.attach': function (b) {
    var t = table_('orders');
    var r = findRow_(t, b.id);
    if (r === -1) return { order: null };
    var cur = readRow_(t, r);
    var blob = Utilities.newBlob(Utilities.base64Decode(b.base64), b.mimeType, cur.id + '-imported.' + b.ext);
    var o = assign_(cur, { slip_file_id: slipFolder_().createFile(blob).getId() });
    writeRow_(t, r, o);
    return { order: o };
  },
  'slips.get': function (b) {
    var t = table_('orders');
    var r = findRow_(t, b.orderId);
    if (r === -1) return { slip: null };
    var fileId = readRow_(t, r).slip_file_id;
    if (!fileId) return { slip: null };
    var blob = DriveApp.getFileById(fileId).getBlob();
    return { slip: { mimeType: blob.getContentType(), name: blob.getName(), base64: Utilities.base64Encode(blob.getBytes()) } };
  },
  // one-off import (migration from Supabase): insert or update by id
  'orders.import': function (b) {
    var t = table_('orders');
    var rows = (b.orders || []).map(function (o) {
      if (!o || !o.id) throw new Error('missing order id');
      var r = findRow_(t, o.id);
      var merged = r === -1 ? o : assign_(readRow_(t, r), o);
      var at = r === -1 ? t.sheet.getLastRow() + 1 : r;
      writeRow_(t, at, merged);
      return at;
    });
    return { rows: rows };
  },

  // ── products ──
  'products.list': function (b) {
    var rows = readAll_(table_('products'));
    if (b.activeOnly) rows = rows.filter(function (p) { return p.active === true; });
    rows.sort(function (a, c) {
      return (Number(a.sort_order) || 0) - (Number(c.sort_order) || 0) || String(c.created_at).localeCompare(String(a.created_at));
    });
    return { products: rows };
  },
  'products.create': function (b) {
    var t = table_('products');
    if (!b.product || !b.product.id) return { ok: false, error: 'missing product' };
    writeRow_(t, t.sheet.getLastRow() + 1, b.product);
    return { product: b.product };
  },
  'products.update': function (b) {
    var t = table_('products');
    var r = findRow_(t, b.id);
    if (r === -1) return { product: null };
    var p = assign_(readRow_(t, r), b.patch || {}, { id: b.id });
    writeRow_(t, r, p);
    return { product: p };
  },
  'products.delete': function (b) {
    var t = table_('products');
    var r = findRow_(t, b.id);
    if (r === -1) return { deleted: false };
    t.sheet.deleteRow(r);
    return { deleted: true };
  },

  // ── admins ──
  // Checks an admin's email + password. Only "yes, this admin" or "no" leaves the
  // script; 10 wrong passwords lock that email for 15 minutes.
  'admins.verify': function (b) {
    var email = String(b.email || '').trim().toLowerCase();
    var password = String(b.password || '');
    if (!email || !password) return { admin: null };
    var cache = CacheService.getScriptCache();
    var key = 'login-fail:' + email;
    var fails = Number(cache.get(key) || 0);
    if (fails >= 10) return { admin: null, locked: true };
    var match = readAll_(table_('admins')).filter(function (a) {
      return String(a.email).trim().toLowerCase() === email && !a.disabled && a.password !== '';
    })[0];
    if (match && match.password === password) {
      cache.remove(key);
      return { admin: { email: email, name: match.name || '' } };
    }
    cache.put(key, String(fails + 1), 15 * 60);
    return { admin: null };
  },

  // ── settings (key → JSON text) ──
  'settings.get': function (b) {
    var t = table_('settings');
    var row = readAll_(t).filter(function (r) { return r.key === String(b.key || ''); })[0];
    return { value: row ? row.value : null };
  },
  'settings.set': function (b) {
    var t = table_('settings');
    var key = String(b.key || '');
    if (!key) return { ok: false, error: 'missing key' };
    var last = t.sheet.getLastRow(), at = -1;
    if (last >= 2) {
      var keys = t.sheet.getRange(2, t.col.key, last - 1, 1).getValues();
      for (var i = 0; i < keys.length; i++) if (String(keys[i][0]) === key) { at = i + 2; break; }
    }
    writeRow_(t, at === -1 ? last + 1 : at, { key: key, value: String(b.value || ''), updated_at: b.now || '' });
    return {};
  },

  // ── market reference prices ──
  'market.list': function () {
    return { rows: readAll_(table_('market')).filter(function (r) { return r.category !== ''; }) };
  },
  // fill the tab with starter rows, only when it has none yet
  'market.seed': function (b) {
    var t = table_('market');
    if (t.sheet.getLastRow() >= 2) return { seeded: 0 };
    (b.rows || []).forEach(function (r, i) { writeRow_(t, i + 2, r); });
    return { seeded: (b.rows || []).length };
  },
  // add rows for categories the tab doesn't have yet (never touches existing rows)
  'market.append': function (b) {
    var t = table_('market');
    var have = {};
    readAll_(t).forEach(function (r) { have[String(r.category).trim()] = true; });
    var added = 0;
    (b.rows || []).forEach(function (r) {
      var c = String(r.category || '').trim();
      if (!c || have[c]) return;
      writeRow_(t, t.sheet.getLastRow() + 1, r);
      have[c] = true; added++;
    });
    return { added: added };
  },

  // ── catalog (PB3D Product 2027) ── save = add, or update the row with the same id
  'catalog.save': function (b) {
    var t = table_('catalog');
    var p = b.product || {};
    if (!p.id) return { ok: false, error: 'missing id' };
    var r = findRow_(t, p.id);
    writeRow_(t, r === -1 ? t.sheet.getLastRow() + 1 : r, p);
    return { updated: r !== -1 };
  },

  // ── "no 3D file" requests (photos go to a private Drive folder, like slips) ──
  'requests.create': function (b) {
    var t = table_('requests');
    var r = b.request || {};
    if (!r.id) return { ok: false, error: 'missing id' };
    var ids = (b.photos || []).slice(0, 5).map(function (p, i) {
      var blob = Utilities.newBlob(Utilities.base64Decode(p.base64), p.mimeType, r.id + '-' + (i + 1) + '.' + p.ext);
      return slipFolder_().createFile(blob).getId();
    });
    var row = assign_({}, r, { photo_ids: ids.join(', '), status: r.status || 'new' });
    writeRow_(t, t.sheet.getLastRow() + 1, row);
    return { request: row };
  },

  // ── customers' 3D files: sent in 3 MB pieces (the website can't take bigger requests),
  //    each piece stored as base64 text, then joined into one private file ──
  'files.chunk': function (b) {
    var id = String(b.uploadId || '');
    var i = Number(b.index);
    if (!/^[0-9a-f-]{36}$/.test(id) || !(i >= 0 && i < MAX_FILE_PARTS) || Math.floor(i) !== i) return { ok: false, error: 'bad chunk' };
    modelFolder_().createFile(Utilities.newBlob(String(b.base64 || ''), 'text/plain', id + '.part' + i));
    return {};
  },
  'files.finish': function (b) {
    var id = String(b.uploadId || '');
    var total = Number(b.total);
    if (!/^[0-9a-f-]{36}$/.test(id) || !(total >= 1 && total <= MAX_FILE_PARTS)) return { ok: false, error: 'bad upload' };
    var folder = modelFolder_();
    var parts = [];
    for (var i = 0; i < total; i++) {
      var it = folder.getFilesByName(id + '.part' + i);
      if (!it.hasNext()) return { ok: false, error: 'missing part ' + i };
      parts.push(it.next());
    }
    // pieces are cut on 3-byte boundaries, so their base64 text joins into one valid string
    var b64 = parts.map(function (f) { return f.getBlob().getDataAsString(); }).join('');
    var name = String(b.name || 'model').replace(/[\\/:*?"<>|]/g, '_').slice(0, 150);
    var file = folder.createFile(Utilities.newBlob(Utilities.base64Decode(b64), 'application/octet-stream', id.slice(0, 8) + '-' + name));
    parts.forEach(function (f) { f.setTrashed(true); });
    return { fileId: file.getId() };
  },

  // ── e-mail (sent from the Google account that owns this script) ──
  'mail.send': function (b) {
    var to = String(b.to || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return { ok: false, error: 'bad address' };
    var opts = { to: to, subject: String(b.subject || '').slice(0, 250), htmlBody: String(b.html || ''), name: String(b.fromName || 'PB3D Hub') };
    if (b.replyTo) opts.replyTo = String(b.replyTo);
    // customers' 3D files from Drive as attachments (Gmail limit ≈ 25 MB per e-mail)
    var attached = [];
    if (b.attachmentIds && b.attachmentIds.length) {
      var blobs = [], size = 0;
      b.attachmentIds.slice(0, 10).forEach(function (id) {
        try {
          var f = DriveApp.getFileById(String(id));
          var blob = f.getBlob();
          var n = blob.getBytes().length;
          if (size + n <= 24 * 1024 * 1024) { blobs.push(blob); size += n; attached.push(String(id)); }
        } catch (e) { /* missing file: the e-mail still has the Drive link */ }
      });
      if (blobs.length) opts.attachments = blobs;
    }
    MailApp.sendEmail(opts);
    return { sent: true, attached: attached };
  },

  // ── sales documents ──
  'docs.list': function () {
    var rows = readAll_(table_('documents'));
    rows.sort(function (a, b) { return String(b.id).localeCompare(String(a.id)); });
    return { docs: rows };
  },
  // gives out the next number for the prefix (e.g. "QT2569-" → QT2569-0007) inside the write lock
  'docs.create': function (b) {
    var t = table_('documents');
    var prefix = String(b.prefix || '');
    if (!/^[A-Za-z0-9]{1,6}[0-9]{4}-$/.test(prefix)) return { ok: false, error: 'bad prefix' };
    if (!b.doc) return { ok: false, error: 'missing doc' };
    var max = 0, last = t.sheet.getLastRow();
    if (last >= 2) {
      t.sheet.getRange(2, t.col.id, last - 1, 1).getValues().forEach(function (v) {
        var id = String(v[0]);
        if (id.indexOf(prefix) === 0) { var n = parseInt(id.slice(prefix.length), 10); if (n > max) max = n; }
      });
    }
    var id = prefix + ('000' + (max + 1)).slice(-4);
    var d = assign_({}, b.doc, { id: id, created_at: b.now || '', updated_at: b.now || '' });
    writeRow_(t, t.sheet.getLastRow() + 1, d);
    return { doc: d };
  },
  'docs.update': function (b) {
    var t = table_('documents');
    var r = findRow_(t, b.id);
    if (r === -1) return { doc: null };
    var cur = readRow_(t, r);
    var d = assign_(cur, b.patch || {}, { id: cur.id, type: cur.type, created_at: cur.created_at, updated_at: b.now || '' });
    writeRow_(t, r, d);
    return { doc: d };
  },
  // backup import: adds documents whose number is not in the tab yet (never overwrites)
  'docs.import': function (b) {
    var t = table_('documents');
    var added = 0;
    (b.docs || []).forEach(function (d) {
      if (!d || !/^[A-Za-z0-9]{1,6}[0-9]{4}-[0-9]{4}$/.test(String(d.id || ''))) return;
      if (findRow_(t, d.id) !== -1) return;
      writeRow_(t, t.sheet.getLastRow() + 1, assign_({}, d, { created_at: d.created_at || b.now || '', updated_at: b.now || '' }));
      added++;
    });
    return { added: added };
  },

  // ── consent ──
  'consent.add': function (b) {
    var t = table_('consent');
    writeRow_(t, t.sheet.getLastRow() + 1, b.entry || {});
    return {};
  },
};

var WRITE_ACTIONS = {
  'orders.create': 1, 'orders.update': 1, 'orders.submitSlip': 1, 'orders.import': 1, 'slips.attach': 1,
  'products.create': 1, 'products.update': 1, 'products.delete': 1, 'consent.add': 1,
  'requests.create': 1, 'mail.send': 1, 'files.chunk': 1, 'files.finish': 1,
  'settings.set': 1, 'market.seed': 1, 'market.append': 1, 'catalog.save': 1,
  'docs.create': 1, 'docs.update': 1, 'docs.import': 1,
};

// ─── Table helpers ───────────────────────────────────────────────────────────

/** Open (or create) the tab and map each key to its column by title. */
function table_(name) {
  var def = TABLES[name];
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(def.sheet);
  var created = false;
  if (!sheet) { sheet = ss.insertSheet(def.sheet); created = true; }

  var width = Math.max(sheet.getLastColumn(), 1);
  var titles = sheet.getLastRow() >= 1 ? sheet.getRange(1, 1, 1, width).getValues()[0].map(String) : [];
  var col = {};
  def.cols.forEach(function (c) {
    var i = titles.indexOf(c[1]);
    if (i === -1) { // missing column → add it on the right
      titles.push(c[1]);
      i = titles.length - 1;
      // a new tab has 26 columns (A–Z): grow the sheet before writing past the edge
      if (i + 1 > sheet.getMaxColumns()) sheet.insertColumnsAfter(sheet.getMaxColumns(), i + 1 - sheet.getMaxColumns());
      sheet.getRange(1, i + 1).setValue(c[1]).setFontWeight('bold');
    }
    col[c[0]] = i + 1;
  });
  if (created) {
    sheet.setFrozenRows(1);
    if (name === 'admins') sheet.getRange(2, col.password, sheet.getMaxRows() - 1, 1).setNumberFormat('@');
  }
  // status dropdown: set on a new tab, and once more whenever the list of statuses changes
  if (name === 'orders') {
    var props = PropertiesService.getScriptProperties();
    if (created || props.getProperty('STATUS_RULE_VERSION') !== STATUS_RULE_VERSION) {
      var rule = SpreadsheetApp.newDataValidation().requireValueInList(ORDER_STATUSES, true).setAllowInvalid(false).build();
      sheet.getRange(2, col.status, sheet.getMaxRows() - 1, 1).setDataValidation(rule);
      props.setProperty('STATUS_RULE_VERSION', STATUS_RULE_VERSION);
    }
  }
  return { def: def, sheet: sheet, col: col, width: titles.length };
}

function findRow_(t, id) {
  var last = t.sheet.getLastRow();
  if (last < 2 || !id) return -1;
  var ids = t.sheet.getRange(2, t.col.id, last - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return -1;
}

function readRow_(t, r) {
  return toObj_(t, t.sheet.getRange(r, 1, 1, t.width).getValues()[0]);
}

function readAll_(t) {
  var last = t.sheet.getLastRow();
  if (last < 2) return [];
  return t.sheet.getRange(2, 1, last - 1, t.width).getValues()
    .map(function (row) { return toObj_(t, row); })
    .filter(function (o) { return o.id !== '' || !t.col.id; });
}

function toObj_(t, row) {
  var o = {};
  t.def.cols.forEach(function (c) {
    var v = row[t.col[c[0]] - 1];
    if (v instanceof Date) v = v.toISOString();
    if (isIn_(t.def.booleans, c[0])) v = v === true || String(v).toUpperCase() === 'TRUE';
    else if (isIn_(t.def.numbers, c[0])) v = v === '' || v === null ? null : Number(v);
    else v = v === null || v === undefined ? '' : String(v);
    o[c[0]] = v;
  });
  return o;
}

/** Write the known columns of row r, keeping any extra columns the owner added. */
function writeRow_(t, r, obj) {
  var existing = r <= t.sheet.getLastRow() ? t.sheet.getRange(r, 1, 1, t.width).getValues()[0] : [];
  var row = [];
  for (var i = 0; i < t.width; i++) row.push(existing[i] === undefined ? '' : existing[i]);
  t.def.cols.forEach(function (c) {
    if (obj[c[0]] !== undefined) row[t.col[c[0]] - 1] = cell_(t.def, c[0], obj[c[0]]);
  });
  t.sheet.getRange(r, 1, 1, t.width).setValues([row]);
}

/**
 * Numbers and booleans are stored as such. Every text value gets a leading
 * apostrophe: Sheets then keeps it as plain text (no lost leading zeros, no
 * date guessing) and customer-typed text can never run as a formula.
 * The apostrophe itself is not part of the stored value.
 */
function cell_(def, key, v) {
  if (v === null || v === undefined || v === '') return '';
  if (isIn_(def.booleans, key)) return v === true || String(v).toUpperCase() === 'TRUE';
  if (isIn_(def.numbers, key) && !isNaN(Number(v))) return Number(v);
  return "'" + String(v);
}

function slipFolder_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SLIP_FOLDER_ID');
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) { /* deleted → create a new one */ }
  }
  var folder = DriveApp.createFolder(SLIP_FOLDER_NAME); // private: only the owner can open it
  props.setProperty('SLIP_FOLDER_ID', folder.getId());
  return folder;
}

function modelFolder_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('MODEL_FOLDER_ID');
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) { /* deleted → create a new one */ }
  }
  var folder = DriveApp.createFolder(MODEL_FOLDER_NAME); // private: only the owner (and people it is shared with)
  props.setProperty('MODEL_FOLDER_ID', folder.getId());
  return folder;
}

function isIn_(list, key) { return !!list && list.indexOf(key) !== -1; }

function assign_(target) {
  for (var i = 1; i < arguments.length; i++) {
    var src = arguments[i];
    for (var k in src) if (Object.prototype.hasOwnProperty.call(src, k)) target[k] = src[k];
  }
  return target;
}

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
