/* OrdiPilot V7.7.1 – Drei Bereiche: Heute · Abrechnung · Einrichten.
   Nur Oberfläche: Daten, Sync und Berechnungen bleiben unverändert.
   - Heute: offene Aufgaben, nächster Einsatz, Kalender, laufender Monat und Jahr.
   - Abrechnung: Umschalter Monat · Einsätze · Parken.
   - Einrichten: alle Verbindungen an einem Ort (vorhandene Elemente werden nur verschoben). */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s =>
    String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const BILLING = [
    ['invoice', 'Monat'],
    ['entries', 'Einsätze'],
    ['parking', 'Parken'],
    ['year', 'Jahr'],
  ];
  const stored = key => {
    try {
      return localStorage.getItem(key) || '';
    } catch {
      return '';
    }
  };
  const day = iso =>
    new Date(iso + 'T12:00:00').toLocaleDateString('de-AT', { weekday: 'short', day: '2-digit', month: '2-digit' });

  /* ---- Abrechnung: ein Tab, vier Ansichten ---- */
  function segmentBars() {
    BILLING.forEach(([name]) => {
      const panel = $('panel-' + name);
      if (!panel || panel.querySelector('.v770-seg')) return;
      const bar = document.createElement('div');
      bar.className = 'v67-segment v770-seg no-print';
      bar.innerHTML = BILLING.map(([n, label]) => `<button type="button" data-v770-view="${n}">${label}</button>`).join(
        ''
      );
      bar.onclick = e => {
        const b = e.target.closest('[data-v770-view]');
        if (b) switchTab(b.dataset.v770View);
      };
      panel.insertBefore(bar, panel.firstChild);
    });
  }
  function markNavigation(name) {
    const inBilling = BILLING.some(([n]) => n === name);
    if (inBilling) document.querySelector('.tab[data-tab="invoice"]')?.classList.add('active');
    document
      .querySelectorAll('.v770-seg button')
      .forEach(b => b.classList.toggle('active', b.dataset.v770View === name));
  }

  /* ---- Jahr: Jahreszahlen und Auswertung wandern von Heute in die Abrechnung ---- */
  function buildYear() {
    const panel = $('panel-year');
    if (!panel || panel.dataset.ready) return;
    const strip = document.querySelector('#panel-dashboard .v6-section'),
      more = document.querySelector('#panel-dashboard details.v6-more');
    if (!strip || !more) return;
    panel.dataset.ready = '1';
    more.open = true;
    const sum = more.querySelector('summary');
    if (sum) sum.textContent = 'Auswertung';
    panel.append(strip, more);
  }
  /* ---- Heute: eine Zeile für den laufenden Monat statt Kennzahlen-Block ---- */
  function monthRow() {
    const host = $('panel-calendar'),
      anchor = $('v750Import');
    if (!host || !anchor) return;
    let row = $('v782MonthRow');
    if (!row) {
      row = document.createElement('button');
      row.type = 'button';
      row.id = 'v782MonthRow';
      row.className = 'v782-month no-print';
      row.onclick = () => switchTab('invoice');
      anchor.parentNode.insertBefore(row, anchor);
    }
    const title = $('v6MonthTitle')?.textContent || '',
      gross = $('v6MonthGross')?.textContent || '',
      status = $('v63MonthStatus')?.textContent || '';
    row.innerHTML = `<span><strong>${esc(title)}</strong><small>${esc(status)}</small></span><span class="v782-amount">${esc(gross)}</span><em aria-hidden="true">›</em>`;
  }

  /* ---- Heute: was ist zu tun? ---- */
  function monthTasks() {
    const now = todayISO().slice(0, 7);
    const months = new Set(state.entries.filter(isEarnedEntry).map(e => e.date.slice(0, 7)));
    const paid = new Set((state.payments || []).map(p => String(p.key || '').slice(0, 7)));
    return [...months]
      .filter(ym => ym < now)
      .sort()
      .slice(-3)
      .filter(ym => {
        if (paid.has(ym)) return false;
        const records = (state.invoices || []).filter(i => `${i.year}-${i.month}` === ym);
        return !records.length || records.every(i => !i.mailOpenedAt && !i.finalizedAt && !i.confirmedAt);
      });
  }
  function tasks() {
    const list = [];
    state.entries
      .filter(e => ['open', 'today'].includes(entryStatus(e)))
      .sort((a, b) => a.date.localeCompare(b.date))
      .forEach(e => list.push({ title: 'Einsatz bestätigen', sub: day(e.date), action: 'Bestätigen', entry: e.id }));
    const unassigned = (state.parkingRecords || []).filter(p => !p.excluded && !p.entryId).length;
    if (unassigned)
      list.push({
        title: 'Parkbelege zuordnen',
        sub: `${unassigned} ohne Einsatz`,
        action: 'Prüfen',
        tab: 'parking',
      });
    monthTasks().forEach(ym =>
      list.push({
        title: `Honorarnote ${MONTHS[Number(ym.slice(5)) - 1]} ${ym.slice(0, 4)}`,
        sub: 'noch nicht versendet',
        action: 'Öffnen',
        month: ym,
      })
    );
    if (!stored(AUTH_KEY))
      list.push({ title: 'Dropbox verbinden', sub: 'Daten sichern', action: 'Verbinden', tab: 'settings' });
    (window.ordipilotWatch?.problems?.() || []).forEach(p =>
      list.push({ title: 'Automatik prüfen', sub: p, action: 'Ansehen', tab: 'settings' })
    );
    return list;
  }
  function openMonth(ym) {
    switchTab('invoice');
    invYear.value = ym.slice(0, 4);
    invMonth.value = ym.slice(5);
    invMonth.dispatchEvent(new Event('change'));
    renderInvoice();
  }
  function renderToday() {
    const panel = $('panel-calendar');
    if (!panel) return;
    let box = $('v770Today');
    if (!box) {
      box = document.createElement('div');
      box.id = 'v770Today';
      box.className = 'v770-box no-print';
      panel.insertBefore(box, panel.firstChild);
      box.addEventListener('click', e => {
        const b = e.target.closest('[data-v770-task]');
        if (!b) return;
        const t = box.tasks[Number(b.dataset.v770Task)];
        if (t.entry) openEntry(t.entry, 'confirm');
        else if (t.month) openMonth(t.month);
        else switchTab(t.tab);
      });
    }
    const list = tasks();
    box.tasks = list;
    const all = box.dataset.all === '1';
    const shown = all ? list : list.slice(0, 3);
    box.innerHTML = list.length
      ? `<div class="v770-head">Zu erledigen · ${list.length}</div>${shown
          .map(
            (t, i) =>
              `<button type="button" class="v770-row" data-v770-task="${i}" aria-label="${esc(t.title)} – ${esc(t.action)}"><span><strong>${esc(t.title)}</strong><small>${esc(t.sub)}</small></span><em aria-hidden="true">›</em></button>`
          )
          .join(
            ''
          )}${list.length > 3 ? `<button type="button" class="v770-more">${all ? 'Weniger' : `Alle ${list.length} anzeigen`}</button>` : ''}`
      : '<div class="v770-done">✓ Alles erledigt</div>';
    const more = box.querySelector('.v770-more');
    if (more)
      more.onclick = () => {
        box.dataset.all = all ? '' : '1';
        renderToday();
      };
  }

  /* ---- Einrichten: alle Verbindungen an einem Ort ---- */
  const settingsRow = title =>
    [...document.querySelectorAll('.v611-settings-row')].find(b => b.querySelector('strong')?.textContent === title);
  function connectionStates() {
    const s = state.settings;
    return {
      'Dropbox-Synchronisierung': stored(AUTH_KEY) ? 'verbunden' : '',
      'EasyPark-Automatik': null,
      'Apple Kalender · Vertretungen': null,
      'Dienstplan (Klinik)': s.planApiUrl && stored('ordipilot-plan-token') ? 'verbunden' : '',
    };
  }
  function buildConnections() {
    const panel = $('panel-settings'),
      menu = $('v611SettingsMenu');
    if (!panel || !menu) return;
    let box = $('v770Connections');
    if (!box) {
      box = document.createElement('div');
      box.id = 'v770Connections';
      box.innerHTML = `<div class="v611-settings-group-title">Verbindungen</div>
<div class="v770-rows"></div>
<button type="button" class="btn primary v770-check">Alle Verbindungen prüfen</button>
<div class="help" id="v770CheckStatus" role="status" aria-live="polite"></div>
<div class="v611-settings-group-title">Automatik</div><div class="v770-moved"></div>`;
      menu.prepend(box);
      box.querySelector('.v770-check').onclick = checkAll;
      // Die Menüzeilen der Verbindungen nach oben holen, die alte Gruppenüberschrift entfällt.
      Object.keys(connectionStates()).forEach(title => {
        const row = settingsRow(title);
        if (row) box.querySelector('.v770-rows').appendChild(row);
      });
      [...menu.children]
        .filter(el => el.classList.contains('v611-settings-group-title') && el.textContent === 'Verbindungen')
        .forEach(el => el.remove());
      const footer = panel.querySelector('.footer-note');
      if (footer) panel.appendChild(footer);
      hideTechnical();
    }
    ['v618Gmail', 'v710Remind', 'v720Watch', 'v616Guide'].forEach(id => {
      const el = $(id);
      if (el && !box.contains(el)) box.querySelector('.v770-moved').appendChild(el);
    });
    Object.entries(connectionStates()).forEach(([title, text]) => {
      const small = settingsRow(title)?.querySelector('small');
      if (!small) return;
      small.hidden = text === null;
      small.textContent = text || 'nicht eingerichtet';
      small.classList.toggle('v770-missing', text !== null && !text);
    });
    invoiceHint();
  }
  function hideTechnical() {
    const uri = $('redirectUri')?.closest('.previewbox'),
      key = $('setDropboxAppKey')?.closest('.field');
    if (!uri || !key) return;
    const det = document.createElement('details');
    det.className = 'v770-tech';
    det.innerHTML = '<summary>Technische Angaben</summary>';
    const help = uri.previousElementSibling?.previousElementSibling;
    uri.parentNode.appendChild(det);
    det.append(key);
    if (help?.textContent.includes('Scoped access')) det.append(help);
    det.append(uri);
  }
  async function checkAll() {
    const out = $('v770CheckStatus');
    out.textContent = 'Prüfe …';
    let ok = false;
    try {
      ok = await syncWithDropbox({ interactive: true });
    } catch (e) {
      console.warn('Verbindungsprüfung', e);
    }
    if (state.settings.gmailSendUrl && state.settings.gmailSendToken) $('v618Test')?.click();
    const problems = window.ordipilotWatch?.problems?.() || [];
    out.textContent = [ok ? 'Dropbox ✓' : 'Dropbox ✗ – bitte verbinden', ...problems.map(p => '⚠️ ' + p)].join(' · ');
    refresh();
  }
  /* Auf der Honorar-Seite fehlt der Versand-Block jetzt: Hinweis, solange er nicht eingerichtet ist. */
  function invoiceHint() {
    const make = $('makePdf');
    if (!make) return;
    let el = $('v770MailHint');
    if (!el) {
      el = document.createElement('button');
      el.type = 'button';
      el.id = 'v770MailHint';
      el.className = 'v770-hint no-print';
      el.textContent = 'Versand über Gmail einrichten ›';
      el.onclick = () => {
        switchTab('settings');
        const gm = $('v618Gmail');
        if (gm) {
          gm.open = true;
          gm.scrollIntoView({ block: 'center' });
        }
      };
      make.insertAdjacentElement('afterend', el);
    }
    el.hidden = !!(state.settings.gmailSendUrl && state.settings.gmailSendToken);
  }

  let timer = null;
  function refresh() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        renderToday();
        buildYear();
        monthRow();
        buildConnections();
      } catch (e) {
        console.error('v770', e);
      }
    }, 60);
  }
  ['saveState', 'renderInvoice', 'renderParking', 'renderV67Calendar', 'setDropboxStatus'].forEach(name =>
    OrdiPilotExt.extend(
      name,
      base =>
        function () {
          const out = base.apply(this, arguments);
          refresh();
          return out;
        }
    )
  );
  OrdiPilotExt.extend(
    'switchTab',
    base =>
      function (name) {
        const out = base.apply(this, arguments);
        try {
          segmentBars();
          markNavigation(name);
          if (name === 'year') {
            buildYear();
            renderOverviewV6();
            setTimeout(renderCharts, 30);
          }
        } catch (e) {
          console.error('v770 Navigation', e);
        }
        refresh();
        return out;
      }
  );

  function css() {
    if ($('v770-style')) return;
    const st = document.createElement('style');
    st.id = 'v770-style';
    st.textContent = `.tabs{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))}
.v770-seg{margin:0 0 12px;display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}
.v770-seg button{min-width:0;padding-left:2px;padding-right:2px;min-height:44px}
.v770-box{margin:0 0 12px;padding:4px 14px;border-radius:18px;background:var(--card,#fff);border:1px solid rgba(0,0,0,.06)}
.v770-head{padding:10px 0 2px;font-size:13px;font-weight:700;color:#55555a}
.v770-row{display:flex;justify-content:space-between;align-items:center;gap:10px;width:100%;min-height:52px;padding:6px 0;border:0;border-bottom:1px solid rgba(0,0,0,.06);background:none;text-align:left;font:inherit;color:inherit}
.v770-row span{display:flex;flex-direction:column;min-width:0}.v770-row small{color:#6b6b70}
.v770-row em{font-style:normal;font-weight:700;color:#0a5cc2;white-space:nowrap}
.v770-more{width:100%;min-height:44px;border:0;background:none;color:#0a5cc2;font-weight:700}
.v770-done{padding:12px 0;font-weight:700;color:#15803d}
#v770Connections,#v770Connections .v770-rows,#v770Connections .v770-moved{display:grid;gap:8px}
#v770Connections .v770-moved>details{margin:0;border-radius:16px}
#v770Connections .v770-moved>details>summary{min-height:48px;display:flex;justify-content:space-between;align-items:center;gap:10px}
#v770Connections .v770-moved>details>summary>span{white-space:nowrap}
.v770-missing{color:#b45309!important;font-weight:700}
.v770-check{min-height:48px}
.v770-hint{width:100%;min-height:44px;margin-top:8px;border:0;background:none;color:#0a5cc2;font-weight:700}
.v770-tech{margin-top:10px}
#v61NextShift.is-empty,#v61NextShift.state-overdue{display:none}
.v770-overview{margin-top:0}`;
    document.head.appendChild(st);
  }

  OrdiPilotBoot.add('v770:1', () => {
    css();
    segmentBars();
    if (typeof renderParking === 'function') renderParking();
    renderInvoice();
    refresh();
  });
})();
