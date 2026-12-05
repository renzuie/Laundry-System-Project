const RULES = { excessFee: 20, foldMin: 20, foldMax: 30 };

const CATS = [
  { name: 'Lightweight', cap: 7 },
  { name: 'Heavyweight', cap: 5, strict: true },
  { name: 'Comforter', cap: 1, piece: true },
];
// price of a service for a laundry type (0 = lightweight, 1 = heavyweight, 2 = comforter)
const typePrice = (s, i) =>
  i === 1 ? (s.heavyPrice ?? s.price) : i === 2 ? (s.comfPrice ?? 200) : s.price;

const DEFAULT_SERVICES = [
  {
    id: 'wdf',
    name: 'Wash, Dry & Fold',
    price: 170,
    cap: 7,
    desc: 'Complete cycle · folding included · 6–7 kg/load',
  },
  { id: 'wd', name: 'Wash & Dry only', price: 170, cap: 7, desc: 'Ready to press · 6–7 kg/load' },
  { id: 'wo', name: 'Wash only', price: 85, cap: 7, desc: 'Per standard wash cycle' },
  {
    id: 'do',
    name: 'Dry only',
    price: 90,
    cap: 7,
    cats: true,
    desc: 'Tumble drying based on fabric tier',
  },
  {
    id: 'fo',
    name: 'Fold only',
    price: 20,
    cap: 7,
    noExcess: true,
    desc: 'Per load · 6–7 kg/load',
  },
];

// Line icons, one per service id
const SERVICE_ICONS = {
  wdf: '<svg viewBox="0 0 24 24"><rect x="4" y="2.5" width="16" height="19" rx="3"/><circle cx="12" cy="13.5" r="4.5"/><path d="M8 6.5h.01M11 6.5h.01"/><path d="M9.5 14c1-1.2 2-1.2 3 0s2 1.2 2.5 0"/></svg>',
  wd: '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>',
  wo: '<svg viewBox="0 0 24 24"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/><path d="M9.5 15a2.6 2.6 0 0 0 2.5 2.4"/></svg>',
  do: '<svg viewBox="0 0 24 24"><path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2"/><path d="M9.6 4.6A2 2 0 1 1 11 8H2"/><path d="M12.6 19.4A2 2 0 1 0 14 16H2"/></svg>',
  fo: '<svg viewBox="0 0 24 24"><path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/></svg>',
};

const DEFAULT_ADDONS = [
  { name: 'Fabric Conditioner', unit: '24 mL', price: 10 },
  { name: 'Liquid Detergent', unit: '64 mL', price: 18 },
];

// Realtime Database address from Step 1, e.g.
// 'https://labada-link-default-rtdb.asia-southeast1.firebasedatabase.app'
const FIREBASE_DB = 'https://labada-link-default-rtdb.asia-southeast1.firebasedatabase.app/';
const syncCache = {};

// small helpers for the staff accounts and the delete log, which are kept in the database
// Everything the shop shares (orders, staff, log...) is kept under a long secret code, so the path
// can't be guessed.
// Set the same code in database.rules.json. Orders for the customer status pages (status/<token>)
// stay where they were.
const SHOP_CODE = 'umuwgsoi9kqmtdm9cb7oa0uc';
const SHOP_PATHS = /^(owner|staff|deleteLog|orders|deleted|counter|rev|settings)(\/|$)/;
const dbUrl = (path) =>
  FIREBASE_DB.replace(/\/+$/, '') +
  '/' +
  (SHOP_PATHS.test(path) ? 'shop/' + SHOP_CODE + '/' : '') +
  path +
  '.json';
async function dbGet(path) {
  const r = await fetch(dbUrl(path));
  if (!r.ok) throw new Error('database ' + r.status);
  return r.json();
}
async function dbSend(path, method, body) {
  const r = await fetch(dbUrl(path), {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!r.ok) throw new Error('database ' + r.status);
  return r.json();
}

function makeToken() {
  const a = new Uint8Array(9);
  crypto.getRandomValues(a);
  return [...a].map((x) => x.toString(16).padStart(2, '0')).join('');
}

// Sends each order's details to the database (only when something changed)
function syncOrders(list, deleted) {
  const db = FIREBASE_DB.replace(/\/+$/, '');
  if (!db) return;
  list.forEach((o) => {
    if (!o.token) return;
    const data = {
      id: o.id,
      name: o.customer && o.customer !== 'Walk-in' ? o.customer : '',
      loads: o.totalLoads || 0,
      type: orderTypes(o) === '—' ? '' : orderTypes(o),
      subtotal: o.subtotal || 0,
      paid: o.payment === 'Paid',
      status: o.status,
      deleted: !!deleted,
    };
    const body = JSON.stringify(data);
    if (syncCache[o.token] === body) return;
    syncCache[o.token] = body;
    fetch(db + '/status/' + o.token + '.json', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...data, updated: Date.now() }),
    })
      .then((r) => {
        if (!r.ok) delete syncCache[o.token];
      })
      .catch(() => {
        delete syncCache[o.token];
      });
  });
}

// Removes orders from the online database (used by DELETE FOREVER in the Deleted tab)
let statusDels = loadStored('ll_status_dels', []),
  // customer status pages still to be removed (kept until the database confirms)
  statusDelBusy = false;
function removeFromDatabase(list) {
  if (!FIREBASE_DB) return;
  list.forEach((o) => {
    if (!o.token) return;
    delete syncCache[o.token];
    if (!statusDels.includes(o.token)) statusDels.push(o.token);
  });
  try {
    localStorage.setItem('ll_status_dels', JSON.stringify(statusDels));
  } catch {}
  retryStatusDeletes();
}
async function retryStatusDeletes() {
  const db = FIREBASE_DB.replace(/\/+$/, '');
  if (!db || !statusDels.length || statusDelBusy) return;
  statusDelBusy = true;
  for (const t of [...statusDels]) {
    try {
      const r = await fetch(db + '/status/' + t + '.json', { method: 'DELETE' });
      if (!r.ok) break;
      statusDels = statusDels.filter((x) => x !== t);
    } catch (err) {
      break;
    } // offline: try again on the next round
  }
  try {
    localStorage.setItem('ll_status_dels', JSON.stringify(statusDels));
  } catch {}
  statusDelBusy = false;
}

function loadStored(key, def) {
  try {
    const val = localStorage.getItem(key);
    return val ? JSON.parse(val) : def;
  } catch {
    return def;
  }
}

function saveStored(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
  if (key === 'll_orders') syncOrders(val, false);
  if (key === 'll_deleted') syncOrders(val, true);
  if (/^ll_(orders|deleted|counter|services_v2|addons_v2)$/.test(key)) scheduleFlush();
}

let services = loadStored('ll_services_v2', DEFAULT_SERVICES);

services.forEach((s) => {
  if (s.heavyPrice == null) s.heavyPrice = s.price;
  if (s.comfPrice == null)
    s.comfPrice = s.id === 'wo' || s.id === 'do' ? 100 : s.id === 'fo' ? 20 : 200;
  // one-time fix: Fold only comforter = ₱20 (an earlier version saved ₱200)
  if (s.id === 'fo' && !s.comfMigrated) {
    s.comfPrice = 20;
    s.comfMigrated = true;
  }
});
// Fold only is now per load (convert a saved older version; keeps any edited price)
services.forEach((s) => {
  if (s.id === 'fo') {
    delete s.perKg;
    s.noExcess = true;
    s.cap = 7;
    s.desc = 'Per load · 6–7 kg/load';
  }
});
let addons = loadStored('ll_addons_v2', DEFAULT_ADDONS);
let orders = loadStored('ll_orders', []);
let deletedOrders = loadStored('ll_deleted', []);

// Current Cart state
let cart = [];
let activeService = null;
let activeKg = 7.0;
let addonQtys = {};
let nextOrderCounter = loadStored('ll_counter', 1001);
let pendingOrderForReceipt = null;
let slipCarouselIndex = 0;

/* ===== Shared data: orders, deleted orders, prices and the order counter are kept in the database,
   so every device (laptop, Raspberry Pi) shows the same list and nothing is lost if one browser is
   cleared.
   Each device still keeps a copy on itself, so it keeps working offline and catches up later. =====
   */
const okey = (id) =>
  String(id)
    .replace(/^#/, '')
    .replace(/[.#$\[\]\/]/g, '_');
const idNumber = (id) => parseInt(String(id).replace(/\D/g, ''), 10) || 0;

// Order numbers are random (not counting up), so nobody can tell how many orders the shop has.
// A number is never used twice: it skips every number already used by an order or a deleted order.
function randomOrderId(extraTaken) {
  const used = new Set([...orders, ...deletedOrders].map((o) => idNumber(o.id)));
  if (extraTaken) extraTaken.forEach((k) => used.add(idNumber(k)));
  for (let digits = 4; digits <= 8; digits++) {
    // 4 digits (1000-9999); only when those run out: 5 digits, and so on
    const lo = Math.pow(10, digits - 1),
      span = 9 * lo;
    for (let i = 0; i < 300; i++) {
      const n = lo + Math.floor(Math.random() * span);
      if (!used.has(n)) return '#' + n;
    }
  }
  return '#' + Date.now();
}
function canon(v) {
  // stable text used to compare records (sorted keys; the database drops empty arrays and nulls, so
  // they are ignored)
  const clean = (x) => {
    if (Array.isArray(x)) return x.map(clean);
    if (x && typeof x === 'object') {
      const o = {};
      Object.keys(x)
        .sort()
        .forEach((k) => {
          const c = clean(x[k]);
          if (c === undefined || c === null) return;
          if (Array.isArray(c) && !c.length) return;
          if (!Array.isArray(c) && typeof c === 'object' && !Object.keys(c).length) return;
          o[k] = c;
        });
      return o;
    }
    return x;
  };
  return JSON.stringify(clean(v));
}
const arr = (x) =>
  Array.isArray(x)
    ? x
    : x && typeof x === 'object'
      ? Object.keys(x)
          .sort((a, b) => a - b)
          .map((k) => x[k])
      : [];
function fixOrder(o) {
  // the database drops empty lists: put them back so the rest of the app can rely on them
  o = JSON.parse(JSON.stringify(o));
  o.items = arr(o.items);
  o.items.forEach((it) => {
    it.addons = arr(it.addons);
  });
  return o;
}

let snap = loadStored('ll_snap', null); // what the database is known to hold (as of the last sync)
if (!snap || snap.shop !== SHOP_CODE)
  snap = { shop: SHOP_CODE, orders: {}, deleted: {}, counter: 0 };
const persistSnap = () => {
  try {
    localStorage.setItem('ll_snap', JSON.stringify(snap));
  } catch {}
};
const localWrite = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};
let firstPullDone = false,
  netOk = true,
  flushing = false,
  flushAgain = false,
  flushTimer = null,
  pullBusy = false,
  lastRev = null,
  renderPending = false;

function pendingChanges() {
  const puts = [],
    dels = [];
  [
    ['orders', orders],
    ['deleted', deletedOrders],
  ].forEach(([col, list]) => {
    const cur = {};
    list.forEach((o) => {
      cur[okey(o.id)] = o;
    });
    Object.keys(cur).forEach((k) => {
      if (snap[col][k] !== canon(cur[k])) puts.push({ col, k, body: cur[k] });
    });
    Object.keys(snap[col]).forEach((k) => {
      if (!(k in cur)) dels.push({ col, k });
    });
  });
  const st = canon({ services, addons });
  return {
    puts,
    dels,
    settings: snap.settings !== st,
    counter: nextOrderCounter > (snap.counter || 0),
  };
}
const pendingCount = () => {
  const c = pendingChanges();
  return c.puts.length + c.dels.length + statusDels.length;
}; // things waiting to be sent
function scheduleFlush() {
  clearTimeout(flushTimer);
  flushTimer = setTimeout(flush, 300);
}

// Sends what changed on this device to the database
async function flush() {
  if (!FIREBASE_DB || !firstPullDone) return;
  if (flushing) {
    flushAgain = true;
    return;
  }
  flushing = true;
  renderSyncDot();
  let wrote = false;
  try {
    const c = pendingChanges();
    for (const p of c.puts) {
      await dbSend(p.col + '/' + p.k, 'PUT', p.body);
      snap[p.col][p.k] = canon(p.body);
      wrote = true;
    }
    for (const d of c.dels) {
      await dbSend(d.col + '/' + d.k, 'DELETE');
      delete snap[d.col][d.k];
      wrote = true;
    }
    if (c.settings) {
      await dbSend('settings', 'PUT', { services, addons });
      snap.settings = canon({ services, addons });
      wrote = true;
    }
    if (c.counter) {
      await dbSend('counter', 'PUT', nextOrderCounter);
      snap.counter = nextOrderCounter;
      wrote = true;
    }
    if (wrote) {
      await dbSend('rev', 'PUT', Date.now() + '-' + Math.random().toString(36).slice(2, 7));
      netOk = true;
    } // tells the other devices to look (a successful write also proves we are online)
  } catch (err) {
    netOk = false;
  }
  persistSnap();
  flushing = false;
  renderSyncDot();
  if (flushAgain) {
    flushAgain = false;
    scheduleFlush();
  }
}

// Brings in what other devices changed
async function pullShared(force) {
  if (!FIREBASE_DB || pullBusy) return;
  pullBusy = true;
  try {
    const rev = await dbGet('rev');
    if (!force && firstPullDone && rev === lastRev) {
      netOk = true;
      return;
    }
    const [ro, rd, rc, rs] = await Promise.all([
      dbGet('orders'),
      dbGet('deleted'),
      dbGet('counter'),
      dbGet('settings'),
    ]);
    if (flushing) return; // our own write is in progress: look again next time
    mergeShared(ro || {}, rd || {}, rc, rs);
    lastRev = rev;
    firstPullDone = true;
    netOk = true;
  } catch (err) {
    netOk = false;
  } finally {
    pullBusy = false;
  }
}

function mergeShared(ro, rd, rc, rs) {
  let changed = false,
    renumbered = false;
  const rem = { orders: ro, deleted: rd };
  Object.keys(rem.deleted).forEach((k) => {
    delete rem.orders[k];
  }); // "deleted" always wins over the same record in "orders"
  const local = { orders: {}, deleted: {} };
  orders.forEach((o) => {
    local.orders[okey(o.id)] = o;
  });
  deletedOrders.forEach((o) => {
    local.deleted[okey(o.id)] = o;
  });
  const out = { orders: [], deleted: [] };
  const taken = new Set([
    ...Object.keys(rem.orders),
    ...Object.keys(rem.deleted),
    ...Object.keys(local.orders),
    ...Object.keys(local.deleted),
  ]);
  let free = Math.max(nextOrderCounter, Number(rc) || 0, ...[...taken].map((k) => idNumber(k) + 1));

  ['orders', 'deleted'].forEach((col) => {
    const keys = new Set([
      ...Object.keys(rem[col]),
      ...Object.keys(local[col]),
      ...Object.keys(snap[col]),
    ]);
    keys.forEach((k) => {
      const L = local[col][k],
        S = snap[col][k],
        R = rem[col][k] ? fixOrder(rem[col][k]) : null;
      if (R) {
        if (!L && S !== undefined) return; // removed on this device, the delete is sent next
        if (!L) {
          out[col].push(R);
          snap[col][k] = canon(R);
          changed = true;
          return;
        } // new from another device
        if (S === undefined && L.token && R.token && L.token !== R.token) {
          // two devices used the same order number
          L.id = randomOrderId(taken);
          taken.add(okey(L.id));
          out[col].push(L);
          out[col].push(R);
          snap[col][k] = canon(R);
          changed = true;
          renumbered = true;
          scanToast(
            'Order ' +
              R.id +
              " was already used by another device. This device's order was renumbered to " +
              L.id +
              '.',
          );
          return;
        }
        if (S !== undefined && S !== canon(L)) {
          out[col].push(L);
          return;
        } // edited on this device: our change is sent next
        out[col].push(R);
        snap[col][k] = canon(R);
        if (canon(L) !== canon(R)) changed = true;
      } else {
        if (!L) {
          delete snap[col][k];
          return;
        } // gone from both
        if (S !== undefined && S === canon(L)) {
          delete snap[col][k];
          changed = true;
          return;
        } // removed by another device
        out[col].push(L); // new or edited here: sent next
      }
    });
  });
  const byNew = (a, b) => (b.created || 0) - (a.created || 0) || idNumber(b.id) - idNumber(a.id);
  out.orders.sort(byNew);
  out.deleted.sort(byNew);
  if (
    changed ||
    out.orders.length !== orders.length ||
    out.deleted.length !== deletedOrders.length
  ) {
    orders = out.orders;
    deletedOrders = out.deleted;
    localWrite('ll_orders', orders);
    localWrite('ll_deleted', deletedOrders);
    changed = true;
  }
  // order counter: never lower than anything already used
  const want = Math.max(
    nextOrderCounter,
    Number(rc) || 0,
    free,
    ...[...out.orders, ...out.deleted].map((o) => idNumber(o.id) + 1),
  );
  if (want !== nextOrderCounter) {
    nextOrderCounter = want;
    localWrite('ll_counter', want);
  }
  snap.counter = Number(rc) || 0;
  // prices: the first time a device joins it takes the shop's prices; later, its own edits win
  // until sent
  if (rs && (rs.services || rs.addons)) {
    const rst = canon({ services: arr(rs.services), addons: arr(rs.addons) });
    if (snap.settings === undefined || snap.settings === canon({ services, addons })) {
      if (rst !== canon({ services, addons })) {
        services = arr(rs.services);
        addons = arr(rs.addons);
        localWrite('ll_services_v2', services);
        localWrite('ll_addons_v2', addons);
        changed = true;
      }
      snap.settings = rst;
    }
  }
  persistSnap();
  if (renumbered) {
    syncOrders(orders, false);
    syncOrders(deletedOrders, true);
  } // the customer status page gets the new number too
  if (changed) renderPending = true;
}

// Before a new order is saved: make sure its number is free in the database (another device may
// have used it)
async function claimOrder(order) {
  if (!FIREBASE_DB || !firstPullDone) return false;
  let renumbered = false;
  for (let i = 0; i < 12; i++) {
    try {
      const k = okey(order.id);
      const [a, b] = await Promise.all([dbGet('orders/' + k), dbGet('deleted/' + k)]);
      if (!(a && a.token !== order.token) && !(b && b.token !== order.token)) return renumbered;
    } catch (err) {
      return renumbered;
    } // offline: save it on this device, the number is checked when it connects
    order.id = randomOrderId();
    renumbered = true;
  }
  return renumbered;
}

let lastNet = true;
function renderSyncDot() {
  const el = document.getElementById('sync-dot');
  if (!el) return;
  const n = pendingCount();
  el.className = 'sync-dot' + (!netOk ? ' off' : flushing || n ? ' busy' : '');
  el.textContent = !netOk
    ? 'Offline · will sync later' + (n ? ' (' + n + ' waiting)' : '')
    : flushing || n
      ? 'Syncing…'
      : 'Synced';
  if (netOk !== lastNet) {
    // tell the staff once when the connection drops or comes back
    lastNet = netOk;
    scanToast(
      netOk
        ? 'Back online. Syncing…'
        : 'No internet. Orders are saved on this device and will sync later.',
    );
  }
}
function startShared() {
  if (!FIREBASE_DB) {
    const el = document.getElementById('sync-dot');
    if (el) el.style.display = 'none';
    return;
  }
  const afterPull = () => {
    if (renderPending && !document.querySelector('.modal-overlay:not(.hidden)')) {
      renderPending = false;
      renderServicesGrid();
      renderOrdersTables();
    }
    renderSyncDot();
  };
  const tick = async () => {
    await pullShared(false);
    afterPull();
    await flush();
    afterPull();
    syncOrders(orders, false);
    // customer status pages: anything that failed earlier is sent again
    syncOrders(deletedOrders, true);
    await retryStatusDeletes();
    renderSyncDot();
  };
  pullShared(true)
    .then(() => {
      afterPull();
      return flush();
    })
    .then(afterPull);
  setInterval(tick, 4000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) tick();
  });
  window.addEventListener('online', tick);
  window.addEventListener('offline', () => {
    netOk = false;
    renderSyncDot();
  });
}

// Where the customer page lives. Leave '' to use status.html next to this page,
const STATUS_PAGE_URL = '';

function orderQrText(order) {
  let base = STATUS_PAGE_URL;
  if (!base && /^https?:/.test(location.protocol)) {
    base = new URL('status.html', location.href).href;
  }
  if (base && !/^https?:\/\//i.test(base)) base = 'https://' + base;
  if (!base) return 'LL-' + order.id;

  // Live mode: short link, the page reads the order from the database in real time
  if (FIREBASE_DB && order.token) {
    return base + '?o=' + encodeURIComponent(order.id) + '&k=' + order.token;
  }

  // Fallback: details are stored inside the QR (not live)
  const p = new URLSearchParams({
    o: order.id,
    l: order.totalLoads,
    p: order.payment === 'Paid' ? 1 : 0,
    s: order.status,
    t: order.created,
  });
  if (order.customer && order.customer !== 'Walk-in') p.set('n', order.customer);
  if (orderTypes(order) !== '—') p.set('y', orderTypes(order));
  return base + '?' + p.toString();
}

function peso(n) {
  return '₱' + (Number(n) || 0).toFixed(2);
}

function calculateLine(service, weight, addonPrices, fee = 0, catIdx = 0) {
  if (service.fee) {
    const f = service.price;
    return { loads: 1, serviceTotal: f, excessFee: 0, grandTotal: f + addonPrices };
  }

  const cat = CATS[catIdx] || CATS[0];
  if (cat.piece) {
    const pcs = Math.max(1, Math.round(Number(weight) || 1));
    const t = pcs * typePrice(service, 2);
    return { loads: pcs, serviceTotal: t, excessFee: 0, grandTotal: t + addonPrices };
  }
  const cap = cat.cap;
  weight = Math.floor(Number(weight) || 0); // the .5 doesn't count (7.5 = 7, 15.5 = 15)
  let n = Math.ceil(weight / cap);
  if (n < 1) n = 1;
  if (cat.strict) {
    const t = n * typePrice(service, 1);
    return { loads: n, serviceTotal: t, excessFee: 0, grandTotal: t + addonPrices };
  }

  // 1kg allowable excess per tier (e.g. 8kg=1 load, 15kg=2 loads)
  if (n > 1) {
    const prevCapWithExcess = (n - 1) * cap + 1;
    if (weight <= prevCapWithExcess) {
      n = n - 1;
    }
  }

  const baseCap = n * cap;
  const maxLimit = baseCap + 1;
  const hasExcess = weight > baseCap && weight <= maxLimit;
  const excessFee = hasExcess && !service.noExcess ? RULES.excessFee : 0;
  const serviceTotal = n * service.price + excessFee;
  const grandTotal = serviceTotal + addonPrices;

  return {
    loads: n,
    serviceTotal,
    excessFee,
    grandTotal,
  };
}

function renderServicesGrid() {
  const container = document.getElementById('services-grid-container');
  container.innerHTML = services
    .map((s) => {
      const isAdded = cart.some((item) => item.serviceId === s.id);
      return `
      <div class="service-card ${isAdded ? 'highlight-added' : ''}" data-service-id="${s.id}">
        <div class="service-card-icon">${SERVICE_ICONS[s.id] || ''}</div>
        <h3 class="service-card-title">${s.name}</h3>
        <small style="color:var(--muted);font-size:12px;line-height:1.3;">${s.desc}</small>
        <div class="service-card-price">${peso(s.price)}</div>
      </div>
    `;
    })
    .join('');

  container.querySelectorAll('.service-card').forEach((card) => {
    card.onclick = () => {
      const sId = card.dataset.serviceId;
      openTypeChooser(sId);
    };
  });

  updateCartBadge();
}

function updateCartBadge() {
  const btn = document.getElementById('btn-current-order');
  const countBadge = document.getElementById('cart-badge-count');
  if (cart.length > 0) {
    btn.style.display = 'inline-flex';
    countBadge.textContent = cart.length;
  } else {
    btn.style.display = 'none';
  }
}

let activeCat = 0;
const activeCap = () => CATS[activeCat].cap;
const isPiece = () => !!CATS[activeCat].piece;

let pendingServiceId = null;
const TYPE_ICONS = [
  SERVICE_ICONS.fo,
  '<svg viewBox="0 0 24 24"><path d="M7 3h10l1 18h-4.5L12 10l-1.5 11H6z"/><path d="M7 7h10"/></svg>',
  '<svg viewBox="0 0 24 24"><path d="M5 2.5h9a1.5 1.5 0 0 1 1.5 1.5v7.5a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 11.5V4A1.5 1.5 0 0 1 5 2.5z"/><path d="M6 5.5h.01M9 5.5h.01M12 5.5h.01M6 8.5h.01M9 8.5h.01M6 11.2h.01"/><path style="fill:#fff" d="M12 7h8.5a1.5 3 0 0 1 0 6H12z"/><ellipse style="fill:#fff" cx="12" cy="10" rx="1.5" ry="3"/><rect x="3" y="14.2" width="18" height="2.6" rx="1.3"/><rect x="3" y="17" width="18" height="2.6" rx="1.3"/><rect x="3" y="19.8" width="18" height="2.6" rx="1.3"/></svg>',
];
function openTypeChooser(serviceId) {
  const s = services.find((x) => x.id === serviceId) || services[0];
  pendingServiceId = s.id;
  document.getElementById('type-service-name').textContent = s.name;
  const box = document.getElementById('type-options');
  box.innerHTML = CATS.map(
    (c, i) => `
    <div class="service-card" data-type="${i}">
      <div class="service-card-icon">${TYPE_ICONS[i]}</div>
      <h3 class="service-card-title">${c.name}</h3>
      <div class="service-card-price">${peso(typePrice(s, i))}</div>
    </div>`,
  ).join('');
  box.querySelectorAll('[data-type]').forEach(
    (b) =>
      (b.onclick = () => {
        closeModal('modal-type');
        openServiceWeighModal(pendingServiceId, Number(b.dataset.type));
      }),
  );
  openModal('modal-type');
}
document.getElementById('btn-type-back').onclick = () => closeModal('modal-type');

function syncServiceModal() {
  const s = activeService;
  const isWash = s.name.includes('Wash');

  const catBox = document.getElementById('modal-cat-box');
  catBox.innerHTML = `<span class="type-chip">${CATS[activeCat].name}</span>`;

  document.getElementById('modal-weight-box').style.display = s.fee ? 'none' : 'block';
  document.getElementById('modal-fee-box').style.display = 'none';
  document.getElementById('modal-addons-box').style.display = isWash ? 'block' : 'none';
  if (!isWash) {
    addons.forEach((a) => (addonQtys[a.name] = 0));
    renderModalAddons();
  }

  const piece = isPiece();
  const strict = !!CATS[activeCat].strict;
  document.getElementById('modal-weight-box').querySelector('label').textContent = piece
    ? 'NUMBER OF PIECES'
    : 'WEIGHT (KG)';
  const inp = document.getElementById('dial-weight-input');
  inp.step = piece ? 1 : 0.5;
  inp.min = piece ? 1 : 0.5;
  document.getElementById('modal-cap-hint').textContent = piece
    ? `${peso(typePrice(s, 2))} per piece`
    : strict
      ? `${activeCap()} kg per load. Anything over ${activeCap()} kg counts as another load.`
      : `${activeCap()} kg per standard load. Up to 1 kg excess allowed (+${peso(RULES.excessFee)}); beyond that the laundry is split into more loads.`;
  document.getElementById('modal-service-desc').textContent = piece
    ? `${CATS[activeCat].name} · ${peso(typePrice(s, 2))} per piece`
    : `${CATS[activeCat].name} · ${peso(typePrice(s, activeCat))} per load · ${activeCap()} kg max`;
  s.noExcess
    ? `${activeCap()} kg per load · up to 1 kg over still counts as one load (no excess charge); beyond that it is split into more loads.`
    : `${activeCap()} kg per standard load. Up to 1 kg excess allowed (+${peso(RULES.excessFee)}); beyond that the laundry is split into more loads.`;
  document.getElementById('modal-service-desc').textContent = s.fee
    ? `Fixed rate ${peso(s.price)}`
    : `Base: ${peso(s.price)} per load · ${activeCap()} kg standard`;
  recalculateModal();
}

function openServiceWeighModal(serviceId, catIdx = 0) {
  activeService = services.find((s) => s.id === serviceId) || services[0];
  activeCat = catIdx;
  activeKg = activeCap();
  addonQtys = {};
  addons.forEach((a) => (addonQtys[a.name] = 0));

  document.getElementById('modal-service-name').textContent = activeService.name;
  document.getElementById('dial-weight-input').value = isPiece() ? '1' : activeKg.toFixed(1);

  // New order starts with an empty name; an order in progress keeps (and locks) its customer
  const nameInput = document.getElementById('modal-cust-name');
  nameInput.value = cart.length ? cart[0].customer : '';
  nameInput.readOnly = cart.length > 0;
  const fee = document.getElementById('modal-fee-input');
  fee.min = RULES.foldMin;
  fee.max = RULES.foldMax;
  fee.value = RULES.foldMin;

  renderModalAddons();
  syncServiceModal();
  openModal('modal-service');
}

function renderModalAddons() {
  const container = document.getElementById('modal-addons-list');
  container.innerHTML = addons
    .map(
      (a, i) => `
    <div class="addon-row">
      <div>
        <b style="font-size:14px;">${a.name}</b>
        <small style="color:var(--muted);display:block;">${peso(a.price)} per ${a.unit}</small>
      </div>
      <div class="addon-stepper">
        <button type="button" class="addon-step-btn" data-addon-dec="${a.name}">−</button>
        <span style="font-weight:800;font-size:15px;min-width:20px;text-align:center;" id="addon-qty-${i}">${addonQtys[a.name] || 0}</span>
        <button type="button" class="addon-step-btn" data-addon-inc="${a.name}">+</button>
      </div>
    </div>
  `,
    )
    .join('');

  container.querySelectorAll('[data-addon-dec]').forEach((b) => {
    b.onclick = () => {
      const name = b.dataset.addonDec;
      addonQtys[name] = Math.max(0, (addonQtys[name] || 0) - 1);
      renderModalAddons();
      recalculateModal();
    };
  });
  container.querySelectorAll('[data-addon-inc]').forEach((b) => {
    b.onclick = () => {
      const name = b.dataset.addonInc;
      addonQtys[name] = (addonQtys[name] || 0) + 1;
      renderModalAddons();
      recalculateModal();
    };
  });
}

function recalculateModal() {
  document.getElementById('dial-weight-input').style.borderColor = '';
  const w = parseFloat(document.getElementById('dial-weight-input').value) || activeKg;
  const fee = parseFloat(document.getElementById('modal-fee-input').value) || RULES.foldMin;
  let addTotal = 0;
  addons.forEach((a) => {
    addTotal += (addonQtys[a.name] || 0) * a.price;
  });

  const calc = calculateLine(activeService, w, addTotal, fee, activeCat);
  document.getElementById('summary-loads').textContent = activeService.fee
    ? 'Folding fee'
    : `${calc.loads} ${calc.loads === 1 ? 'Load' : 'Loads'}${calc.excessFee ? ' (+' + peso(calc.excessFee) + ' excess)' : ''}`;
  document.getElementById('summary-service-fee').textContent = peso(calc.serviceTotal);
  document.getElementById('summary-addons-fee').textContent = peso(addTotal);
  document.getElementById('summary-total-calc').textContent = peso(calc.grandTotal);

  return calc;
}

// Weight Dial controls
document.getElementById('dial-minus').onclick = () => {
  const el = document.getElementById('dial-weight-input');
  const p = isPiece(),
    step = p ? 1 : 0.5;
  el.value = Math.max(step, (parseFloat(el.value) || 0) - step).toFixed(p ? 0 : 1);
  recalculateModal();
};
document.getElementById('dial-plus').onclick = () => {
  const el = document.getElementById('dial-weight-input');
  const p = isPiece(),
    step = p ? 1 : 0.5;
  el.value = Math.min(60, (parseFloat(el.value) || 0) + step).toFixed(p ? 0 : 1);
  recalculateModal();
};
document.getElementById('dial-weight-input').oninput = recalculateModal;
document.getElementById('modal-fee-input').oninput = recalculateModal;

function weightProblem() {
  // TEST: block empty, zero, negative or too-large weights
  if (activeService.fee) return '';
  const el = document.getElementById('dial-weight-input'),
    v = parseFloat(el.value);
  const bad = (msg) => {
    el.style.borderColor = '#e24b3c';
    el.focus();
    scanToast(msg);
    return msg;
  };
  if (!(v > 0))
    return bad(
      isPiece() ? 'Enter the number of pieces (at least 1).' : 'Enter a weight above 0 kg.',
    );
  if (v > 60) return bad('The maximum is 60.');
  return '';
}
function collectCurrentItem() {
  const s = activeService;
  const w = s.fee ? 0 : parseFloat(document.getElementById('dial-weight-input').value) || activeKg;
  const fee = parseFloat(document.getElementById('modal-fee-input').value) || RULES.foldMin;
  const custName = document.getElementById('modal-cust-name').value.trim() || 'Walk-in';
  let addTotal = 0;
  const pickedAddons = [];
  addons.forEach((a) => {
    const q = addonQtys[a.name] || 0;
    if (q > 0) {
      addTotal += q * a.price;
      pickedAddons.push({ name: a.name, qty: q, price: a.price * q });
    }
  });
  const calc = calculateLine(s, w, addTotal, fee, activeCat);

  return {
    serviceId: s.id,
    name: `${s.name} · ${CATS[activeCat].name}`,
    piece: isPiece(),
    weight: w,
    loads: calc.loads,
    price: calc.grandTotal,
    addons: pickedAddons,
    customer: custName,
  };
}

// Screen 4 "ADD MORE" button (PDF Page 4 & 5)
document.getElementById('btn-modal-addmore').onclick = async () => {
  if (weightProblem()) return;
  // ask first: "Are you sure you want to add more service?"
  const p = askYesNo('Add more service?');
  const yes = document.getElementById('btn-yesno-yes'),
    no = document.getElementById('btn-yesno-no'),
    ttl = document.getElementById('yesno-title');
  const keep = [yes.textContent, no.textContent, yes.style.background, ttl.style.color];
  yes.textContent = 'YES';
  no.textContent = 'NO';
  yes.style.background = '';
  ttl.style.color = 'var(--primary-dark)';
  const ok = await p;
  yes.textContent = keep[0];
  no.textContent = keep[1];
  yes.style.background = keep[2];
  ttl.style.color = keep[3];
  if (!ok) return;
  const item = collectCurrentItem();
  cart.push(item);
  closeModal('modal-service');
  renderServicesGrid();
  if (window.ezWeighOpen) window.ezWeighOpen(); // back to the weighing scale for the next laundry
};

// Screen 4 "PLACE ORDER" button (PDF Page 4)
document.getElementById('btn-modal-placeorder').onclick = () => {
  if (weightProblem()) return;
  const item = collectCurrentItem();
  cart.push(item);
  closeModal('modal-service');
  renderServicesGrid();
  window.cameFromPlaceOrder = true;
  openPaymentModal();
};

// Top Header "CURRENT ORDER" click
document.getElementById('btn-current-order').onclick = () => {
  if (cart.length === 0) return;
  window.cameFromPlaceOrder = false;
  openPaymentModal();
};

function openPaymentModal() {
  const subtotal = cart.reduce((sum, item) => sum + item.price, 0);
  document.getElementById('checkout-subtotal-display').textContent = peso(subtotal);

  const lines = cart
    .map(
      (it, idx) => `
    <div class="co-row"><span>NO. ${idx + 1} | ${it.name} (${it.weight ? it.weight + (it.piece ? ' pc · ' : 'kg · ') : ''}${it.loads} load) - ${peso(it.price)}</span><button type="button" class="co-del" data-idx="${idx}" aria-label="Remove this service"><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button></div>
  `,
    )
    .join('');
  document.getElementById('checkout-order-summary-lines').innerHTML = lines;

  openModal('modal-payment');
}

// Remove one service from the checkout list (for when the wrong service was tapped)
document.getElementById('checkout-order-summary-lines').onclick = async (e) => {
  const b = e.target.closest('.co-del');
  if (!b) return;
  const it = cart[+b.dataset.idx];
  if (!it) return;
  if (!(await askYesNo('Remove this service?', it.name + ' - ' + peso(it.price)))) return;
  cart.splice(+b.dataset.idx, 1);
  window.cameFromPlaceOrder = false; // so the back arrow won't remove another item
  if (!cart.length) {
    closeModal('modal-payment'); // nothing left: back to the services page
    renderServicesGrid();
    return;
  }
  renderServicesGrid();
  openPaymentModal(); // redraws the list, numbering and subtotal
};

document.getElementById('btn-pay-on-claim').onclick = () => {
  proceedPayment(false);
};
document.getElementById('btn-pay-now').onclick = () => {
  proceedPayment(true);
};

// true: an order starts as "Processing" when its receipt is printed
// false: it starts as "Received" and staff move it forward themselves
const START_PROCESSING_ON_PRINT = false;

// Opens the customer receipt (with its QR) for an order that is already saved.
// Printing it again only reprints the slip, it does not create the order again.
let reprintMode = false;
function openSavedOrderQr(order, withTags) {
  // withTags: same steps as a new order (customer receipt, then the staff bag tags)
  reprintMode = !withTags;
  pendingOrderForReceipt = order;
  closeModal('modal-scan');
  startScanTimer(); // the scan highlight countdown starts now
  showCustomerReceipt(order);
}
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-qr-order]');
  if (!btn) return;
  const o = orders.find((x) => x.id === btn.dataset.qrOrder);
  if (o) openSavedOrderQr(o, true);
});

function proceedPayment(isPaidNow) {
  reprintMode = false;
  closeModal('modal-payment');
  const subtotal = cart.reduce((sum, it) => sum + it.price, 0);
  const totalLoads = cart.reduce((sum, it) => sum + it.loads, 0);
  const custName = cart[0]?.customer || 'Walk-in';

  // The order is only prepared here. It is saved to the Orders page when the receipt is printed.
  const newOrder = {
    id: randomOrderId(),
    customer: custName,
    subtotal: subtotal,
    payment: isPaidNow ? 'Paid' : 'Unpaid',
    status: 'Received',
    items: [...cart],
    totalLoads: totalLoads,
    token: makeToken(),
    created: Date.now(),
  };

  pendingOrderForReceipt = newOrder;
  showCustomerReceipt(newOrder);
}

function showCustomerReceipt(order) {
  // the right arrow (next: bag tags) works once the order is saved, so the order can't be skipped
  // past its receipt
  const nextBtn = document.getElementById('btn-receipt-next');
  nextBtn.disabled = !orders.some((o) => o.token === order.token);
  nextBtn.title = nextBtn.disabled ? 'Print the customer receipt first' : 'Next: bag tags';
  // no checkout to go back to when reopening a saved order
  document.getElementById('btn-receipt-back').style.display = reprintMode ? 'none' : '';
  const d = new Date(order.created);
  document.getElementById('cr-date').textContent = d.toLocaleDateString('en-PH');
  document.getElementById('cr-time').textContent = d.toLocaleTimeString('en-PH', {
    hour: '2-digit',
    minute: '2-digit',
  });
  document.getElementById('cr-cust-name').textContent = order.customer;
  document.getElementById('cr-claim-no').textContent = order.id;
  document.getElementById('cr-subtotal').textContent = peso(order.subtotal);
  document.getElementById('cr-loads').textContent = order.totalLoads;
  document.getElementById('cr-pay-status').textContent = `[ ${order.payment.toUpperCase()} ]`;

  const itemsHtml = order.items
    .map(
      (it, idx) => `
    <div>NO. ${idx + 1} | ${it.name} ${it.addons.length ? '(' + it.addons.map((a) => a.name).join(', ') + ')' : ''} | ${it.loads} LOADS | ${peso(it.price)}</div>
  `,
    )
    .join('');
  document.getElementById('cr-items-list').innerHTML = itemsHtml;

  // Render centered QR
  const qrBox = document.getElementById('cr-qr-code');
  qrBox.innerHTML = '';
  qrBox.dataset.qr = orderQrText(order); // the printer redraws this QR sharper
  new QRCode(qrBox, {
    text: orderQrText(order),
    width: 160,
    height: 160,
    colorDark: '#000000',
    colorLight: '#ffffff',
    correctLevel: QRCode.CorrectLevel.M,
  });

  openModal('modal-cust-receipt');
}

// ---- Receipt printer helper (auto-cut) -------------------------------------
// If the small print helper program is running on this computer, receipts are sent to it
// as pictures and printed + cut. If it is not running, normal browser printing is used.
const PRINT_HELPER_URL = 'http://127.0.0.1:5000';
// ---- Receipt size settings (change these two numbers) ----
// RECEIPT_CSS_WIDTH: smaller number = bigger text on the paper (360 = a bit smaller than before,
// 320 = previous size, 280 = bigger)
// QR_PRINT_DOTS: size of the QR code in printer dots (384 = full paper width). Bigger = easier to
// scan.
const RECEIPT_CSS_WIDTH = 360;
const QR_PRINT_DOTS = 264;
let helperCache = { at: 0, info: null };
async function helperInfo() {
  if (Date.now() - helperCache.at < 5000) return helperCache.info;
  let info = null;
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 1500);
    const r = await fetch(PRINT_HELPER_URL + '/ping', { signal: ctl.signal });
    clearTimeout(t);
    const j = r.ok ? await r.json() : null;
    if (j && j.ok) info = j;
  } catch (e) {
    info = null;
  }
  helperCache = { at: Date.now(), info };
  return info;
}
// Printed slips are made shorter than the on-screen receipt: tighter gaps, smaller logo (screen is
// not changed).
// Change the numbers below to make the paper longer or shorter (all in CSS pixels; 1 px is about
// 0.2 mm on paper).
const PRINT_SLIM_CSS =
  '.receipt-logo-wrap{width:44px!important;height:44px!important;margin-bottom:2px!important;}' +
  '.receipt-items-table{padding:5px 0!important;margin:5px 0!important;}' +
  '.receipt-paper p{margin:3px 0 1px!important;}' +
  '.receipt-claim-num{margin:2px 0!important;}' +
  '.receipt-paper:not(#customer-receipt-paper) p{display:none!important;}' + // bag tags: no "Scan the QR" line (saves paper)
  '.receipt-paper>div[style*="space-between"]{margin-top:3px!important;margin-bottom:2px!important;}';
// Redraws each QR so every square is a whole number of printer dots (sharp edges, easy to scan)
function sharpQr(copy, dots) {
  const k = dots / RECEIPT_CSS_WIDTH;
  copy.querySelectorAll('[data-qr]').forEach((box) => {
    const text = box.dataset.qr;
    const probe = new QRCode(document.createElement('div'), {
      text,
      width: 100,
      height: 100,
      correctLevel: QRCode.CorrectLevel.M,
    });
    const n = probe._oQRCode.getModuleCount();
    const m = Math.max(2, Math.floor(QR_PRINT_DOTS / n)); // printer dots per square
    const side = n * m;
    box.innerHTML = '';
    new QRCode(box, {
      text,
      width: side,
      height: side,
      colorDark: '#000000',
      colorLight: '#ffffff',
      correctLevel: QRCode.CorrectLevel.M,
    });
    box.querySelectorAll('canvas, img').forEach((x) => {
      x.style.width = side / k + 'px';
      x.style.height = side / k + 'px';
    });
    box.style.padding = 6 / k + 'px'; // small white border (the blank paper around it is white too)
    box.style.margin = '2px auto 0';
  });
}
// ---- "Printing..." screen: blocks every touch while a print is running, so a second tap can't
// print twice ----
let printBusy = false;
function showPrintBusy() {
  let el = document.getElementById('print-busy');
  if (!el) {
    const css = document.createElement('style');
    css.textContent =
      '#print-busy{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:rgba(8,38,78,.62);touch-action:none;}' +
      '#print-busy .pb-card{background:#fff;border-radius:22px;padding:30px 44px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.35);max-width:86vw;}' +
      '#print-busy .pb-spin{width:54px;height:54px;margin:0 auto 16px;border:6px solid #cfe6fb;border-top-color:#1877c9;border-radius:50%;animation:pbspin .9s linear infinite;}' +
      '#print-busy b{display:block;font-size:22px;color:#0b3d75;margin-bottom:6px;}#print-busy span{font-size:14px;color:#5b6b7e;}' +
      '@keyframes pbspin{to{transform:rotate(360deg)}}@media print{#print-busy{display:none!important}}';
    document.head.appendChild(css);
    el = document.createElement('div');
    el.id = 'print-busy';
    el.innerHTML =
      '<div class="pb-card"><div class="pb-spin"></div><b>Printing, please wait...</b><span>Do not press anything until the paper is cut.</span></div>';
    ['click', 'pointerdown', 'touchstart'].forEach((ev) =>
      el.addEventListener(
        ev,
        (e) => {
          e.stopPropagation();
          e.preventDefault();
        },
        true,
      ),
    );
    document.body.appendChild(el);
  }
  el.style.display = 'flex';
}
function hidePrintBusy() {
  const el = document.getElementById('print-busy');
  if (el) el.style.display = 'none';
}
async function printReceipts(selectors, extraEls) {
  if (printBusy) return true; // a print is already running: ignore the extra tap
  printBusy = true;
  showPrintBusy();
  const t0 = Date.now();
  try {
    return await printReceiptsNow(selectors, extraEls);
  } finally {
    const left = 3000 - (Date.now() - t0); // keep the screen up at least 3 seconds
    if (left > 0) await new Promise((r) => setTimeout(r, left));
    hidePrintBusy();
    printBusy = false;
  }
}
async function printReceiptsNow(selectors, extraEls) {
  const info = typeof html2canvas === 'function' ? await helperInfo() : null;
  if (info) {
    try {
      const images = [];
      const groups = extraEls ? [extraEls] : selectors.map((sel) => document.querySelectorAll(sel));
      for (const els of groups) {
        for (const el of els) {
          // photograph a copy of the receipt at RECEIPT_CSS_WIDTH, then print it
          const box = document.createElement('div');
          box.style.cssText =
            'position:fixed;left:-10000px;top:0;width:' + RECEIPT_CSS_WIDTH + 'px;background:#fff;';
          box.innerHTML = '<style>' + PRINT_SLIM_CSS + '</style>';
          const copy = el.cloneNode(true);
          copy.style.cssText +=
            ';width:' +
            RECEIPT_CSS_WIDTH +
            'px;max-width:none;margin:0;box-shadow:none;border:none;border-radius:0;padding:4px 8px 0;'; // printed slip: no frame, tight margins (less paper, faster)
          box.appendChild(copy);
          document.body.appendChild(box);
          sharpQr(copy, info.dots);
          try {
            const cv = await html2canvas(copy, {
              scale: info.dots / RECEIPT_CSS_WIDTH,
              backgroundColor: '#ffffff',
              useCORS: true,
              logging: false,
            });
            images.push(cv.toDataURL('image/png'));
          } finally {
            box.remove();
          }
        }
      }
      if (images.length) {
        const r = await fetch(PRINT_HELPER_URL + '/print', {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain' },
          body: JSON.stringify({ images }),
        });
        if (!r.ok) throw new Error('printer helper answered ' + r.status);
        return true;
      }
    } catch (e) {
      helperCache = { at: 0, info: null };
      console.warn('Printer helper:', e);
      scanToast('Printer helper problem - using normal printing');
    }
  }
  window.print();
  return false;
}

// "PRINT CUSTOMER RECEIPT" -> Print & advance to Employee Slips (PDF Page 7 & 8)
let printingReceipt = false;
document.getElementById('btn-print-cust-receipt').onclick = async () => {
  const order = pendingOrderForReceipt;
  if (!order || printingReceipt) return;
  printingReceipt = true;
  try {
    // First print = the order becomes real: save it to the Orders page (and sync it online)
    if (!orders.some((o) => o.token === order.token)) {
      order.status = START_PROCESSING_ON_PRINT ? 'Processing' : 'Received';
      // the number was taken by another device: the receipt shows the new number and QR
      if (await claimOrder(order)) showCustomerReceipt(order);
      orders.unshift(order);
      nextOrderCounter = Math.max(nextOrderCounter, idNumber(order.id) + 1);
      saveStored('ll_counter', nextOrderCounter);
      saveStored('ll_orders', orders);
      cart = [];
      renderServicesGrid();
      renderOrdersTables();
    }

    await printReceipts(['#customer-receipt-paper']);
    closeModal('modal-cust-receipt');
    if (reprintMode) {
      reprintMode = false;
      return;
    } // reprint of a saved order: no employee slips
    showEmployeeReceipts(order);
  } finally {
    printingReceipt = false;
  }
};

// Back arrow on checkout: return to the services page (the order stays in CURRENT ORDER)
document.getElementById('btn-payment-back').onclick = () => {
  closeModal('modal-payment');
  // came from PLACE ORDER: go back to the service pop-up (Add another service / Place order)
  if (window.cameFromPlaceOrder && cart.length) {
    window.cameFromPlaceOrder = false;
    cart.pop(); // take the item back out; it is added again when they choose
    updateCartBadge();
    openModal('modal-service');
  }
};

// Right arrow on the customer receipt: go to the staff bag tags without printing
document.getElementById('btn-receipt-next').onclick = () => {
  const o = pendingOrderForReceipt;
  if (!o || !orders.some((x) => x.token === o.token)) return;
  closeModal('modal-cust-receipt');
  showEmployeeReceipts(o);
};

// Back arrow on the customer receipt: return to checkout (nothing has been saved yet)
document.getElementById('btn-receipt-back').onclick = () => {
  const o = pendingOrderForReceipt;
  closeModal('modal-cust-receipt');
  // already printed and saved: just close
  if (!o || orders.some((x) => x.token === o.token)) return;
  pendingOrderForReceipt = null;
  openPaymentModal(); // the cart is still there
};

// Back arrow on the employee slips: return to the customer receipt
document.getElementById('btn-emp-back').onclick = () => {
  reprintMode = false;
  closeModal('modal-emp-receipt');
  if (pendingOrderForReceipt) showCustomerReceipt(pendingOrderForReceipt);
};

let employeeSlips = [];
function showEmployeeReceipts(order) {
  employeeSlips = [];
  let slipCount = 1;
  const totalSlips = order.items.reduce((sum, it) => sum + it.loads, 0);
  order.items.forEach((it) => {
    for (let l = 0; l < it.loads; l++) {
      employeeSlips.push({
        slipTag:
          totalSlips === 1 ? `${order.id}` : `${order.id}-${String(slipCount).padStart(2, '0')}`,
        serviceName: it.name,
        addonsText: it.addons.map((a) => a.name).join(', '),
        price: it.price / it.loads,
        orderId: order.id,
        qrText: orderQrText(order),
      });
      slipCount++;
    }
  });

  slipCarouselIndex = 0;
  renderEmployeeSlipsPage();
  openModal('modal-emp-receipt');
}

// One bag tag (n = its position, starting at 0). Used for the screen and for printing every tag.
function slipMarkup(slip, n) {
  const attr = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  return `
    <div class="receipt-paper" style="text-align:center;">
      <b style="font-size:32px;line-height:1.1;font-family:'JetBrains Mono',monospace;letter-spacing:1px;display:block;margin-bottom:4px;">${slip.slipTag}</b>
      <div class="receipt-items-table" style="font-size:12px;margin:6px 0;padding:6px 0;">
        <div style="margin:0;">NO. ${n + 1} | ${slip.serviceName} ${slip.addonsText ? '(' + slip.addonsText + ')' : ''} | 1 LOADS | ${peso(slip.price)}</div>
      </div>
      <p style="font-size:11px;margin:6px 0 2px;">Scan the QR code to check your laundry status.</p>
      <div class="receipt-qr-center" id="emp-qr-${n}" data-qr="${attr(slip.qrText)}"></div>
    </div>
  `;
}

function renderEmployeeSlipsPage() {
  const container = document.getElementById('employee-slips-container');
  const navBar = document.getElementById('carousel-nav-bar');
  const total = employeeSlips.length;

  // Max 2 receipts per page
  const pageItems = employeeSlips.slice(slipCarouselIndex, slipCarouselIndex + 2);
  container.classList.toggle('single', pageItems.length === 1);
  container.classList.toggle('single', pageItems.length === 1);

  container.innerHTML = pageItems
    .map((slip, i) => slipMarkup(slip, slipCarouselIndex + i))
    .join('');

  // Render identical QR code as requested in PDF Page 8 ("SAME LANG SILA LAHAT NG QR")
  pageItems.forEach((slip, i) => {
    const el = document.getElementById(`emp-qr-${slipCarouselIndex + i}`);
    if (el) {
      el.dataset.qr = slip.qrText;
      new QRCode(el, {
        text: slip.qrText,
        width: 130,
        height: 130,
        colorDark: '#000000',
        colorLight: '#ffffff',
        correctLevel: QRCode.CorrectLevel.M,
      });
    }
  });

  if (total > 2) {
    navBar.style.display = 'flex';
    const end = Math.min(total, slipCarouselIndex + 2);
    document.getElementById('slip-page-indicator').textContent =
      `Slips ${slipCarouselIndex + 1}–${end} of ${total}`;
    document.getElementById('slip-prev-btn').disabled = slipCarouselIndex === 0;
    document.getElementById('slip-next-btn').disabled = slipCarouselIndex + 2 >= total;
  } else {
    navBar.style.display = 'none';
  }
}

document.getElementById('slip-prev-btn').onclick = () => {
  if (slipCarouselIndex > 0) {
    slipCarouselIndex -= 2;
    renderEmployeeSlipsPage();
  }
};
document.getElementById('slip-next-btn').onclick = () => {
  if (slipCarouselIndex + 2 < employeeSlips.length) {
    slipCarouselIndex += 2;
    renderEmployeeSlipsPage();
  }
};

document.getElementById('btn-print-emp-receipt').onclick = async () => {
  // every bag tag is printed (not only the 2 on the screen); each one is cut separately
  const all = employeeSlips.map((slip, n) => {
    const d = document.createElement('div');
    d.innerHTML = slipMarkup(slip, n);
    return d.firstElementChild;
  });
  const viaHelper = await printReceipts([], all);
  if (!viaHelper && employeeSlips.length > 2)
    scanToast(
      'Browser printing prints the 2 tags on screen. Press Next and print again for the rest.',
    );
  closeModal('modal-emp-receipt');
  renderOrdersTables();
};

// When close button '✕' is clicked on service modal or payment modal with active cart
document.querySelectorAll('[data-close-modal]').forEach((b) => {
  b.onclick = () => {
    const target = b.dataset.closeModal;
    if ((target === 'service' || target === 'payment') && cart.length > 0) {
      openModal('modal-cancel-confirm');
    } else {
      closeModal(`modal-${target}`);
    }
  };
});

document.getElementById('btn-confirm-cancel-order').onclick = () => {
  cart = [];
  closeModal('modal-cancel-confirm');
  closeModal('modal-service');
  closeModal('modal-payment');
  renderServicesGrid();
};
document.getElementById('btn-keep-order').onclick = () => {
  closeModal('modal-cancel-confirm');
};

// Deleting an order asks for confirmation first
let deleteConfirmOrderId = null;

function askDeleteConfirm(order) {
  deleteConfirmOrderId = order.id;
  document.getElementById('confirm-delete-detail').textContent =
    `${order.id} · ${order.customer} · ${peso(order.subtotal)}\nIt will move to the Deleted page and can't be restored.`;
  openModal('modal-confirm-delete');
}

function cancelDeleteConfirm() {
  closeModal('modal-confirm-delete');
}

document.getElementById('btn-confirm-delete-no').onclick = cancelDeleteConfirm;
document.getElementById('btn-confirm-delete-back').onclick = cancelDeleteConfirm;
document.getElementById('btn-confirm-delete-yes').onclick = () => {
  const idx = orders.findIndex((x) => x.id === deleteConfirmOrderId);
  closeModal('modal-confirm-delete');
  if (idx !== -1 && orders[idx].status === 'Received') {
    const removed = orders.splice(idx, 1)[0];
    deletedOrders.unshift(removed);
    saveStored('ll_orders', orders);
    saveStored('ll_deleted', deletedOrders);
  }
  renderOrdersTables();
};

// Status changes ask for confirmation first (Orders and Completed tabs)
let statusConfirmOrderId = null;
let statusConfirmValue = '';

function askStatusConfirm(order, newStatus) {
  statusConfirmOrderId = order.id;
  statusConfirmValue = newStatus;
  document.getElementById('confirm-status-title').textContent = `Change status to "${newStatus}"?`;
  document.getElementById('confirm-status-detail').textContent =
    `${order.id} · ${order.customer}\n${order.status} → ${newStatus}`;
  openModal('modal-confirm-status');
}

function cancelStatusConfirm() {
  closeModal('modal-confirm-status');
  renderOrdersTables(); // puts the dropdown back to the real value
}

document.getElementById('btn-confirm-status-no').onclick = cancelStatusConfirm;
document.getElementById('btn-confirm-status-back').onclick = cancelStatusConfirm;
document.getElementById('btn-confirm-status-yes').onclick = () => {
  const target = orders.find((x) => x.id === statusConfirmOrderId);
  closeModal('modal-confirm-status');
  if (target) {
    target.status = statusConfirmValue;
    saveStored('ll_orders', orders);
  }
  renderOrdersTables();
};

// Payment changes in the Orders tab always ask for confirmation first
let payConfirmOrderId = null;
let payConfirmValue = '';

function askPaymentConfirm(order, newValue) {
  payConfirmOrderId = order.id;
  payConfirmValue = newValue;
  const makePaid = newValue === 'Paid';
  document.getElementById('confirm-pay-title').textContent = makePaid
    ? 'Did the customer really pay?'
    : 'Mark this order as unpaid?';
  document.getElementById('confirm-pay-detail').textContent =
    `${order.id} · ${order.customer} · ${peso(order.subtotal)}`;
  document.getElementById('btn-confirm-pay-no').textContent = makePaid
    ? 'NO, NOT YET'
    : 'NO, KEEP AS PAID';
  document.getElementById('btn-confirm-pay-yes').textContent = makePaid
    ? 'YES, PAID'
    : 'YES, MARK UNPAID';
  openModal('modal-confirm-pay');
}

function cancelPaymentConfirm() {
  closeModal('modal-confirm-pay');
  renderOrdersTables(); // puts the dropdown back to the real value
}

document.getElementById('btn-confirm-pay-no').onclick = cancelPaymentConfirm;
document.getElementById('btn-confirm-pay-back').onclick = cancelPaymentConfirm;
document.getElementById('btn-confirm-pay-yes').onclick = () => {
  const target = orders.find((x) => x.id === payConfirmOrderId);
  closeModal('modal-confirm-pay');
  if (target) {
    target.payment = payConfirmValue;
    saveStored('ll_orders', orders);
  }
  renderOrdersTables();
};

// Laundry type(s) of an order, read from each item's name ("Wash only · Heavyweight")
function orderTypes(o) {
  const types = [];
  (o.items || []).forEach((it) => {
    const t = (it.name || '').split(' · ')[1];
    if (t && !types.includes(t)) types.push(t);
  });
  return types.length ? types.join(', ') : '—';
}

// Table pages: show 10 rows at a time with Previous / Next below the table.
// A search box above each table filters the rows by order number first.
const PAGE_SIZE = 10;
const tablePage = { orders: 1, completed: 1, deleted: 1 };
const tableSearch = { orders: '', completed: '', deleted: '' };
const TABLE_IDS = {
  orders: 'orders-table-body',
  completed: 'completed-table-body',
  deleted: 'deleted-table-body',
};
// Skeleton loading: grey shimmering shapes for a short moment (at least minMs, until done() says
// so, at most maxMs)
function skeletonOn(el) {
  if (el) el.classList.add('is-skeleton');
}
function skeletonOff(el) {
  if (el) el.classList.remove('is-skeleton');
}
async function skeletonWhile(el, work, minMs = 450, maxMs = 2000) {
  skeletonOn(el);
  const t0 = Date.now();
  try {
    await Promise.race([Promise.resolve().then(work), new Promise((r) => setTimeout(r, maxMs))]);
  } catch (e) {}
  const left = minMs - (Date.now() - t0);
  if (left > 0) await new Promise((r) => setTimeout(r, left));
  skeletonOff(el);
}

// Status buttons above the Orders and Completed tables (a Claimed order always sits in COMPLETED,
// so ORDERS has no Claimed button)
const STATUS_CHIPS = {
  orders: ['All', 'Received', 'Processing', 'For Pick-up'],
  completed: ['All', 'For Pick-up', 'Claimed'],
};
const statusFilter = { orders: 'All', completed: 'All' };
let jumpToScanned = false; // set by handleScan so the table opens on the page of the scanned order

function paginateTables() {
  const norm = (s) => String(s).replace(/^#/, '').trim().toLowerCase();
  Object.keys(TABLE_IDS).forEach((tab) => {
    const tbody = document.getElementById(TABLE_IDS[tab]);
    // remove blank filler rows from the last refresh
    tbody.querySelectorAll('.pad-row').forEach((r) => r.remove());
    const allRows = Array.from(tbody.children);

    // search box (created once, placed in the heading bar)
    let box = document.getElementById('search-' + tab);
    if (!box) {
      box = document.createElement('div');
      box.id = 'search-' + tab;
      box.className = 'table-search';
      box.innerHTML =
        '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input type="text" placeholder="Search orders" autocomplete="off" aria-label="Search orders"><button type="button" class="table-search-clear" aria-label="Clear search">&times;</button>';
      const bar = tbody.closest('.view-section').querySelector('.section-head-bar');
      bar.insertBefore(box, bar.querySelector('button'));
      const input = box.querySelector('input');
      input.addEventListener('input', () => {
        tableSearch[tab] = input.value;
        tablePage[tab] = 1;
        paginateTables();
      });
      box.querySelector('.table-search-clear').onclick = () => {
        input.value = '';
        tableSearch[tab] = '';
        tablePage[tab] = 1;
        paginateTables();
        input.focus();
      };
    }
    const input = box.querySelector('input');

    // a scanned order must be visible: clear the search and open its page
    if (jumpToScanned && scanHighlightId) {
      const i = allRows.findIndex(
        (r) => r.children[2] && norm(r.children[2].textContent) === norm(scanHighlightId),
      );
      if (i >= 0) {
        tableSearch[tab] = '';
        input.value = '';
        if (statusFilter[tab]) statusFilter[tab] = 'All';
        tablePage[tab] = Math.floor(i / PAGE_SIZE) + 1;
      }
    }

    // status buttons (All / Received / Processing / ...), each with the number of orders
    const statusOf = (r) => {
      const td = r.children[7];
      if (!td) return '';
      const sel = td.querySelector('select');
      return (sel ? sel.options[sel.selectedIndex].text : td.textContent).trim();
    };
    if (STATUS_CHIPS[tab]) {
      let bar = document.getElementById('chips-' + tab);
      if (!bar) {
        bar = document.createElement('div');
        bar.id = 'chips-' + tab;
        bar.className = 'status-chips';
        tbody.closest('.data-table-card').before(bar);
        bar.addEventListener('click', (e) => {
          const b = e.target.closest('[data-chip]');
          if (!b) return;
          if (statusFilter[tab] === b.dataset.chip) return; // same button again: nothing to do
          statusFilter[tab] = b.dataset.chip;
          tablePage[tab] = 1;
          paginateTables();
          // quick skeleton flash (0.25 s) so the change is easy to see
          const card = tbody.closest('.data-table-card');
          skeletonOn(card);
          setTimeout(() => skeletonOff(card), 250);
        });
      }
      bar.innerHTML = STATUS_CHIPS[tab]
        .map((c) => {
          const n = c === 'All' ? allRows.length : allRows.filter((r) => statusOf(r) === c).length;
          return (
            '<button type="button" class="status-chip' +
            (statusFilter[tab] === c ? ' on' : '') +
            '" data-chip="' +
            c +
            '">' +
            c +
            ' <span>' +
            n +
            '</span></button>'
          );
        })
        .join('');
    }
    const base =
      STATUS_CHIPS[tab] && statusFilter[tab] !== 'All'
        ? allRows.filter((r) => statusOf(r) === statusFilter[tab])
        : allRows;

    // search every column except NO. and the buttons; for dropdowns only the chosen value counts
    const rowText = (r) =>
      Array.from(r.children)
        .slice(1)
        .map((td) => {
          if (td.querySelector('.row-actions')) return '';
          const sel = td.querySelector('select');
          // tags become spaces so lines do not run together
          return sel ? sel.options[sel.selectedIndex].text : td.innerHTML.replace(/<[^>]+>/g, ' ');
        })
        .join(' ')
        .replace(/\s+/g, ' ')
        .toLowerCase();
    // every word must match
    const words = tableSearch[tab].toLowerCase().replace(/#/g, '').split(/\s+/).filter(Boolean);
    const rows = words.length
      ? base.filter((r) => {
          const t = rowText(r).replace(/#/g, '');
          return words.every((w) =>
            new RegExp('(^|[^a-z0-9])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(t),
          );
        })
      : base; // a word matches where another word starts, so "paid" does not find "Unpaid"
    if (tab === 'completed') {
      completedMatched = rows.map((r) => r.children[2].textContent.trim());
      updateCompletedTools();
    }
    if (tab === 'deleted') {
      deletedMatched = rows.map((r) => r.children[2].textContent.trim());
      updateDeletedTools();
    }
    const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    tablePage[tab] = Math.min(Math.max(1, tablePage[tab]), pages);

    const from = (tablePage[tab] - 1) * PAGE_SIZE;
    const shown = new Set(rows.slice(from, from + PAGE_SIZE));
    allRows.forEach((r) => {
      r.style.display = shown.has(r) ? '' : 'none';
    });

    // blank rows fill the page up to 10 so the table keeps the same height on every page
    const realRow = allRows.find((r) => shown.has(r) && r.offsetHeight);
    const rowH = realRow ? realRow.offsetHeight : 62;
    const cols = tbody.closest('table').querySelectorAll('thead th').length;
    for (let n = shown.size; n < PAGE_SIZE; n++) {
      const pad = document.createElement('tr');
      pad.className = 'pad-row';
      // same columns as the real rows
      pad.innerHTML = ('<td style="height:' + rowH + 'px"></td>').repeat(cols);
      tbody.appendChild(pad);
    }
    box.classList.toggle('has-text', !!tableSearch[tab]);

    let pager = document.getElementById('pager-' + tab);
    if (!pager) {
      pager = document.createElement('div');
      pager.id = 'pager-' + tab;
      pager.className = 'pager';
      pager.innerHTML =
        '<button type="button" data-pg="-1">&#8249; Previous</button><span class="pager-info"></span><button type="button" data-pg="1">Next &#8250;</button>';
      tbody.closest('.data-table-card').after(pager);
      pager.querySelectorAll('button').forEach(
        (b) =>
          (b.onclick = () => {
            tablePage[tab] += Number(b.dataset.pg);
            paginateTables();
          }),
      );
    }
    // the pager always stays in the same place under the table
    pager.classList.remove('hidden');
    pager.querySelector('.pager-info').textContent = rows.length
      ? 'Page ' + tablePage[tab] + ' of ' + pages
      : 'No order found';
    pager.querySelector('[data-pg="-1"]').disabled = tablePage[tab] <= 1;
    pager.querySelector('[data-pg="1"]').disabled = tablePage[tab] >= pages;
    pager.classList.toggle('empty-result', rows.length === 0);
  });
}

// Date and time the order was placed (same format as the receipt)
const STALE_DAYS = 3; // TEST: ready for pick-up this long = remind staff
function staleDays(o) {
  return o.status === 'For Pick-up' && o.created ? Math.floor((Date.now() - o.created) / 864e5) : 0;
}
const staleTag = (o) =>
  staleDays(o) >= STALE_DAYS ? `<div class="stale-tag">⚠ ${staleDays(o)} days waiting</div>` : '';
const staleCls = (o) => (staleDays(o) >= STALE_DAYS ? ' class="row-stale"' : '');
function orderDateTime(o) {
  if (!o.created) return '—';
  const d = new Date(o.created);
  return (
    '<div>' +
    d.toLocaleDateString('en-PH') +
    '</div><div class="dt-time">' +
    d.toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' }) +
    '</div>'
  );
}

// Services ordered, written as "service - laundry type (loads)", one per line, for the table cells
// ("Wash only · Lightweight", 2 loads -> Wash only - Lightweight (2 loads))
function orderTypeServices(o) {
  const esc = (t) =>
    String(t).replace(
      /[&<>"]/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
    );
  const lines = [];
  (o.items || []).forEach((it) => {
    const parts = (it.name || '').split(' · ');
    if (!parts[0]) return;
    // old orders without a type show just the service
    const label = parts[0] + (parts[1] ? ' - ' + parts[1] : '');
    const loads = Number(it.loads) || 0;
    const found = lines.find((l) => l.label === label);
    if (found) found.loads += loads;
    else lines.push({ label, loads }); // same service ordered twice: add the loads
  });
  if (!lines.length) return '—';
  return lines
    .map(
      (l) =>
        `<div class="type-cell">${esc(l.label)}${l.loads ? ' <span class="load-count">(' + l.loads + (l.loads === 1 ? ' load' : ' loads') + ')</span>' : ''}</div>`,
    )
    .join('');
}

function renderOrdersTables() {
  // Page 10: Active Orders
  const ordersTbody = document.getElementById('orders-table-body');
  // An order leaves this tab only when it is Paid AND (For Pick-up or Claimed).
  // Unpaid orders stay here even if they are already For Pick-up.
  const activeOrders = orders.filter(
    (o) => !(o.payment === 'Paid' && (o.status === 'For Pick-up' || o.status === 'Claimed')),
  );
  ordersTbody.innerHTML = activeOrders
    .map((o, idx) => {
      // Delete is only allowed while the order is still "Received" (paid or unpaid)
      const canDelete = o.status === 'Received';
      const payCls = o.payment === 'Paid' ? 'paid' : 'unpaid';
      const statCls =
        {
          Received: 'received',
          Processing: 'processing',
          'For Pick-up': 'pickup',
          Claimed: 'claimed',
        }[o.status] || 'received';
      return `
      <tr${staleCls(o)}>
        <td>${idx + 1}</td>
        <td>${o.customer}</td>
        <td>${o.id}</td>
<td>${orderDateTime(o)}</td>
      <td>${orderTypeServices(o)}</td>
        <td>${peso(o.subtotal)}</td>
        <td>
          <div class="pill-select ${payCls}">
            <select data-order-payment="${o.id}" aria-label="Payment for ${o.id}">
              <option value="Paid" ${o.payment === 'Paid' ? 'selected' : ''}>Paid</option>
              <option value="Unpaid" ${o.payment === 'Unpaid' ? 'selected' : ''}>Unpaid</option>
            </select>
          </div>
        </td>
        <td>
          <div class="pill-select ${statCls}">
            <select data-order-status="${o.id}" aria-label="Status for ${o.id}">
              <option value="Received" ${o.status === 'Received' ? 'selected' : ''}>Received</option>
              <option value="Processing" ${o.status === 'Processing' ? 'selected' : ''}>Processing</option>
              <option value="For Pick-up" ${o.status === 'For Pick-up' ? 'selected' : ''}>For Pick-up</option>
              ${o.payment === 'Paid' || o.status === 'Claimed' ? `${o.payment === 'Paid' || o.status === 'Claimed' ? `<option value="Claimed" ${o.status === 'Claimed' ? 'selected' : ''}>Claimed</option>` : ''}` : ''}
            </select>
          </div>
          ${staleTag(o)}
        </td>
        <td>
          <div class="row-actions">
          <button type="button" class="btn-qr-action" data-qr-order="${o.id}" aria-label="Customer receipt for ${o.id}"><span>RECEIPT</span><svg viewBox="0 0 24 24"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/></svg></button>
          ${canDelete ? `<button type="button" class="btn-del-action" data-del-order="${o.id}"><span>Delete</span><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>` : ''}
          </div>
        </td>
      </tr>
    `;
    })
    .join('');

  // Payment dropdown: always ask the staff to confirm before changing
  ordersTbody.querySelectorAll('[data-order-payment]').forEach((sel) => {
    sel.onchange = () => {
      const target = orders.find((x) => x.id === sel.dataset.orderPayment);
      if (target) askPaymentConfirm(target, sel.value);
    };
  });

  // Attach status change events (always asks for confirmation first)
  ordersTbody.querySelectorAll('[data-order-status]').forEach((sel) => {
    sel.onchange = () => {
      const target = orders.find((x) => x.id === sel.dataset.orderStatus);
      if (target) askStatusConfirm(target, sel.value);
    };
  });

  // Attach delete events (asks for confirmation first)
  ordersTbody.querySelectorAll('[data-del-order]').forEach((btn) => {
    btn.onclick = () => {
      const target = orders.find((x) => x.id === btn.dataset.delOrder);
      if (target) askDeleteConfirm(target);
    };
  });

  // Page 11: Completed Orders
  // Rule: Qualified only if (Paid & For Pick-up) OR (Paid & Claimed)
  const completedList = orders.filter(
    (o) =>
      o.payment === 'Paid' &&
      (o.status === 'For Pick-up' || o.status === 'Claimed') &&
      inCompletedRange(o),
  );
  [...selectedCompleted].forEach((id) => {
    if (!completedList.some((o) => o.id === id)) selectedCompleted.delete(id);
  }); // drop ticks for orders that left the list
  const completedTbody = document.getElementById('completed-table-body');
  completedTbody.innerHTML = completedList
    .map((o, idx) => {
      const payCls = o.payment === 'Paid' ? 'paid' : 'unpaid';
      const statCls =
        {
          Received: 'received',
          Processing: 'processing',
          'For Pick-up': 'pickup',
          Claimed: 'claimed',
        }[o.status] || 'received';
      return `
    <tr${staleCls(o)}>
      <td><label class="row-check"><input type="checkbox" data-sel-order="${o.id}" ${selectedCompleted.has(o.id) ? 'checked' : ''} aria-label="Select ${o.id}"><span>${idx + 1}</span></label></td>
      <td>${o.customer}</td>
      <td>${o.id}</td>
<td>${orderDateTime(o)}</td>
      <td>${orderTypeServices(o)}</td>
      <td>${peso(o.subtotal)}</td>
      <td>
        <div class="pill-select ${payCls}">
          <select data-order-payment="${o.id}" aria-label="Payment for ${o.id}">
            <option value="Paid" ${o.payment === 'Paid' ? 'selected' : ''}>Paid</option>
            <option value="Unpaid" ${o.payment === 'Unpaid' ? 'selected' : ''}>Unpaid</option>
          </select>
        </div>
      </td>
      <td>
        <div class="pill-select ${statCls}">
          <select data-completed-status="${o.id}" aria-label="Status for ${o.id}">
            ${['Received', 'Processing', 'For Pick-up', 'Claimed']
              .filter((s) => s !== 'Claimed' || o.payment === 'Paid' || o.status === 'Claimed')
              .map((s) => `<option value="${s}" ${o.status === s ? 'selected' : ''}>${s}</option>`)
              .join('')}
          </select>
        </div>
        ${staleTag(o)}
      </td>
      <td>
        <div class="row-actions">
          <button type="button" class="btn-qr-action" data-qr-order="${o.id}" aria-label="Customer receipt for ${o.id}"><span>RECEIPT</span><svg viewBox="0 0 24 24"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/></svg></button>
        </div>
      </td>
    </tr>
  `;
    })
    .join('');

  completedTbody.querySelectorAll('[data-completed-status]').forEach((sel) => {
    sel.onchange = () => {
      const target = orders.find((x) => x.id === sel.dataset.completedStatus);
      if (target) askStatusConfirm(target, sel.value);
    };
  });

  // Payment can also be changed here (always asks for confirmation first)
  completedTbody.querySelectorAll('[data-order-payment]').forEach((sel) => {
    sel.onchange = () => {
      const target = orders.find((x) => x.id === sel.dataset.orderPayment);
      if (target) askPaymentConfirm(target, sel.value);
    };
  });

  // Page 13: Deleted Orders
  const deletedTbody = document.getElementById('deleted-table-body');
  [...selectedDeleted].forEach((id) => {
    if (!deletedOrders.some((o) => o.id === id)) selectedDeleted.delete(id);
  }); // drop ticks for orders that are gone
  deletedTbody.innerHTML = deletedOrders
    .map((o, idx) => {
      const payCls = o.payment === 'Paid' ? 'paid' : 'unpaid';
      const statCls =
        {
          Received: 'received',
          Processing: 'processing',
          'For Pick-up': 'pickup',
          Claimed: 'claimed',
        }[o.status] || 'received';
      return `
        <tr>
      <td><label class="row-check"><input type="checkbox" data-sel-deleted="${o.id}" ${selectedDeleted.has(o.id) ? 'checked' : ''} aria-label="Select ${o.id}"><span>${idx + 1}</span></label></td>
      <td>${o.customer}</td>
      <td>${o.id}</td>
      <td>${orderDateTime(o)}</td>
      <td>${orderTypeServices(o)}</td>
      <td>${peso(o.subtotal)}</td>
      <td>
        <div class="pill-select ${payCls}">${o.payment}</div></td>
      <td><span class="pill-badge ${statCls}">${o.status}</span></td>
    </tr>
  `;
    })
    .join('');

  paginateTables(); // 10 rows per page
  jumpToScanned = false;
  applyScanHighlight(); // keep the scanned order highlighted after a refresh
}

// ---- Completed tab: days filter, tick boxes, compute / print / delete ----
const RANGE_NAMES = {
  all: 'All days',
  '1d': 'Last 1 day',
  '7d': 'Last 7 days',
  '1m': 'Last 1 month',
  '1y': 'Last 1 year',
};
let completedRange = 'all';
let completedMatched = []; // order numbers that match the days filter + search (all pages)
const selectedCompleted = new Set(); // ticked order numbers

function inCompletedRange(o) {
  if (completedRange === 'all') return true;
  if (!o.created) return false;
  const from = new Date();
  if (completedRange === '1d') from.setDate(from.getDate() - 1);
  if (completedRange === '7d') from.setDate(from.getDate() - 7);
  if (completedRange === '1m') from.setMonth(from.getMonth() - 1);
  if (completedRange === '1y') from.setFullYear(from.getFullYear() - 1);
  return o.created >= from.getTime();
}

// Orders that compute / print use: the ticked ones, or everything shown when nothing is ticked
function completedScopeOrders() {
  const ids = new Set(selectedCompleted.size ? selectedCompleted : completedMatched);
  return orders.filter((o) => ids.has(o.id)); // same order as the table
}
function completedScopeLabel() {
  return RANGE_NAMES[completedRange] + (selectedCompleted.size ? ' (selected)' : '');
}

function updateCompletedTools() {
  const n = selectedCompleted.size;
  const info = document.getElementById('completed-sel-info');
  info.textContent = n
    ? n + ' selected'
    : completedMatched.length + (completedMatched.length === 1 ? ' order' : ' orders') + ' shown';
  const all = document.getElementById('completed-sel-all');
  const ticked = completedMatched.filter((id) => selectedCompleted.has(id)).length;
  all.checked = completedMatched.length > 0 && ticked === completedMatched.length;
  all.indeterminate = ticked > 0 && !all.checked;
  document.getElementById('btn-completed-delete').disabled = n === 0;
  document.getElementById('btn-completed-print').disabled = completedScopeOrders().length === 0;
}

document.getElementById('completed-range').onchange = (e) => {
  completedRange = e.target.value;
  selectedCompleted.clear();
  tablePage.completed = 1;
  renderOrdersTables();
};

// Refresh: show all days again, clear the ticks and the search, go back to page 1
document.getElementById('btn-completed-refresh').onclick = () => {
  completedRange = 'all';
  document.getElementById('completed-range').value = 'all';
  selectedCompleted.clear();
  tableSearch.completed = '';
  statusFilter.completed = 'All';
  const box = document.querySelector('#search-completed input');
  if (box) box.value = '';
  tablePage.completed = 1;
  renderOrdersTables();
  const btn = document.getElementById('btn-completed-refresh');
  btn.classList.add('spin');
  setTimeout(() => btn.classList.remove('spin'), 500);
  skeletonWhile(
    document.querySelector('#view-completed .data-table-card'),
    () => pullShared(true),
    400,
    2000,
  ).then(renderOrdersTables);
};

// Orders refresh: clear the search, go back to page 1 and check the database for changes from other
// devices
document.getElementById('btn-orders-refresh').onclick = async () => {
  tableSearch.orders = '';
  statusFilter.orders = 'All';
  const box = document.querySelector('#search-orders input');
  if (box) box.value = '';
  tablePage.orders = 1;
  renderOrdersTables();
  const btn = document.getElementById('btn-orders-refresh');
  btn.classList.add('spin');
  setTimeout(() => btn.classList.remove('spin'), 500);
  await skeletonWhile(
    document.querySelector('#view-orders .data-table-card'),
    () => pullShared(true),
    450,
    2000,
  );
  renderOrdersTables();
};

document.getElementById('completed-sel-all').onchange = (e) => {
  completedMatched.forEach((id) => {
    if (e.target.checked) selectedCompleted.add(id);
    else selectedCompleted.delete(id);
  });
  document.querySelectorAll('#completed-table-body [data-sel-order]').forEach((c) => {
    c.checked = selectedCompleted.has(c.dataset.selOrder);
  });
  updateCompletedTools();
};
document.addEventListener('change', (e) => {
  const c = e.target.closest && e.target.closest('[data-sel-order]');
  if (!c) return;
  if (c.checked) selectedCompleted.add(c.dataset.selOrder);
  else selectedCompleted.delete(c.dataset.selOrder);
  updateCompletedTools();
});

// Delete the ticked orders (asks first, they move to the Deleted tab)
document.getElementById('btn-completed-delete').onclick = () => {
  const list = completedScopeOrders();
  if (!selectedCompleted.size || !list.length) return;
  const total = list.reduce((t, o) => t + o.subtotal, 0);
  document.getElementById('bulk-delete-title').textContent =
    'Delete ' + list.length + (list.length === 1 ? ' order?' : ' orders?');
  document.getElementById('bulk-delete-detail').textContent =
    list.length +
    ' selected · ' +
    peso(total) +
    "\nThey will move to the Deleted page and can't be restored.";
  openModal('modal-confirm-bulk-delete');
};
const closeBulkDelete = () => closeModal('modal-confirm-bulk-delete');
document.getElementById('btn-bulk-delete-no').onclick = closeBulkDelete;
document.getElementById('btn-bulk-delete-back').onclick = closeBulkDelete;
document.getElementById('btn-bulk-delete-yes').onclick = () => {
  const ids = new Set(selectedCompleted);
  closeBulkDelete();
  const removed = orders.filter((o) => ids.has(o.id));
  if (!removed.length) return;
  orders = orders.filter((o) => !ids.has(o.id));
  deletedOrders.unshift(...removed);
  selectedCompleted.clear();
  saveStored('ll_orders', orders);
  saveStored('ll_deleted', deletedOrders);
  renderOrdersTables();
};

// ---- Deleted tab: tick boxes and DELETE FOREVER (also removes the order from the online database)
// ----
let deletedMatched = []; // order numbers that match the search (all pages)
const selectedDeleted = new Set(); // ticked order numbers

function updateDeletedTools() {
  const n = selectedDeleted.size;
  document.getElementById('deleted-sel-info').textContent = n
    ? n + ' selected'
    : deletedMatched.length + (deletedMatched.length === 1 ? ' order' : ' orders') + ' shown';
  const all = document.getElementById('deleted-sel-all');
  const ticked = deletedMatched.filter((id) => selectedDeleted.has(id)).length;
  all.checked = deletedMatched.length > 0 && ticked === deletedMatched.length;
  all.indeterminate = ticked > 0 && !all.checked;
  document.getElementById('btn-deleted-purge').disabled = n === 0;
}

document.getElementById('deleted-sel-all').onchange = (e) => {
  deletedMatched.forEach((id) => {
    if (e.target.checked) selectedDeleted.add(id);
    else selectedDeleted.delete(id);
  });
  document.querySelectorAll('#deleted-table-body [data-sel-deleted]').forEach((c) => {
    c.checked = selectedDeleted.has(c.dataset.selDeleted);
  });
  updateDeletedTools();
};
document.addEventListener('change', (e) => {
  const c = e.target.closest && e.target.closest('[data-sel-deleted]');
  if (!c) return;
  if (c.checked) selectedDeleted.add(c.dataset.selDeleted);
  else selectedDeleted.delete(c.dataset.selDeleted);
  updateDeletedTools();
});

// ---- PIN pop-up (used for the owner PIN and for staff PINs) ----
// pinHash() turns text into a short code, so a PIN itself is never stored.
function pinHash(p) {
  p = 'll:' + p;
  let h1 = 0xdeadbeef,
    h2 = 0x41c6ce57;
  for (let i = 0; i < p.length; i++) {
    const c = p.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
const staffPinHash = (pin) => pinHash('staff:' + pin);
const ownerPinHash = (pin) => pinHash('owner:' + pin);
const escHtml = (t) =>
  String(t == null ? '' : t).replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );

let pinState = null,
  pinFails = 0,
  pinLockUntil = 0;
function showPin(msg) {
  const n = pinState ? pinState.pin.length : 0;
  document.getElementById('pin-dots').textContent = '●'.repeat(n) + '○'.repeat(Math.max(0, 4 - n));
  document.getElementById('pin-error').textContent = msg || '';
}
// Opens the pop-up. verify(pin) answers { ok: true, value } or { ok: false, msg, soft }. Resolves
// with value, or null when cancelled.
function pinDialog(o) {
  return new Promise((resolve) => {
    pinState = { pin: '', verify: o.verify, resolve, busy: false };
    document.getElementById('pin-title').textContent = o.title;
    document.getElementById('pin-title').style.color = o.danger
      ? 'var(--danger)'
      : 'var(--primary-dark)';
    document.getElementById('pin-detail').textContent = o.detail || '';
    document.getElementById('pin-label').textContent = o.label || 'Enter PIN';
    const ok = document.getElementById('btn-pin-ok');
    ok.textContent = o.okText || 'OK';
    ok.style.background = o.danger ? '#e24b3c' : '';
    showPin('');
    openModal('modal-pin');
  });
}
function pinFinish(value) {
  const st = pinState;
  pinState = null;
  closeModal('modal-pin');
  if (st) st.resolve(value);
}
document.querySelectorAll('[data-pin-key]').forEach(
  (b) =>
    (b.onclick = () => {
      if (!pinState) return;
      const k = b.dataset.pinKey;
      if (k === 'C') pinState.pin = '';
      else if (k === 'B') pinState.pin = pinState.pin.slice(0, -1);
      else if (pinState.pin.length < 4) pinState.pin += k;
      showPin('');
    }),
);
document.addEventListener('keydown', (e) => {
  // a keyboard works too
  if (!pinState) return;
  const used = /^[0-9]$/.test(e.key) || e.key === 'Backspace' || e.key === 'Enter';
  if (!used) return;
  e.stopImmediatePropagation(); // keep the scanner listener from reading the PIN as a scan
  e.preventDefault(); // and Enter must not press the button that opened this pop-up
  if (e.key === 'Enter') document.getElementById('btn-pin-ok').click();
  else
    document
      .querySelector('[data-pin-key="' + (e.key === 'Backspace' ? 'B' : e.key) + '"]')
      .click();
});
document.getElementById('btn-pin-cancel').onclick = () => pinFinish(null);
document.getElementById('btn-pin-back').onclick = () => pinFinish(null);
document.getElementById('btn-pin-ok').onclick = async () => {
  const st = pinState;
  if (!st || st.busy) return;
  const wait = Math.ceil((pinLockUntil - Date.now()) / 1000);
  if (wait > 0) {
    st.pin = '';
    showPin('Too many wrong tries. Wait ' + wait + ' s.');
    return;
  }
  if (st.pin.length < 4) {
    showPin('Enter all 4 digits.');
    return;
  }
  st.busy = true;
  let r;
  try {
    r = await st.verify(st.pin);
  } catch (err) {
    r = { ok: false, soft: true, msg: "Can't reach the database. Check the internet." };
  }
  st.busy = false;
  if (pinState !== st) return;
  if (r.ok) {
    pinFails = 0;
    pinFinish(r.value === undefined ? true : r.value);
    return;
  }
  st.pin = '';
  if (!r.soft) {
    pinFails++;
    if (pinFails >= 3) {
      pinFails = 0;
      pinLockUntil = Date.now() + 30000;
      showPin('Too many wrong tries. Wait 30 s.');
      return;
    }
  }
  showPin(r.msg || 'Wrong PIN. Try again.');
};

// ---- Owner / manager area: locked behind the owner PIN, which is saved in the database ----
let ownerUnlocked = false;
const askNewPin = (title, detail, label, okText) =>
  pinDialog({
    title,
    detail,
    label,
    okText,
    verify: async (p) =>
      /^\d{4}$/.test(p)
        ? { ok: true, value: p }
        : { ok: false, soft: true, msg: 'Use exactly 4 digits.' },
  });

async function ownerGate() {
  let owner;
  try {
    owner = await dbGet('owner');
  } catch (err) {
    scanToast("Can't reach the database. Check the internet.");
    return false;
  }
  if (!owner || !owner.pinHash) {
    // first time: the owner chooses a PIN
    const p1 = await askNewPin(
      'Set the owner PIN',
      'Only the owner or manager should know this PIN. It opens the STAFF tab, where staff accounts and PINs are created and the delete log is shown.',
      'Choose an owner PIN',
      'NEXT',
    );
    if (!p1) return false;
    const p2 = await pinDialog({
      title: 'Confirm the owner PIN',
      label: 'Enter the same PIN again',
      okText: 'SAVE',
      verify: async (p) =>
        p === p1
          ? { ok: true, value: p }
          : { ok: false, soft: true, msg: 'The PINs do not match.' },
    });
    if (!p2) return false;
    try {
      await dbSend('owner', 'PUT', { pinHash: ownerPinHash(p1), changed: Date.now() });
    } catch (err) {
      scanToast('Could not save the owner PIN. Check the internet.');
      return false;
    }
    return true;
  }
  const ok = await pinDialog({
    title: 'Owner / manager',
    detail: 'The STAFF tab is only for the owner or manager.',
    label: 'Enter the owner PIN',
    okText: 'OPEN',
    verify: async (p) =>
      ownerPinHash(p) === ((await dbGet('owner')) || {}).pinHash
        ? { ok: true }
        : { ok: false, msg: 'Wrong PIN. Try again.' },
  });
  return !!ok;
}
function lockStaffView() {
  ownerUnlocked = false;
  document.getElementById('staff-table-body').innerHTML = '';
  document.getElementById('log-table-body').innerHTML = '';
  document.getElementById('price-log-body').innerHTML = '';
  document.getElementById('staff-msg').textContent = '';
  resetStaffForm();
}

// ---- STAFF tab: staff accounts (name + PIN) and the delete log ----
let staffCache = {},
  staffEditId = null;
function resetStaffForm() {
  staffEditId = null;
  document.getElementById('staff-form').reset();
  document.getElementById('staff-pin').placeholder = 'PIN (4 digits)';
  document.getElementById('btn-staff-save').textContent = 'ADD STAFF';
  document.getElementById('btn-staff-cancel').style.display = 'none';
}
async function loadStaffAdmin() {
  if (!ownerUnlocked) return;
  const msg = document.getElementById('staff-msg');
  msg.textContent = '';
  try {
    const [staff, log] = await Promise.all([dbGet('staff'), dbGet('deleteLog')]);
    staffCache = staff || {};
    renderStaff();
    renderDeleteLog(log || {});
  } catch (err) {
    msg.textContent = 'Could not load the staff list. Check the internet.';
  }
}
function renderStaff() {
  const rows = Object.keys(staffCache)
    .map((id) => ({ id, ...staffCache[id] }))
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  document.getElementById('staff-table-body').innerHTML = rows.length
    ? rows
        .map(
          (r) => `
    <tr>
      <td>${escHtml(r.name)}</td>
      <td>${r.pinHash ? 'Set' : 'Not set'}</td>
      <td>${r.created ? new Date(r.created).toLocaleDateString('en-PH') : '—'}</td>
      <td><div class="row-actions">
        <button type="button" class="tool-btn" data-staff-edit="${escHtml(r.id)}">EDIT</button>
        <button type="button" class="tool-btn danger" data-staff-del="${escHtml(r.id)}">REMOVE</button>
      </div></td>
    </tr>`,
        )
        .join('')
    : '<tr><td colspan="4">No staff accounts yet. Add the first one above.</td></tr>';
}
function renderPriceLog() {
  const log = loadStored('ll_pricelog', []);
  document.getElementById('price-log-body').innerHTML = log.length
    ? log
        .slice(0, 50)
        .map((r) => {
          const d = new Date(r.at || 0);
          return `<tr><td><div>${d.toLocaleDateString('en-PH')}</div><div class="dt-time">${d.toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' })}</div></td><td>${escHtml(r.by)}</td><td>${r.changes.map(escHtml).join('<br>')}</td></tr>`;
        })
        .join('')
    : '<tr><td colspan="3">No price has been changed yet.</td></tr>';
}
function renderDeleteLog(log) {
  renderPriceLog();
  const rows = Object.keys(log)
    .map((k) => log[k])
    .sort((a, b) => (b.at || 0) - (a.at || 0))
    .slice(0, 50);
  document.getElementById('log-table-body').innerHTML = rows.length
    ? rows
        .map((r) => {
          const d = new Date(r.at || 0);
          const ids = (r.orders || []).map((o) => o.id).join(', ');
          return `<tr>
      <td><div>${d.toLocaleDateString('en-PH')}</div><div class="dt-time">${d.toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' })}</div></td>
      <td>${escHtml(r.by)}</td>
      <td>${r.count || 0} (${escHtml(ids)})</td>
      <td>${peso(r.total || 0)}</td>
    </tr>`;
        })
        .join('')
    : '<tr><td colspan="4">Nothing has been deleted forever yet.</td></tr>';
}
document.getElementById('btn-staff-cancel').onclick = resetStaffForm;
document.getElementById('btn-owner-lock').onclick = () =>
  document.querySelector('[data-tab="services"]').click();
document.getElementById('btn-owner-pin').onclick = async () => {
  const msg = document.getElementById('staff-msg');
  let owner; // the old PIN is asked first
  try {
    owner = await dbGet('owner');
  } catch (err) {
    msg.style.color = '';
    msg.textContent = 'Could not check the owner PIN. Check the internet.';
    return;
  }
  let oldPin = null;
  if (owner && owner.pinHash) {
    oldPin = await pinDialog({
      title: 'Change the owner PIN',
      label: 'Enter your current PIN',
      okText: 'NEXT',
      verify: async (p) =>
        ownerPinHash(p) === owner.pinHash
          ? { ok: true, value: p }
          : { ok: false, msg: 'Wrong PIN. Try again.' },
    });
    if (!oldPin) return;
  }
  const p1 = await askNewPin('New owner PIN', '', 'Choose a new owner PIN', 'NEXT');
  if (!p1) return;
  if (p1 === oldPin) {
    msg.style.color = '';
    msg.textContent = 'The new PIN must be different from the old one.';
    return;
  }
  const p2 = await pinDialog({
    title: 'Confirm the new owner PIN',
    label: 'Enter the same PIN again',
    okText: 'SAVE',
    verify: async (p) =>
      p === p1 ? { ok: true, value: p } : { ok: false, soft: true, msg: 'The PINs do not match.' },
  });
  if (!p2) return;
  try {
    await dbSend('owner', 'PUT', { pinHash: ownerPinHash(p1), changed: Date.now() });
    msg.style.color = 'var(--success)';
    msg.textContent = 'Owner PIN changed.';
  } catch (err) {
    msg.style.color = '';
    msg.textContent = 'Could not save the owner PIN. Check the internet.';
  }
};
document.getElementById('staff-form').onsubmit = async (e) => {
  e.preventDefault();
  const msg = document.getElementById('staff-msg');
  msg.style.color = '';
  const name = document.getElementById('staff-name').value.trim();
  const pin = document.getElementById('staff-pin').value.trim();
  const old = staffEditId ? staffCache[staffEditId] : null;
  if (!name) return;
  if (pin && !/^\d{4}$/.test(pin)) {
    msg.textContent = 'The PIN must be exactly 4 digits.';
    return;
  }
  if (!pin && !(old && old.pinHash)) {
    msg.textContent = 'Set a 4-digit PIN for this staff member.';
    return;
  }
  const hash = pin ? staffPinHash(pin) : old.pinHash;
  const clash = Object.keys(staffCache).find(
    (id) => id !== staffEditId && staffCache[id].pinHash === hash,
  );
  if (clash) {
    msg.textContent =
      'That PIN is already used by ' + staffCache[clash].name + '. Choose another PIN.';
    return;
  }
  const id = staffEditId || 's' + Date.now().toString(36);
  const rec = { name, pinHash: hash, active: true, created: old ? old.created : Date.now() };
  try {
    await dbSend('staff/' + id, 'PUT', rec);
    resetStaffForm();
    await loadStaffAdmin();
  } catch (err) {
    msg.textContent = 'Could not save. Check the internet.';
  }
};
// A yes / no pop-up in the app's own style (resolves true for YES)
function askYesNo(title, detail) {
  return new Promise((resolve) => {
    document.getElementById('yesno-title').textContent = title;
    document.getElementById('yesno-detail').textContent = detail;
    const done = (v) => {
      closeModal('modal-yesno');
      resolve(v);
    };
    document.getElementById('btn-yesno-yes').onclick = () => done(true);
    document.getElementById('btn-yesno-no').onclick = () => done(false);
    document.getElementById('btn-yesno-back').onclick = () => done(false);
    openModal('modal-yesno');
  });
}
document.getElementById('staff-table-body').addEventListener('click', async (e) => {
  const ed = e.target.closest('[data-staff-edit]');
  const del = e.target.closest('[data-staff-del]');
  const msg = document.getElementById('staff-msg');
  if (ed) {
    const r = staffCache[ed.dataset.staffEdit];
    if (!r) return;
    staffEditId = ed.dataset.staffEdit;
    document.getElementById('staff-name').value = r.name || '';
    document.getElementById('staff-pin').value = '';
    document.getElementById('staff-pin').placeholder = 'New PIN (leave empty to keep)';
    document.getElementById('btn-staff-save').textContent = 'SAVE';
    document.getElementById('btn-staff-cancel').style.display = '';
    document.getElementById('staff-name').focus();
  } else if (del) {
    const r = staffCache[del.dataset.staffDel];
    if (
      !r ||
      !(await askYesNo('Remove ' + r.name + '?', 'They will no longer be able to delete forever.'))
    )
      return;
    try {
      await dbSend('staff/' + del.dataset.staffDel, 'DELETE');
      await loadStaffAdmin();
    } catch (err) {
      msg.textContent = 'Could not remove. Check the internet.';
    }
  }
});

// ---- DELETE FOREVER: a staff member enters their own PIN; the delete is written to the log first
// ----
document.getElementById('btn-deleted-purge').onclick = async () => {
  const list = deletedOrders.filter((o) => selectedDeleted.has(o.id));
  if (!list.length) return;
  let staff;
  try {
    staff = await dbGet('staff');
  } catch (err) {
    scanToast("Can't reach the database. Check the internet.");
    return;
  }
  if (!Object.keys(staff || {}).length) {
    scanToast('No staff accounts yet. The owner creates them in the STAFF tab.');
    return;
  }
  const who = await pinDialog({
    title: 'Delete ' + list.length + (list.length === 1 ? ' order' : ' orders') + ' forever?',
    detail:
      list.length +
      " selected. They will be removed from this page and from the online database. This can't be undone.",
    label: 'Enter your staff PIN',
    okText: 'YES, DELETE FOREVER',
    danger: true,
    verify: async (pin) => {
      const all = (await dbGet('staff')) || {};
      const h = staffPinHash(pin);
      const id = Object.keys(all).find((k) => all[k].active !== false && all[k].pinHash === h);
      return id
        ? { ok: true, value: { id, name: all[id].name } }
        : { ok: false, msg: 'Wrong PIN. Try again.' };
    },
  });
  if (!who) return;
  const ids = new Set(selectedDeleted);
  const gone = deletedOrders.filter((o) => ids.has(o.id));
  if (!gone.length) return;
  try {
    await dbSend('deleteLog', 'POST', {
      by: who.name,
      staffId: who.id,
      at: Date.now(),
      count: gone.length,
      total: gone.reduce((t, o) => t + (o.subtotal || 0), 0),
      orders: gone.map((o) => ({ id: o.id, customer: o.customer, subtotal: o.subtotal })),
    });
  } catch (err) {
    scanToast('Could not save the delete log, so nothing was deleted. Check the internet.');
    return;
  }
  deletedOrders = deletedOrders.filter((o) => !ids.has(o.id));
  selectedDeleted.clear();
  saveStored('ll_deleted', deletedOrders);
  removeFromDatabase(gone);
  renderOrdersTables();
};

// Print the ticked orders, or everything shown when nothing is ticked
document.getElementById('btn-completed-print').onclick = () => openCompletedReport();
function openCompletedReport() {
  const list = completedScopeOrders();
  if (!list.length) return;
  const esc = (t) =>
    String(t).replace(
      /[&<>"]/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
    );
  const now = new Date();
  const loads = list.reduce((t, o) => t + (Number(o.totalLoads) || 0), 0);
  const sumPickup = list.filter((o) => o.status !== 'Claimed').reduce((t, o) => t + o.subtotal, 0);
  const sumClaimed = list.filter((o) => o.status === 'Claimed').reduce((t, o) => t + o.subtotal, 0);
  const lines = list
    .map((o) => {
      const d = o.created ? new Date(o.created).toLocaleDateString('en-PH') : '';
      const svc = (o.items || [])
        .map((it) => (it.name || '').replace(' · ', ' - ') + ' (' + it.loads + ')')
        .join(', ');
      return (
        '<div class="rp-row"><span>' +
        esc(o.id) +
        ' ' +
        esc(o.customer) +
        '</span><span>' +
        peso(o.subtotal) +
        '</span></div>' +
        '<div class="rp-sub">' +
        esc(d) +
        ' · ' +
        esc(o.status) +
        (svc ? '<br>' + esc(svc) : '') +
        (window.ezHandled && ezHandled(o) ? '<br>' + esc(ezHandled(o)) : '') +
        '</div>'
      );
    })
    .join('');
  document.getElementById('report-paper').innerHTML =
    '<div class="rp-center"><b style="font-size:16px;letter-spacing:1px;">LABADA-LINK</b><br><b>COMPLETED ORDERS REPORT</b><br>' +
    esc(completedScopeLabel()) +
    '<br>Printed: ' +
    now.toLocaleDateString('en-PH') +
    ' ' +
    now.toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' }) +
    '</div>' +
    '<div class="rp-line"></div>' +
    lines +
    '<div class="rp-line"></div>' +
    '<div class="rp-row"><span>Orders</span><span>' +
    list.length +
    '</span></div>' +
    '<div class="rp-row"><span>Total loads</span><span>' +
    loads +
    '</span></div>' +
    '<div class="rp-row"><span>Paid, not yet claimed</span><span>' +
    peso(sumPickup) +
    '</span></div>' +
    '<div class="rp-row"><span>Paid and claimed</span><span>' +
    peso(sumClaimed) +
    '</span></div>' +
    '<div class="rp-line"></div><div class="rp-row rp-total"><span>TOTAL</span><span>' +
    peso(sumPickup + sumClaimed) +
    '</span></div>';
  openModal('modal-report');
}
document.getElementById('btn-print-report').onclick = () => {
  if (printBusy) return;
  printBusy = true;
  showPrintBusy();
  setTimeout(() => {
    window.print();
    setTimeout(() => {
      hidePrintBusy();
      printBusy = false;
    }, 2500);
  }, 50);
};

document.getElementById('btn-completed-csv').onclick = () => {
  // TEST: download the shown (or ticked) orders as a spreadsheet file
  const list = completedScopeOrders();
  if (!list.length) {
    scanToast('Nothing to export.');
    return;
  }
  const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const rows = [
    [
      'Order no.',
      'Date',
      'Customer',
      'Services',
      'Loads',
      'Subtotal',
      'Payment',
      'Status',
      'Taken by',
      'Last changed by',
    ],
  ];
  list.forEach((o) =>
    rows.push([
      o.id,
      o.created ? new Date(o.created).toLocaleString('en-PH') : '',
      o.customer,
      (o.items || []).map((i) => i.name + ' (' + i.loads + ')').join('; '),
      o.totalLoads,
      o.subtotal,
      o.payment,
      o.status,
      o.createdBy || '',
      window.ezLast && ezLast(o) ? ezLast(o).by : '',
    ]),
  );
  const blob = new Blob(['\ufeff' + rows.map((r) => r.map(q).join(',')).join('\r\n')], {
    type: 'text/csv',
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'labada-link-orders-' + new Date().toISOString().slice(0, 10) + '.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

function showEditTab(which) {
  document
    .querySelectorAll('[data-edit-tab]')
    .forEach((b) => b.classList.toggle('active', b.dataset.editTab === which));
  document.getElementById('edit-pane-services').style.display =
    which === 'services' ? 'block' : 'none';
  document.getElementById('edit-pane-addons').style.display = which === 'addons' ? 'block' : 'none';
}
document
  .querySelectorAll('[data-edit-tab]')
  .forEach((b) => (b.onclick = () => showEditTab(b.dataset.editTab)));

const priceBox = (attr, idx, val) =>
  `<label class="edit-price"><i>₱</i><input type="number" min="0" step="1" value="${val}" ${attr}="${idx}"></label>`;

document.getElementById('btn-edit-services').onclick = async () => {
  if (!ownerUnlocked && !(await ownerGate())) return; // TEST: only the owner can change prices
  document.getElementById('edit-pane-services').innerHTML =
    `
    <div class="edit-row edit-head">
      <span>SERVICE</span>
      <span>LIGHTWEIGHT<small>per load</small></span>
      <span>HEAVYWEIGHT<small>per load</small></span>
      <span>COMFORTER<small>per piece</small></span>
    </div>` +
    services
      .map(
        (s, i) => `
    <div class="edit-row">
      <b>${s.name}</b>
      ${priceBox('data-edit-price', i, s.price)}
      ${priceBox('data-edit-heavy', i, typePrice(s, 1))}
      ${priceBox('data-edit-comf', i, typePrice(s, 2))}
    </div>`,
      )
      .join('');

  document.getElementById('edit-pane-addons').innerHTML =
    `
    <div class="edit-row two edit-head"><span>ADD-ON</span><span>PRICE</span></div>` +
    addons
      .map(
        (a, i) => `
    <div class="edit-row two">
      <div><b>${a.name}</b><small>per ${a.unit}</small></div>
      ${priceBox('data-edit-addon', i, a.price)}
    </div>`,
      )
      .join('');

  showEditTab('services');
  openModal('modal-edit-services');
};

document.getElementById('edit-services-form').onsubmit = (e) => {
  e.preventDefault();
  const oldP = services.map((s) => [s.price, typePrice(s, 1), typePrice(s, 2)]),
    oldA = addons.map((a) => a.price);
  const num = (sel, fallback) => {
    const el = document.querySelector(sel);
    const v = el ? parseFloat(el.value) : NaN;
    return isNaN(v) || v < 0 ? fallback : v;
  };
  services.forEach((s, i) => {
    s.price = num(`[data-edit-price="${i}"]`, s.price);
    s.heavyPrice = num(`[data-edit-heavy="${i}"]`, typePrice(s, 1));
    s.comfPrice = num(`[data-edit-comf="${i}"]`, typePrice(s, 2));
  });
  addons.forEach((a, i) => {
    a.price = num(`[data-edit-addon="${i}"]`, a.price);
  });
  const changes = [];
  services.forEach((s, i) =>
    [
      ['Lightweight', s.price],
      ['Heavyweight', typePrice(s, 1)],
      ['Comforter', typePrice(s, 2)],
    ].forEach(([n, v], k) => {
      if (v !== oldP[i][k])
        changes.push(s.name + ' · ' + n + ': ' + peso(oldP[i][k]) + ' → ' + peso(v));
    }),
  );
  addons.forEach((a, i) => {
    if (a.price !== oldA[i]) changes.push(a.name + ': ' + peso(oldA[i]) + ' → ' + peso(a.price));
  });
  if (changes.length) {
    const log = loadStored('ll_pricelog', []);
    log.unshift({
      at: Date.now(),
      by: 'Owner' + (window.ezWhoName && ezWhoName() ? ' (' + ezWhoName() + ' signed in)' : ''),
      changes,
    });
    saveStored('ll_pricelog', log.slice(0, 100));
  }
  saveStored('ll_services_v2', services);
  saveStored('ll_addons_v2', addons);
  renderServicesGrid();
  closeModal('modal-edit-services');
};

// Navigation tab switches
document.querySelectorAll('[data-tab]').forEach((btn) => {
  btn.onclick = () => {
    const goingTo = btn.dataset.tab;
    if (goingTo === 'staff' && !ownerUnlocked) {
      ownerGate().then((ok) => {
        if (ok) {
          ownerUnlocked = true;
          btn.click();
        }
      });
      return;
    }
    if (goingTo !== 'staff' && ownerUnlocked) lockStaffView();
    renderOrdersTables(); // always show the latest orders
    document.querySelectorAll('[data-tab]').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.view-section').forEach((v) => v.classList.remove('active'));
    btn.classList.add('active');
    const tabName = btn.dataset.tab;
    const view = document.getElementById(`view-${tabName}`);
    if (view) view.classList.add('active');
    if (tabName === 'staff') loadStaffAdmin();
  };
});

// Modal helpers
// Receipt pop-ups never scroll: they shrink to fit the screen height instead
function fitModal(win) {
  const s = Math.min(1, (window.innerHeight - 24) / win.offsetHeight);
  win.style.transform = s < 1 ? 'scale(' + s + ')' : 'none';
}
function setupFitModals() {
  const wins = ['modal-cust-receipt', 'modal-emp-receipt']
    .map((id) => document.querySelector('#' + id + ' .modal-window'))
    .filter(Boolean);
  const run = () => wins.forEach(fitModal);
  wins.forEach((w) => new ResizeObserver(run).observe(w));
  window.addEventListener('resize', run);
}

function openModal(id) {
  document.getElementById(id).classList.remove('hidden');
}
// Back arrow in a service pop-up: return to the services page (the cart is kept)
document.getElementById('btn-service-back').onclick = () => {
  closeModal('modal-service');
  openModal('modal-type');
};

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

// Authentication flow: Splash -> Login -> System -> Logout
// Plug and play: a device opened with ?auto=1 at the end of the address goes straight into the
// system (no sign-in screen)
const AUTO_START = new URLSearchParams(location.search).get('auto') === '1';
document.getElementById('btn-get-started').onclick = () => {
  document.getElementById('screen-splash').classList.add('hidden');
  if (!AUTO_START) document.getElementById('screen-login').classList.remove('hidden');
};
if (AUTO_START) document.getElementById('screen-splash').classList.add('hidden');

const LOGIN_USER = 'labada-link';
const LOGIN_PASS = 'cvsu123';

document.getElementById('login-form').onsubmit = (e) => {
  e.preventDefault();
  const user = document.getElementById('login-user').value.trim();
  const pass = document.getElementById('login-pass').value;
  const msg = document.getElementById('login-status-msg');
  if (user !== LOGIN_USER || pass !== LOGIN_PASS) {
    msg.style.color = 'var(--danger)';
    msg.textContent = 'Incorrect username or password.';
    return;
  }
  msg.style.color = '';
  msg.textContent = '';
  document.getElementById('screen-login').classList.add('hidden');
  // short skeleton while the first data arrives (at least 0.6 s, at most 1.5 s)
  skeletonWhile(
    document.getElementById('services-grid-container'),
    () =>
      new Promise((r) => {
        const t = setInterval(() => {
          if (firstPullDone || !FIREBASE_DB) {
            clearInterval(t);
            r();
          }
        }, 100);
      }),
    600,
    1500,
  );
};

document.getElementById('login-eye').onclick = () => {
  const p = document.getElementById('login-pass');
  const eye = document.getElementById('login-eye');
  const show = p.type === 'password';
  p.type = show ? 'text' : 'password';
  eye.setAttribute('aria-pressed', show);
  eye.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
};

// Log out asks for confirmation first
document.getElementById('btn-logout').onclick = () => {
  document.getElementById('confirm-logout-detail').textContent = cart.length
    ? 'Your current cart will be cleared.'
    : '';
  openModal('modal-confirm-logout');
};

function closeLogoutConfirm() {
  closeModal('modal-confirm-logout');
}
document.getElementById('btn-confirm-logout-no').onclick = closeLogoutConfirm;
document.getElementById('btn-confirm-logout-back').onclick = closeLogoutConfirm;
document.getElementById('btn-confirm-logout-yes').onclick = () => {
  document.getElementById('login-form').reset();
  closeModal('modal-confirm-logout');
  cart = [];
  if (ownerUnlocked) lockStaffView();
  document.getElementById('screen-login').classList.add('hidden');
  document.getElementById('screen-splash').classList.remove('hidden');
};

/* ===== QR scanner (USB scanner = keyboard that types the QR text + Enter) ===== */
let scanBuf = '',
  scanLast = 0,
  scanIdle = null;
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const el = document.activeElement;
  if (el && /^(INPUT|TEXTAREA)$/.test(el.tagName)) return; // staff is typing in a box
  // a dropdown must not react to scanner letters
  if (el && el.tagName === 'SELECT' && e.key.length === 1) e.preventDefault();
  const now = Date.now();
  // scanners type much faster than people (400 ms gap keeps slow devices such as a Raspberry Pi
  // working)
  if (now - scanLast > 400) scanBuf = '';
  scanLast = now;
  clearTimeout(scanIdle);
  if (e.key === 'Enter') {
    if (scanBuf.length >= 3) {
      e.preventDefault();
      if (el && el.blur) el.blur();
      const text = scanBuf;
      scanBuf = '';
      handleScan(text);
    }
    scanBuf = '';
    return;
  }
  if (e.key.length === 1) scanBuf += e.key;
  // some scanners do not send Enter: when the typing stops, a buffer that looks like our QR text is
  // scanned anyway
  scanIdle = setTimeout(() => {
    if (/[?&]o=[^&\s]+|^LL-\S+$/i.test(scanBuf)) {
      const text = scanBuf;
      scanBuf = '';
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      handleScan(text);
    }
  }, 300);
});

function parseScanCode(text) {
  text = text.trim();
  const m = text.match(/[?&]o=([^&\s]+)/);
  if (m) return decodeURIComponent(m[1]);
  const m2 = text.match(/^LL-(.+)$/i);
  return m2 ? m2[1] : text;
}

let scanHighlightId = null,
  scanHighlightTab = null,
  scanSig = '',
  scanHighlightTimer = null;
const SCAN_HIGHLIGHT_MS = 15000; // how long the highlight stays when nothing is changed

// (Re)starts the countdown after which only the highlight design is removed (the row stays)
function startScanTimer() {
  clearTimeout(scanHighlightTimer);
  if (!scanHighlightId) return;
  scanHighlightTimer = setTimeout(() => {
    scanHighlightId = null;
    applyScanHighlight();
  }, SCAN_HIGHLIGHT_MS);
}

// Marks the scanned order's row in whichever table it is in
function applyScanHighlight() {
  document.querySelectorAll('tr.scan-hit').forEach((r) => r.classList.remove('scan-hit'));
  if (!scanHighlightId) return null;
  const norm = (s) => String(s).replace(/^#/, '').trim().toLowerCase();
  const tables = {
    orders: 'orders-table-body',
    completed: 'completed-table-body',
    deleted: 'deleted-table-body',
  };
  let hit = null,
    foundIn = null;
  Object.keys(tables).forEach((tab) => {
    document.querySelectorAll('#' + tables[tab] + ' tr').forEach((r) => {
      const cell = r.children[2]; // ORDER NO. column
      if (cell && norm(cell.textContent) === norm(scanHighlightId)) {
        hit = r;
        foundIn = tab;
      }
    });
  });
  if (!hit) return null;

  // The order moved to another tab (for example Orders -> Completed): the highlight is finished
  if (foundIn !== scanHighlightTab) {
    scanHighlightId = null;
    clearTimeout(scanHighlightTimer);
    return null;
  }

  // Payment or status was changed but the order is still here: keep the highlight, wait 15 more
  // seconds
  const o = orders.find((x) => norm(x.id) === norm(scanHighlightId));
  const sig = o ? o.payment + '|' + o.status : '';
  if (sig !== scanSig) {
    scanSig = sig;
    startScanTimer();
  }

  hit.classList.add('scan-hit');
  return hit;
}

// Small message at the bottom of the screen so staff always see that a scan was received
function scanToast(text) {
  let t = document.getElementById('scan-toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'scan-toast';
    t.style.cssText =
      'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);background:#0f2438;color:#fff;padding:12px 22px;border-radius:12px;font-weight:700;font-size:15px;z-index:300;box-shadow:0 10px 30px rgba(0,0,0,.3);';
    document.body.appendChild(t);
  }
  t.textContent = text;
  t.style.display = 'block';
  clearTimeout(t._h);
  t._h = setTimeout(() => {
    t.style.display = 'none';
  }, 3500);
}

function handleScan(raw) {
  // ignore scans on the welcome / login screens
  if (
    !['screen-splash', 'screen-login'].every((id) =>
      document.getElementById(id).classList.contains('hidden'),
    )
  )
    return;
  // ignore scans while staff is in the middle of something (service, checkout, receipt...)
  const openPopup = document.querySelector('.modal-overlay:not(.hidden):not(#modal-scan)');
  if (openPopup && openPopup.id === 'modal-emp-receipt') {
    closeModal('modal-emp-receipt'); // the order is already saved at this point
  } else if (openPopup) {
    scanToast('Scan received, but "' + openPopup.id + '" is open. Close it, then scan again.');
    return;
  }

  const esc = (s) =>
    String(s).replace(
      /[&<>"]/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
    );
  const clean = (s) => String(s).replace(/^#/, '').trim().toLowerCase();
  const code = parseScanCode(raw);
  const key = (raw.match(/[?&]k=([^&\s]+)/) || [])[1] || '';

  const message = (t, text) => {
    document.getElementById('scan-title').textContent = t;
    document.getElementById('scan-body').innerHTML =
      `<p style="text-align:center;color:var(--muted);margin:0;">${esc(text)}</p>`;
    const actions = document.getElementById('scan-actions');
    actions.innerHTML = '';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn-modal-addmore';
    b.style.width = '100%';
    b.textContent = 'CLOSE';
    b.onclick = () => closeModal('modal-scan');
    actions.appendChild(b);
    openModal('modal-scan');
  };

  let order = orders.find((o) => clean(o.id) === clean(code));
  let tab,
    isDeleted = false;
  if (order) {
    if (order.token && key && key.toLowerCase() !== String(order.token).toLowerCase()) {
      return message(
        'Invalid QR',
        'This QR code does not match the order. Ask the customer for the receipt.',
      );
    }
    // same rule as the tables: Paid + (For Pick-up or Claimed) = Completed, everything else =
    // Orders
    const done =
      order.payment === 'Paid' && (order.status === 'For Pick-up' || order.status === 'Claimed');
    tab = done ? 'completed' : 'orders';
  } else {
    order = deletedOrders.find((o) => clean(o.id) === clean(code));
    if (!order) return message('Order not found', `No order matches "${code}".`);
    tab = 'deleted';
    isDeleted = true;
  }

  // Highlight the row. The 15-second countdown starts when the pop-up is closed (see below).
  scanHighlightId = order.id;
  scanHighlightTab = tab;
  scanSig = order.payment + '|' + order.status;
  clearTimeout(scanHighlightTimer);
  jumpToScanned = true; // open the page that contains this order
  document.querySelector(`[data-tab="${tab}"]`).click(); // switch tab (also refreshes the tables)
  const hit = applyScanHighlight();
  if (hit) hit.scrollIntoView({ block: 'center', behavior: 'smooth' });

  // Status pop-up for this order
  const payCls = order.payment === 'Paid' ? 'paid' : 'unpaid';
  const statCls =
    { Received: 'received', Processing: 'processing', 'For Pick-up': 'pickup', Claimed: 'claimed' }[
      order.status
    ] || 'received';
  const row = (k, v) =>
    `<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:9px 0;border-top:1px dashed var(--border);"><span style="color:var(--muted);">${k}</span><b>${v}</b></div>`;
  let note;
  if (isDeleted) note = 'This order was deleted.';
  else if (order.status === 'Claimed') note = 'Already claimed.';
  else if (order.status === 'For Pick-up')
    note =
      order.payment === 'Paid'
        ? 'Ready for pick-up.'
        : `Ready for pick-up. Payment due: ${peso(order.subtotal)}.`;
  else note = 'Not ready yet.';

  document.getElementById('scan-title').textContent = order.id;
  document.getElementById('scan-body').innerHTML =
    row('Name', esc(order.customer)) +
    row('Laundry type', esc(orderTypes(order))) +
    row('Total loads', order.totalLoads) +
    row('Amount', peso(order.subtotal)) +
    row('Payment', `<span class="pill-badge ${payCls}">${order.payment}</span>`) +
    row(
      'Status',
      `<span class="pill-badge ${statCls}">${isDeleted ? 'Deleted' : order.status}</span>`,
    ) +
    `<p style="text-align:center;font-weight:800;margin:14px 0 0;">${note}</p>`;
  const actions = document.getElementById('scan-actions');
  actions.innerHTML = '';
  if (!isDeleted) {
    const qrBtn = document.createElement('button');
    qrBtn.type = 'button';
    qrBtn.className = 'btn-modal-addmore';
    qrBtn.style.cssText = 'width:100%;margin-top:14px;';
    qrBtn.textContent = 'VIEW QR / REPRINT RECEIPT';
    qrBtn.onclick = () => openSavedOrderQr(order);
    actions.appendChild(qrBtn);
  }
  openModal('modal-scan');
}

// Closing the status pop-up with the X starts the 15-second highlight countdown
document.querySelector('#modal-scan .modal-close-btn').addEventListener('click', startScanTimer);

// Initial startup
renderServicesGrid();
renderOrdersTables();
setupFitModals();
startShared();

// No long-press / right-click menu on the page (typing boxes keep theirs)
document.addEventListener('contextmenu', (e) => {
  if (!e.target.closest('input, textarea')) e.preventDefault();
});

// ---- On-screen keyboard for the touchscreen ----------------------------------
// Pops up when a typing box is tapped. It is built into the page, so it does not depend on the Pi's
// own keyboard.
// OSK_MODE: 'touch' = only on touchscreens | 'always' = everywhere | 'never' = off.  (Add ?kb=1 or
// ?kb=0 to the web address to test.)
const OSK_MODE = 'touch';
(function () {
  const qs = new URLSearchParams(location.search).get('kb');
  const mode = qs === '1' ? 'always' : qs === '0' ? 'never' : OSK_MODE;
  if (mode === 'never') return;
  if (mode === 'touch' && !(window.matchMedia && matchMedia('(any-pointer: coarse)').matches))
    return;

  const root = document.documentElement;
  const kb = document.createElement('div');
  kb.id = 'osk';
  document.body.appendChild(kb);
  let target = null,
    shift = false,
    symbols = false,
    numeric = false,
    decimal = false,
    buf = null,
    repeat = null;

  const eligible = (el) => {
    if (!el || el.disabled || el.readOnly || el.hasAttribute('data-no-osk')) return false;
    if (el.tagName === 'TEXTAREA') return true;
    if (el.tagName !== 'INPUT') return false;
    return ['text', 'password', 'search', 'tel', 'url', 'email', 'number', ''].includes(el.type);
  };
  const cap = (s) => (s.length ? s[0].toUpperCase() + s.slice(1) : s);
  const fire = () => target.dispatchEvent(new Event('input', { bubbles: true }));

  function layout() {
    const dig = '1234567890'.split('');
    if (numeric)
      return [
        ['1', '2', '3', 'back'],
        ['4', '5', '6', 'done'],
        ['7', '8', '9', 'hide'],
        [decimal ? '.' : 'gap', '0', 'gap', 'gap'],
      ];
    const bottom = [symbols ? 'ABC' : '123', 'space', 'done', 'hide'];
    if (symbols)
      return [
        [...dig, 'back'],
        '@#₱%&*()"\''.split(''),
        '+=/:;!?_~-'.split(''),
        [',', '.', '[', ']', '{', '}', '|', '\\', '^', '`'],
        bottom,
      ];
    return [
      [...dig, 'back'],
      'qwertyuiop'.split(''),
      'asdfghjkl-'.split(''),
      ['shift', ...'zxcvbnm,.'.split('')],
      bottom,
    ];
  }
  const LABEL = {
    back: '⌫',
    shift: '⇧',
    done: 'Done',
    hide: '⌄',
    space: 'space',
    gap: '',
    ABC: 'ABC',
    123: '123',
  };

  function render() {
    kb.classList.toggle('num', numeric);
    kb.innerHTML = layout()
      .map(
        (row) =>
          '<div class="r">' +
          row
            .map((k) => {
              const cls = ['k'];
              if (['back', 'shift', 'ABC', '123', 'hide'].includes(k)) cls.push('fn');
              if (k === 'done') cls.push('go');
              if (k === 'shift' && shift) cls.push('act');
              if (k === 'space') cls.push('sp');
              if (['shift', 'back', 'ABC', '123', 'done', 'hide'].includes(k) && !numeric)
                cls.push('wd');
              if (k === 'gap') cls.push('gap');
              const label =
                k in LABEL
                  ? LABEL[k]
                  : k.length === 1 && /[a-z]/.test(k) && shift
                    ? k.toUpperCase()
                    : k;
              return (
                '<button type="button" class="' +
                cls.join(' ') +
                '" data-k="' +
                k.replace(/"/g, '&quot;') +
                '" tabindex="-1">' +
                label +
                '</button>'
              );
            })
            .join('') +
          '</div>',
      )
      .join('');
    root.style.setProperty('--kb-h', kb.offsetHeight + 'px');
  }

  function autoShift() {
    // customer name: capital letter at the start of every word
    if (target && target.id === 'modal-cust-name') {
      const v = target.value.slice(
        0,
        target.selectionStart == null ? target.value.length : target.selectionStart,
      );
      shift = !v || /\s$/.test(v);
    }
  }

  function show(el) {
    target = el;
    symbols = false;
    shift = false;
    buf = null;
    numeric =
      el.type === 'number' ||
      ['numeric', 'decimal', 'tel'].includes(
        el.getAttribute('data-oskmode') || el.getAttribute('inputmode') || '',
      );
    decimal =
      el.type === 'number'
        ? el.step !== '1' || el.getAttribute('inputmode') === 'decimal'
        : el.getAttribute('inputmode') === 'decimal';
    if (!el.hasAttribute('data-oskmode'))
      el.setAttribute(
        'data-oskmode',
        el.getAttribute('inputmode') || (el.type === 'number' ? 'numeric' : 'text'),
      );
    el.setAttribute('inputmode', 'none'); // stop the system keyboard
    if (el.type === 'number' && el.value !== '') {
      buf = '';
      el.select();
    } // first tap replaces the old number
    autoShift();
    kb.classList.add('on');
    root.classList.add('osk-open');
    render();
    setTimeout(() => {
      try {
        el.scrollIntoView({ block: 'center' });
      } catch (e) {}
    }, 60);
  }
  function hide() {
    target = null;
    kb.classList.remove('on');
    root.classList.remove('osk-open');
    root.style.removeProperty('--kb-h');
  }

  function put(ch) {
    const el = target;
    if (!el) return;
    const max = el.maxLength > 0 ? el.maxLength : 0;
    if (el.type === 'number' || el.selectionStart == null) {
      // numbers and email boxes: build the text ourselves
      let v = buf === null ? el.value : buf;
      if (max && v.length >= max) return;
      if (ch === '.' && v.includes('.')) return;
      v += ch;
      buf = v;
      if (el.type !== 'number' || /^-?\d+(\.\d+)?$/.test(v)) {
        el.value = v;
        fire();
      }
      return;
    }
    const s = el.selectionStart,
      e = el.selectionEnd;
    if (max && el.value.length - (e - s) >= max) return;
    el.setRangeText(ch, s, e, 'end');
    fire();
  }
  function back() {
    const el = target;
    if (!el) return;
    if (el.type === 'number' || el.selectionStart == null) {
      let v = buf === null ? el.value : buf;
      v = v.slice(0, -1);
      buf = v;
      if (el.type !== 'number' || v === '' || /^-?\d+(\.\d+)?$/.test(v)) {
        el.value = v;
        fire();
      }
      return;
    }
    const s = el.selectionStart,
      e = el.selectionEnd;
    if (s !== e) el.setRangeText('', s, e, 'end');
    else if (s > 0) el.setRangeText('', s - 1, s, 'end');
    else return;
    fire();
  }
  function press(k) {
    if (!target) return;
    if (k === 'back') {
      back();
      autoShift();
      render();
      return;
    }
    if (k === 'shift') {
      shift = !shift;
      render();
      return;
    }
    if (k === '123' || k === 'ABC') {
      symbols = !symbols;
      render();
      return;
    }
    if (k === 'hide') {
      const el = target;
      hide();
      el.blur();
      return;
    }
    if (k === 'done') {
      const el = target,
        form = el.form;
      hide();
      el.blur();
      if (form && form.requestSubmit) form.requestSubmit();
      else
        ['keydown', 'keyup'].forEach((t) =>
          el.dispatchEvent(
            new KeyboardEvent(t, {
              key: 'Enter',
              code: 'Enter',
              keyCode: 13,
              which: 13,
              bubbles: true,
            }),
          ),
        );
      return;
    }
    if (k === 'gap') return;
    const ch = k === 'space' ? ' ' : shift && /^[a-z]$/.test(k) ? k.toUpperCase() : k;
    put(ch);
    if (shift && /^[a-z]$/.test(k)) shift = false;
    autoShift();
    render();
  }

  // keys act the moment the finger touches them; the typing box keeps the focus
  kb.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.k');
    if (!b) return;
    e.preventDefault();
    const k = b.dataset.k;
    press(k);
    if (k === 'back') {
      // hold the delete key to keep deleting
      clearTimeout(repeat);
      clearInterval(repeat);
      repeat = setTimeout(() => {
        repeat = setInterval(() => press('back'), 70);
      }, 450);
    }
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) =>
    kb.addEventListener(t, () => {
      clearTimeout(repeat);
      clearInterval(repeat);
      repeat = null;
    }),
  );
  kb.addEventListener('mousedown', (e) => e.preventDefault());
  kb.addEventListener('click', (e) => e.preventDefault());

  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (eligible(el)) show(el);
    else if (!kb.contains(el)) hide();
  });
  document.addEventListener('focusout', () =>
    setTimeout(() => {
      if (!eligible(document.activeElement)) hide();
    }, 150),
  );
  setInterval(() => {
    if (target && target.getClientRects().length === 0) hide();
  }, 500); // the box was closed with its pop-up
})();

// Staff can't open the browser's own print page with Ctrl+P (the app's print buttons still work)
document.addEventListener(
  'keydown',
  (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P')) e.preventDefault();
  },
  true,
);

// Offline start-up: saves the app on this device so it opens even with no internet
if (
  'serviceWorker' in navigator &&
  (location.protocol === 'https:' || location.hostname === 'localhost')
) {
  window.addEventListener('load', () => {
    try {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    } catch (e) {}
  });
}
