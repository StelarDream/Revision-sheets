// Fenêtres de confirmation (« Abandonner ? », « Importer ? »…).

import { S } from '../state.js';
import { $ } from '../core/format.js';

export function showModal(o) {
  S.modalState = o; o.back = document.activeElement;
  $('modal-title').textContent = o.title;
  $('modal-text').innerHTML = o.html || '';
  var a = $('modal-actions'); a.innerHTML = '';
  o.buttons.forEach(function (bt) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'qz-btn' + (bt.cls ? ' ' + bt.cls : ''); b.textContent = bt.label;
    b.addEventListener('click', function () { var st = S.modalState; hideModal(); if (bt.onClick) bt.onClick(st); });
    a.appendChild(b);
  });
  $('modal-back').hidden = false; $('modal').hidden = false;
  (a.querySelector('.primary') || a.querySelector('button')).focus();
}

export function hideModal() {
  var st = S.modalState; S.modalState = null;
  $('modal-back').hidden = true; $('modal').hidden = true;
  if (st && st.back && st.back.isConnected) st.back.focus();
}

export function cancelModal() { var st = S.modalState; hideModal(); if (st && st.onCancel) st.onCancel(); }
