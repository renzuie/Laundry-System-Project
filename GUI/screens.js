/* ===== LABADA LINK · Easy screens =====
   Loaded after the main script. It only adds to the page; the original code and data rules are not
   changed.
   The Text size and ? buttons at the bottom-left belong to this layer. */
(function () {
  'use strict';
  const LS = {
    get(k, d) {
      try {
        const v = localStorage.getItem(k);
        return v == null ? d : v;
      } catch (e) {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, v);
      } catch (e) {}
    },
  };
  const esc = (t) =>
    String(t == null ? '' : t).replace(
      /[&<>"]/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
    );
  const easyOn = () => document.body.classList.contains('easy');
  const COLORS = {
    Received: '#3fae7a',
    Processing: '#edb143',
    'For Pick-up': '#4fb0e6',
    Claimed: '#7a8aa0',
  };

  /* ---------- control bar: text size + Easy Mode on/off ---------- */

  const bar = document.createElement('div');
  bar.id = 'ez-bar';
  bar.innerHTML =
    '<button type="button" class="ez-help" aria-label="Help">?</button>';
  document.body.appendChild(bar);


  /* ---------- "?" help: short steps for the screen (or pop-up) that is open ---------- */
  const HELP = {
    'ez-who': [
      'Who is working?',
      [
        'Tap your name.',
        'Enter your PIN on the number pad.',
        'Not on the list? Ask the owner to add you in the Staff tab.',
      ],
    ],
    'view-services': [
      'Choose a service',
      [
        'Put the laundry on the scale. No scale? Tap INPUT MANUALLY and type the weight.',
        'Tap PROCEED TO SERVICES, then tap a service card.',
        'Type the customer name. The weight is already filled in.',
        'Tap PLACE ORDER, then print the customer receipt and the bag tag.',
      ],
    ],
    'view-orders': [
      'Orders',
      [
        'Each card is one order. Tap its big button to move it to the next step.',
        'Wrong tap? Press UNDO within 6 seconds, or tap Undo last change on the card.',
        'Tick several cards to move them together. Use the search box to find an order.',
      ],
    ],
    'view-completed': [
      'Completed orders',
      [
        'Claimed orders are kept here.',
        'Use the search box to find an order.',
        'Open the report to see the totals.',
      ],
    ],
    'view-deleted': [
      'Deleted orders',
      [
        'Deleted orders stay here, with the reason they were deleted.',
        'Tap RESTORE to bring an order back to Orders.',
      ],
    ],
    'view-staff': [
      'Staff',
      ['This is the staff list for the shop.', 'Ask the owner if something needs to be changed.'],
    ],
    'modal-type': [
      'Type of clothes',
      [
        'Tap Lightweight (shirts, pants), Heavyweight (jeans, thick clothes) or Comforter (bedding).',
        'The next screen asks for the customer name and weight.',
      ],
    ],
    'modal-service': [
      'New order',
      [
        'Type the customer name.',
        'Enter the weight in kg. Lightweight: up to 7 kg a load. Heavyweight: up to 5 kg a load.',
        'Add detergent or fabric conditioner with + and −, if the customer wants it.',
        'Check the total at the bottom, then tap PLACE ORDER.',
      ],
    ],
    'modal-cust-receipt': [
      'Printing the receipts',
      [
        'Tap PRINT to print the customer copy.',
        'NEXT turns on after the customer copy is printed.',
        'Tap NEXT, then print the bag tag and attach it to the laundry.',
      ],
    ],
    'modal-edit-services': [
      'Edit prices',
      [
        'Pick a list: Lightweight, Heavyweight, Comforter or Add-ons.',
        'Tap + or − to change a price by 5, or type an exact number.',
        'Tap Save Changes. Your changes are recorded in the price log.',
      ],
    ],
  };
  const helpEl = document.createElement('div');
  helpEl.id = 'ez-help';
  helpEl.innerHTML =
    '<div class="ez-help-card" role="dialog" aria-modal="true"><div class="ez-help-head"><span class="ez-help-ico">?</span><h3></h3></div><div class="ez-help-body"><ol></ol><button type="button" class="ez-help-ok">Got it</button><button type="button" class="ez-help-tour">Show the quick tour</button></div></div>';
  document.body.appendChild(helpEl);
  const closeHelp = () => helpEl.classList.remove('open');
  helpEl.onclick = (e) => {
    if (e.target === helpEl) closeHelp();
  };
  helpEl.querySelector('.ez-help-ok').onclick = closeHelp;
  function openHelp() {
    const modals = [...document.querySelectorAll('.modal-overlay:not(.hidden)')]
      .map((m) => m.id)
      .filter((id) => HELP[id]);
    const view = (document.querySelector('.view-section.active') || {}).id;
    const gate = document.getElementById('ez-who');
    const h = HELP[
      modals.length
        ? modals[modals.length - 1]
        : gate && gate.classList.contains('open')
          ? 'ez-who'
          : view
    ] || [
      'Need help?',
      ['Tap a card or button on the screen to continue.', 'Ask the owner if you are not sure.'],
    ];
    helpEl.querySelector('h3').textContent = h[0];
    helpEl.querySelector('ol').innerHTML = h[1].map((t) => '<li></li>').join('');
    helpEl.querySelectorAll('li').forEach((li, i) => {
      li.textContent = h[1][i];
    });
    helpEl.querySelector('.ez-help-tour').style.display =
      document.querySelector('.modal-overlay:not(.hidden)') ||
      (gate && gate.classList.contains('open'))
        ? 'none'
        : '';
    helpEl.classList.add('open');
  }
  helpEl.querySelector('.ez-help-tour').onclick = () => {
    closeHelp();
    if (window.ezTourStart) window.ezTourStart();
  };
  bar.querySelector('.ez-help').onclick = openHelp;

  /* ---------- undo toast ---------- */
  const toastEl = document.createElement('div');
  toastEl.id = 'ez-toast';
  document.body.appendChild(toastEl);
  let toastTimer = 0;
  function toast(msg, undo) {
    clearTimeout(toastTimer);
    toastEl.innerHTML =
      '<span>' + esc(msg) + '</span>' + (undo ? '<button type="button">UNDO</button>' : '');
    toastEl.style.display = 'flex';
    if (undo)
      toastEl.querySelector('button').onclick = () => {
        undo();
        toastEl.style.display = 'none';
      };
    toastTimer = setTimeout(
      () => {
        toastEl.style.display = 'none';
      },
      undo ? 6000 : 3000,
    );
  }

  /* ---------- 3 · services: short description, Wash / Dry / Fold chips, today strip ---------- */
  const DESC = {
    wdf: 'Complete service, ready to wear',
    wd: 'Washed and dried, not folded',
    wo: 'Clean only, you dry it',
    do: 'Bring it already washed',
    fo: 'Neatly folded and packed',
  };
  const STEPS = { wdf: [1, 1, 1], wd: [1, 1, 0], wo: [1, 0, 0], do: [0, 1, 0], fo: [0, 0, 1] };
    function ezStrip(el, items) {
    ezStrip0(el, items);
    if (el.id === 'ez-strip-services' && window.ezBackBtn) el.appendChild(window.ezBackBtn);
  }
  function ezStrip0(el, items) {
    el.innerHTML = items
      .map(
        (i) => '<span class="ez-stat ' + (i.cls || '') + '"><b>' + i.n + '</b> ' + i.t + '</span>',
      )
      .join('');
  }
  function ezServices() {
    const grid = document.getElementById('services-grid-container');
    if (!grid) return;
    grid.querySelectorAll('.service-card').forEach((c) => {
      c.querySelectorAll('.ez-desc, .ez-steps').forEach((x) => x.remove());
      const id = c.dataset.serviceId;
      const d = document.createElement('div');
      d.className = 'ez-desc ez-only';
      d.textContent = DESC[id] || '';
      const st = document.createElement('div');
      st.className = 'ez-steps ez-only';
      st.innerHTML = ['Wash', 'Dry', 'Fold']
        .map(
          (n, i) =>
            '<span class="ez-step' + ((STEPS[id] || [])[i] ? ' on' : '') + '">' + n + '</span>',
        )
        .join('');
      c.style.position = 'relative';
      c.appendChild(d);
      c.appendChild(st);
    });
    const btn = document.querySelector('#btn-edit-services span');
    if (btn) btn.textContent = easyOn() ? 'EDIT PRICES' : 'EDIT';
    let strip = document.getElementById('ez-strip-services');
    if (!strip) {
      strip = document.createElement('div');
      strip.id = 'ez-strip-services';
      strip.className = 'ez-strip';
      grid.before(strip);
    }
    const t0 = new Date();
    t0.setHours(0, 0, 0, 0);
    const open = orders.filter((o) => o.status !== 'Claimed');
    ezStrip(strip, [
      { n: orders.filter((o) => (o.created || 0) >= t0.getTime()).length, t: 'orders today' },
      { n: orders.filter((o) => o.status === 'For Pick-up').length, t: 'ready for pick-up' },
      {
        n: open.filter((o) => o.payment !== 'Paid').length,
        t: 'unpaid',
        cls: open.some((o) => o.payment !== 'Paid') ? 'warn' : '',
      },
    ]);
  }
  const _rsg = renderServicesGrid;
  renderServicesGrid = function () {
    _rsg.apply(this, arguments);
    ezServices();
  };

  /* ---------- 4 · order pop-up: name chips, quick weights, fixed total bar ---------- */
  function ezOrderModal() {
    const win = document.querySelector('#modal-service .modal-window');
    if (!win || typeof activeService === 'undefined' || !activeService) return;
    win.querySelectorAll('.ez-chips').forEach((x) => x.remove());
    const names = [
      ...new Set(orders.map((o) => o.customer).filter((n) => n && n !== 'Walk-in')),
    ].slice(0, 4);
    const inp = document.getElementById('modal-cust-name');
    if (names.length) {
      const c = document.createElement('div');
      c.className = 'ez-chips ez-only';
      c.innerHTML = names
        .map(
          (n) =>
            '<button type="button" class="ez-chip" data-n="' + esc(n) + '">' + esc(n) + '</button>',
        )
        .join('');
      c.querySelectorAll('button').forEach(
        (b) =>
          (b.onclick = () => {
            inp.value = b.dataset.n;
            inp.dispatchEvent(new Event('input', { bubbles: true }));
          }),
      );
      inp.after(c);
    }
    const wrap = win.querySelector('.dial-kg-wrap'),
      box = document.getElementById('modal-weight-box');
    if (wrap && box && box.style.display !== 'none' && !activeService.fee && typeof isPiece === 'function' && isPiece()) {
      const piece = typeof isPiece === 'function' && isPiece();
      const vals = piece
        ? [1, 2, 3, 4]
        : typeof activeCat !== 'undefined' && activeCat === 1
          ? [5, 10, 15, 20]
          : [3, 5, 7, 10, 14];
      const c = document.createElement('div');
      c.className = 'ez-chips center ez-only';
      c.innerHTML = vals
        .map(
          (v) =>
            '<button type="button" class="ez-chip" data-v="' +
            v +
            '">' +
            v +
            (piece ? ' pc' : ' kg') +
            '</button>',
        )
        .join('');
      c.querySelectorAll('button').forEach(
        (b) =>
          (b.onclick = () => {
            const e = document.getElementById('dial-weight-input');
            e.value = piece ? b.dataset.v : (+b.dataset.v).toFixed(1);
            recalculateModal();
          }),
      );
      wrap.after(c);
    }
    if (!win.querySelector('.ez-foot')) {
      const foot = document.createElement('div');
      foot.className = 'ez-foot';
      foot.append(win.querySelector('.calc-summary-box'), win.querySelector('.modal-actions-row'));
      win.appendChild(foot);
    }
  }
  const _ow = openServiceWeighModal;
  openServiceWeighModal = function () {
    const r = _ow.apply(this, arguments);
    ezOrderModal();
    return r;
  };
  const _ss = syncServiceModal;
  syncServiceModal = function () {
    const r = _ss.apply(this, arguments);
    ezOrderModal();
    return r;
  };

  /* ---------- 6 · customer receipt: slip on the left, buttons together on the right ---------- */
  (function () {
    const w = document.querySelector('#modal-cust-receipt .modal-window');
    const pr = document.getElementById('btn-print-cust-receipt'),
      nx = document.getElementById('btn-receipt-next'),
      bk = document.getElementById('btn-receipt-back');
    if (!w || !pr || !nx || !bk) return;
    const side = document.createElement('div');
    side.className = 'ez-rc-side';
    side.append(pr, nx, bk);
    w.appendChild(side);
  })();

  /* ---------- 5 · payment: clearer wording ---------- */
  const payNow = document.getElementById('btn-pay-now');
  if (payNow) payNow.textContent = 'PAID NOW';

  /* ---------- orders / completed / deleted as cards ---------- */
  /* "Undo last change": the last status/payment change of each order is remembered on this
     device (not sent online) */
  const UNDO_KEY = 'll_ez_undo',
    ukey = (o) => o.token || o.id;
  const undoMap = (() => {
    try {
      const m = JSON.parse(LS.get(UNDO_KEY, '{}')) || {},
        cut = Date.now() - 3 * 864e5;
      Object.keys(m).forEach((k) => {
        if (!m[k] || m[k].at < cut) delete m[k];
      });
      return m;
    } catch (e) {
      return {};
    }
  })();
  const undoSave = () => LS.set(UNDO_KEY, JSON.stringify(undoMap));
  function undoNote(o, prev) {
    undoMap[ukey(o)] = {
      from: prev.status,
      fromPay: prev.payment,
      to: o.status,
      toPay: o.payment,
      at: Date.now(),
      by: window.ezWhoName ? ezWhoName() : '',
    };
    undoSave();
  }
  const canUndo = (o) => {
    const u = undoMap[ukey(o)];
    return (
      !!u &&
      u.to === o.status &&
      u.toPay === o.payment &&
      (u.from !== u.to || u.fromPay !== u.toPay)
    );
  };
  const ago = (t) => {
    const m = Math.max(0, Math.round((Date.now() - t) / 60000));
    return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago';
  };
  function undoAsk(o, row) {
    const u = undoMap[ukey(o)];
    if (!u) return;
    row.innerHTML =
      '<span class="ez-undo-q">Go back to <b>' +
      esc(u.from) +
      (u.fromPay !== u.toPay ? ' · ' + esc(u.fromPay) : '') +
      '</b>?<small>' +
      (u.by ? 'Changed by ' + esc(u.by) + ' · ' : 'Changed ') +
      ago(u.at) +
      '</small></span><button type="button" class="ez-link ez-next ok" data-yes>YES, UNDO</button><button type="button" class="ez-link" data-no>No</button>';
    row.querySelector('[data-no]').onclick = () => renderOrdersTables();
    row.querySelector('[data-yes]').onclick = () => {
      const prev = { status: o.status, payment: o.payment };
      Object.assign(o, { status: u.from, payment: u.fromPay });
      delete undoMap[ukey(o)];
      undoSave();
      saveStored('ll_orders', orders);
      renderOrdersTables();
      toast(o.customer + ': back to ' + u.from, () => {
        Object.assign(o, prev);
        saveStored('ll_orders', orders);
        renderOrdersTables();
      });
    };
  }
  const ezSel = new Set(); // orders ticked on the Orders tab for "move together"
  function setOrder(o, changes, msg) {
    const prev = { status: o.status, payment: o.payment };
    Object.assign(o, changes);
    undoNote(o, prev);
    saveStored('ll_orders', orders);
    renderOrdersTables();
    toast(msg, () => {
      Object.assign(o, prev);
      saveStored('ll_orders', orders);
      renderOrdersTables();
    });
  }
  function nextStep(o) {
    if (o.status === 'Received')
      return {
        t: 'START WASHING ›',
        ch: { status: 'Processing' },
        msg: o.customer + ': washing started',
      };
    if (o.status === 'Processing')
      return {
        t: 'MARK READY ›',
        ch: { status: 'For Pick-up' },
        msg: o.customer + ': ready for pick-up',
      };
    if (o.status === 'For Pick-up')
      return o.payment === 'Paid'
        ? { t: 'MARK CLAIMED ›', ch: { status: 'Claimed' }, ok: 1, msg: o.customer + ': claimed' }
        : {
            t: 'PAID · MARK CLAIMED ›',
            ch: { status: 'Claimed', payment: 'Paid' },
            ok: 1,
            msg: o.customer + ': paid and claimed',
          };
    return null;
  }
  const when = (t) =>
    t
      ? new Date(t).toLocaleString('en-PH', {
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        })
      : '';
  const svcText = (o) =>
    (o.items || [])
      .map((i) => String(i.name || '').replace(' · ', ' – ') + ' (' + i.loads + ')')
      .join(', ');

  function cardFor(o, tab) {
    const el = document.createElement('article');
    const stale = typeof staleDays === 'function' && staleDays(o) >= STALE_DAYS;
    el.className =
      'ez-card' +
      (stale ? ' stale' : '') +
      (scanHighlightId && scanHighlightTab === tab && o.id === scanHighlightId ? ' hit' : '');
    el.style.setProperty('--c', COLORS[o.status] || '#52aee6');
    const ns = nextStep(o);
    const chk =
      tab === 'completed'
        ? '<input type="checkbox" data-sel-order="' +
          esc(o.id) +
          '" ' +
          (selectedCompleted.has(o.id) ? 'checked' : '') +
          ' aria-label="Select ' +
          esc(o.id) +
          '">'
        : tab === 'orders' && ns && !ns.ch.payment
          ? '<input type="checkbox" data-ez-sel="' +
            esc(o.id) +
            '" ' +
            (ezSel.has(o.id) ? 'checked' : '') +
            ' aria-label="Tick ' +
            esc(o.id) +
            ' to move with other orders">'
          : '';
    el.innerHTML =
      '<div class="ez-row"><div class="ez-name">' +
      chk +
      esc(o.customer) +
      '</div><div class="ez-no">' +
      esc(o.id) +
      '</div></div>' +
      '<div class="ez-sub">' +
      esc(svcText(o)) +
      ' · ' +
      esc(when(o.created)) +
      '</div>' +
      (window.ezHandled && ezHandled(o)
        ? '<div class="ez-sub ez-who-line">' + esc(ezHandled(o)) + '</div>'
        : '') +
      '<div class="ez-row"><div class="ez-total">' +
      peso(o.subtotal) +
      '</div><button type="button" class="ez-pill ' +
      (o.payment === 'Paid' ? 'paid' : 'unpaid') +
      '" data-pay ' +
      (o.status === 'Claimed' ? 'disabled' : '') +
      ' aria-label="Payment ' +
      o.payment +
      '. Tap to change">' +
      (o.payment === 'Paid' ? 'PAID' : 'UNPAID') +
      '</button></div>' +
      (stale ? '<div class="ez-warn">⚠ ' + staleDays(o) + ' days waiting for pick-up</div>' : '') +
      '<div class="ez-act"><span class="ez-status">' +
      esc(o.status) +
      '</span>' +
      (ns
        ? '<button type="button" class="ez-next' +
          (ns.ok ? ' ok' : '') +
          '" data-next>' +
          ns.t +
          '</button>'
        : '') +
      '</div>' +
      '<div class="ez-act"><button type="button" class="ez-link" data-qr-order="' +
      esc(o.id) +
      '">Receipt</button>' +
      (o.status === 'Received'
        ? '<button type="button" class="ez-link danger" data-del>Remove order</button>'
        : '') +
      (canUndo(o)
        ? '<button type="button" class="ez-link" data-undo>↶ Undo last change</button>'
        : '') +
      '</div>';
    const un = el.querySelector('[data-undo]');
    if (un) un.onclick = () => undoAsk(o, un.parentNode);
    const pay = el.querySelector('[data-pay]');
    if (pay)
      pay.onclick = () => {
        const to = o.payment === 'Paid' ? 'Unpaid' : 'Paid';
        setOrder(o, { payment: to }, o.customer + ': marked ' + to.toLowerCase());
      };
    const nx = el.querySelector('[data-next]');
    if (nx) nx.onclick = () => setOrder(o, ns.ch, ns.msg);
    const del = el.querySelector('[data-del]');
    if (del) del.onclick = () => askDeleteConfirm(o);
    return el;
  }
  function deletedCard(o) {
    const el = document.createElement('article');
    el.className = 'ez-card';
    el.style.setProperty('--c', '#7a8aa0');
    el.innerHTML =
      '<div class="ez-row"><div class="ez-name"><input type="checkbox" data-sel-deleted="' +
      esc(o.id) +
      '" ' +
      (selectedDeleted.has(o.id) ? 'checked' : '') +
      ' aria-label="Select ' +
      esc(o.id) +
      '">' +
      esc(o.customer) +
      '</div><div class="ez-no">' +
      esc(o.id) +
      '</div></div>' +
      '<div class="ez-sub">' +
      esc(svcText(o)) +
      '</div>' +
      '<div class="ez-row"><div class="ez-total">' +
      peso(o.subtotal) +
      '</div></div>' +
      '<div class="ez-sub">' +
      (o.deletedAt ? 'Removed ' + esc(when(o.deletedAt)) : 'Removed') +
      (o.deleteReason ? ' · Reason: ' + esc(o.deleteReason) : '') +
      '</div>' +
      '<div class="ez-act"><button type="button" class="ez-next ok" data-restore>RESTORE ORDER</button></div>';
    el.querySelector('[data-restore]').onclick = () => {
      const i = deletedOrders.findIndex((x) => x.id === o.id);
      if (i < 0) return;
      const back = deletedOrders.splice(i, 1)[0];
      delete back.deleteReason;
      delete back.deletedAt;
      orders.unshift(back);
      saveStored('ll_orders', orders);
      saveStored('ll_deleted', deletedOrders);
      renderOrdersTables();
      toast(o.customer + ': restored', () => {
        const j = orders.findIndex((x) => x.id === o.id);
        if (j < 0) return;
        deletedOrders.unshift(orders.splice(j, 1)[0]);
        saveStored('ll_orders', orders);
        saveStored('ll_deleted', deletedOrders);
        renderOrdersTables();
      });
    };
    return el;
  }
  function ezCards() {
    if (typeof TABLE_IDS === 'undefined') return;
    Object.keys(TABLE_IDS).forEach((tab) => {
      const tbody = document.getElementById(TABLE_IDS[tab]);
      const card = tbody.closest('.data-table-card');
      let box = document.getElementById('ez-cards-' + tab);
      if (!box) {
        box = document.createElement('div');
        box.id = 'ez-cards-' + tab;
        box.className = 'ez-cards';
        card.after(box);
      }
      let strip = document.getElementById('ez-strip-' + tab);
      if (!strip && tab === 'completed') {
        strip = document.createElement('div');
        strip.id = 'ez-strip-' + tab;
        strip.className = 'ez-strip';
        card.before(strip);
      }
      if (!easyOn()) {
        box.innerHTML = '';
        return;
      }
      const rows = Array.from(tbody.children).filter(
        (r) => !r.classList.contains('pad-row') && r.style.display !== 'none' && r.children[2],
      );
      const list = tab === 'deleted' ? deletedOrders : orders;
      const norm = (s) => String(s).replace(/^#/, '').trim().toLowerCase();
      box.innerHTML = '';
      rows.forEach((r) => {
        const o = list.find((x) => norm(x.id) === norm(r.children[2].textContent));
        if (o) box.appendChild(tab === 'deleted' ? deletedCard(o) : cardFor(o, tab));
      });
      if (!box.children.length) box.innerHTML = '<div class="ez-empty">No orders here.</div>';
      if (tab === 'completed' && strip) {
        const shown = list.filter((o) => completedMatched.some((id) => norm(id) === norm(o.id)));
        const sales = shown
          .filter((o) => o.payment === 'Paid')
          .reduce((t, o) => t + (o.subtotal || 0), 0);
        const waiting = shown.filter((o) => staleDays(o) >= STALE_DAYS).length;
        ezStrip(strip, [
          { n: peso(sales), t: 'paid sales shown' },
          { n: waiting, t: 'unclaimed 3+ days', cls: waiting ? 'bad' : '' },
        ]);
      }
    });
  }
  const _pt = paginateTables;
  paginateTables = function () {
    _pt.apply(this, arguments);
    ezCards();
    ezServices();
    if (window.ezBatchUpdate) ezBatchUpdate();
  };

  /* ---------- 11 · report: closing summary at the top ---------- */
  const _ocr = openCompletedReport;
  openCompletedReport = function () {
    _ocr.apply(this, arguments);
    if (!easyOn()) return;
    const list = completedScopeOrders();
    if (!list.length) return;
    const sum = (f) => list.filter(f).reduce((t, o) => t + (o.subtotal || 0), 0);
    const html =
      '<div class="ez-sum"><div class="rp-row"><span>Orders</span><span>' +
      list.length +
      '</span></div>' +
      '<div class="rp-row"><span>Paid sales</span><span>' +
      peso(sum((o) => o.payment === 'Paid')) +
      '</span></div>' +
      '<div class="rp-row"><span>Unpaid</span><span>' +
      peso(sum((o) => o.payment !== 'Paid')) +
      '</span></div>' +
      '<div class="rp-row"><span>Unclaimed 3+ days</span><span>' +
      list.filter((o) => staleDays(o) >= STALE_DAYS).length +
      '</span></div></div>';
    const line = document.querySelector('#report-paper .rp-line');
    if (line) line.insertAdjacentHTML('afterend', html);
  };

  /* ---------- 12 · delete: ask why ---------- */
  const detail = document.getElementById('confirm-delete-detail');
  if (detail) {
    const wrap = document.createElement('div');
    wrap.id = 'ez-reasons';
    wrap.className = 'ez-chips center ez-only';
    wrap.innerHTML = ['Customer left', 'Mistake', 'Duplicate', 'Other']
      .map(
        (r, i) =>
          '<button type="button" class="ez-chip" aria-pressed="' +
          (i === 0) +
          '">' +
          r +
          '</button>',
      )
      .join('');
    wrap
      .querySelectorAll('button')
      .forEach(
        (b) =>
          (b.onclick = () =>
            wrap
              .querySelectorAll('button')
              .forEach((x) => x.setAttribute('aria-pressed', String(x === b)))),
      );
    detail.after(wrap);
    const yes = document.getElementById('btn-confirm-delete-yes'),
      old = yes.onclick;
    yes.onclick = function () {
      const o = orders.find((x) => x.id === deleteConfirmOrderId);
      const pick = wrap.querySelector('[aria-pressed="true"]');
      if (o && easyOn()) {
        o.deletedAt = Date.now();
        o.deleteReason = pick ? pick.textContent : '';
      }
      return old.apply(this, arguments);
    };
  }

  /* ---------- 9 · scan pop-up: the next step as one big button ---------- */
  const _hs = handleScan;
  handleScan = function () {
    const r = _hs.apply(this, arguments);
    try {
      const modal = document.getElementById('modal-scan');
      if (!easyOn() || modal.classList.contains('hidden')) return r;
      const id = document.getElementById('scan-title').textContent.trim();
      const o = orders.find((x) => x.id === id),
        ns = o && nextStep(o);
      const actions = document.getElementById('scan-actions');
      if (ns && !actions.querySelector('.ez-next')) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ez-next' + (ns.ok ? ' ok' : '');
        b.textContent = ns.t;
        b.onclick = () => {
          closeModal('modal-scan');
          setOrder(o, ns.ch, ns.msg);
        };
        actions.prepend(b);
      }
    } catch (e) {}
    return r;
  };

  /* ---------- delete wording: orders can now be restored ---------- */
  const _adc = askDeleteConfirm;
  askDeleteConfirm = function () {
    _adc.apply(this, arguments);
    if (easyOn()) {
      const d = document.getElementById('confirm-delete-detail');
      d.textContent = d.textContent.replace(
        "can't be restored",
        'can be restored from the Deleted tab',
      );
    }
  };

  /* ---------- 13 · edit prices: big − / + buttons ---------- */
  function ezPrices(root) {
    root.querySelectorAll('.edit-price input').forEach((inp) => {
      const w = inp.closest('.edit-price');
      if (w.querySelector('.ez-pm')) return;
      const mk = (t, d) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ez-pm';
        b.textContent = t;
        b.setAttribute('aria-label', d < 0 ? 'Lower price' : 'Raise price');
        b.onclick = () => {
          inp.value = Math.max(0, (parseFloat(inp.value) || 0) + d);
        };
        return b;
      };
      w.prepend(mk('−', -5));
      w.append(mk('+', 5));
    });
  }
  const mo = new MutationObserver(() => ezPrices(document));
  ['edit-pane-services', 'edit-pane-addons'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) mo.observe(el, { childList: true, subtree: true });
  });

  /* ---------- 14 · weighing scale: live reading → "Use this weight"
     Until the load cell is installed, a simulated scale is used. A real load cell (HX711 on the Pi)
     can send {"kg": 6.42} over a WebSocket;
     open the page with ?scale=ws to read ws://127.0.0.1:8765 instead of the simulator. ----------
     */
  const Scale = (function () {
    const WIN = 10,
      TOL = 0.03,
      MAX = 60,
      ROUND = 0.1;
    let raw = 0,
      tare = 0,
      goal = 0,
      wob = 0,
      hist = [],
      subs = [],
      mode = 'sim';
    const net = () => Math.max(0, raw - tare);
    function state() {
      const n = net(),
        settled = hist.length >= WIN && Math.max(...hist) - Math.min(...hist) <= TOL;
      return { kg: n, empty: n < 0.05, over: n > MAX, stable: settled && n >= 0.05 && n <= MAX };
    }
    function push(v) {
      raw = v;
      hist.push(net());
      if (hist.length > WIN) hist.shift();
      subs.forEach((f) => f(state()));
    }
    const modalOpen = () => {
      const m = document.getElementById('modal-service'),
        w = document.getElementById('ez-weigh');
      return (m && !m.classList.contains('hidden')) || (w && w.classList.contains('open'));
    };
    if (/[?&]scale=ws\b/.test(location.search)) {
      mode = 'ws';
      (function connect() {
        let w;
        try {
          w = new WebSocket('ws://127.0.0.1:8765');
        } catch (e) {
          return;
        }
        w.onmessage = (e) => {
          try {
            const d = JSON.parse(e.data);
            if (typeof d.kg === 'number') push(d.kg);
          } catch (e2) {}
        };
        w.onclose = () => setTimeout(connect, 2000);
      })();
    } else {
      setInterval(() => {
        // simulator: smooth approach to the goal, a wobble right after placing, tiny noise
        if (!modalOpen()) return;
        const w = wob > 0 ? (Math.random() - 0.5) * 0.5 * (wob / 12) : 0;
        wob = Math.max(0, wob - 1);
        raw += (goal - raw) * 0.35;
        push(Math.max(0, raw + w + (Math.random() - 0.5) * 0.016));
      }, 100);
    }
    return {
      mode,
      state,
      MAX,
      ROUND,
      on: (f) => subs.push(f),
      zero: () => {
        tare = raw;
        hist = [];
      },
      add: (kg) => {
        goal += kg;
        wob = 12;
      },
      clear: () => {
        goal = 0;
        wob = 8;
        tare = 0;
        hist = [];
      },
    };
  })();
  (function () {
    const fmt = (kg) => (Math.round(kg / Scale.ROUND) * Scale.ROUND).toFixed(1);
    let card;
    function build() {
      card = document.createElement('div');
      card.id = 'ez-scale';
      card.className = 'ez-scale ez-only';
      card.innerHTML =
        '<div class="ez-scale-top"><b>SCALE</b><span class="ez-scale-state" aria-live="polite"></span></div>' +
        '<div class="ez-scale-read"><span class="ez-scale-kg">0.00</span><small>kg</small></div>' +
        '<div class="ez-scale-btns"><button type="button" class="ez-scale-zero">Zero scale</button><button type="button" class="ez-scale-use" disabled>Use this weight</button></div>' +
        (Scale.mode === 'sim'
          ? '<details class="ez-sim"><summary>Test scale (simulator)</summary><div><button type="button" data-add="6.4">Put 6.4 kg on</button><button type="button" data-add="1.5">Add 1.5 kg</button><button type="button" data-add="0.8">Put basket 0.8 kg</button><button type="button" data-add="0">Remove all</button></div></details>'
          : '');
      card.querySelector('.ez-scale-zero').onclick = Scale.zero;
      card.querySelectorAll('[data-add]').forEach(
        (b) =>
          (b.onclick = () => {
            const v = +b.dataset.add;
            v ? Scale.add(v) : Scale.clear();
          }),
      );
      card.querySelector('.ez-scale-use').onclick = () => {
        const s = Scale.state();
        if (!s.stable) return;
        const el = document.getElementById('dial-weight-input');
        el.value = fmt(s.kg);
        recalculateModal();
        if (typeof scanToast === 'function') scanToast('Weight set to ' + fmt(s.kg) + ' kg');
      };
    }
    function paint(s) {
      if (!card || card.classList.contains('ez-off')) return;
      const k = s.over ? 'over' : s.empty ? 'empty' : s.stable ? 'stable' : 'weighing';
      card.dataset.s = k;
      card.querySelector('.ez-scale-state').textContent = {
        over: 'Too heavy (max ' + Scale.MAX + ' kg)',
        empty: 'Place laundry on the scale',
        weighing: 'Weighing…',
        stable: 'Stable ✓',
      }[k];
      card.querySelector('.ez-scale-kg').textContent = s.kg.toFixed(2);
      const u = card.querySelector('.ez-scale-use');
      u.disabled = !s.stable;
      u.textContent = s.stable ? 'Use ' + fmt(s.kg) + ' kg' : 'Use this weight';
    }
    function mount() {
      const win = document.querySelector('#modal-service .modal-window'),
        wrap = win && win.querySelector('.dial-kg-wrap'),
        box = document.getElementById('modal-weight-box');
      if (!wrap || !box || typeof activeService === 'undefined' || !activeService) return;
      if (!card) build();
      const show = false;
      card.classList.toggle('ez-off', !show);
      if (wrap.nextElementSibling !== card) wrap.after(card);
      paint(Scale.state());
    }
    Scale.on(paint);
    const _a = openServiceWeighModal;
    openServiceWeighModal = function () {
      const r = _a.apply(this, arguments);
      mount();
      return r;
    };
    const _b = syncServiceModal;
    syncServiceModal = function () {
      const r = _b.apply(this, arguments);
      mount();
      return r;
    };
  })();
    /* ---------- 14b · "Weigh the laundry": shown after sign-in, before the services ----------
     Live reading from the Scale above (simulator now, load cell later). "Input manually" lets the
     staff type the weight instead; "Proceed to services" keeps the weight and fills it into the
     Weight (KG) box of the order pop-up. ---------- */
  const ezWeigh = (function () {
    const fmt = (v) => (Math.round(v / Scale.ROUND) * Scale.ROUND).toFixed(1);
    let kg = null,
      manual = false,
      hadCart = false,
      after = null,
      el;
    const $ = (s) => el.querySelector(s);
    function readManual() {
      const v = parseFloat($('.ez-wg-input').value);
      return v > 0 && v <= Scale.MAX ? v : null;
    }
    function paint() {
      if (!el || !el.classList.contains('open')) return;
      const s = Scale.state(),
        k = s.over ? 'over' : s.empty ? 'empty' : s.stable ? 'stable' : 'weighing';
      el.dataset.s = manual ? 'manual' : k;
      el.classList.toggle('is-manual', manual);
      $('.ez-wg-state').textContent = {
        over: 'Too heavy (max ' + Scale.MAX + ' kg)',
        empty: 'Place laundry on the scale',
        weighing: 'Weighing…',
        stable: 'Stable ✓',
      }[k];
      $('.ez-wg-kg').textContent = s.kg.toFixed(2);
      $('.ez-wg-manual').textContent = manual ? 'Use the scale' : 'Input manually';
      const wv = manual ? readManual() : s.stable ? s.kg : 0;
      $('.ez-wg-go').disabled = !(wv >= 1 && wv <= Scale.MAX);
    }
    function build() {
      if (el) return;
      el = document.createElement('div');
      el.id = 'ez-weigh';
      el.innerHTML =
        '<div class="ez-wg-card" role="dialog" aria-label="Weigh the laundry">' +
        '<h2>Weigh the laundry</h2>' +
        '<p class="ez-wg-sub">Put the customer’s laundry on the scale</p>' +
        '<div class="ez-wg-panel">' +
        '<div class="ez-wg-auto">' +
        '<div class="ez-wg-state" aria-live="polite"></div>' +
        '<div class="ez-wg-read"><span class="ez-wg-kg">0.00</span><small>kg</small></div>' +
        '<button type="button" class="ez-wg-zero">Zero scale</button>' +
        (Scale.mode === 'sim'
          ? '<details class="ez-sim"><summary>Test scale (simulator)</summary><div><button type="button" data-add="6.4">Put 6.4 kg on</button><button type="button" data-add="1.5">Add 1.5 kg</button><button type="button" data-add="0.8">Put basket 0.8 kg</button><button type="button" data-add="0">Remove all</button></div></details>'
          : '') +
        '</div>' +
        '<div class="ez-wg-hand">' +
        '<div class="ez-wg-state">Type the weight in kg</div>' +
        '<div class="ez-wg-step"><button type="button" class="ez-wg-minus" aria-label="Less">−</button>' +
        '<input type="number" class="ez-wg-input" step="0.5" min="0.5" max="60" placeholder="0.0" inputmode="decimal">' +
        '<button type="button" class="ez-wg-plus" aria-label="More">+</button><span class="ez-wg-unit">kg</span></div>' +
        '<div class="ez-wg-chips"><button type="button" data-kg="3">3 kg</button><button type="button" data-kg="5">5 kg</button><button type="button" data-kg="7">7 kg</button><button type="button" data-kg="10">10 kg</button><button type="button" data-kg="14">14 kg</button></div>' +
        '</div>' +
        '</div>' +
        '<div class="ez-wg-btns"><button type="button" class="ez-wg-manual">Input manually</button><button type="button" class="ez-wg-go">Proceed to services</button></div>' +
        '</div>';
      document.body.appendChild(el);
      // put the weigh screen inside the Services tab, above the service cards
      document.getElementById('view-services').insertBefore(el, document.getElementById('services-grid-container'));
      
      const back = document.createElement('button');
      back.type = 'button';
      back.className = 'ez-wg-back';
      back.innerHTML =
        '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg><span>Weigh again</span>';
      back.onclick = () => open();
      window.ezBackBtn = back;
      const _st = document.getElementById('ez-strip-services');
      if (_st) _st.appendChild(back);
      const input = $('.ez-wg-input'),
        setV = (v) => {
          input.value = v.toFixed(1);
          paint();
        };
      $('.ez-wg-zero').onclick = Scale.zero;
      el.querySelectorAll('[data-add]').forEach(
        (b) =>
          (b.onclick = () => {
            const v = +b.dataset.add;
            v ? Scale.add(v) : Scale.clear();
          }),
      );
      $('.ez-wg-minus').onclick = () => setV(Math.max(0.5, (parseFloat(input.value) || 0) - 0.5));
      $('.ez-wg-plus').onclick = () =>
        setV(Math.min(Scale.MAX, (parseFloat(input.value) || 0) + 0.5));
      el.querySelectorAll('[data-kg]').forEach((b) => (b.onclick = () => setV(+b.dataset.kg)));
      input.oninput = paint;
      $('.ez-wg-manual').onclick = () => {
        manual = !manual;
        if (manual && !input.value) {
          const s = Scale.state();
          if (s.stable) input.value = fmt(s.kg); // start from what the scale shows
        }
        paint();
      };
      $('.ez-wg-go').onclick = () => {
        const s = Scale.state();
        kg = manual ? readManual() : s.stable ? +fmt(s.kg) : null;
        el.classList.remove('open');
        if (kg && typeof scanToast === 'function') scanToast('Weight: ' + fmt(kg) + ' kg');
        if (after) setTimeout(after, 700);
        after = null;
      };
    }
    function open(next) {
      build();
      after = next || null;
      kg = null;
      manual = false;
      $('.ez-wg-input').value = '';
      if (Scale.mode === 'sim') Scale.clear();
      el.classList.add('open');
      paint();
    }
    Scale.on(paint);
    // the weighed kg goes into the order pop-up (or a "kg" placeholder when nothing was weighed)
    const _osw = openServiceWeighModal;
    openServiceWeighModal = function () {
      const r = _osw.apply(this, arguments);
      const inp = document.getElementById('dial-weight-input');
      if (inp && activeService && !activeService.fee && !isPiece()) {
        if (kg) inp.value = fmt(kg);
        else {
          inp.value = '';
          inp.placeholder = 'kg';
        }
        recalculateModal();
      }
      return r;
    };
    // when the order is finished or cancelled the weight is forgotten, so the next customer is
    // never given the old weight
    const _rsg2 = renderServicesGrid;
    renderServicesGrid = function () {
      if (cart.length) hadCart = true;
      else if (hadCart) {
        hadCart = false;
        kg = null;
        if (el) open(); // weigh again for the next customer
        
      }
      return _rsg2.apply(this, arguments);
    };
    window.ezWeighOpen = open;
    return { open };
  })();

  /* ---------- 15 · "Who is working?": required each time the app opens, but only once the owner
     has added staff.
     The shop user name + password is only for starting the system; after that, log out comes back
     here.
     With no staff accounts the app works as before. The staff list is cached so the shop can sign
     in offline. ---------- */
  let ezStaff = null;
  (function () {
    const PALETTE = [
      '#52aee6,#0b4f9c',
      '#43c59e,#14795b',
      '#f2a65a,#c4631a',
      '#a78bfa,#5b3fc4',
      '#f472b6,#be3a7f',
      '#60a5fa,#2f5fd0',
    ];
    const gate = document.createElement('div');
    gate.id = 'ez-who';
    gate.innerHTML =
      '<div class="ez-who-bg"></div><div class="ez-who-card">' +
      '<div class="brand-logo-icon ez-who-logo"><img src="logo.png" alt="Labada Link" class="brand-img-src"></div>' +
      '<h2>Who is working?</h2><p class="ez-who-sub"></p>' +
      '<div class="ez-who-grid"></div><div class="ez-who-note">Not on the list? Ask the owner to add you in the Staff tab.</div>' +
      '<button type="button" class="ez-who-cancel ez-off">Cancel</button></div>';
    document.body.appendChild(gate);
    const img = gate.querySelector('img');
    img.onerror = () => {
      img.onerror = null;
      img.parentElement.classList.add('img-fallback');
    };
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'ez-who-chip ez-off';
    document.getElementById('ez-bar').appendChild(chip);
    const cacheGet = () => {
      try {
        return JSON.parse(LS.get('ll_staff_cache', '{}')) || {};
      } catch (e) {
        return {};
      }
    };
    async function loadStaff() {
      try {
        const live = await Promise.race([
          dbGet('staff'),
          new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 3000)),
        ]);
        LS.set('ll_staff_cache', JSON.stringify(live || {}));
        return live || {};
      } catch (e) {
        return cacheGet();
      }
    }
    const toList = (staff) =>
      Object.keys(staff)
        .map((id) => ({ id, ...staff[id] }))
        .filter((r) => r.active !== false && r.pinHash && r.name)
        .sort((a, b) => String(a.name).localeCompare(String(b.name)));
    const close = () => gate.classList.remove('open');
    const colour = (name) => {
      let h = 0;
      for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      const [a, b] = PALETTE[h % PALETTE.length].split(',');
      return 'linear-gradient(135deg,' + a + ',' + b + ')';
    };
    function signedIn(v) {
      ezStaff = v;
      close();
      chip.textContent = '● ' + v.name;
      chip.title = 'Signed in: ' + v.name + ' (tap to switch)';
      chip.classList.remove('ez-off');
      if (typeof scanToast === 'function') scanToast('Welcome, ' + v.name);
      ezWeigh.open();
      window.ezTour && ezTour(v.id);
    }
    function render(list, opts) {
      if (!list.length) {
        ezStaff = null;
        chip.classList.add('ez-off');
        close();
              ezWeigh.open();
        window.ezTour && ezTour('device');
        return;
      } // no staff accounts yet: the app opens as before
      const grid = gate.querySelector('.ez-who-grid');
      grid.innerHTML = '';
      list.forEach((r) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ez-who-btn';
        b.innerHTML =
          '<span class="ez-who-ico"></span><span class="ez-who-name"></span><span class="ez-who-tap">Tap to sign in</span>';
        const ic = b.querySelector('.ez-who-ico');
        ic.textContent = String(r.name).trim().charAt(0).toUpperCase();
        ic.style.background = colour(r.name);
        b.querySelector('.ez-who-name').textContent = r.name;
        b.onclick = async () => {
          const v = await pinDialog({
            title: 'Hello, ' + r.name,
            label: 'Enter your PIN',
            okText: 'SIGN IN',
            verify: async (p) =>
              staffPinHash(p) === r.pinHash
                ? { ok: true, value: { id: r.id, name: r.name } }
                : { ok: false, msg: 'Wrong PIN. Try again.' },
          });
          if (v) signedIn(v);
        };
        grid.appendChild(b);
      });
      const cancel = gate.querySelector('.ez-who-cancel');
      cancel.classList.toggle('ez-off', !(opts && opts.switching));
      cancel.onclick = close;
      gate.classList.add('open');
    }
    let shown = '';
    async function show(opts) {
      const cached = toList(cacheGet());
      if (cached.length) {
        shown = JSON.stringify(cached);
        render(cached, opts);
      } // open at once from the saved list, then refresh it
      const live = toList(await loadStaff());
      if (JSON.stringify(live) !== shown) {
        shown = JSON.stringify(live);
        render(live, opts);
      }
    }
    chip.onclick = () => show({ switching: true });
    const _ls = document.getElementById('login-form').onsubmit;
    document.getElementById('login-form').onsubmit = function (e) {
      const r = _ls.call(this, e);
      // the shop sign-in (start-up) worked
      if (document.getElementById('screen-login').classList.contains('hidden')) show();
      return r;
    };
    if (typeof AUTO_START !== 'undefined' && AUTO_START) show();
    const yes = document.getElementById('btn-confirm-logout-yes'),
      _lo = yes.onclick;
    yes.onclick = function () {
      if (!ezStaff) {
        chip.classList.add('ez-off');
        close();
        return _lo.apply(this, arguments);
      } // nobody signed in: original behaviour
      closeModal('modal-confirm-logout');
      cart = [];
      if (ownerUnlocked) lockStaffView(); // a staff member logs out: back to "Who is working?"
      ezStaff = null;
      chip.classList.add('ez-off');
      const t = document.querySelector('[data-tab="services"]');
      if (t) t.click();
      show();
    };
    window.ezWho = show;
  })();

  /* ---------- 16 · who did what: every order remembers who took it and who changed its status or
     payment.
     One hook on saveStored catches every screen. Changes that arrive from another device are not
     re-labelled
     (they are folded into the baseline first), and nothing is recorded while no staff member is
     signed in. ---------- */
  (function () {
    const base = new Map(),
      key = (o) => o.token || o.id,
      st = (o) => o.status + '|' + o.payment;
    const rebase = () => {
      base.clear();
      orders.forEach((o) => base.set(key(o), st(o)));
    };
    function track(list) {
      list.forEach((o) => {
        const k = key(o),
          prev = base.get(k),
          cur = st(o);
        if (prev === cur) return;
        base.set(k, cur);
        if (!ezStaff) return;
        const by = ezStaff.name,
          now = Date.now();
        if (prev === undefined) {
          if (!o.hist) {
            o.createdBy = by;
            o.hist = [{ at: o.created || now, by, ev: 'Order taken' }];
          } else o.hist.push({ at: now, by, ev: 'Restored' });
        } else {
          const [ps, pp] = prev.split('|'),
            ev = [];
          if (o.status !== ps) ev.push(o.status);
          if (o.payment !== pp) ev.push(o.payment === 'Paid' ? 'Marked paid' : 'Marked unpaid');
          (o.hist = o.hist || []).push({ at: now, by, ev: ev.join(' + ') });
        }
        if (o.hist.length > 12) o.hist = o.hist.slice(-12);
      });
    }
    const _save = saveStored;
    saveStored = function (k, v) {
      if (k === 'll_orders' && Array.isArray(v)) track(v);
      return _save.apply(this, arguments);
    };
    const _merge = mergeShared;
    mergeShared = function () {
      const r = _merge.apply(this, arguments);
      rebase();
      return r;
    };
    rebase();
    const hm = (t) =>
      new Date(t).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' });
    window.ezLast = (o) => {
      const h = (o && o.hist) || [];
      return h.length > 1 ? h[h.length - 1] : null;
    };
    window.ezHandled = (o) => {
      if (!o || !o.createdBy) return '';
      const l = window.ezLast(o);
      return (
        'Taken by ' +
        o.createdBy +
        (l ? ' · Last: ' + l.by + ', ' + l.ev + ' (' + hm(l.at) + ')' : '')
      );
    };
    window.ezWhoName = () => (ezStaff ? ezStaff.name : '');
    window.ezRebase = rebase;
  })();

  /* ---------- 13 · edit prices: Lightweight / Heavyweight / Comforter / Add-ons ---------- */
  (function () {
    const tabs = document.querySelector('#modal-edit-services .edit-tabs'),
      form = document.getElementById('edit-services-form'),
      modal = document.getElementById('modal-edit-services');
    if (!tabs || !form || !modal) return;
    const NAMES = ['Lightweight', 'Heavyweight', 'Comforter', 'Add-ons'];
    const hint = document.createElement('div');
    hint.className = 'ez-hint ez-only';
    hint.textContent = 'Tap + or − to change a price by 5. You can also type a number.';
    tabs.after(hint);
    function pick(i) {
      form.dataset.ezcol = i < 3 ? String(i) : 'x';
      showEditTab(i < 3 ? 'services' : 'addons');
      tabs
        .querySelectorAll('.ez-etab')
        .forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
    }
    NAMES.forEach((n, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ez-chip ez-etab ez-only';
      b.textContent = n;
      b.onclick = () => pick(i);
      tabs.appendChild(b);
    });
    new MutationObserver(() => {
      if (!modal.classList.contains('hidden')) pick(0);
    }).observe(modal, { attributes: true, attributeFilter: ['class'] });
  })();

  /* ---------- 3 + 5 · customer name: duplicate-name hint and repeat-customer suggestions (order
     pop-up) ---------- */
  (function () {
    const inp = document.getElementById('modal-cust-name');
    if (!inp) return;
    const box = document.createElement('div');
    box.id = 'ez-nameplus';
    box.className = 'ez-only';
    inp.after(box);
    const norm = (t) =>
      String(t || '')
        .trim()
        .replace(/\s+/g, ' ')
        .toLowerCase();
    let dismissed = '',
      picked = '';
    const desc = (o) => {
      const it = (o.items || [])[0];
      if (!it) return '';
      return (
        String(it.name || '').replace(' · ', ' – ') +
        (it.weight ? ' · ' + it.weight + (it.piece ? ' pc' : ' kg') : '') +
        ((it.addons || []).length
          ? ' · ' + it.addons.map((a) => a.name + (a.qty > 1 ? ' ×' + a.qty : '')).join(', ')
          : '')
      );
    };
    function jumpTo(o) {
      closeModal('modal-service');
      const tab =
        o.payment === 'Paid' && (o.status === 'For Pick-up' || o.status === 'Claimed')
          ? 'completed'
          : 'orders';
      scanHighlightId = o.id;
      scanHighlightTab = tab;
      scanSig = o.payment + '|' + o.status;
      clearTimeout(scanHighlightTimer);
      jumpToScanned = true;
      document.querySelector('[data-tab="' + tab + '"]').click();
      applyScanHighlight();
      startScanTimer();
    }
    function applyLast(o) {
      const it = (o.items || [])[0];
      if (!it) return;
      if (it.weight && !activeService.fee && !!it.piece === isPiece()) {
        document.getElementById('dial-weight-input').value = it.piece
          ? String(it.weight)
          : (+it.weight).toFixed(1);
      }
      if (activeService.name.includes('Wash') && typeof addonQtys !== 'undefined') {
        addons.forEach((a) => {
          addonQtys[a.name] = 0;
        });
        (it.addons || []).forEach((x) => {
          if (x.name in addonQtys) addonQtys[x.name] = x.qty || 1;
        });
        renderModalAddons();
      }
      recalculateModal();
      if (typeof scanToast === 'function') scanToast('Last order settings applied');
    }
    function render() {
      draw();
      // the recent-name chips make room for the hint / suggestions
      const nc = inp.nextElementSibling;
      if (nc && nc.classList.contains('ez-chips') && !nc.classList.contains('center'))
        nc.style.display = box.innerHTML ? 'none' : '';
    }
    function draw() {
      box.innerHTML = '';
      if (!easyOn() || inp.readOnly) return;
      const v = norm(inp.value);
      if (v.length < 2) return;
      const real = orders.filter((o) => o.customer && o.customer !== 'Walk-in');
      const open = real.find((o) => norm(o.customer) === v && o.status !== 'Claimed');
      if (open && dismissed !== v) {
        box.innerHTML =
          '<div class="ez-dup"><b></b><small></small><div class="ez-r2"><button type="button" data-open>OPEN THAT ORDER</button><button type="button" data-any>NEW ORDER ANYWAY</button></div></div>';
        box.querySelector('b').textContent = '⚠ ' + open.customer + ' already has an open order';
        box.querySelector('small').textContent =
          open.id +
          ' · ' +
          desc(open) +
          ' · ' +
          open.status +
          ' · ' +
          peso(open.subtotal) +
          (open.payment === 'Paid' ? ' · paid' : ' · unpaid');
        box.querySelector('[data-open]').onclick = () => jumpTo(open);
        box.querySelector('[data-any]').onclick = () => {
          dismissed = v;
          render();
        };
        return;
      }
      const groups = new Map();
      real.forEach((o) => {
        const k = norm(o.customer),
          g = groups.get(k) || { name: o.customer, n: 0, last: o };
        g.n++;
        if ((o.created || 0) > (g.last.created || 0)) g.last = o;
        groups.set(k, g);
      });
      const g0 = groups.get(v);
      if (picked === v && g0) {
        box.innerHTML =
          '<div class="ez-last"><b>Last order</b><small></small><button type="button">USE LAST ORDER SETTINGS</button></div>';
        box.querySelector('small').textContent = desc(g0.last);
        box.querySelector('button').onclick = () => {
          applyLast(g0.last);
          box.innerHTML = '';
        };
        return;
      }
      const hits = [...groups.values()]
        .filter((g) => (' ' + norm(g.name)).includes(' ' + v) && norm(g.name) !== v)
        .sort((a, b) => b.n - a.n || (b.last.created || 0) - (a.last.created || 0))
        .slice(0, 3);
      if (g0 && !hits.length) hits.push(g0);
      if (!hits.length) return;
      box.innerHTML =
        '<div class="ez-sug">' +
        hits
          .map(
            (g, i) =>
              '<button type="button" data-i="' +
              i +
              '"><span><b></b><small></small></span><i></i></button>',
          )
          .join('') +
        '</div>';
      box.querySelectorAll('button').forEach((b, i) => {
        const g = hits[i];
        b.querySelector('b').textContent = g.name;
        b.querySelector('small').textContent = 'Last: ' + desc(g.last);
        b.querySelector('i').textContent = g.n + (g.n === 1 ? ' visit' : ' visits');
        b.onclick = () => {
          inp.value = g.name;
          picked = norm(g.name);
          render();
        };
      });
    }
    inp.addEventListener('input', () => {
      if (norm(inp.value) !== picked) picked = '';
      render();
    });
    const _o7 = openServiceWeighModal;
    openServiceWeighModal = function () {
      const r = _o7.apply(this, arguments);
      dismissed = '';
      picked = '';
      render();
      return r;
    };
  })();

  /* ---------- 8 · Orders tab: tick several cards and move them to the next step together
     ---------- */
  (function () {
    const bar = document.createElement('div');
    bar.id = 'ez-batch';
    document.body.appendChild(bar);
    document.addEventListener('change', (e) => {
      const c = e.target.closest && e.target.closest('[data-ez-sel]');
      if (!c) return;
      if (c.checked) ezSel.add(c.dataset.ezSel);
      else ezSel.delete(c.dataset.ezSel);
      update();
    });
    function groups() {
      const g = new Map();
      [...ezSel].forEach((id) => {
        const o = orders.find((x) => x.id === id),
          ns = o && nextStep(o);
        if (ns && !ns.ch.payment) {
          const e = g.get(ns.t) || { t: ns.t, list: [] };
          e.list.push(o);
          g.set(ns.t, e);
        }
      });
      return [...g.values()];
    }
    function update() {
      const view = document.getElementById('view-orders');
      [...ezSel].forEach((id) => {
        const o = orders.find((x) => x.id === id),
          ns = o && nextStep(o);
        if (!ns || ns.ch.payment) ezSel.delete(id);
      });
      const show = easyOn() && view && view.classList.contains('active') && ezSel.size > 0;
      if (!(view && view.classList.contains('active'))) ezSel.clear();
      document.body.classList.toggle('ez-batching', show);
      bar.classList.toggle('open', show);
      if (!show) {
        bar.innerHTML = '';
        return;
      }
      const gs = groups();
      bar.innerHTML =
        '<span>' +
        ezSel.size +
        ' selected</span>' +
        gs
          .map(
            (g, i) =>
              '<button type="button" data-g="' +
              i +
              '">' +
              esc(g.t.replace(' ›', '')) +
              ' (' +
              g.list.length +
              ')</button>',
          )
          .join('') +
        '<button type="button" class="ez-bclear">Clear</button>';
      bar.querySelector('.ez-bclear').onclick = () => {
        ezSel.clear();
        renderOrdersTables();
      };
      bar.querySelectorAll('[data-g]').forEach(
        (b) =>
          (b.onclick = () => {
            const g = gs[+b.dataset.g],
              prevs = g.list.map((o) => ({ o, prev: { status: o.status, payment: o.payment } }));
            g.list.forEach((o) => {
              const p = { status: o.status, payment: o.payment };
              Object.assign(o, nextStep(o).ch);
              undoNote(o, p);
              ezSel.delete(o.id);
            });
            saveStored('ll_orders', orders);
            renderOrdersTables();
            toast(g.list.length + ' orders: ' + g.t.replace(' ›', '').toLowerCase(), () => {
              prevs.forEach((p) => Object.assign(p.o, p.prev));
              saveStored('ll_orders', orders);
              renderOrdersTables();
            });
          }),
      );
    }
    window.ezBatchUpdate = update;
  })();

  /* ---------- 16 · sync badge: plain words, easier to see ---------- */
  (function () {
    if (typeof renderSyncDot !== 'function') return;
    const _r = renderSyncDot;
    renderSyncDot = function () {
      _r.apply(this, arguments);
      const el = document.getElementById('sync-dot');
      if (!el || !easyOn()) return;
      const n = typeof pendingCount === 'function' ? pendingCount() : 0;
      el.textContent = !netOk
        ? 'Offline · ' + (n ? n + ' waiting' : 'all saved')
        : flushing || n
          ? 'Syncing…'
          : 'Online · saved';
    };
  })();

  /* ---------- 17 · printer: a clear message and Retry when the receipt printer does not answer
     ---------- */
  (function () {
    if (typeof printReceiptsNow !== 'function') return;
    const el = document.createElement('div');
    el.id = 'ez-printer';
    el.innerHTML =
      '<div class="ez-pr-card" role="alertdialog" aria-modal="true"><div class="ez-pr-ico">🖨️</div><h3></h3><p></p><div class="ez-pr-btns"><button type="button" data-a="skip">SKIP PRINTING</button><button type="button" class="ez-pr-retry" data-a="retry">↻ RETRY</button></div><button type="button" class="ez-pr-link" data-a="browser">Use the browser print window instead</button></div>';
    document.body.appendChild(el);
    const TXT = {
      missing: [
        "Can't reach the printer",
        'The printer program is not answering. Check that the printer is on and plugged in, then tap Retry. Nothing is lost: you can print again later with the Receipt button.',
      ],
      failed: [
        "The printer didn't print",
        'Check that the printer is on, has paper and its cover is closed, then tap Retry. Nothing is lost: you can print again later with the Receipt button.',
      ],
    };
    const ask = (kind) =>
      new Promise((res) => {
        el.querySelector('h3').textContent = TXT[kind][0];
        el.querySelector('p').textContent = TXT[kind][1];
        el.classList.add('open');
        el.querySelectorAll('button').forEach(
          (b) =>
            (b.onclick = () => {
              el.classList.remove('open');
              res(b.dataset.a);
            }),
        );
      });
    const _p = printReceiptsNow;
    printReceiptsNow = async function () {
      if (!easyOn()) return _p.apply(this, arguments);
      const args = arguments;
      for (;;) {
        const info = typeof html2canvas === 'function' ? await helperInfo() : null;
        let kind = '';
        if (!info) kind = 'missing';
        else {
          let fellBack = false;
          const wp = window.print;
          window.print = function () {
            fellBack = true;
          };
          try {
            const r = await _p.apply(this, args);
            if (!fellBack) return r;
          } finally {
            window.print = wp;
          }
          kind = 'failed';
        }
        hidePrintBusy();
        const a = await ask(kind);
        showPrintBusy();
        if (a === 'skip') return true;
        if (a === 'browser') {
          const wp2 = window.print;
          try {
            window.print();
          } finally {
            window.print = wp2;
          }
          return false;
        }
        helperCache = { at: 0, info: null }; // retry
      }
    };
  })();

  /* ---------- 19 · first-use tour: 4 short steps the first time someone signs in (and from the
     "?" card) ---------- */
  (function () {
    const STEPS = [
      {
        sel: '#ez-weigh .ez-wg-card',
        t: 'Weigh the laundry first',
        d: 'Put the laundry on the scale, or tap Input manually. Then tap Proceed to services and choose a service.',
      },
      {
        sel: '[data-tab="orders"]',
        t: 'Move orders along',
        d: 'On the Orders tab, tap the big button on a card to go to the next step. Wrong tap? Use UNDO.',
      },
      {
        sel: '',
        t: 'Customer came to claim?',
        d: 'Scan the QR code on their receipt. The order pops up with the next step as one big button.',
      },
      {
        sel: '#ez-bar .ez-help',
        t: 'Need help?',
        d: 'Tap the ? button on any screen for short steps. You can see this tour again from there.',
      },
    ];
    const el = document.createElement('div');
    el.id = 'ez-tour';
    el.innerHTML =
      '<div class="ez-tour-hole"></div><div class="ez-tour-card" role="dialog" aria-modal="true"><span class="ez-tour-step"></span><h3></h3><p></p><div class="ez-tour-foot"><div class="ez-tour-dots"></div><div class="ez-tour-btns"><button type="button" class="ez-tour-skip">Skip</button><button type="button" class="ez-tour-back">Back</button><button type="button" class="ez-tour-next">NEXT →</button></div></div></div>';
    document.body.appendChild(el);
    const hole = el.querySelector('.ez-tour-hole'),
      card = el.querySelector('.ez-tour-card');
    let i = 0;
    function show() {
      const s = STEPS[i],
              t = s.sel ? [document.querySelector(s.sel)].filter((x) => x && x.getBoundingClientRect().width)[0] || null : null;
      el.querySelector('.ez-tour-step').textContent = 'Step ' + (i + 1) + ' of ' + STEPS.length;
      el.querySelector('h3').textContent = s.t;
      el.querySelector('p').textContent = s.d;
      el.querySelector('.ez-tour-dots').innerHTML = STEPS.map(
        (x, k) => '<i class="' + (k === i ? 'on' : '') + '"></i>',
      ).join('');
      el.querySelector('.ez-tour-back').style.display = i ? '' : 'none';
      el.querySelector('.ez-tour-next').textContent = i === STEPS.length - 1 ? 'DONE' : 'NEXT →';
      const W = innerWidth,
        H = innerHeight,
        cw = Math.min(420, W - 24);
      card.style.width = cw + 'px';
      if (t) {
        const r = t.getBoundingClientRect(),
          pad = 6;
        hole.style.cssText =
          'left:' +
          (r.left - pad) +
          'px;top:' +
          (r.top - pad) +
          'px;width:' +
          (r.width + pad * 2) +
          'px;height:' +
          (r.height + pad * 2) +
          'px;';
        const ch = card.offsetHeight || 190;
        let top = r.bottom + 16;
        if (top + ch > H - 8) top = Math.max(8, r.top - ch - 16);
        card.style.top = top + 'px';
        card.style.left = Math.max(12, Math.min(W - cw - 12, r.left + r.width / 2 - cw / 2)) + 'px';
      } else {
        hole.style.cssText = 'left:50%;top:50%;width:0;height:0;';
        card.style.top = Math.max(8, (H - (card.offsetHeight || 190)) / 2) + 'px';
        card.style.left = (W - cw) / 2 + 'px';
      }
    }
    const end = () => el.classList.remove('open');
    el.querySelector('.ez-tour-skip').onclick = end;
    el.querySelector('.ez-tour-back').onclick = () => {
      if (i) {
        i--;
        show();
      }
    };
    el.querySelector('.ez-tour-next').onclick = () => {
      if (i < STEPS.length - 1) {
        i++;
        show();
      } else end();
    };
    window.ezTourStart = () => {
      const t = document.querySelector('[data-tab="services"]');
      if (t) t.click();
      i = 0;
      el.classList.add('open');
      show();
    };
    window.ezTour = (id) => {
      const k = 'll_ez_tour_' + id;
      if (LS.get(k, '')) return;
      LS.set(k, '1');
      if (!document.querySelector('.modal-overlay:not(.hidden)')) window.ezTourStart();
    };
    addEventListener('resize', () => {
      if (el.classList.contains('open')) show();
    });
  })();

  /* ---------- start ---------- */
  document.body.classList.add('easy');
  if (typeof renderServicesGrid === 'function') renderServicesGrid();
  if (typeof renderOrdersTables === 'function') renderOrdersTables();
})();
