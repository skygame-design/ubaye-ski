// « Tirer pour actualiser » : en haut de la page, tirer vers le bas puis relâcher relance le
// chargement des prévisions (geste habituel des applis sur téléphone).
import { ICON_REFRESH } from './icons';

/** Distance à tirer (px) pour déclencher l'actualisation. */
const THRESHOLD = 80;
/** Distance maximale de descente de l'indicateur (px). */
const MAX_PULL = 120;

/** Zones qui défilent elles-mêmes : le geste y garde son sens habituel. */
const SCROLLABLE = '.plan-viewport, .webcam-media, .tab-bar';

export function setupPullToRefresh(onRefresh: () => Promise<void>): void {
  const indicator = document.createElement('div');
  indicator.className = 'pull-indicator';
  indicator.setAttribute('aria-hidden', 'true');
  indicator.innerHTML = ICON_REFRESH;
  document.body.append(indicator);

  let startY: number | null = null;
  let pull = 0;
  let busy = false;

  const show = (distance: number) => {
    indicator.style.transform = `translate(-50%, ${distance}px) rotate(${distance * 3}deg)`;
    indicator.style.opacity = String(Math.min(1, distance / THRESHOLD));
    indicator.classList.toggle('ready', distance >= THRESHOLD);
  };

  const reset = () => {
    startY = null;
    pull = 0;
    indicator.classList.remove('dragging');
    show(0);
  };

  window.addEventListener(
    'touchstart',
    (event) => {
      const target = event.target as Element;
      if (busy || window.scrollY > 0 || target.closest(SCROLLABLE)) return;
      startY = event.touches[0].clientY;
      indicator.classList.add('dragging');
    },
    { passive: true },
  );

  window.addEventListener(
    'touchmove',
    (event) => {
      if (startY === null) return;
      if (window.scrollY > 0) {
        reset();
        return;
      }
      const distance = event.touches[0].clientY - startY;
      // Résistance : l'indicateur descend de moins en moins vite (rien si on remonte).
      pull = Math.min(MAX_PULL, Math.max(0, distance) * 0.5);
      show(pull);
    },
    { passive: true },
  );

  window.addEventListener('touchend', async () => {
    if (startY === null) return;
    const triggered = pull >= THRESHOLD;
    indicator.classList.remove('dragging');
    if (!triggered) {
      reset();
      return;
    }
    busy = true;
    startY = null;
    indicator.classList.add('spinning');
    show(THRESHOLD * 0.75);
    try {
      await onRefresh();
    } finally {
      busy = false;
      indicator.classList.remove('spinning');
      reset();
    }
  });
}
