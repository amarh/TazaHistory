'use strict';

const byId = (id) => document.getElementById(id);
const requestedLanguage = new URLSearchParams(location.search).get('lang');
const language = Object.hasOwn(SITE_COPY, requestedLanguage) ? requestedLanguage : 'fr';
const copy = SITE_COPY[language];
const book = EDITIONS[language];
const preferenceKey = 'taza-history/v1/' + language;
const saved = readPreferences();
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const printNumber = new Intl.NumberFormat(copy.locale);
const frame = byId('book-page');
const pageField = byId('page-number');
const chapterSelect = byId('chapter-select');
const stage = byId('page-stage');
const navigation = [...document.querySelectorAll('[data-page-delta]')];
const readerSections = book.sections;
const player = byId('audio');
const seek = byId('audio-progress');
const rate = byId('speed');
const volume = byId('volume');
const autoplay = byId('autoplay-next');
const playlist = byId('playlist');
const listening = byId('listening');
const mobileToggle = byId('toggle-player');
const workspace = byId('book-workspace');
const follow = byId('follow-audio');
const trackButtons = [];
let currentPage = 0;
let currentTrack = -1;
let pendingSeek = null;
let loadingAudio = false;
let trackCues = null;
let activeHighlight = null;

function readPreferences() {
  try {
    const value = localStorage.getItem(preferenceKey);
    const stored = JSON.parse(value);
    return stored && typeof stored === 'object' ? stored : {};
  } catch {
    return {};
  }
}

function localize() {
  document.documentElement.lang = language;
  document.documentElement.dir = copy.direction;
  document.title = copy.title + ' | ' + copy.author;
  document.querySelector('meta[name="description"]').content = copy.description;
  document.querySelectorAll('[data-copy]').forEach((element) => {
    element.textContent = copy[element.dataset.copy];
  });
  document.querySelectorAll('[data-label]').forEach((element) => {
    element.setAttribute('aria-label', copy[element.dataset.label]);
  });
  document.querySelectorAll('[data-language]').forEach((link) => {
    if (link.dataset.language === language) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  const percentage = new Intl.NumberFormat(copy.locale, {style: 'percent'});
  [...byId('zoom').options].slice(1).forEach((option) => {
    option.textContent = percentage.format(Number(option.value));
  });
  byId('pdf-link').href = book.pdf;
  byId('footer-credit').textContent = copy.title + ' · ' + copy.author;
}

function savePreferences() {
  try {
    localStorage.setItem(preferenceKey, JSON.stringify(saved));
  } catch {
    // Navigation and playback are available when storage is disabled.
  }
}

function setMessage(id, message = '') {
  const status = byId(id);
  status.textContent = message;
  status.hidden = !message;
}

function showPage(target, updateAddress = true) {
  if (!Number.isFinite(target)) return;
  const page = clamp(Math.trunc(target), 1, book.pageCount);
  if (page === currentPage) {
    pageField.value = page;
    return;
  }
  currentPage = page;
  clearReadAlong();
  saved.page = page;
  savePreferences();
  if (updateAddress) history.replaceState(null, '', '#page=' + page);
  setMessage('page-status');
  pageField.value = page;
  frame.innerHTML = book.pages[page - 1];
  byId('bottom-number').textContent = printNumber.format(page) + ' ' + copy.of + ' ' + printNumber.format(book.pageCount);
  let selected = 1;
  for (const chapter of readerSections) {
    if (chapter.page > page) break;
    selected = chapter.page;
  }
  chapterSelect.value = selected;
  for (const button of navigation) {
    button.disabled = Number(button.dataset.pageDelta) < 0 ? page === 1 : page === book.pageCount;
  }
  stage.scrollLeft = 0;
  stage.scrollTop = 0;
}

function pageInAddress() {
  const match = /^#page=(\d+)$/.exec(location.hash);
  return match ? Number(match[1]) : null;
}

function chooseReadingPage(target, updateAddress = true) {
  if (!player.paused && follow.checked && Number.isFinite(target) && target !== currentPage) {
    follow.checked = false;
    clearReadAlong();
  }
  showPage(target, updateAddress);
}

function initReader() {
  for (const chapter of readerSections) {
    chapterSelect.add(new Option(chapter.title, String(chapter.page)));
  }
  pageField.max = book.pageCount;
  byId('page-count').textContent = copy.of + ' ' + printNumber.format(book.pageCount);
  for (const button of navigation) {
    button.addEventListener('click', () => {
      chooseReadingPage(currentPage + Number(button.dataset.pageDelta));
      if (button.closest('.reader-bottom')) {
        byId('reader').scrollIntoView({block: 'start'});
        stage.focus({preventScroll: true});
      }
    });
  }
  byId('page-form').addEventListener('submit', (event) => {
    event.preventDefault();
    chooseReadingPage(pageField.valueAsNumber);
  });
  pageField.addEventListener('change', () => chooseReadingPage(pageField.valueAsNumber));
  chapterSelect.addEventListener('change', () => chooseReadingPage(Number(chapterSelect.value)));
  byId('zoom').addEventListener('change', (event) => {
    const zoomLevel = Number(event.target.value);
    stage.style.setProperty('--zoom', zoomLevel);
    stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2;
  });
  stage.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || byId('zoom').value !== '1') return;
    const right = copy.direction === 'rtl' ? -1 : 1;
    const delta = {ArrowLeft: -right, ArrowRight: right, PageDown: 1, PageUp: -1}[event.key];
    if (!delta) return;
    event.preventDefault();
    chooseReadingPage(currentPage + delta);
  });
  frame.addEventListener('play', (event) => {
    if (event.target instanceof HTMLVideoElement) player.pause();
  }, true);
  window.addEventListener('hashchange', () => {
    const requested = pageInAddress();
    if (requested !== null) chooseReadingPage(requested, false);
    else if (location.hash === '#reader') setMode('read');
    else if (location.hash === '#listening') setMode('listen', true);
  });
  showPage(pageInAddress() || Number(saved.page) || 1, false);
}

function timeLabel(seconds) {
  const total = Math.max(0, Math.floor(seconds || 0));
  const minutes = Math.floor(total / 60);
  return minutes + ':' + String(total % 60).padStart(2, '0');
}

function elapsedTime() {
  return pendingSeek ?? player.currentTime ?? 0;
}

function trackLength() {
  return Number.isFinite(player.duration) ? player.duration : book.chapters[currentTrack].duration;
}

function updateTimeline() {
  seek.max = trackLength();
  seek.value = elapsedTime();
  byId('elapsed').textContent = timeLabel(elapsedTime());
  byId('duration').textContent = timeLabel(trackLength());
  seek.setAttribute('aria-valuetext', timeLabel(elapsedTime()) + ' ' + copy.of + ' ' + timeLabel(trackLength()));
}

function requestSeek(seconds) {
  const target = clamp(seconds, 0, trackLength());
  if (player.readyState >= 1) {
    player.currentTime = target;
    pendingSeek = null;
  } else {
    pendingSeek = target;
    if (!loadingAudio) {
      loadingAudio = true;
      player.preload = 'metadata';
      player.load();
    }
  }
  updateTimeline();
}

function rememberPosition() {
  if (currentTrack < 0) return;
  saved.positions[currentTrack] = player.ended ? 0 : Math.floor(elapsedTime());
  savePreferences();
}

function clearReadAlong() {
  activeHighlight?.classList.remove('spoken');
  activeHighlight = null;
}

function updateReadAlong() {
  if (!follow.checked || player.paused || player.seeking || !trackCues?.length) {
    clearReadAlong();
    return;
  }
  const position = player.currentTime;
  let low = 0;
  let high = trackCues.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (trackCues[middle][0] <= position) low = middle;
    else high = middle - 1;
  }
  const [start, page, phrase] = trackCues[low];
  if (position < start) return;
  showPage(page, false);
  const target = frame.querySelector(`[data-phrase="${phrase}"]`);
  if (activeHighlight === target) return;
  clearReadAlong();
  activeHighlight = target;
  if (!target) return;
  target.classList.add('spoken');
  const bounds = target.getBoundingClientRect();
  const viewport = stage.getBoundingClientRect();
  if (bounds.top < viewport.top + 12 || bounds.bottom > viewport.bottom - 12) {
    stage.scrollTop += bounds.top - viewport.top - Math.min(80, stage.clientHeight / 5);
  }
}

function loadReadAlong() {
  trackCues = book.chapters[currentTrack]?.cues ?? null;
  setMessage('follow-status', follow.checked && !trackCues ? copy.followError : '');
  updateReadAlong();
}

async function startAudio() {
  setMessage('audio-message');
  frame.querySelector('video')?.pause();
  loadReadAlong();
  try {
    await player.play();
  } catch (error) {
    if (error.name === 'AbortError') return;
    setMessage('audio-message', player.error ? copy.audioError : copy.startTip);
  }
}

function chooseTrack(index, play = false) {
  if (index === currentTrack) {
    if (play) startAudio();
    return;
  }
  rememberPosition();
  player.pause();
  currentTrack = index;
  trackCues = null;
  clearReadAlong();
  saved.track = index;
  const chapter = book.chapters[index];
  const prior = Number(saved.positions[index]) || 0;
  pendingSeek = prior > 0 && prior < chapter.duration - 2 ? prior : null;
  loadingAudio = false;
  player.preload = 'none';
  player.src = chapter.src;
  player.playbackRate = Number(rate.value);
  byId('current-track').textContent = chapter.title;
  const button = trackButtons[index];
  trackButtons.forEach((item) => item.removeAttribute('aria-current'));
  button.setAttribute('aria-current', 'true');
  const listRect = playlist.getBoundingClientRect();
  if (button.getBoundingClientRect().bottom > listRect.bottom || button.getBoundingClientRect().top < listRect.top) {
    playlist.scrollTop = button.offsetTop - trackButtons[0].offsetTop;
  }
  setMessage('audio-message');
  setMessage('follow-status');
  updateTimeline();
  savePreferences();
  if (play) startAudio();
}

function createTrackButton(chapter, index) {
  const row = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.innerHTML = '<svg class="track-icon" aria-hidden="true"><use href="#play-icon"></use></svg>'
    + '<span><span class="track-title"></span><span class="track-subtitle"></span></span>'
    + '<span class="track-duration" dir="ltr"></span>';
  button.querySelector('.track-title').textContent = chapter.name;
  const subtitle = button.querySelector('.track-subtitle');
  subtitle.textContent = chapter.subtitle;
  subtitle.hidden = !chapter.subtitle;
  button.querySelector('.track-duration').textContent = timeLabel(chapter.duration);
  button.addEventListener('click', () => {
    follow.checked = saved.follow !== false;
    chooseTrack(index, true);
  });
  row.append(button);
  playlist.append(row);
  return button;
}

function expandPlayer(open) {
  listening.classList.toggle('expanded', open);
  mobileToggle.setAttribute('aria-expanded', String(open));
  mobileToggle.textContent = open ? copy.hidePlayer : copy.showPlayer;
}

function setMode(mode, openPlayer = false) {
  const reading = mode === 'read';
  listening.hidden = reading;
  workspace.classList.toggle('is-reading', reading);
  workspace.classList.toggle('is-listening', !reading);
  if (!reading && openPlayer) expandPlayer(true);
  saved.mode = mode;
  savePreferences();
}

function initPlayer() {
  if (!saved.positions || typeof saved.positions !== 'object') saved.positions = {};
  saved.volume = typeof saved.volume === 'number' ? clamp(saved.volume, 0, 1) : 1;
  volume.value = saved.volume;
  player.volume = saved.volume;
  if (saved.rate && [...rate.options].some((option) => option.value === String(saved.rate))) {
    rate.value = saved.rate;
  }
  autoplay.checked = saved.autoplay !== false;
  follow.checked = saved.follow !== false;
  follow.addEventListener('change', () => {
    saved.follow = follow.checked;
    savePreferences();
    if (follow.checked) loadReadAlong();
    else {
      setMessage('follow-status');
      clearReadAlong();
    }
  });
  const minutes = Math.round(book.chapters.reduce((sum, chapter) => sum + chapter.duration, 0) / 60);
  byId('audio-count').textContent = copy.audioSummary(printNumber.format(book.chapters.length),
    printNumber.format(Math.floor(minutes / 60)), printNumber.format(minutes % 60));
  book.chapters.forEach((chapter, index) => trackButtons.push(createTrackButton(chapter, index)));
  chooseTrack(clamp(Math.trunc(Number(saved.track) || 0), 0, book.chapters.length - 1));
  byId('play').addEventListener('click', () => player.paused ? startAudio() : player.pause());
  byId('back-15').addEventListener('click', () => requestSeek(elapsedTime() - 15));
  byId('forward-15').addEventListener('click', () => requestSeek(elapsedTime() + 15));
  seek.addEventListener('input', () => requestSeek(Number(seek.value)));
  rate.addEventListener('change', () => {
    player.playbackRate = Number(rate.value);
    saved.rate = player.playbackRate;
    savePreferences();
  });
  autoplay.addEventListener('change', () => {
    saved.autoplay = autoplay.checked;
    savePreferences();
  });
  volume.addEventListener('input', () => {
    player.muted = false;
    player.volume = Number(volume.value);
  });
  byId('mute').addEventListener('click', () => {
    if (player.volume === 0) player.volume = 0.6;
    else player.muted = !player.muted;
  });
  player.addEventListener('volumechange', () => {
    const silent = player.muted || player.volume === 0;
    volume.value = silent ? 0 : player.volume;
    byId('mute').setAttribute('aria-label', silent ? copy.unmute : copy.mute);
    byId('volume-symbol').setAttribute('href', silent ? '#mute-icon' : '#volume-icon');
    saved.volume = player.volume;
    savePreferences();
  });
  player.addEventListener('loadedmetadata', () => {
    loadingAudio = false;
    if (pendingSeek !== null) requestSeek(pendingSeek);
    updateTimeline();
  });
  player.addEventListener('timeupdate', () => {
    updateTimeline();
    updateReadAlong();
    if (Math.abs((saved.positions[currentTrack] || 0) - elapsedTime()) >= 3) rememberPosition();
  });
  const syncPlayback = () => {
    byId('play').setAttribute('aria-label', player.paused ? copy.play : copy.pause);
    byId('play-symbol').setAttribute('href', player.paused ? '#play-icon' : '#pause-icon');
  };
  player.addEventListener('play', syncPlayback);
  player.addEventListener('playing', updateReadAlong);
  player.addEventListener('seeking', clearReadAlong);
  player.addEventListener('seeked', updateReadAlong);
  player.addEventListener('pause', () => {
    syncPlayback();
    clearReadAlong();
    rememberPosition();
  });
  player.addEventListener('ended', () => {
    syncPlayback();
    saved.positions[currentTrack] = 0;
    if (autoplay.checked && currentTrack + 1 < book.chapters.length) {
      chooseTrack(currentTrack + 1, true);
    } else {
      savePreferences();
    }
  });
  player.addEventListener('error', () => {
    setMessage('audio-message', copy.audioError);
  });
  window.addEventListener('pagehide', rememberPosition);
  mobileToggle.addEventListener('click', () => expandPlayer(!listening.classList.contains('expanded')));
  document.querySelectorAll('[data-open-player]').forEach((link) => {
    link.addEventListener('click', () => setMode('listen', true));
  });
  document.querySelectorAll('[data-read-mode]').forEach((link) => {
    link.addEventListener('click', () => setMode('read'));
  });
  const mode = location.hash === '#reader' || (location.hash !== '#listening' && saved.mode === 'read') ? 'read' : 'listen';
  setMode(mode, location.hash === '#listening');
}

localize();
initReader();
initPlayer();
