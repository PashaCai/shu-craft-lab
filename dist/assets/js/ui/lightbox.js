// Thumbnails stay in the page. The full image is requested only when opened.
export function photoURL(id, thumb = false) {
  return new URL(`../../photos/${thumb ? 'thumb/' : ''}${id}.jpg`, import.meta.url).href;
}

// Reserve the native thumbnail ratio before lazy loading, including in the masonry.
const landscape = new Set([
  'gaiwan-purple-gold', 'gaiwan-saucer', 'gaiwan-top', 'gourd-blue-raised', 'gourd-red',
  'red-cup-carved', 'red-cup-lotus', 'yuanbao-red', 'yuanbao-row'
]);

export function photoButton(photo) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'photo-thumb';
  button.dataset.photo = photo.id;
  button.setAttribute('aria-label', `查看${photo.title}`);
  button.setAttribute('aria-haspopup', 'dialog');
  const image = document.createElement('img');
  image.loading = 'lazy';
  image.decoding = 'async';
  image.alt = photo.title;
  image.width = landscape.has(photo.id) ? 720 : 540;
  image.height = landscape.has(photo.id) ? 540 : 720;
  image.src = photoURL(photo.id, true);
  button.append(image);
  return button;
}

export function createLightbox(signal) {
  const dialog = document.createElement('dialog');
  dialog.className = 'photo-lightbox';
  dialog.setAttribute('aria-label', '工作室实物照片');
  dialog.innerHTML = `<div class="lightbox-bar"><span class="lightbox-count"></span>
      <form method="dialog"><button aria-label="关闭灯箱" autofocus>×</button></form>
    </div>
    <div class="lightbox-frame"><img alt=""></div>
    <div class="lightbox-footer">
      <div class="lightbox-caption" aria-live="polite"><h2></h2><p></p></div>
      <div class="lightbox-nav"><button type="button" aria-label="上一张">←</button>
        <button type="button" aria-label="下一张">→</button></div>
    </div>`;
  let collection = [], position = 0;
  const image = dialog.querySelector('img');
  const controls = dialog.querySelector('.lightbox-nav');
  const [previous, next] = controls.children;
  function show(index) {
    position = (index + collection.length) % collection.length;
    const item = collection[position];
    image.src = photoURL(item.id);
    image.alt = item.title;
    dialog.querySelector('h2').textContent = item.title;
    dialog.querySelector('p').textContent = item.note;
    dialog.querySelector('.lightbox-count').textContent = `${position + 1} / ${collection.length}`;
    controls.hidden = collection.length < 2;
  }
  previous.addEventListener('click', () => show(position - 1));
  next.addEventListener('click', () => show(position + 1));
  dialog.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    show(position + (event.key === 'ArrowLeft' ? -1 : 1));
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog || event.target.classList.contains('lightbox-frame')) dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    image.removeAttribute('src');
    dialog.remove();
  });
  function dispose() {
    if (dialog.open) dialog.close();
    dialog.remove();
    signal.removeEventListener('abort', dispose);
  }
  signal.addEventListener('abort', dispose, { once: true });
  return {
    open(items, id) {
      if (signal.aborted) return;
      collection = items;
      show(collection.findIndex(item => item.id === id));
      document.body.append(dialog);
      dialog.showModal();
    },
    dispose
  };
}
