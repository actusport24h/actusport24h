// Bandeau de consentement ActuSport24h.
// Module isolé (window.AS24HConsent) : interchangeable avec une CMP certifiée
// (ex. « Confidentialité et messages » de Google) après acceptation AdSense.
(() => {
  const KEY = 'as24h-consent';
  const TTL = 180 * 24 * 60 * 60 * 1000; // ~6 mois
  const POLICY = '/politique-de-confidentialite/';
  const DENIED = {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'denied',
  };

  const listeners = [];
  let dialog = null;
  let lastFocus = null;
  let panelMode = 'main';

  function gtagFn() {
    if (typeof window.gtag === 'function') return window.gtag;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    return window.gtag;
  }

  function consentFlags(state) {
    return {
      ad_storage: state.ads ? 'granted' : 'denied',
      ad_user_data: state.ads ? 'granted' : 'denied',
      ad_personalization: state.personalized ? 'granted' : 'denied',
      analytics_storage: 'denied',
    };
  }

  function applyConsent(state, type) {
    gtagFn()('consent', type, consentFlags(state));
  }

  function readState() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || s.v !== 1 || typeof s.ts !== 'number') return null;
      if (Date.now() - s.ts > TTL) return null;
      return {
        v: 1,
        decided: true,
        ads: !!s.ads,
        personalized: !!s.ads && !!s.personalized,
        ts: s.ts,
      };
    } catch (e) {
      return null;
    }
  }

  function writeState(partial) {
    const state = {
      v: 1,
      decided: true,
      ads: !!partial.ads,
      personalized: !!partial.ads && !!partial.personalized,
      ts: Date.now(),
    };
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
    applyConsent(state, 'update');
    if (state.ads && typeof window.AS24HLoadAds === 'function') {
      try { window.AS24HLoadAds(state); } catch (e) {}
    }
    window.dispatchEvent(new CustomEvent('as24h-consent', { detail: state }));
    listeners.slice().forEach(fn => { try { fn(state); } catch (e) {} });
    return state;
  }

  function current() {
    return readState() || { v: 1, decided: false, ads: false, personalized: false, ts: 0 };
  }

  function el(html) {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  function focusables(root) {
    return [...root.querySelectorAll('button, [href], input, select, textarea')].filter(
      n => !n.disabled && n.getAttribute('tabindex') !== '-1'
    );
  }

  function closeDialog() {
    if (!dialog) return;
    dialog.remove();
    dialog = null;
    panelMode = 'main';
    if (lastFocus && typeof lastFocus.focus === 'function') {
      try { lastFocus.focus(); } catch (e) {}
    }
    lastFocus = null;
  }

  function render(mode, seed) {
    panelMode = mode;
    const adsOn = !!seed.ads;
    const persOn = adsOn && !!seed.personalized;
    if (dialog) dialog.remove();
    dialog = el(`<div class="as-cmp${mode === 'custom' ? ' as-cmp--custom' : ''}" role="dialog" aria-modal="true" aria-labelledby="as-cmp-title" aria-describedby="as-cmp-desc">
      <div class="wrap as-cmp-in">
        <p class="as-cmp-title" id="as-cmp-title" tabindex="-1">Cookies et confidentialité</p>
        <p class="as-cmp-desc" id="as-cmp-desc">Le thème et vos préférences de cookies sont mémorisés sur votre appareil. GoatCounter mesure l’audience sans cookie. Des publicités Google pourront être affichées, uniquement avec votre accord. <a href="${POLICY}#cookies">En savoir plus</a></p>
        <div class="as-cmp-panel" id="as-cmp-panel"${mode === 'custom' ? '' : ' hidden'}>
          <label class="as-cmp-opt"><input type="checkbox" checked disabled> <span><strong>Fonctionnement du site</strong> — thème d’affichage et mémorisation de vos choix. Toujours actif.</span></label>
          <label class="as-cmp-opt"><input type="checkbox" checked disabled> <span><strong>Mesure d’audience</strong> — GoatCounter, sans cookie et sans identification. Toujours active.</span></label>
          <label class="as-cmp-opt"><input type="checkbox" name="ads"${adsOn ? ' checked' : ''}> <span><strong>Publicité</strong> — Google AdSense (cookies tiers). Aucune publicité n’est chargée tant que vous n’avez pas accepté.</span></label>
          <label class="as-cmp-opt"><input type="checkbox" name="personalized"${persOn ? ' checked' : ''}${adsOn ? '' : ' disabled'}> <span><strong>Publicité personnalisée</strong> — annonces adaptées à votre navigation, uniquement avec un consentement distinct.</span></label>
        </div>
        <div class="as-cmp-actions">
          <button type="button" data-act="refuse">Refuser</button>
          <button type="button" data-act="custom">${mode === 'custom' ? 'Retour' : 'Personnaliser'}</button>
          <button type="button" data-act="${mode === 'custom' ? 'save' : 'accept'}">${mode === 'custom' ? 'Enregistrer mes choix' : 'Accepter'}</button>
        </div>
      </div>
    </div>`);
    document.body.appendChild(dialog);

    const adsBox = dialog.querySelector('input[name="ads"]');
    const persBox = dialog.querySelector('input[name="personalized"]');
    adsBox.addEventListener('change', () => {
      if (!adsBox.checked) {
        persBox.checked = false;
        persBox.disabled = true;
      } else {
        persBox.disabled = false;
      }
    });

    dialog.addEventListener('click', ev => {
      const btn = ev.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.getAttribute('data-act');
      if (act === 'custom') {
        render(mode === 'custom' ? 'main' : 'custom', {
          ads: adsBox.checked,
          personalized: persBox.checked,
        });
        const focusSel = mode === 'custom' ? '#as-cmp-title' : 'input[name="ads"]';
        const t = dialog.querySelector(focusSel);
        if (t) t.focus({ preventScroll: true });
        return;
      }
      if (act === 'refuse') { writeState({ ads: false, personalized: false }); closeDialog(); return; }
      if (act === 'accept') { writeState({ ads: true, personalized: true }); closeDialog(); return; }
      if (act === 'save') {
        writeState({ ads: adsBox.checked, personalized: persBox.checked });
        closeDialog();
      }
    });

    dialog.addEventListener('keydown', ev => {
      if (ev.key === 'Escape' && current().decided) {
        ev.preventDefault();
        closeDialog();
        return;
      }
      if (ev.key !== 'Tab') return;
      const list = focusables(dialog);
      if (!list.length) return;
      const first = list[0], last = list[list.length - 1];
      if (ev.shiftKey && document.activeElement === first) {
        ev.preventDefault(); last.focus();
      } else if (!ev.shiftKey && document.activeElement === last) {
        ev.preventDefault(); first.focus();
      }
    });

    const focusTarget = dialog.querySelector(mode === 'custom' ? 'input[name="ads"]' : '#as-cmp-title');
    if (focusTarget) focusTarget.focus({ preventScroll: true });
  }

  function open(mode) {
    lastFocus = document.activeElement;
    const s = current();
    render(mode || 'main', s);
  }

  function onReady(fn) {
    if (typeof fn === 'function') listeners.push(fn);
  }

  window.AS24HConsent = {
    getState: current,
    adsAllowed: () => !!current().ads,
    open: () => open('main'),
    customize: () => open('custom'),
    onChange: onReady,
    // Point d'entrée pour un futur script AdSense : n'est appelé que si ads === true.
    // Définir window.AS24HLoadAds = function(state){ ... } avant ou après ce fichier.
  };

  function bindOpeners(root) {
    (root || document).querySelectorAll('[data-as24h-open-consent]').forEach(node => {
      if (node.dataset.as24hBound) return;
      node.dataset.as24hBound = '1';
      node.addEventListener('click', ev => {
        ev.preventDefault();
        open('main');
      });
    });
  }

  function init() {
    const state = readState();
    if (state) {
      applyConsent(state, 'update');
      if (state.ads && typeof window.AS24HLoadAds === 'function') {
        try { window.AS24HLoadAds(state); } catch (e) {}
      }
      window.dispatchEvent(new CustomEvent('as24h-consent', { detail: state }));
    } else {
      open('main');
    }
    bindOpeners(document);
    document.addEventListener('click', ev => {
      const n = ev.target.closest && ev.target.closest('[data-as24h-open-consent]');
      if (!n || n.dataset.as24hBound) return;
      ev.preventDefault();
      open('main');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
