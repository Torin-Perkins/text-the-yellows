// ==UserScript==
// @name         Prospect Texter → Google Voice
// @namespace    https://torin-perkins.github.io/text-the-yellows/
// @version      1.0.0
// @description  When you tap "Text" in Prospect Texter with Google Voice selected, Voice opens with the number and message filled in. You still press Send.
// @match        https://voice.google.com/*
// @match        https://torin-perkins.github.io/text-the-yellows/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @run-at       document-start
// @downloadURL  https://torin-perkins.github.io/text-the-yellows/gv-helper.user.js
// @updateURL    https://torin-perkins.github.io/text-the-yellows/gv-helper.user.js
// ==/UserScript==

(function () {
  'use strict';
  const KEY = 'pt-gv-pending';
  const MAX_AGE = 3 * 60 * 1000; // ignore anything older than 3 minutes

  /* ---------- On the Prospect Texter page ---------- */
  if (location.hostname !== 'voice.google.com') {
    // Tell the page the helper is installed, so it says "filled in" instead of "paste it".
    const flag = () => document.documentElement && document.documentElement.setAttribute('data-gv-helper', '1.0.0');
    flag(); document.addEventListener('DOMContentLoaded', flag);
    // The page writes the text to <html data-gv-send="…"> and fires "pt-gv-send" right before opening Voice.
    document.addEventListener('pt-gv-send', () => {
      try {
        const d = JSON.parse(document.documentElement.getAttribute('data-gv-send') || '{}');
        if (d.to && d.msg) GM_setValue(KEY, JSON.stringify({ to: String(d.to), msg: String(d.msg), at: Date.now() }));
      } catch (e) { /* ignore */ }
    });
    return;
  }

  /* ---------- On Google Voice ---------- */
  function takePending() {
    // 1) Handed over by the helper on the Prospect Texter page.
    try {
      const raw = GM_getValue(KEY, '');
      if (raw) {
        const d = JSON.parse(raw);
        GM_deleteValue(KEY);
        if (d && d.to && d.msg && Date.now() - d.at < MAX_AGE) return d;
      }
    } catch (e) { /* ignore */ }
    // 2) Fallback: "#pt=" in the address (the page adds it too).
    const m = location.hash.match(/[#&]pt=([^&]+)/);
    if (m) {
      try {
        const d = JSON.parse(decodeURIComponent(m[1]));
        history.replaceState(null, '', location.href.replace(/[#&]pt=[^&]+/, ''));
        if (d && d.to && d.msg) return d;
      } catch (e) { /* ignore */ }
    }
    return null;
  }

  const visible = (el) => el && el.offsetParent !== null && !el.disabled;
  const find = (sels) => {
    for (const s of sels) for (const el of document.querySelectorAll(s)) if (visible(el)) return el;
    return null;
  };
  // Message box at the bottom of a conversation.
  const MSG = ['textarea[aria-label*="message" i]', 'textarea[placeholder*="message" i]', 'gv-message-entry textarea', 'textarea.message-input', 'textarea'];
  // "To" box shown for a brand-new conversation.
  const TO = ['input[aria-label*="name or phone" i]', 'input[placeholder*="name or phone" i]', 'gv-recipient-picker input', 'input[aria-label*="recipient" i]'];

  function setValue(el, value) {
    el.focus();
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function pressEnter(el) {
    for (const type of ['keydown', 'keypress', 'keyup']) {
      el.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
    }
  }
  function note(text, bad) {
    const n = document.createElement('div');
    n.textContent = text;
    n.style.cssText = 'position:fixed;z-index:2147483647;left:50%;bottom:24px;transform:translateX(-50%);max-width:90vw;' +
      'background:#052a52;color:#fff;border-left:4px solid ' + (bad ? '#f0aa1e' : '#d22626') + ';padding:10px 14px;border-radius:4px;' +
      'font:600 14px/1.35 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.3)';
    document.body.appendChild(n);
    setTimeout(() => n.remove(), 6000);
  }

  function run(job) {
    const start = Date.now();
    let typedTo = false;
    const timer = setInterval(() => {
      if (Date.now() - start > 25000) {
        clearInterval(timer);
        note('Couldn\'t find the message box — the text is on your clipboard, just paste it.', true);
        return;
      }
      // New conversation: type the number into the "To" box first.
      const to = find(TO);
      if (to && !typedTo) {
        typedTo = true;
        setValue(to, job.to);
        setTimeout(() => pressEnter(to), 400);
        return;
      }
      const box = find(MSG);
      if (!box) return;
      clearInterval(timer);
      setValue(box, job.msg);
      box.setSelectionRange && box.setSelectionRange(box.value.length, box.value.length);
      note('Message filled in by Prospect Texter — check it and press Send.');
    }, 400);
  }

  const job = takePending();
  if (!job) return;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => run(job));
  else run(job);
})();
