// Pointer-event drag & drop (touch + mouse): reorder cards in a day or drop them on a day tab.
import { orderBetween, orderAfterLast } from './order.js';

const EDGE_TOP_PX = 170;
const EDGE_BOTTOM_PX = 60;
const SCROLL_STEP_PX = 10;

/**
 * @param {{
 *   rootEl: HTMLElement,
 *   isEnabled: () => boolean,
 *   getCard: (id: string) => object | undefined,
 *   getCardsOfDay: (date: string) => object[],
 *   onDrop: (id: string, patch: {date?: string, order: number}) => void,
 *   onDragStateChange: (dragging: boolean) => void,
 * }} opts
 */
export function initDrag({ rootEl, isEnabled, getCard, getCardsOfDay, onDrop, onDragStateChange }) {
  let drag = null;

  function siblingStop(el, dir) {
    let node = dir < 0 ? el?.previousElementSibling : el?.nextElementSibling;
    while (node && (node.classList.contains('dragging') || node.classList.contains('placeholder'))) {
      node = dir < 0 ? node.previousElementSibling : node.nextElementSibling;
    }
    return node;
  }

  rootEl?.addEventListener('pointerdown', (e) => {
    const handle = e.target?.closest?.('.handle');
    if (!handle || drag || !isEnabled()) return;
    const li = handle.closest('.stop');
    const list = li?.parentElement;
    if (!li?.dataset?.id || !list) return;
    e.preventDefault();

    const rect = li.getBoundingClientRect();
    const placeholder = document.createElement('li');
    placeholder.className = 'stop placeholder';
    placeholder.style.height = rect.height + 'px';
    list.insertBefore(placeholder, li);

    li.classList.add('dragging');
    Object.assign(li.style, { left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px' });
    handle.setPointerCapture?.(e.pointerId);
    drag = { li, list, placeholder, offsetY: e.clientY - rect.top, tab: null };
    onDragStateChange(true);
  });

  // Listen on window: if a re-render detaches the dragged card, the drag still ends cleanly
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    drag.li.style.top = (e.clientY - drag.offsetY) + 'px';

    // Dropping onto a day tab moves the card to that day
    const tab = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.tab[data-date]') ?? null;
    if (drag.tab && drag.tab !== tab) drag.tab.classList.remove('drop-target');
    drag.tab = tab;
    if (tab) {
      tab.classList.add('drop-target');
      return;
    }

    const others = Array.from(drag.list.querySelectorAll('.stop:not(.dragging):not(.placeholder)'));
    const before = others.find((el) => {
      const r = el.getBoundingClientRect();
      return e.clientY < r.top + r.height / 2;
    });
    if (before) {
      drag.list.insertBefore(drag.placeholder, before);
    } else {
      drag.list.appendChild(drag.placeholder);
    }

    if (e.clientY < EDGE_TOP_PX) window.scrollBy(0, -SCROLL_STEP_PX);
    if (e.clientY > window.innerHeight - EDGE_BOTTOM_PX) window.scrollBy(0, SCROLL_STEP_PX);
  });

  function computePatch(card) {
    const tabDate = drag?.tab?.dataset?.date;
    if (tabDate && tabDate !== card.date) {
      return { date: tabDate, order: orderAfterLast(getCardsOfDay(tabDate)) };
    }
    if (tabDate) return null;
    const orderOf = (el) => getCard(el?.dataset?.id ?? '')?.order;
    const order = orderBetween(orderOf(siblingStop(drag.placeholder, -1)), orderOf(siblingStop(drag.placeholder, 1)));
    // A card without a stored date gets the day it is shown under
    if (card.orphan) return { order, date: card.date };
    if (order === card.order) return null;
    return { order };
  }

  function end(commit) {
    if (!drag) return;
    const id = drag.li.dataset?.id ?? '';
    const card = getCard(id);
    const patch = commit && card ? computePatch(card) : null;

    drag.tab?.classList.remove('drop-target');
    drag.placeholder.remove();
    drag.li.classList.remove('dragging');
    drag.li.removeAttribute('style');
    drag = null;
    onDragStateChange(false);
    if (patch) onDrop(id, patch);
  }

  window.addEventListener('pointerup', () => end(true));
  window.addEventListener('pointercancel', () => end(false));
}
