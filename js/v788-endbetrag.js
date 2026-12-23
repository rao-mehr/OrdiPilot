/* V7.8.8 – Endbetrag der Honorarnote anpassbar (z. B. runden).
   Der Betrag liegt im Rechnungsdatensatz (state.invoices[..].totalOverrideCents) und wird dadurch mit Dropbox
   synchronisiert. Ohne Anpassung gilt wie bisher die Summe der Einsätze. */
(function () {
  'use strict';
  const toCents = n => Math.round(Number(n) * 100);

  window.invoiceCalcTotalV788 = function (es) {
    return (es || []).reduce((a, e) => a + (gross(e) || 0), 0);
  };
  window.invoiceOverrideCentsV788 = function (rec) {
    const o = rec && rec.totalOverrideCents;
    return Number.isFinite(o) && o > 0 ? o : null;
  };
  window.invoiceFinalTotalV788 = function (es, rec) {
    const o = window.invoiceOverrideCentsV788(rec);
    return o === null ? window.invoiceCalcTotalV788(es) : o / 100;
  };

  function parseEuro(text) {
    const t = String(text || '')
      .replace(/[€\s]/g, '')
      .replace(/\.(?=\d{3}(\D|$))/g, '')
      .replace(',', '.');
    const v = Number(t);
    return Number.isFinite(v) && v > 0 ? v : null;
  }
  function setOverride(cents) {
    const rec = invoiceRecord();
    if (rec?.signedAt) return;
    const calc = toCents(window.invoiceCalcTotalV788(currentInvoiceEntries()));
    const same = cents === null || cents === calc;
    upsertInvoiceRecord({
      totalOverrideCents: same ? null : cents,
      totalOverrideBaseCents: same ? null : calc,
    });
    renderInvoice();
  }
  function sync() {
    const host = document.getElementById('v788Adjust');
    if (!host) return;
    const rec = invoiceRecord(),
      es = currentInvoiceEntries(),
      calc = window.invoiceCalcTotalV788(es),
      ov = window.invoiceOverrideCentsV788(rec),
      locked = !!rec?.signedAt;
    host.hidden = !es.length || locked;
    const toggle = document.getElementById('v788Toggle'),
      input = document.getElementById('v788Input'),
      hint = document.getElementById('v788Hint'),
      reset = document.getElementById('v788Reset');
    toggle.textContent = ov === null ? 'Betrag anpassen' : 'Betrag angepasst';
    toggle.classList.toggle('on', ov !== null);
    if (document.activeElement !== input)
      input.value = (window.invoiceFinalTotalV788(es, rec) || 0).toFixed(2).replace('.', ',');
    reset.hidden = ov === null;
    if (ov === null) hint.textContent = '';
    else {
      const diff = ov / 100 - calc;
      hint.textContent = `Berechnet ${modelMoney(calc)} · Differenz ${diff > 0 ? '+' : '−'}${modelMoney(Math.abs(diff))}`;
      if (rec.totalOverrideBaseCents != null && rec.totalOverrideBaseCents !== toCents(calc))
        hint.textContent += ' · Einsätze wurden geändert, bitte Betrag prüfen';
    }
  }

  OrdiPilotBoot.add('v788:1', () => {
    const host = document.getElementById('v788Adjust');
    if (!host) return;
    const panel = document.getElementById('v788Panel'),
      input = document.getElementById('v788Input');
    document.getElementById('v788Toggle').addEventListener('click', () => {
      panel.hidden = !panel.hidden;
      if (!panel.hidden) input.focus();
    });
    const commit = () => {
      const v = parseEuro(input.value);
      if (v === null) return sync();
      setOverride(toCents(v));
    };
    input.addEventListener('change', commit);
    input.addEventListener('keydown', ev => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        input.blur();
      }
    });
    host.querySelectorAll('[data-v788-round]').forEach(b =>
      b.addEventListener('click', () => {
        const step = Number(b.dataset.v788Round),
          calc = window.invoiceCalcTotalV788(currentInvoiceEntries());
        setOverride(toCents(Math.round(calc / step) * step));
      })
    );
    document.getElementById('v788Reset').addEventListener('click', () => setOverride(null));
  });

  OrdiPilotExt.extend(
    'renderInvoiceWorkflow',
    base =>
      function () {
        const out = base.apply(this, arguments);
        sync();
        return out;
      }
  );
})();
