import { RESTORE } from '../data/content.js';

const film = RESTORE.film;
const { chapters, scrub } = film;
const [minutes, seconds] = film.duration.match(/\d+/g).map(Number);
const listedDuration = minutes * 60 + seconds;

function clock(time) {
  return Math.floor(time / 60) + ':' + String(Math.floor(time % 60)).padStart(2, '0');
}

function icon(path) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"
    stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${path}</svg>`;
}
const play = icon('<path d="M7 4.5 19 12 7 19.5Z" fill="currentColor" stroke="none"/>');
const pause = icon('<path d="M8 5v14m8-14v14" stroke-width="3.4"/>');
const speaker = '<path d="M3 9h4l5-4v14l-5-4H3z"/>';
const sound = icon(speaker + '<path d="M16 8a6 6 0 0 1 0 8m2.7-11a10 10 0 0 1 0 14"/>');
const muted = icon(speaker + '<path d="m16 9 5 6m0-6-5 6"/>');
const expand = icon('<path d="M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5"/>');
const contract = icon('<path d="M8 3v6H2m20 0h-6V3m0 18v-6h6M2 15h6v6"/>');

export function mountRestoreFilm(section, signal) {
  section.classList.add('restore-film');
  section.setAttribute('aria-labelledby', 'restore-film-title');
  section.innerHTML = `<div class="restore-film-inner">
    <header class="restore-film-heading"><div>
      <h2 id="restore-film-title">${film.title}</h2><p>${film.subtitle}</p>
    </div><aside class="restore-film-label">
      <strong>${film.award}</strong><small>${film.duration} · ${film.made}</small>
    </aside></header>
    <div class="restore-player" role="group" aria-labelledby="restore-film-title">
      <video preload="none" playsinline poster="${film.poster}" aria-label="${film.title}"></video>
      <button class="film-center" type="button" aria-label="播放">${play}</button>
      <div class="film-controls" tabindex="0" role="group" aria-label="${film.title}">
        <button type="button" class="film-play" aria-label="播放">${play}</button>
        <span class="film-clock"></span>
        <div class="film-rail" tabindex="0" role="slider" aria-label="播放进度"
          aria-valuemin="0" aria-valuemax="${listedDuration}" aria-valuenow="0">
          <div class="film-track" aria-hidden="true"><i class="film-buffer"></i><i class="film-gold"></i></div>
          <div class="film-ticks" aria-hidden="true">${chapters.map(ch =>
            `<span style="left:${ch.t / listedDuration * 100}%"><b>${ch.name}</b></span>`).join('')}</div>
          <div class="film-preview" aria-hidden="true" hidden><i></i><span></span></div>
        </div>
        <button type="button" class="film-mute" aria-label="静音" aria-pressed="false">${sound}</button>
        <button type="button" class="film-full" aria-label="全屏">${expand}</button>
      </div>
    </div>
    <div class="restore-film-notes"><p>${film.text}</p>
      <div><dl>${film.crew.map(row => `<dt>${row.role}</dt><dd>${row.names}</dd>`).join('')}</dl>
        <small>${film.crewNote}</small></div>
    </div>
    <div class="film-chapters">${chapters.map(ch => `<button type="button">
      <span>${ch.name}</span><small>${clock(ch.t)}</small></button>`).join('')}</div>
  </div>`;

  const player = section.querySelector('.restore-player');
  const video = player.querySelector('video');
  const controls = player.querySelector('.film-controls');
  const center = player.querySelector('.film-center');
  const playButton = controls.querySelector('.film-play');
  const muteButton = controls.querySelector('.film-mute');
  const fullButton = controls.querySelector('.film-full');
  const timeline = controls.querySelector('.film-rail');
  const buffer = timeline.querySelector('.film-buffer');
  const ticks = timeline.querySelector('.film-ticks').children;
  const preview = timeline.querySelector('.film-preview');
  const frame = preview.querySelector('i');
  const caption = preview.querySelector('span');
  const readout = controls.querySelector('.film-clock');
  const directory = [...section.querySelector('.film-chapters').children];
  const events = new AbortController();
  const options = { signal: events.signal };
  let loading, objectURL, pendingTime, dragPointer;
  let requested = false;

  const duration = () => Number.isFinite(video.duration) ? video.duration : listedDuration;
  const position = () => pendingTime ?? video.currentTime;
  function chapterAt(time) {
    return chapters.findLastIndex(ch => ch.t <= time);
  }

  function updateTime() {
    const total = duration(), current = position();
    const at = chapterAt(current);
    readout.textContent = clock(current) + ' / ' + clock(total);
    timeline.style.setProperty('--played', current / total * 100 + '%');
    timeline.setAttribute('aria-valuenow', Math.floor(current));
    timeline.setAttribute('aria-valuetext', clock(current) + ' · ' + chapters[at].name);
    directory.forEach((button, i) => {
      if (i === at) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
  }

  function updateDuration() {
    timeline.setAttribute('aria-valuemax', Math.floor(duration()));
    chapters.forEach((ch, i) => { ticks[i].style.left = ch.t / duration() * 100 + '%'; });
    updateTime();
  }

  function updateBuffer() {
    const ranges = video.buffered, total = duration();
    buffer.innerHTML = Array.from({ length: ranges.length }, (_, i) => {
      const start = ranges.start(i), end = ranges.end(i);
      return `<i style="left:${start / total * 100}%;width:${(end - start) / total * 100}%"></i>`;
    }).join('');
  }

  function updateButtons() {
    const symbol = requested ? pause : play;
    const label = requested ? '暂停' : '播放';
    playButton.innerHTML = symbol;
    playButton.setAttribute('aria-label', label);
    center.innerHTML = symbol;
    center.setAttribute('aria-label', label);
    center.hidden = !video.paused;
    player.setAttribute('aria-busy', String(requested && video.readyState < 3));
  }

  // A byte probe selects native streaming or, for static servers that ignore
  // Range, uses that same response as a seekable Blob without fetching twice.
  async function prepareSource() {
    const response = await fetch(film.src, { ...options, headers: { Range: 'bytes=0-0' } });
    if (!response.ok) throw Error(response.statusText);
    if (response.status === 206) {
      await response.body?.cancel();
      if (!events.signal.aborted) video.src = film.src;
    } else {
      const file = await response.blob();
      if (events.signal.aborted) return;
      objectURL = URL.createObjectURL(file.slice(0, file.size, 'video/mp4'));
      video.src = objectURL;
    }
  }

  async function start() {
    requested = true;
    updateButtons();
    try {
      if (!video.hasAttribute('src')) {
        loading ??= prepareSource().finally(() => { loading = null; });
        await loading;
      }
      if (requested && !events.signal.aborted) await video.play();
    } catch (error) {
      if (events.signal.aborted || error.name === 'AbortError') return;
      stop();
    }
  }

  function stop() {
    requested = false;
    video.pause();
    document.body.classList.remove('restore-cinema');
    updateButtons();
  }

  function toggle() {
    if (requested) stop();
    else start();
  }

  function seek(time) {
    const target = Math.max(0, Math.min(duration(), time));
    if (video.readyState >= 1) {
      pendingTime = undefined;
      video.currentTime = target;
    } else pendingTime = target;
    updateTime();
  }

  function focusPlayer() {
    player.scrollIntoView({ block: 'center', behavior: 'instant' });
    controls.focus({ preventScroll: true });
  }

  directory.forEach((button, i) => button.addEventListener('click', () => {
    focusPlayer();
    seek(chapters[i].t);
    start();
  }, options));
  for (const target of [center, video, playButton]) {
    target.addEventListener('click', () => {
      if (target !== playButton) {
        if (requested) controls.focus({ preventScroll: true });
        else focusPlayer();
      }
      toggle();
    }, options);
  }
  video.addEventListener('loadedmetadata', () => {
    if (pendingTime != null) seek(pendingTime);
    updateDuration();
  }, options);
  video.addEventListener('timeupdate', updateTime, options);
  video.addEventListener('durationchange', updateDuration, options);
  video.addEventListener('progress', updateBuffer, options);
  video.addEventListener('playing', () => {
    if (!requested || video.paused) return;
    document.body.classList.add('restore-cinema');
    updateButtons();
  }, options);
  video.addEventListener('pause', () => { if (video.paused) stop(); }, options);
  for (const event of ['ended', 'error']) video.addEventListener(event, stop, options);
  const visibility = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting || !requested) return;
    const bounds = player.getBoundingClientRect();
    if (bounds.bottom <= 0 || bounds.top >= window.innerHeight) stop();
  });
  visibility.observe(player);

  function pointTime(event) {
    const box = timeline.getBoundingClientRect();
    return Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)) * duration();
  }
  function showPreview(event, time) {
    const rect = timeline.getBoundingClientRect();
    const index = Math.floor(time / scrub.every);
    const x = (index % scrub.cols) * scrub.width, y = Math.floor(index / scrub.cols) * scrub.height;
    frame.style.backgroundImage = `url("${scrub.src}")`;
    frame.style.backgroundPosition = `-${x}px -${y}px`;
    const bounds = player.getBoundingClientRect();
    const centerX = Math.max(bounds.left + scrub.width / 2 + 8,
      Math.min(bounds.right - scrub.width / 2 - 8, event.clientX));
    preview.style.left = centerX - rect.left + 'px';
    preview.hidden = false;
    caption.textContent = clock(time) + ' · ' + chapters[chapterAt(time)].name;
  }
  timeline.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return;
    dragPointer = event.pointerId;
    timeline.focus({ preventScroll: true });
    timeline.setPointerCapture(event.pointerId);
    seek(pointTime(event));
  }, options);
  timeline.addEventListener('pointermove', event => {
    const time = pointTime(event);
    if (dragPointer === event.pointerId) seek(time);
    if (event.pointerType === 'mouse') showPreview(event, time);
  }, options);
  timeline.addEventListener('lostpointercapture', () => { dragPointer = undefined; }, options);
  timeline.addEventListener('pointerleave', () => { preview.hidden = true; }, options);

  function toggleMute() { video.muted = !video.muted; }
  muteButton.addEventListener('click', toggleMute, options);
  video.addEventListener('volumechange', () => {
    muteButton.innerHTML = video.muted ? muted : sound;
    muteButton.setAttribute('aria-pressed', String(video.muted));
  }, options);
  function toggleFullscreen() {
    if (document.fullscreenElement === player) document.exitFullscreen().catch(() => {});
    else if (player.requestFullscreen) player.requestFullscreen().catch(() => {});
    else if (video.webkitSupportsFullscreen) video.webkitEnterFullscreen();
  }
  fullButton.addEventListener('click', toggleFullscreen, options);
  document.addEventListener('fullscreenchange', () => {
    const full = document.fullscreenElement === player;
    fullButton.innerHTML = full ? contract : expand;
    fullButton.setAttribute('aria-label', full ? '退出全屏' : '全屏');
  }, options);
  controls.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const key = event.key.toLowerCase();
    if (key === 'arrowleft' || key === 'arrowright') seek(position() + (key === 'arrowleft' ? -5 : 5));
    else if (key === 'home' && event.target === timeline) seek(0);
    else if (key === 'end' && event.target === timeline) seek(duration());
    else if ([' ', 'k', 'm', 'f'].includes(key)) {
      if (!event.repeat) {
        if (key === 'm') toggleMute();
        else if (key === 'f') toggleFullscreen();
        else toggle();
      }
    } else return;
    event.preventDefault();
  }, options);
  updateDuration();

  function cleanup() {
    if (events.signal.aborted) return;
    events.abort();
    visibility.disconnect();
    signal.removeEventListener('abort', cleanup);
    stop();
    video.removeAttribute('src');
    video.load();
    if (objectURL) URL.revokeObjectURL(objectURL);
  }
  signal.addEventListener('abort', cleanup, { once: true });
  return { playFromWall() { focusPlayer(); start(); }, cleanup };
}
