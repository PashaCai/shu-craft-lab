import { getPage } from '../core/routes.js';
import { enablePhotoGlint } from '../ui/restore-photo.js';
import { mountRestoreWall } from '../ui/restore-wall.js';

export function mountHonors(view, signal) {
  const page = document.createElement('article');
  page.className = 'route-enter';
  page.id = 'restore-wall';
  view.append(page);
  document.body.classList.add('restore-dark-header');
  enablePhotoGlint(signal);
  const dispose = mountRestoreWall(page, signal, () => {
    location.hash = getPage('restore').route;
    // Mark only this history entry. The player consumes the request on arrival.
    history.replaceState({ ...history.state, playRestoreFilm: true }, '');
  });
  signal.addEventListener('abort', () => {
    dispose();
    document.body.classList.remove('restore-dark-header');
  }, { once: true });
}
