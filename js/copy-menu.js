// Copy dropdown: lists texts of a place or card title; tapping one copies it.
import { escapeHtml as esc } from './search.js';

const SCROLL_CLOSE_PX = 40;
const PREVIEW_CHARS = 28;
const CJK_RE = /[一-鿿]/;

export async function copyText(text) {
  try {
    if (!navigator.clipboard?.writeText) throw new Error('no clipboard api');
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for browsers or contexts without the async clipboard API
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    Object.assign(ta.style, { position: 'fixed', top: '0', opacity: '0' });
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand?.('copy') ?? false;
    ta.remove();
    return ok;
  }
}

/**
 * @param {{menuEl: HTMLElement, getItems: (cardId: string, placeIndex: number) => {label: string, value: string}[], toast: (msg: string) => void}} opts
 */
export function initCopyMenu({ menuEl, getItems, toast }) {
  const current = { items: [], button: null, scrollY: 0 };
  let lastWidth = window.innerWidth;

  function close(restoreFocus) {
    if (!menuEl || menuEl.hidden) return;
    menuEl.hidden = true;
    current.button?.setAttribute('aria-expanded', 'false');
    if (restoreFocus) current.button?.focus();
    current.button = null;
    current.items = [];
  }

  function place(btn) {
    // Below the button, right-aligned; use the side with more room when it does not fit
    menuEl.style.maxHeight = '';
    const r = btn.getBoundingClientRect();
    const mw = menuEl.offsetWidth;
    const mh = menuEl.offsetHeight;
    const left = Math.min(Math.max(12, r.right - mw), window.innerWidth - mw - 12);
    const spaceBelow = window.innerHeight - r.bottom - 18;
    const spaceAbove = r.top - 18;
    const openBelow = mh <= spaceBelow || spaceBelow >= spaceAbove;
    const room = openBelow ? spaceBelow : spaceAbove;
    const height = Math.min(mh, room);
    if (mh > room) menuEl.style.maxHeight = room + 'px';
    const top = openBelow ? r.bottom + 6 : r.top - height - 6;
    Object.assign(menuEl.style, { left: left + 'px', top: top + 'px' });
  }

  function open(btn, fromKeyboard) {
    if (!menuEl || !btn) return;
    if (current.button === btn) {
      close(false);
      return;
    }
    close(false);

    const items = getItems(btn.dataset?.id ?? '', Number(btn.dataset?.pi ?? -1)) ?? [];
    if (!items.length) {
      toast('Không có nội dung để copy');
      return;
    }
    current.items = items;
    current.button = btn;
    current.scrollY = window.scrollY;
    btn.setAttribute('aria-expanded', 'true');

    menuEl.innerHTML = '<p>Chạm vào dòng muốn copy</p>' + items.map((item, i) => {
      const isZh = CJK_RE.test(item?.value ?? '');
      return `<button class="copy-item" type="button" role="menuitem" data-copy-index="${i}"><span class="cm-label">${esc(item?.label)}</span><span class="cm-val${isZh ? ' zh' : ''}"${isZh ? ' lang="zh"' : ''}>${esc(item?.value)}</span></button>`;
    }).join('');
    menuEl.hidden = false;
    place(btn);
    // Move focus into the menu only for keyboard users
    if (fromKeyboard) menuEl.querySelector('.copy-item')?.focus({ preventScroll: true });
  }

  menuEl?.addEventListener('click', async (e) => {
    const el = e.target?.closest?.('.copy-item');
    if (!el) return;
    const item = current.items?.[Number(el.dataset?.copyIndex)];
    if (!item?.value) return;
    const ok = await copyText(item.value);
    close(false);
    if (!ok) {
      toast('Không copy được. Hãy giữ tay lên chữ để copy thủ công.');
      return;
    }
    const preview = item.value.replace(/\n/g, ' ');
    toast('Đã copy: ' + (preview.length > PREVIEW_CHARS ? preview.slice(0, PREVIEW_CHARS) + '…' : preview));
  });

  menuEl?.addEventListener('keydown', (e) => {
    const items = Array.from(menuEl.querySelectorAll('.copy-item'));
    const i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(i + 1) % items.length]?.focus();
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(i - 1 + items.length) % items.length]?.focus();
    }
  });

  document.addEventListener('click', (e) => {
    if (e.target?.closest?.('#copyMenu, [data-act="copy"]')) return;
    close(false);
  });

  // Close only on a real scroll; small jitters (mobile address bar) keep it open
  window.addEventListener('scroll', () => {
    if (!current.button || Math.abs(window.scrollY - current.scrollY) < SCROLL_CLOSE_PX) return;
    close(false);
  }, { passive: true });

  // Mobile browsers fire resize when the address bar shows/hides: close only on width change
  window.addEventListener('resize', () => {
    if (window.innerWidth === lastWidth) return;
    lastWidth = window.innerWidth;
    close(false);
  });

  // Escape closes the menu however it was opened
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !current.button) return;
    close(true);
  });

  return { open, close, isOpen: () => !!current.button };
}
