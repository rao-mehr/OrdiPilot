/* ===== OrdiPilot · Erinnerungen per Mail (Einstellungen für das Google-Skript) =====
   Die KI-Ausgaben sind bewusst NICHT Teil von OrdiPilot; früher übernommene KI-Belege werden entfernt. */
/* ===== Verdrahtung ===== */
(function () {
  'use strict';
  if (typeof document === 'undefined' || typeof state === 'undefined') return;
  const esc = v => escapeHtml(v);
  const touch = () => {
    state.settings._updatedAt = new Date().toISOString();
  };

  /* KI-Ausgaben gehören nicht in OrdiPilot: früher übernommene Belege werden entfernt
     (mit Löschvermerk, damit sie beim Sync nicht zurückkommen). */
  function purgeKi() {
    const list = state.expenses || [];
    const ki = list.filter(x => x && x.source === 'ki');
    if (!ki.length) return;
    state.deletedExpenses = state.deletedExpenses || {};
    const at = new Date().toISOString();
    ki.forEach(x => (state.deletedExpenses[x.id] = at));
    state.expenses = list.filter(x => !(x && x.source === 'ki'));
    touch();
    saveState();
  }
  (window.ordipilotSyncHooksAsync = window.ordipilotSyncHooksAsync || []).push(async () => {
    try {
      purgeKi();
    } catch (e) {
      console.warn('KI-Reste entfernen', e);
    }
  });

  document.addEventListener('change', ev => {
    const t = ev.target;
    if (t.id === 'v710RemindOn') {
      state.settings.reminderMail = !!t.checked;
      touch();
      saveState();
      renderRemind();
    }
    if (t.id === 'v710RemindDays') {
      const d = Math.round(Number(t.value));
      state.settings.reminderPaymentDays = d >= 7 && d <= 90 ? d : 21;
      touch();
      saveState();
      renderRemind();
    }
  });

  // ---- 2. Erinnerungen per Mail (Einstellungen; verschickt werden sie vom Apps Script) ----
  function renderRemind() {
    const anchor = document.getElementById('v618Gmail');
    if (!anchor) return;
    let el = document.getElementById('v710Remind');
    if (!el) {
      el = document.createElement('details');
      el.id = 'v710Remind';
      el.className = 'v618-gmail';
      anchor.insertAdjacentElement('afterend', el);
    }
    const on = state.settings.reminderMail !== false,
      days = state.settings.reminderPaymentDays || 21,
      wasOpen = el.open;
    el.innerHTML = `<summary>Erinnerungen per Mail <span class="${on ? 'ok' : ''}">${on ? 'an' : 'aus'}</span></summary>
      <div class="v618-body">
        <label class="v710-check"><input type="checkbox" id="v710RemindOn" ${on ? 'checked' : ''}> Erinnerungen an mein Gmail schicken</label>
        ${on ? `<label class="v710-row">Unbezahlt-Erinnerung nach<span><input type="number" id="v710RemindDays" min="7" max="90" step="1" value="${esc(days)}"> Tagen</span></label>` : ''}
        <div class="help">Täglich um 18 Uhr prüft dein Google-Skript die Daten in Dropbox: Am Monatsletzten (und nochmals am 3.) kommt eine Mail, wenn die Honorarnote des Monats noch nicht erstellt ist. Ist eine versendete Honorarnote nach ${esc(days)} Tagen nicht als bezahlt erfasst, kommt eine Erinnerung – höchstens einmal pro Woche, dreimal insgesamt.</div>
      </div>`;
    if (wasOpen) el.open = true;
  }
  OrdiPilotExt.extend(
    'renderInvoice',
    base =>
      function () {
        const out = base.apply(this, arguments);
        try {
          renderRemind();
        } catch (e) {
          console.warn('V7.1 Erinnerungen', e);
        }
        return out;
      }
  );

  function css() {
    if (document.getElementById('v710-style')) return;
    const st = document.createElement('style');
    st.id = 'v710-style';
    st.textContent = `.v710-ki{margin:4px 0 10px;padding:12px 14px;border-radius:14px;background:#f4f6ff;border:1px solid #e1e6ff}
.v710-check{display:flex;gap:10px;align-items:flex-start;font-size:14px;font-weight:600}.v710-check input{width:18px;height:18px;min-height:auto;margin-top:2px;flex:0 0 auto}
.v618-body .v710-check,#v710Remind .v710-check{display:flex!important;flex-direction:row;align-items:flex-start;gap:10px;font-size:14px;font-weight:600;color:inherit}
#v710Remind .v710-check input{width:18px!important;height:18px;min-height:auto;margin:2px 0 0;flex:0 0 auto}
#v710Remind .v710-row{display:flex!important;flex-direction:row;justify-content:space-between;align-items:center}
#v710Remind .v710-row span{display:flex;align-items:center;gap:6px}
#v710Remind .v710-row input{width:80px!important;min-height:36px;text-align:right}
.v710-row{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:10px;font-size:14px;font-weight:600}.v710-row span{display:flex;align-items:center;gap:6px}.v710-row input{width:80px;min-height:36px;text-align:right}`;
    document.head.appendChild(st);
  }
  OrdiPilotBoot.add('v710:1', () => {
    css();
    try {
      purgeKi();
    } catch (e) {
      console.warn(e);
    }
    renderRemind();
  });
})();
