(() => {
  'use strict';

  /* ============================================================
     Заглушка API для просмотра в обычном браузере.
     В Electron используется реальный API из preload.js.
     ============================================================ */
  function createMockAPI() {
    const KEY = 'nebula-preview-state';
    return {
      getState: async () => {
        try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
      },
      saveState: async (s) => { localStorage.setItem(KEY, JSON.stringify(s)); return true; },
      pickExe: async () => prompt('Предпросмотр: путь к .exe', 'C:\\Games\\MyGame.exe') || null,
      pickImage: async () => null,
      getFileIcon: async () => null,
      launchGame: async (g) => { console.log('[NEBULA preview] запуск:', g.title); return { ok: true, pid: 4242 }; },
      cancelGame: async () => true,
      version: async () => '1.0.0-preview',
      openExternal: async (url) => window.open(url, '_blank'),
      userDataPath: async () => '(предпросмотр)',
      windowAction: async () => true,
      isMaximized: async () => false,
      onGameExited: () => {},
      onWindowState: () => {},
    };
  }

  const API = window.osAPI || createMockAPI();

  /* ============================================================
     Синтезированный звук (Web Audio API)
     ============================================================ */
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.volume = 0.65;
      this.enabled = true;
      this.loading = null;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.enabled ? this.volume : 0;
        this.master.connect(this.ctx.destination);
      } catch { this.ctx = null; }
    }

    setVolume(value) {
      this.volume = Math.max(0, Math.min(1, value));
      this.applyGain();
    }

    setEnabled(enabled) {
      this.enabled = !!enabled;
      this.applyGain();
    }

    applyGain() {
      if (!this.master || !this.ctx) return;
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(this.enabled ? this.volume : 0, now, 0.05);
    }

    tone({ freq, to = null, type = 'sine', dur = 0.12, gain = 0.08, delay = 0, attack = 0.006, filter = null }) {
      if (!this.ctx || !this.enabled) return;
      const ctx = this.ctx;
      const at = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, at);
      if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + dur);
      env.gain.setValueAtTime(0.0001, at);
      env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), at + attack);
      env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      let node = osc;
      if (filter) {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = filter;
        osc.connect(lp);
        node = lp;
      }
      node.connect(env);
      env.connect(this.master);
      osc.start(at);
      osc.stop(at + dur + 0.05);
    }

    noise({ dur = 0.3, gain = 0.04, from = 300, to = 3000, delay = 0 }) {
      if (!this.ctx || !this.enabled) return;
      const ctx = this.ctx;
      const at = ctx.currentTime + delay;
      const frames = Math.floor(ctx.sampleRate * dur);
      const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.Q.value = 0.8;
      band.frequency.setValueAtTime(from, at);
      band.frequency.exponentialRampToValueAtTime(to, at + dur);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, at);
      env.gain.linearRampToValueAtTime(gain, at + dur * 0.35);
      env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      src.connect(band);
      band.connect(env);
      env.connect(this.master);
      src.start(at);
      src.stop(at + dur + 0.05);
    }

    play(name) {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;
      switch (name) {
        case 'hover':
          this.tone({ freq: 860, type: 'sine', dur: 0.05, gain: 0.022 });
          break;
        case 'click':
          this.tone({ freq: 520, to: 880, type: 'triangle', dur: 0.09, gain: 0.05 });
          break;
        case 'back':
          this.tone({ freq: 440, to: 280, type: 'sine', dur: 0.14, gain: 0.045 });
          break;
        case 'confirm':
          [523.25, 659.25, 783.99].forEach((f, i) =>
            this.tone({ freq: f, type: 'sine', dur: 0.26, gain: 0.045, delay: i * 0.075 })
          );
          break;
        case 'success':
          [523.25, 783.99, 1046.5].forEach((f, i) =>
            this.tone({ freq: f, type: 'sine', dur: 0.5, gain: 0.035, delay: i * 0.06 })
          );
          break;
        case 'error':
          this.tone({ freq: 330, to: 180, type: 'triangle', dur: 0.35, gain: 0.06 });
          break;
        case 'tick':
          this.tone({ freq: 1200, type: 'square', dur: 0.025, gain: 0.012, filter: 2400 });
          break;
        case 'launch':
          this.tone({ freq: 140, to: 42, type: 'sine', dur: 0.7, gain: 0.3 });
          this.noise({ dur: 0.65, gain: 0.055, from: 500, to: 5000 });
          [659.25, 987.77, 1318.5].forEach((f, i) =>
            this.tone({ freq: f, type: 'sine', dur: 0.6, gain: 0.028, delay: 0.1 + i * 0.09 })
          );
          break;
        case 'slideRight':
          this.noise({ dur: 0.32, gain: 0.03, from: 650, to: 3200 });
          this.tone({ freq: 320, to: 640, type: 'triangle', dur: 0.3, gain: 0.03, attack: 0.04 });
          this.tone({ freq: 180, to: 90, type: 'sine', dur: 0.18, gain: 0.022, delay: 0.18 });
          break;
        case 'slideLeft':
          this.noise({ dur: 0.32, gain: 0.03, from: 3200, to: 650 });
          this.tone({ freq: 640, to: 320, type: 'triangle', dur: 0.3, gain: 0.03, attack: 0.04 });
          this.tone({ freq: 180, to: 90, type: 'sine', dur: 0.18, gain: 0.022, delay: 0.18 });
          break;
        case 'tabSwitch':
          this.noise({ dur: 0.24, gain: 0.022, from: 400, to: 1800 });
          this.tone({ freq: 300, to: 520, type: 'sine', dur: 0.24, gain: 0.026, attack: 0.03 });
          break;
        default:
          break;
      }
    }

    boot() {
      this.init();
      if (!this.ctx || !this.enabled) return;
      this.tone({ freq: 55, to: 130, type: 'sine', dur: 2.8, gain: 0.16, attack: 0.7, filter: 320 });
      this.tone({ freq: 82, to: 196, type: 'triangle', dur: 2.5, gain: 0.045, attack: 0.9, filter: 500 });
      this.noise({ dur: 2.6, gain: 0.035, from: 200, to: 2600, delay: 0.2 });
      [392, 587.33].forEach((f, i) =>
        this.tone({ freq: f, type: 'sine', dur: 0.95, gain: 0.055, delay: 1.25 + i * 0.19 })
      );
      [783.99, 1174.66, 1567.98].forEach((f, i) =>
        this.tone({ freq: f, type: 'sine', dur: 1.3, gain: 0.045, delay: 2.5 + i * 0.13 })
      );
      this.noise({ dur: 0.9, gain: 0.03, from: 1800, to: 600, delay: 2.6 });
    }

    startLoading() {
      this.init();
      if (!this.ctx || !this.enabled || this.loading) return;
      const ctx = this.ctx;
      const gain = ctx.createGain();
      gain.gain.value = 0.0001;
      gain.gain.setTargetAtTime(0.035, ctx.currentTime, 0.4);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      const a = ctx.createOscillator();
      a.type = 'sine';
      a.frequency.value = 68;
      const b = ctx.createOscillator();
      b.type = 'triangle';
      b.frequency.value = 102;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.32;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.016;
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);
      a.connect(filter);
      b.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      a.start();
      b.start();
      lfo.start();
      this.loading = { a, b, lfo, gain };
      this.tone({ freq: 300, to: 900, type: 'sine', dur: 0.8, gain: 0.035 });
    }

    stopLoading() {
      if (!this.loading || !this.ctx) return;
      const { a, b, lfo, gain } = this.loading;
      const at = this.ctx.currentTime;
      gain.gain.cancelScheduledValues(at);
      gain.gain.setTargetAtTime(0.0001, at, 0.12);
      [a, b, lfo].forEach((node) => { try { node.stop(at + 0.6); } catch {} });
      this.loading = null;
    }
  }

  /* ============================================================
     Состояние и утилиты
     ============================================================ */
  const DEFAULT_STATE = {
    version: 1,
    language: 'ru',
    playerName: 'PLAYER 01',
    sound: { enabled: true, volume: 0.65 },
    fullscreenShell: false,
    loadingDuration: 6.5,
    games: [],
    demoSeeded: false,
    demoVersion: 2,
  };

  const PATTERNS = ['default', 'orbit', 'grid', 'waves', 'dunes', 'crystal', 'signal', 'speed', 'petals', 'cyber', 'ring', 'web', 'ragnarok', 'horizon'];
  const TOP_TABS = ['games', 'media', 'profile'];
  const DEFAULT_BG = 'linear-gradient(135deg, #1a1a1a 0%, #0d0d0d 70%)';
  const SYSTEM_ICONS = { add: 'plus', store: 'bag', settings: 'gear', search: 'search' };

  let state = null;
  let currentTab = 'games';
  let topIndex = 0;
  let topFocus = false;
  let selected = null;
  let flowIndex = 0;
  let loadingActive = false;
  let loadingToken = 0;
  let loadingGameId = null;
  let audio = null;
  let installTimer = null;
  let bgIndex = 0;
  let idleTimer = null;
  let searchQuery = '';
  let panelOpen = false;
  let appVersion = '1.0.0';
  let dataPath = '—';

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));
  const esc = (value) =>
    String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
  const titleOf = (game) => (game && (localize(game.title) || game.title)) || '—';
  const descOf = (game) => (game && (localize(game.desc) || game.desc)) || t('detail.noDesc');
  const genreOf = (game) => (game && (localize(game.genre) || game.genre)) || '';
  const formatDate = (ts) =>
    ts ? new Date(ts).toLocaleDateString(state.language === 'ru' ? 'ru-RU' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric' }) : t('detail.never');
  const sortedGames = () =>
    [...state.games].sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0) || (b.addedAt || 0) - (a.addedAt || 0));
  const systemLabel = (action) => t(`action.${action}`);

  function ensureDemoLibrary() {
    const existing = new Set(state.games.map((g) => g.id));
    const now = Date.now();
    let added = 0;
    DEMO_LIBRARY.forEach((item, i) => {
      if (existing.has(item.id)) return;
      state.games.push({
        ...structuredClone(item),
        id: item.id,
        accent: '#ffffff',
        exePath: null,
        cover: null,
        icon: null,
        demo: true,
        storeId: null,
        addedAt: now - i,
        lastPlayed: 0,
        playCount: 0,
      });
      added++;
    });
    state.demoSeeded = true;
    state.demoVersion = 2;
    return added > 0;
  }

  async function save() {
    await API.saveState(state);
  }

  function notify(title, text = '', error = false) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<svg><use href="#i-${error ? 'info' : 'check'}"/></svg><div><b>${esc(title)}</b>${text ? `<span>${esc(text)}</span>` : ''}</div>`;
    $('#toasts').appendChild(el);
    setTimeout(() => {
      el.classList.add('is-out');
      setTimeout(() => el.remove(), 400);
    }, 4200);
  }

  /* ============================================================
     Арт обложек и динамическая атмосфера
     ============================================================ */
  function artHTML(entity) {
    if (!entity) {
      return `<div class="tile-art tile-art--orbit"><div class="tile-art__glyph">N</div></div>`;
    }
    if (entity.cover) return `<img src="${esc(entity.cover)}" alt="" />`;
    const pattern = PATTERNS.includes(entity.pattern) ? entity.pattern : 'default';
    const label = entity.label ? `<span class="tile-art__label">${esc(entity.label)}</span>` : '';
    if (entity.icon) {
      return `<div class="tile-art tile-art--${pattern}"><img class="tile-art__icon" src="${esc(entity.icon)}" alt="" />${label}</div>`;
    }
    const glyph = (titleOf(entity) || 'N').charAt(0).toUpperCase();
    return `<div class="tile-art tile-art--${pattern}"><div class="tile-art__glyph">${esc(glyph)}</div>${label}</div>`;
  }

  function artURL(entity) {
    if (!entity) return DEFAULT_BG;
    if (entity.cover) return `url("${String(entity.cover).replace(/"/g, '%22')}")`;
    const pattern = PATTERNS.includes(entity.pattern) ? entity.pattern : 'default';
    const palette = {
      cyber: '#080808', ring: '#14110a', web: '#8d101b',
      ragnarok: '#18181a', horizon: '#0d1f1c',
    };
    const shapes = {
      cyber: `<path d="M0 0H800V300L0 620Z" fill="#f5d400"/><path d="M0 470 800 160v180L0 690Z" fill="#080808" opacity=".85"/><circle cx="620" cy="470" r="120" fill="#080808"/>`,
      ring: `<circle cx="400" cy="330" r="170" fill="none" stroke="#d4af37" stroke-width="36"/><path d="M180 640 330 380l110 120 100-160 130 300Z" fill="#0b0906"/><circle cx="400" cy="330" r="70" fill="#d4af37" opacity=".35"/>`,
      web: `<g stroke="#160507" stroke-width="9" fill="none" opacity=".8"><path d="M400 120v650M120 300l560 340M680 300 120 640M250 170l300 620M550 170 250 790"/></g><path d="M330 260h140l70 180-60 210H320l-60-210Z" fill="#111"/>`,
      ragnarok: `<path d="M210 180 380 120l150 70 80 200-70 330H260L190 390Z" fill="#424247"/><path d="m560 90 70 60-220 570-60-40Z" fill="#d0d0d0" opacity=".9"/><circle cx="300" cy="300" r="28" fill="#d0d0d0" opacity=".5"/>`,
      horizon: `<circle cx="400" cy="330" r="210" fill="none" stroke="#28a58c" stroke-width="18" opacity=".85"/><path d="M310 220h180l40 150-50 270H320l-50-270Z" fill="#c4532a"/><path d="M120 650q280-150 560 0" stroke="#1f8f78" stroke-width="24" fill="none" opacity=".6"/>`,
      orbit: `<circle cx="400" cy="380" r="220" fill="none" stroke="#fff" stroke-width="4" opacity=".18"/><circle cx="400" cy="380" r="60" fill="#fff" opacity=".22"/>`,
      grid: `<path d="M0 520 800 260v540H0Z" fill="#fff" opacity=".06"/><g stroke="#fff" stroke-width="3" opacity=".12"><path d="M0 560h800M0 660h800M0 760h800M200 400v400M400 340v460M600 280v520"/></g>`,
      waves: `<g fill="none" stroke="#fff" stroke-width="10" opacity=".1"><ellipse cx="400" cy="820" rx="120" ry="90"/><ellipse cx="400" cy="820" rx="260" ry="190"/><ellipse cx="400" cy="820" rx="400" ry="300"/></g>`,
      dunes: `<path d="M0 500q200-180 400 0t400-60v360H0Z" fill="#fff" opacity=".08"/><path d="M0 660q220-160 420 0t380-40v180H0Z" fill="#1e1e1e"/>`,
      crystal: `<path d="M400 80 720 320 580 760H220L80 320Z" fill="#fff" opacity=".1"/><path d="M400 80v680L80 320Z" fill="#fff" opacity=".06"/>`,
      signal: `<g fill="none" stroke="#fff" stroke-width="8" opacity=".12"><circle cx="400" cy="400" r="100"/><circle cx="400" cy="400" r="220"/><circle cx="400" cy="400" r="340"/></g>`,
      speed: `<g stroke="#fff" stroke-width="14" opacity=".1"><path d="M-100 700 700-100M0 800 800 0M200 800 900 100"/></g>`,
      petals: `<path d="M400 400C200 220 200 600 400 400 600 220 600 600 400 400Z" fill="#fff" opacity=".09"/><circle cx="400" cy="400" r="90" fill="#fff" opacity=".08"/>`,
      default: `<circle cx="400" cy="400" r="220" fill="#fff" opacity=".06"/>`,
    };
    const label = entity.label
      ? `<text x="50" y="740" fill="#fff" opacity=".55" font-family="Arial,sans-serif" font-size="58" font-weight="700" letter-spacing="6">${esc(entity.label)}</text>`
      : '';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800"><rect width="800" height="800" fill="${palette[pattern] || '#1a1a1a'}"/>${shapes[pattern] || shapes.default}${label}</svg>`;
    return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
  }

  function updateBackground(entity) {
    const first = $('#atmA');
    const second = $('#atmB');
    const root = $('#dynamic-bg');
    if (!first || !second) return;
    if (root) root.style.backgroundImage = DEFAULT_BG;
    const next = bgIndex === 0 ? second : first;
    const previous = bgIndex === 0 ? first : second;
    next.style.backgroundImage = artURL(entity);
    next.classList.add('is-active');
    previous.classList.remove('is-active');
    bgIndex = bgIndex === 0 ? 1 : 0;
  }

  function entityFromTile(el) {
    if (!el) return null;
    if (el.dataset.select === 'game') return state.games.find((g) => g.id === el.dataset.id) || null;
    if (el.dataset.select === 'store') return STORE_GAMES.find((g) => g.id === el.dataset.id) || null;
    return null;
  }

  function entityForSelection(sel = selected) {
    if (!sel) return null;
    if (sel.type === 'game') return state.games.find((g) => g.id === sel.id) || null;
    if (sel.type === 'store') return STORE_GAMES.find((g) => g.id === sel.id) || null;
    return null;
  }

  /* ============================================================
     Центр: 3D cover flow + плоская системная панель
     ============================================================ */
  const SYSTEM_RAIL = ['store', 'search', 'settings'];

  function flowItems() {
    const query = searchQuery.trim().toLowerCase();
    const matches = (entity) =>
      !query || `${titleOf(entity)} ${genreOf(entity)} ${descOf(entity)}`.toLowerCase().includes(query);
    const type = currentTab === 'games' ? 'game' : 'store';
    const library = currentTab === 'games' ? sortedGames() : STORE_GAMES;
    return library.filter(matches).map((entity) => ({ type, id: entity.id, entity }));
  }

  function coverHTML(item) {
    const game = item.entity;
    return `<button class="cover-card${game.demo ? ' is-demo' : ''}" type="button" data-select="${item.type}" data-id="${esc(item.id)}" aria-label="${esc(titleOf(game))}">
      ${artHTML(game)}
      ${game.demo ? `<span class="tile__badge">${esc(t('badge.demo'))}</span>` : ''}
    </button>`;
  }

  function systemHTML(action) {
    return `<button class="system-tile" type="button" data-select="system" data-id="${esc(action)}" aria-label="${esc(systemLabel(action))}">
      <svg><use href="#i-${SYSTEM_ICONS[action]}"/></svg>
      <span class="system-tile__title">${esc(systemLabel(action))}</span>
    </button>`;
  }

  function renderRow() {
    const items = flowItems();
    const row = $('#gameRow');
    const rail = $('#systemRail');
    row.innerHTML = items.map(coverHTML).join('');
    if (rail) rail.innerHTML = SYSTEM_RAIL.map(systemHTML).join('');
    row.classList.remove('is-switching');
    void row.offsetWidth;
    row.classList.add('is-switching');

    const all = [...items, ...SYSTEM_RAIL.map((id) => ({ type: 'system', id }))];
    if (!selected || !all.some((item) => item.type === selected.type && item.id === selected.id)) {
      selected = items[0] ? { type: items[0].type, id: items[0].id } : null;
    }
    if (selected && selected.type !== 'system') {
      const index = items.findIndex((item) => item.type === selected.type && item.id === selected.id);
      if (index >= 0) flowIndex = index;
    }
    applySelection();
  }

  function tileElement(sel) {
    if (!sel) return null;
    return $$('.cover-card, .system-tile').find((el) =>
      el.dataset.select === sel.type && el.dataset.id === String(sel.id)) || null;
  }

  function applySelection() {
    const cards = $$('#gameRow .cover-card');
    const total = cards.length;
    if (total) {
      let index = flowIndex;
      if (selected && selected.type !== 'system') {
        const found = cards.findIndex((el) => el.dataset.select === selected.type && el.dataset.id === String(selected.id));
        if (found >= 0) { index = found; flowIndex = found; }
      }
      if (index < 0 || index >= total) index = 0;

      cards.forEach((el, i) => {
        let offset = i - index;
        if (offset > total / 2) offset -= total;
        if (offset < -total / 2) offset += total;
        el.classList.remove(
          'flow-center', 'flow-near-left', 'flow-near-right',
          'flow-far-left', 'flow-far-right', 'flow-hidden'
        );
        if (offset === 0) el.classList.add('flow-center');
        else if (offset === -1) el.classList.add('flow-near-left');
        else if (offset === 1) el.classList.add('flow-near-right');
        else if (offset === -2) el.classList.add('flow-far-left');
        else if (offset === 2) el.classList.add('flow-far-right');
        else el.classList.add('flow-hidden');
        el.classList.toggle('is-active', !!selected &&
          el.dataset.select === selected.type && el.dataset.id === String(selected.id));
      });
    }

    $$('.system-tile').forEach((el) => {
      el.classList.toggle('is-active', !!selected &&
        selected.type === 'system' && el.dataset.id === selected.id);
    });

    const entity = entityForSelection();
    const title = $('#activeTitle');
    if (title) title.textContent = entity ? titleOf(entity) : '';
    updateActionBar();
    updateBackground(entity);
  }

  function select(sel, { sound = true } = {}) {
    leaveTopFocus();
    selected = sel;
    if (sel && sel.type !== 'system') {
      const index = flowItems().findIndex((item) => item.type === sel.type && item.id === sel.id);
      if (index >= 0) flowIndex = index;
    }
    applySelection();
    if (sound) audio.play('hover');
  }

  function updateActionBar() {
    let primary = t('action.play');
    let details = t('action.info');
    let count = 3;

    if (topFocus) {
      primary = t('action.selectSection');
      count = 1;
    } else if (selected?.type === 'game') {
      primary = t('action.play');
    } else if (selected?.type === 'store') {
      const installed = state.games.some((g) => g.storeId === selected.id);
      primary = installed ? t('store.installed') : t('action.install');
    } else if (selected?.type === 'system') {
      primary = t('action.open');
      details = t('action.systemDetails');
      count = 2;
    }

    $('#actionPrimary').textContent = primary;
    $('#actionDetails').textContent = details;
    $('#actionOptions').textContent = t('action.options');
    $('#actionDetails').closest('.action').classList.toggle('is-hidden', count < 2);
    $('#actionOptions').closest('.action').classList.toggle('is-hidden', count < 3);
  }

  function switchTab(tab) {
    if (tab !== 'games' && tab !== 'media') return;
    if (tab === currentTab) return;
    currentTab = tab;
    searchQuery = '';
    $('#searchInput').value = '';
    $('#searchInput').classList.remove('is-open');
    selected = null;
    flowIndex = 0;
    renderRow();
    refreshTabHighlight();
    audio.play('tabSwitch');
  }

  function activatePrimary() {
    if (topFocus) {
      activateFocusedTab();
      return;
    }
    if (!selected) return;
    audio.play('click');
    if (selected.type === 'game') {
      playGame(selected.id);
    } else if (selected.type === 'store') {
      const item = STORE_GAMES.find((g) => g.id === selected.id);
      if (item) startInstall(item);
    } else if (selected.type === 'system') {
      systemAction(selected.id);
    }
  }

  function activateSecondary() {
    if (topFocus) {
      leaveTopFocus();
      audio.play('back');
      return;
    }
    openDetails();
  }

  function activateOptions() {
    audio.play('click');
    openPanel();
  }

  function openDetails() {
    if (!selected) return;
    if (selected.type === 'game') openGameDetail(selected.id);
    else if (selected.type === 'store') openStoreDetail(selected.id);
    else openSystemInfo(selected.id);
  }

  function systemAction(action) {
    if (action === 'add') openAddGame();
    else if (action === 'store') switchTab('media');
    else if (action === 'settings') openPanel();
    else if (action === 'search') openSearch();
  }

  /* ============================================================
     Панель настроек
     ============================================================ */
  function renderSettings() {
    if (!state) return;
    $$('#settingsLang button').forEach((b) => b.classList.toggle('is-active', b.dataset.lang === state.language));
    $('#soundToggle').checked = state.sound.enabled;
    $('#volumeRange').value = Math.round(state.sound.volume * 100);
    $('#volumeOut').textContent = `${Math.round(state.sound.volume * 100)}%`;
    $('#fullscreenToggle').checked = !!state.fullscreenShell;
    $('#loadingRange').value = state.loadingDuration;
    $('#loadingOut').textContent = `${state.loadingDuration} ${t('settings.seconds')}`;
    $('#aboutVersion').textContent = appVersion;
    $('#aboutPath').textContent = dataPath;
  }

  function openPanel() {
    panelOpen = true;
    renderSettings();
    $('#settingsPanel').classList.add('is-open');
    audio.play('click');
  }

  function closePanel() {
    if (!panelOpen) return;
    panelOpen = false;
    $('#settingsPanel').classList.remove('is-open');
    audio.play('back');
  }

  function openSearch() {
    const input = $('#searchInput');
    input.classList.add('is-open');
    input.focus();
    input.select();
    audio.play('click');
  }

  function closeSearch() {
    const input = $('#searchInput');
    if (!input.classList.contains('is-open')) return;
    input.value = '';
    searchQuery = '';
    input.classList.remove('is-open');
    input.blur();
    selected = null;
    renderRow();
    audio.play('back');
  }

  function applyI18n() {
    $$('[data-i18n]').forEach((el) => {
      el.textContent = el.dataset.i18n === 'topbar.user' && state.playerName
        ? state.playerName
        : t(el.dataset.i18n);
    });
    $$('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });
    $$('.tab').forEach((el) => { el.textContent = t(`tabs.${el.dataset.tab}`); });
    $('#searchInput').placeholder = t('common.search');
    $('#bootSubtitle').textContent = t('boot.subtitle');
    $('#avatar').textContent = (state.playerName || 'P').charAt(0).toUpperCase();
    renderSettings();
  }

  /* ============================================================
     Простые модальные окна
     ============================================================ */
  function openModal(html, { closable = true } = {}) {
    closeModal(true);
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `<div class="modal">${html}</div>`;
    $('#modalRoot').appendChild(backdrop);
    if (closable) {
      backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });
    }
    backdrop.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => closeModal()));
    audio.play('click');
    return backdrop;
  }

  function closeModal(immediate = false) {
    const current = $('#modalRoot .modal-backdrop');
    if (!current) return;
    if (immediate) { current.remove(); return; }
    current.classList.add('is-closing');
    audio.play('back');
    setTimeout(() => current.remove(), 220);
  }

  function modalCloseButton() {
    return `<button class="modal__close" data-close title="${esc(t('common.close'))}"><svg><use href="#i-close"/></svg></button>`;
  }

  function openConfirm({ title, text, confirmLabel, onConfirm }) {
    const modal = openModal(`${modalCloseButton()}
      <div class="modal__kicker">${esc(t('common.confirm'))}</div>
      <h2>${esc(title)}</h2>
      <p>${esc(text)}</p>
      <div class="modal__actions">
        <button class="modal-button" data-close>${esc(t('common.cancel'))}</button>
        <button class="modal-button modal-button--primary" id="confirmBtn">${esc(confirmLabel || t('common.confirm'))}</button>
      </div>`);
    modal.querySelector('#confirmBtn').addEventListener('click', () => {
      closeModal();
      onConfirm();
    });
  }

  function openGameDetail(id) {
    const game = state.games.find((g) => g.id === id);
    if (!game) return;
    const modal = openModal(`${modalCloseButton()}
      <div class="modal__kicker">${game.demo ? esc(t('detail.kickerDemo')) : esc(t('detail.kickerGame'))}</div>
      <h2>${esc(titleOf(game))}</h2>
      <p>${esc(descOf(game))}</p>
      <div class="modal__meta">
        <div><span>${esc(t('detail.added'))}</span><b>${esc(formatDate(game.addedAt))}</b></div>
        <div><span>${esc(t('detail.plays'))}</span><b>${game.playCount || 0}</b></div>
        <div><span>${esc(t('detail.lastPlayed'))}</span><b>${esc(formatDate(game.lastPlayed))}</b></div>
      </div>
      <div class="modal__actions">
        <button class="modal-button modal-button--primary" id="detailPlay"><span class="pad pad--small">✕</span>${esc(t(game.demo ? 'action.attach' : 'detail.launch'))}</button>
        <button class="modal-button" id="detailCover">${esc(t('detail.changeCover'))}</button>
        <button class="modal-button" id="detailRemove">${esc(t('detail.remove'))}</button>
      </div>`);

    modal.querySelector('#detailPlay').addEventListener('click', () => {
      closeModal();
      playGame(id);
    });
    modal.querySelector('#detailCover').addEventListener('click', () => changeCover(id));
    modal.querySelector('#detailRemove').addEventListener('click', () => {
      openConfirm({
        title: t('detail.removeTitle'),
        text: t('detail.removeText'),
        confirmLabel: t('detail.remove'),
        onConfirm: async () => {
          state.games = state.games.filter((g) => g.id !== id);
          await save();
          selected = null;
          renderRow();
          notify(t('detail.remove'), titleOf(game));
        },
      });
    });
  }

  function openStoreDetail(itemId) {
    const item = STORE_GAMES.find((g) => g.id === itemId);
    if (!item) return;
    const installed = state.games.some((g) => g.storeId === item.id);
    const modal = openModal(`${modalCloseButton()}
      <div class="modal__kicker">${esc(localize(item.genre))} · ${esc(t('store.kicker'))}</div>
      <h2>${esc(localize(item.title))}</h2>
      <p>${esc(localize(item.desc))}</p>
      <div class="modal__notice">${esc(t('store.notice'))}</div>
      <div class="modal__actions">
        <button class="modal-button" data-close>${esc(t('common.close'))}</button>
        <button class="modal-button modal-button--primary" id="storeInstall" ${installed ? 'disabled' : ''}>
          ${esc(t(installed ? 'store.installed' : 'store.install'))}
        </button>
      </div>`);
    if (!installed) {
      modal.querySelector('#storeInstall').addEventListener('click', () => {
        closeModal();
        startInstall(item);
      });
    }
  }

  function openSystemInfo(action) {
    openModal(`${modalCloseButton()}
      <div class="modal__kicker">NEBULA OS</div>
      <h2>${esc(systemLabel(action))}</h2>
      <p>${esc(t(`system.${action}`))}</p>
      <div class="modal__actions">
        <button class="modal-button modal-button--primary" data-close>${esc(t('common.close'))}</button>
      </div>`);
  }

  function openProfile() {
    const games = state.games.filter((g) => !g.demo).length;
    const demos = state.games.filter((g) => g.demo).length;
    const launches = state.games.reduce((sum, g) => sum + (g.playCount || 0), 0);
    const modal = openModal(`${modalCloseButton()}
      <div class="modal__kicker">NEBULA OS</div>
      <h2>${esc(t('profile.title'))}</h2>
      <div class="modal__meta">
        <div><span>${esc(t('profile.games'))}</span><b>${games}</b></div>
        <div><span>${esc(t('profile.demos'))}</span><b>${demos}</b></div>
        <div><span>${esc(t('profile.launches'))}</span><b>${launches}</b></div>
      </div>
      <label class="modal__label" for="profileName">${esc(t('profile.name'))}</label>
      <input class="field" id="profileName" value="${esc(state.playerName || '')}" maxlength="24" />
      <div class="modal__actions">
        <button class="modal-button" data-close>${esc(t('common.cancel'))}</button>
        <button class="modal-button modal-button--primary" id="profileSave">${esc(t('profile.save'))}</button>
      </div>`);
    modal.querySelector('#profileSave').addEventListener('click', async () => {
      state.playerName = modal.querySelector('#profileName').value.trim() || 'PLAYER 01';
      await save();
      applyI18n();
      closeModal();
      notify(t('profile.saved'), state.playerName);
    });
  }

  /* ============================================================
     Установка демо, добавление игры, прикрепление .exe
     ============================================================ */
  function startInstall(item) {
    const modal = openModal(`${modalCloseButton()}
      <div class="modal__kicker">${esc(t('store.kicker'))}</div>
      <h2>${esc(localize(item.title))}</h2>
      <p>${esc(t('store.installing'))}</p>
      <div class="install-track"><div class="install-fill" id="installFill"></div></div>
      <div class="install-meta"><span id="installStep">${esc(t('store.step1'))}</span><span id="installPercent">0%</span></div>
    `, { closable: false });

    const fill = modal.querySelector('#installFill');
    const percent = modal.querySelector('#installPercent');
    const step = modal.querySelector('#installStep');
    const steps = [t('store.step1'), t('store.step2'), t('store.step3')];
    const start = performance.now();
    clearInterval(installTimer);

    installTimer = setInterval(() => {
      const p = Math.min((performance.now() - start) / 3600, 1);
      const value = Math.round((1 - Math.pow(1 - p, 1.6)) * 100);
      fill.style.width = `${value}%`;
      percent.textContent = `${value}%`;
      step.textContent = steps[Math.min(2, Math.floor(p * 3))];
      if (Math.random() > 0.75) audio.play('tick');
      if (p < 1) return;

      clearInterval(installTimer);
      installTimer = null;
      const game = {
        id: uid(),
        title: item.title,
        genre: item.genre,
        desc: item.desc,
        pattern: item.pattern,
        accent: '#ffffff',
        exePath: null,
        cover: null,
        icon: null,
        demo: true,
        storeId: item.id,
        addedAt: Date.now(),
        lastPlayed: 0,
        playCount: 0,
      };
      state.games.unshift(game);
      save().then(() => {
        currentTab = 'games';
        $$('.tab').forEach((el) => el.classList.toggle('is-active', el.dataset.tab === 'games'));
        selected = { type: 'game', id: game.id };
        renderRow();
        focusElement(tileElement(selected));
        audio.play('success');
        closeModal(true);
        const success = openModal(`${modalCloseButton()}
          <div class="modal__kicker">${esc(t('store.kicker'))}</div>
          <h2>${esc(t('store.success'))}</h2>
          <p>${esc(t('store.successHint'))}</p>
          <div class="modal__actions">
            <button class="modal-button" data-close>${esc(t('common.close'))}</button>
            <button class="modal-button modal-button--primary" id="goLibrary">${esc(t('common.allLibrary'))}</button>
          </div>`);
        success.querySelector('#goLibrary').addEventListener('click', () => closeModal());
      });
    }, 60);
  }

  function openAddGame() {
    const modal = openModal(`${modalCloseButton()}
      <div class="modal__kicker">NEBULA OS</div>
      <h2>${esc(t('add.title'))}</h2>
      <p>${esc(t('add.subtitle'))}</p>
      <button class="file-pick" id="pickExe">
        <svg><use href="#i-folder"/></svg>
        <span><b>${esc(t('add.picking'))}</b><small>.exe</small></span>
      </button>
      <div class="modal__actions">
        <button class="modal-button" data-close>${esc(t('common.cancel'))}</button>
      </div>`);
    modal.querySelector('#pickExe').addEventListener('click', async () => {
      const path = await API.pickExe();
      if (!path) return;
      const icon = await API.getFileIcon(path);
      const name = path.split(/[\\/]/).pop().replace(/\.exe$/i, '');
      showAddForm(path, name, icon);
    });
  }

  function showAddForm(exePath, name, icon) {
    let coverPath = null;
    const modal = openModal(`${modalCloseButton()}
      <div class="modal__kicker">NEBULA OS</div>
      <h2>${esc(t('add.title'))}</h2>
      <p>${esc(icon ? t('add.iconFound') : t('add.subtitle'))}</p>
      <div class="file-pick" style="cursor:default;border-style:solid">
        <svg><use href="#i-folder"/></svg>
        <span><b>${esc(name)}</b><small>${esc(exePath)}</small></span>
      </div>
      <label class="modal__label" for="gameName">${esc(t('add.name'))}</label>
      <input class="field" id="gameName" value="${esc(name)}" placeholder="${esc(t('add.namePlaceholder'))}" />
      <label class="modal__label">${esc(t('add.cover'))}</label>
      <button class="file-pick" id="pickCover">
        <svg><use href="#i-image"/></svg>
        <span><b id="coverName">${esc(t('add.chooseCover'))}</b><small>${esc(t('add.coverHint'))}</small></span>
      </button>
      <div class="modal__actions">
        <button class="modal-button" data-close>${esc(t('common.cancel'))}</button>
        <button class="modal-button modal-button--primary" id="createGame">${esc(t('add.create'))}</button>
      </div>`);

    modal.querySelector('#pickCover').addEventListener('click', async () => {
      const path = await API.pickImage();
      if (!path) return;
      coverPath = path;
      modal.querySelector('#coverName').textContent = path.split(/[\\/]/).pop();
      audio.play('click');
    });

    modal.querySelector('#createGame').addEventListener('click', async () => {
      const finalName = modal.querySelector('#gameName').value.trim() || name;
      const game = {
        id: uid(),
        title: finalName,
        genre: '',
        desc: '',
        pattern: PATTERNS[state.games.length % PATTERNS.length],
        exePath,
        cover: coverPath,
        icon: icon || null,
        demo: false,
        storeId: null,
        addedAt: Date.now(),
        lastPlayed: 0,
        playCount: 0,
      };
      state.games.unshift(game);
      await save();
      closeModal();
      currentTab = 'games';
      $$('.tab').forEach((el) => el.classList.toggle('is-active', el.dataset.tab === 'games'));
      selected = { type: 'game', id: game.id };
      renderRow();
      focusElement(tileElement(selected));
      audio.play('success');
      notify(t('add.created'), finalName);
    });
  }

  function openDemoDialog(id) {
    const game = state.games.find((g) => g.id === id);
    if (!game) return;
    const modal = openModal(`${modalCloseButton()}
      <div class="modal__kicker">${esc(titleOf(game))}</div>
      <h2>${esc(t('demo.title'))}</h2>
      <p>${esc(t('demo.message'))}</p>
      <div class="modal__actions">
        <button class="modal-button" data-close>${esc(t('common.cancel'))}</button>
        <button class="modal-button modal-button--primary" id="attachExe">${esc(t('demo.attach'))}</button>
      </div>`);
    modal.querySelector('#attachExe').addEventListener('click', async () => {
      const path = await API.pickExe();
      if (!path) return;
      const icon = await API.getFileIcon(path);
      game.exePath = path;
      game.demo = false;
      game.icon = game.icon || icon;
      game.cover = null;
      await save();
      closeModal();
      renderRow();
      audio.play('success');
      notify(t('demo.attached'), t('demo.attachedHint'));
    });
  }

  async function changeCover(id) {
    const game = state.games.find((g) => g.id === id);
    if (!game) return;
    const path = await API.pickImage();
    if (!path) return;
    game.cover = path;
    await save();
    renderRow();
    openGameDetail(id);
    notify(t('detail.changeCover'), titleOf(game));
  }

  /* ============================================================
     Запуск игры и консольная загрузка
     ============================================================ */
  async function playGame(id) {
    const game = state.games.find((g) => g.id === id);
    if (!game) return;
    if (game.demo || !game.exePath) {
      openDemoDialog(id);
      return;
    }
    if (loadingActive) return;

    loadingActive = true;
    loadingGameId = id;
    const token = ++loadingToken;
    const overlay = $('#loading');
    const fill = $('#loadingFill');
    const percent = $('#loadingPercent');
    const phase = $('#loadingPhase');

    $('#loadingTitle').textContent = titleOf(game);
    fill.style.width = '0%';
    percent.textContent = '0%';
    phase.textContent = t('loading.phase1');
    overlay.classList.remove('is-hidden', 'is-error', 'is-leaving');
    audio.startLoading();

    // Процесс стартует заранее — к концу анимации игра уже готова.
    const spawn = API.launchGame(game).catch((error) => ({ ok: false, error: error.message }));
    const duration = Math.max(1500, (state.loadingDuration || 6.5) * 1000);
    const start = performance.now();
    let phaseIndex = 0;
    const phaseKeys = ['loading.phase1', 'loading.phase2', 'loading.phase3'];

    function frame(now) {
      if (token !== loadingToken) return;
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 1.7);
      fill.style.width = `${(eased * 100).toFixed(1)}%`;
      percent.textContent = `${Math.round(eased * 100)}%`;
      const next = p < 0.3 ? 0 : p < 0.72 ? 1 : 2;
      if (next !== phaseIndex) {
        phaseIndex = next;
        phase.textContent = t(phaseKeys[next]);
      }
      if (p < 1) requestAnimationFrame(frame);
      else finish();
    }

    async function finish() {
      const result = await spawn;
      if (token !== loadingToken) return;
      audio.stopLoading();
      if (result && result.ok) {
        audio.play('launch');
        game.lastPlayed = Date.now();
        game.playCount = (game.playCount || 0) + 1;
        await save();
        overlay.classList.add('is-leaving');
        setTimeout(() => {
          if (token !== loadingToken) return;
          overlay.classList.add('is-hidden');
          overlay.classList.remove('is-leaving');
          loadingActive = false;
          loadingGameId = null;
          API.windowAction('hide');
          renderRow();
        }, 560);
      } else {
        overlay.classList.add('is-error');
        $('#loadingTitle').textContent = t('loading.failTitle');
        phase.textContent = t('loading.failText');
        percent.textContent = '!';
        audio.play('error');
        setTimeout(() => {
          if (token !== loadingToken) return;
          overlay.classList.add('is-hidden');
          overlay.classList.remove('is-error');
          loadingActive = false;
          loadingGameId = null;
          const fail = openModal(`${modalCloseButton()}
            <div class="modal__kicker">${esc(titleOf(game))}</div>
            <h2>${esc(t('loading.failTitle'))}</h2>
            <p>${esc(t('loading.failText'))}</p>
            <div class="modal__actions">
              <button class="modal-button" data-close>${esc(t('common.cancel'))}</button>
              <button class="modal-button modal-button--primary" id="failFix">${esc(t('loading.chooseExe'))}</button>
            </div>`);
          fail.querySelector('#failFix').addEventListener('click', async () => {
            const path = await API.pickExe();
            if (!path) return;
            game.exePath = path;
            game.icon = (await API.getFileIcon(path)) || game.icon;
            await save();
            closeModal();
            playGame(game.id);
          });
        }, 1600);
      }
    }

    requestAnimationFrame(frame);
  }

  function cancelLoading() {
    if (!loadingActive) return;
    loadingToken++;
    loadingActive = false;
    audio.stopLoading();
    audio.play('back');
    if (loadingGameId) API.cancelGame(loadingGameId);
    loadingGameId = null;
    const overlay = $('#loading');
    overlay.classList.add('is-leaving');
    setTimeout(() => {
      overlay.classList.add('is-hidden');
      overlay.classList.remove('is-leaving');
    }, 500);
  }

  /* ============================================================
     Загрузка системы
     ============================================================ */
  function runBoot() {
    return new Promise((resolve) => {
      const boot = $('#boot');
      const skip = new URLSearchParams(location.search).has('skipboot');
      if (skip) {
        boot.style.display = 'none';
        resolve();
        return;
      }

      const duration = 4300;
      const start = performance.now();
      const fill = $('#bootFill');
      const phase = $('#bootPhase');
      const phases = [t('boot.p1'), t('boot.p2'), t('boot.p3'), t('boot.p4')];
      let index = -1;
      audio.boot();

      function frame(now) {
        const p = Math.min((now - start) / duration, 1);
        const eased = p < 0.88 ? (1 - Math.pow(1 - p / 0.88, 2)) * 0.94 : 0.94 + ((p - 0.88) / 0.12) * 0.06;
        fill.style.width = `${(eased * 100).toFixed(1)}%`;
        const next = p < 0.25 ? 0 : p < 0.52 ? 1 : p < 0.78 ? 2 : 3;
        if (next !== index) {
          index = next;
          phase.style.opacity = '0';
          setTimeout(() => {
            phase.textContent = phases[next];
            phase.style.opacity = '1';
          }, 160);
        }
        if (p < 1) {
          requestAnimationFrame(frame);
        } else {
          setTimeout(() => {
            boot.classList.add('is-leaving');
            setTimeout(() => {
              boot.style.display = 'none';
              resolve();
            }, 800);
          }, 220);
        }
      }
      requestAnimationFrame(frame);
    });
  }

  /* ============================================================
     Фокус: TAB — верхние вкладки, стрелки — центральная лента
     ============================================================ */
  function activeTab() {
    return TOP_TABS[topIndex] || 'games';
  }

  function tabElement(tab) {
    return $$('.tab').find((el) => el.dataset.tab === tab) || null;
  }

  function refreshTabHighlight() {
    const visible = topFocus ? activeTab() : currentTab;
    $$('.tab').forEach((el) => {
      const on = el.dataset.tab === visible;
      el.classList.toggle('is-active', on);
      el.classList.toggle('is-focused', on && topFocus);
    });
  }

  function focusElement(el) {
    if (!el) return;
    try { el.focus({ preventScroll: true }); } catch { el.focus(); }
  }

  function setTopFocus(tab, { sound = true } = {}) {
    const index = TOP_TABS.indexOf(tab);
    if (index < 0) return;
    topIndex = index;
    topFocus = true;
    refreshTabHighlight();
    focusElement(tabElement(tab));
    updateActionBar();
    if (sound) audio.play('hover');
  }

  function leaveTopFocus() {
    if (!topFocus) return;
    topFocus = false;
    topIndex = Math.max(0, TOP_TABS.indexOf(currentTab));
    refreshTabHighlight();
    updateActionBar();
  }

  function cycleTop(step) {
    if (!topFocus) {
      topIndex = Math.max(0, TOP_TABS.indexOf(currentTab));
    } else {
      topIndex = (topIndex + step + TOP_TABS.length) % TOP_TABS.length;
    }
    setTopFocus(activeTab());
  }

  function activateFocusedTab() {
    const tab = activeTab();

    if (tab === 'games' || tab === 'media') {
      topFocus = false;
      topIndex = Math.max(0, TOP_TABS.indexOf(tab));
      if (tab !== currentTab) switchTab(tab);
      else refreshTabHighlight();
      updateActionBar();
      focusElement(tileElement(selected) || $$('#gameRow .cover-card')[0]);
      audio.play('confirm');
      return;
    }

    topFocus = false;
    topIndex = Math.max(0, TOP_TABS.indexOf(currentTab));
    refreshTabHighlight();
    updateActionBar();
    openProfile();
  }

  function moveTileFocus(direction) {
    const items = [...$$('#gameRow .cover-card'), ...$$('#systemRail .system-tile')];
    if (!items.length) return;
    const current = tileElement(selected) || items[0];
    const index = Math.max(0, items.indexOf(current));
    const step = direction === 'ArrowRight' ? 1 : -1;
    const next = items[(index + step + items.length) % items.length];
    select({ type: next.dataset.select, id: next.dataset.id }, { sound: false });
    audio.play(direction === 'ArrowRight' ? 'slideRight' : 'slideLeft');
    focusElement(next);
  }

  function pressEffect(el) {
    if (!el) return;
    el.classList.add('is-pressed');
    setTimeout(() => el.classList.remove('is-pressed'), 100);
  }

  function goBack() {
    if (loadingActive) { cancelLoading(); return; }
    if ($('#modalRoot .modal-backdrop')) { closeModal(); return; }
    if (panelOpen) { closePanel(); return; }
    if ($('#searchInput').classList.contains('is-open')) { closeSearch(); return; }
    if (topFocus) { leaveTopFocus(); audio.play('back'); return; }
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    audio.play('back');
  }

  function tickClock() {
    const el = $('#clock');
    if (!el) return;
    el.textContent = new Date().toLocaleTimeString(state.language === 'ru' ? 'ru-RU' : 'en-US', {
      hour: '2-digit', minute: '2-digit',
    });
  }

  function resetIdle() {
    document.body.classList.remove('is-idle');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => document.body.classList.add('is-idle'), 2600);
  }

  /* ============================================================
     События
     ============================================================ */
  function bindEvents() {
    document.addEventListener('click', (e) => {
      const tool = e.target.closest?.('[data-tool]');
      if (tool) {
        if (tool.dataset.tool === 'add') openAddGame();
        else if (tool.dataset.tool === 'search') openSearch();
        else if (tool.dataset.tool === 'settings') openPanel();
        else if (tool.dataset.tool === 'profile') openProfile();
        return;
      }

      const tab = e.target.closest?.('.tab');
      if (tab) {
        setTopFocus(tab.dataset.tab, { sound: false });
        if (tab.dataset.tab === 'profile') {
          topFocus = false;
          refreshTabHighlight();
          openProfile();
        } else {
          switchTab(tab.dataset.tab);
        }
        return;
      }

      const tile = e.target.closest?.('.cover-card, .system-tile');
      if (tile) {
        const sel = { type: tile.dataset.select, id: tile.dataset.id };
        select(sel, { sound: false });
        pressEffect(tile);
        openDetails();
        return;
      }

      const lang = e.target.closest?.('[data-lang]');
      if (lang) changeLanguage(lang.dataset.lang);
    });

    document.addEventListener('keydown', (e) => {
      resetIdle();
      if (e.key === 'Escape') {
        e.preventDefault();
        goBack();
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        if (loadingActive || panelOpen || $('#modalRoot .modal-backdrop') || $('#searchInput').classList.contains('is-open') || topFocus) {
          goBack();
        } else {
          pressEffect(tileElement(selected));
          activateSecondary();
        }
        return;
      }
      if (e.key === 'F11') {
        e.preventDefault();
        API.windowAction('fullscreen');
        return;
      }
      if (loadingActive || panelOpen || $('#modalRoot .modal-backdrop')) return;

      const typing = e.target.matches?.('input, textarea');
      if (e.key === 'Tab') {
        e.preventDefault();
        if (typing && e.target.id === 'searchInput') closeSearch();
        cycleTop(e.shiftKey ? -1 : 1);
        return;
      }
      if (typing) return;

      if (e.key === 'Enter') {
        e.preventDefault();
        pressEffect(topFocus ? tabElement(activeTab()) : tileElement(selected));
        activatePrimary();
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        if (topFocus) {
          const tab = activeTab();
          topFocus = false;
          if (tab === 'games' || tab === 'media') {
            if (tab !== currentTab) switchTab(tab);
            else refreshTabHighlight();
          } else {
            topIndex = Math.max(0, TOP_TABS.indexOf(currentTab));
            refreshTabHighlight();
          }
        }
        moveTileFocus(e.key);
        return;
      }
      if (e.key === 'ContextMenu') {
        e.preventDefault();
        activateOptions();
      }
    });

    document.addEventListener('focusin', (e) => {
      const el = e.target;
      if (el.matches?.('.cover-card, .system-tile')) {
        $$('.cover-card.is-focused, .system-tile.is-focused').forEach((item) => { if (item !== el) item.classList.remove('is-focused'); });
        el.classList.add('is-focused');
        selected = { type: el.dataset.select, id: el.dataset.id };
        applySelection();
      } else if (el.closest?.('#settingsPanel, #modalRoot') && el.matches?.('button, input')) {
        $$('#settingsPanel .is-focused, #modalRoot .is-focused').forEach((item) => { if (item !== el) item.classList.remove('is-focused'); });
        el.classList.add('is-focused');
      }
      resetIdle();
    });

    document.addEventListener('mouseover', (e) => {
      const target = e.target.closest?.('.cover-card, .system-tile, .tab, .top-icon:not(.top-icon--static)');
      if (!target || (e.relatedTarget && target.contains(e.relatedTarget))) return;
      audio.play('hover');
      if (target.matches('.cover-card')) updateBackground(entityFromTile(target));
      else updateBackground(null);
    });

    document.addEventListener('mousemove', resetIdle);
    document.addEventListener('mousedown', resetIdle);

    $('#searchInput').addEventListener('input', (e) => {
      searchQuery = e.target.value.trim().toLowerCase();
      selected = null;
      renderRow();
    });

    $('#settingsClose').addEventListener('click', closePanel);
    $('#soundToggle').addEventListener('change', async (e) => {
      state.sound.enabled = e.target.checked;
      audio.setEnabled(state.sound.enabled);
      await save();
      if (state.sound.enabled) audio.play('confirm');
    });
    $('#volumeRange').addEventListener('input', async (e) => {
      state.sound.volume = Number(e.target.value) / 100;
      audio.setVolume(state.sound.volume);
      $('#volumeOut').textContent = `${e.target.value}%`;
      await save();
    });
    $('#volumeRange').addEventListener('change', () => audio.play('click'));
    $('#fullscreenToggle').addEventListener('change', async (e) => {
      state.fullscreenShell = e.target.checked;
      await save();
      API.windowAction('fullscreen');
      audio.play('click');
    });
    $('#loadingRange').addEventListener('input', async (e) => {
      state.loadingDuration = Number(e.target.value);
      $('#loadingOut').textContent = `${e.target.value} ${t('settings.seconds')}`;
      await save();
    });
    $('#resetBtn').addEventListener('click', () => {
      openConfirm({
        title: t('settings.resetTitle'),
        text: t('settings.resetText'),
        confirmLabel: t('settings.reset'),
        onConfirm: async () => {
          state.games = [];
          state.demoSeeded = true;
          state.demoVersion = 2;
          await save();
          selected = null;
          renderRow();
          notify(t('settings.resetDone'));
        },
      });
    });

    API.onGameExited(async (payload) => {
      renderRow();
      if (payload && payload.error) notify(t('toast.gameFailed'), String(payload.error), true);
      else notify(t('toast.welcomeBack'), t('toast.gameExited'));
      audio.play('success');
    });
    API.onWindowState(() => {});
  }

  async function changeLanguage(lang) {
    if (!I18N[lang] || lang === state.language) return;
    state.language = lang;
    setLang(lang);
    await save();
    applyI18n();
    renderRow();
    tickClock();
    audio.play('confirm');
  }

  /* ============================================================
     Старт
     ============================================================ */
  async function init() {
    const loaded = await API.getState();
    state = {
      ...structuredClone(DEFAULT_STATE),
      ...(loaded || {}),
      playerName: loaded?.playerName || DEFAULT_STATE.playerName,
      sound: { ...DEFAULT_STATE.sound, ...(loaded?.sound || {}) },
      games: Array.isArray(loaded?.games) ? loaded.games : [],
      demoSeeded: !!loaded?.demoSeeded,
      demoVersion: Number(loaded?.demoVersion) || 0,
    };
    const needsSeed = !state.demoSeeded || state.demoVersion < 2;
    let seeded = false;
    if (needsSeed) {
      seeded = ensureDemoLibrary() || needsSeed;
    }
    if (!I18N[state.language]) state.language = 'ru';
    setLang(state.language);

    audio = new SoundEngine();
    audio.setEnabled(state.sound.enabled);
    audio.setVolume(state.sound.volume);

    appVersion = await API.version();
    dataPath = await API.userDataPath();

    applyI18n();
    renderRow();
    refreshTabHighlight();
    if (seeded) await save();
    bindEvents();
    tickClock();
    setInterval(tickClock, 15000);
    resetIdle();
    await runBoot();
  }

  init().catch((error) => {
    console.error('[NEBULA] Ошибка инициализации:', error);
    $('#boot').style.display = 'none';
  });
})();
