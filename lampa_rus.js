(function () {
  'use strict';

  var PLUGIN_ID = 'ru_only_main';
  var PLUGIN_VER = 'v46';
  var CACHE_TTL_MS = 15 * 60 * 1000; // 15 минут
  var MODAL_RESUME_COOLDOWN_MS = 30 * 60 * 1000; // 30 минут в фоне
  var MAX_CONCURRENT = 6;

  var initialized = false;
  var currentMode = 'ru'; // 'combo', 'combo_*', 'ru', 'world', 'tr', 'standard'
  var pendingMode = null;
  var lastRenderedMode = null;
  var isModalOpen = false;
  var lastModalAt = 0;
  var sessionModalShown = false;
  var lastHiddenAt = 0;
  var lastAutoReloadAt = 0;
  var settingsDirty = false;
  var startModeDirty = false;
  var isReorderingMenu = false;
  var menuObserver = null;
  var menuObserverTarget = null;

  var lastOpenedCard = null;
  var lastTouchedCard = null;
  var lastTouchedCardEl = null;
  var lastTouchedAt = 0;

  var responseCache = {};
  var endpointMetaMap = {};
  var gridPageCursor = {};
  var requestQueue = [];
  var activeRequests = 0;

  // Кэш в памяти
  var memWatchingList = null;
  var memWatchedList = null;
  var memWatchedMap = null;
  var cachedDay = '';
  var cachedRuBlocks = null;
  var cachedWorldBlocks = null;
  var cachedTrBlocks = null;

  var GENRE = {
    ACTION: 28,
    ADVENTURE: 12,
    ANIMATION: 16,
    COMEDY: 35,
    CRIME: 80,
    DRAMA: 18,
    FAMILY: 10751,
    FANTASY: 14,
    HISTORY: 36,
    HORROR: 27,
    MYSTERY: 9648,
    MELODRAMA: 10749,
    SCIFI: 878,
    THRILLER: 53,
    WAR: 10752,
    TV_ACTION_ADV: 10759,
    TV_SCIFI_FANTASY: 10765,
    SOAP: 10766,
    TV_WAR_POLITICS: 10768
  };

  var LEGACY_ROW_ID_MAP = {
    'tr_main_romcom': 'tr_tv_romcom_best',
    'tr_main_drama': 'tr_tv_drama_best',
    'tr_main_history': 'tr_tv_history_best',
    'tr_main_melo_m': 'tr_m_melo_best'
  };

  var LEGACY_V44_COMBO_ROWS = [
    'w_new_movies',
    'w_new_series',
    'ru_new_movies',
    'ru_new_series',
    'w_best_movies',
    'w_best_series',
    'ru_best_movies',
    'ru_best_series',
    'w_new_cartoons_m',
    'ru_new_cartoons_m'
  ];

  var DEFAULT_COMBO_ROWS = [
    'w_new_movies',
    'w_new_series',
    'ru_new_movies',
    'ru_new_series',
    'w_new_cartoons_m',
    'ru_new_cartoons_m'
  ];

  var COMBO_PRESETS = [
    {
      id: 'romance',
      mode: 'combo_romance',
      title: '1. Романтика',
      subtitle: 'Турция → Наше → Мир (9 рядов)',
      rows: [
        'tr_tv_romcom_best',
        'tr_tv_drama_best',
        'tr_m_melo',
        'tr_m_melo_best',
        'ru_m_drama',
        'ru_m_drama_best',
        'ru_tv_drama_best',
        'w_m_drama',
        'w_m_drama_best'
      ]
    },
    {
      id: 'scifi_action',
      mode: 'combo_scifi_action',
      title: '2. Фантастика, триллеры и приключения',
      subtitle: 'Мир + Наше (14 рядов)',
      rows: [
        'w_m_scifi',
        'w_m_scifi_best',
        'w_m_fantasy',
        'w_m_fantasy_best',
        'w_m_action',
        'w_m_action_best',
        'w_m_thriller',
        'w_m_thriller_best',
        'w_tv_scifi_best',
        'w_tv_action_best',
        'ru_m_scifi_best',
        'ru_m_fantasy_best',
        'ru_m_action_best',
        'ru_tv_scifi_best'
      ]
    },
    {
      id: 'thriller_drama',
      mode: 'combo_thriller_drama',
      title: '3. Триллеры, детективы и драмы',
      subtitle: 'Мир + Наше (14 рядов)',
      rows: [
        'w_m_thriller',
        'w_m_thriller_best',
        'w_m_detective',
        'w_m_detective_best',
        'w_m_drama_best',
        'w_tv_detective_best',
        'w_tv_crime_best',
        'w_tv_drama_best',
        'ru_m_thriller_best',
        'ru_m_detective_best',
        'ru_m_drama_best',
        'ru_tv_detective_best',
        'ru_tv_crime_best',
        'ru_tv_drama_best'
      ]
    },
    {
      id: 'comedy',
      mode: 'combo_comedy',
      title: '4. Комедии и лёгкое кино',
      subtitle: 'Мир + Наше (8 рядов)',
      rows: [
        'w_m_comedy',
        'w_m_comedy_best',
        'w_tv_comedy',
        'w_tv_comedy_best',
        'ru_m_comedy',
        'ru_m_comedy_best',
        'ru_tv_comedy',
        'ru_tv_comedy_best'
      ]
    },
    {
      id: 'family',
      mode: 'combo_family',
      title: '5. Семейный и детский',
      subtitle: 'Мир + Наше + СССР (10 рядов)',
      rows: [
        'w_m_family_best',
        'w_new_cartoons_m',
        'w_best_cartoons_m',
        'w_best_cartoons_tv',
        'ru_m_family_best',
        'ru_new_cartoons_m',
        'ru_best_cartoons_m',
        'ru_best_cartoons_tv',
        'soviet_cartoons_movie',
        'soviet_kids'
      ]
    },
    {
      id: 'golden',
      mode: 'combo_golden',
      title: '6. Золотой фонд',
      subtitle: 'СССР + Мировая классика (9 рядов)',
      rows: [
        'w_classic_movies',
        'w_classic_series',
        'w_classic_cartoons',
        'w_classic_cartoons_tv',
        'soviet_movies',
        'soviet_series',
        'soviet_cartoons_movie',
        'soviet_cartoons_tv',
        'soviet_kids'
      ]
    }
  ];

  function logWarn(ctx, err) {
    try {
      if (window.console && typeof console.warn === 'function') {
        console.warn('[torsher ' + PLUGIN_VER + '] ' + ctx + ':', err);
      }
    } catch (e) {}
  }

  function arraysEqual(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  function mapLegacyRowId(id) {
    return LEGACY_ROW_ID_MAP[id] || id;
  }

  function makeTorsherIcon(innerSvg) {
    return (
      '<svg viewBox="0 0 24 24" fill="none">' +
        '<path d="M5.2 2.8h13.6L21.4 13.4H2.6L5.2 2.8z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>' +
        (innerSvg || '') +
        '<line x1="12" y1="13.4" x2="12" y2="20.4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
        '<line x1="6.8" y1="20.6" x2="17.2" y2="20.6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
      '</svg>'
    );
  }

  function injectStyles() {
    try {
      var styleId = PLUGIN_ID + '_styles';
      if (document.getElementById(styleId)) return;
      var style = document.createElement('style');
      style.id = styleId;
      style.textContent =
        '.button--ru-watching.ru-is-active, .button--ru-watched.ru-is-active {' +
          'background-color: rgba(70, 211, 105, 0.22) !important;' +
          'box-shadow: inset 0 0 0 1.5px rgba(70, 211, 105, 0.75) !important;' +
          'color: #46d369 !important;' +
        '}' +
        '.button--ru-watching.ru-is-active svg, .button--ru-watched.ru-is-active svg {' +
          'color: #46d369 !important;' +
          'stroke: #46d369 !important;' +
        '}' +
        '.button--ru-watching.ru-is-active.focus, .button--ru-watched.ru-is-active.focus {' +
          'background-color: #ffffff !important;' +
          'box-shadow: inset 0 0 0 2px #24a148 !important;' +
          'color: #166534 !important;' +
        '}' +
        '.button--ru-watching.ru-is-active.focus svg, .button--ru-watched.ru-is-active.focus svg {' +
          'color: #24a148 !important;' +
          'stroke: #24a148 !important;' +
        '}' +
        '.ru-backup-textarea {' +
          'width: 100%; height: 14em; box-sizing: border-box; margin-top: 0.6em; padding: 0.6em;' +
          'background: rgba(0,0,0,0.35); color: #ffffff; border: 1px solid rgba(255,255,255,0.22);' +
          'border-radius: 0.4em; font-family: monospace; font-size: 0.85em; resize: none;' +
        '}';
      (document.head || document.documentElement).appendChild(style);
    } catch (e) {
      logWarn('injectStyles', e);
    }
  }

  function formatToday() {
    var d = new Date();
    var m = ('0' + (d.getMonth() + 1)).slice(-2);
    var day = ('0' + d.getDate()).slice(-2);
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function createCountdown(seconds, onTick, onFinish, checkAlive, onStop) {
    var left = seconds;
    var stopped = false;
    var timer = setInterval(function () {
      if (stopped) return;
      if (typeof checkAlive === 'function' && !checkAlive()) {
        stop();
        return;
      }
      left -= 1;
      if (left <= 0) {
        stop();
        try {
          if (typeof onFinish === 'function') onFinish();
        } catch (e) {
          logWarn('countdown.onFinish', e);
        }
      } else {
        try {
          if (typeof onTick === 'function') onTick(left);
        } catch (e) {}
      }
    }, 1000);

    function stop() {
      if (stopped) return;
      stopped = true;
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      if (typeof onStop === 'function') {
        try { onStop(); } catch (e) {}
      }
    }

    return { stop: stop };
  }

  function attachCountdownCancel($root, onCancel) {
    if (typeof window.$ !== 'function' || !$root || !$root.length) {
      return function () {};
    }
    var cleaned = false;
    var armed = false;
    var armTimer = setTimeout(function () { armed = true; }, 250);
    var ns = '.ruCancel' + Date.now() + '_' + Math.floor(Math.random() * 10000);

    function trigger() {
      if (cleaned || !armed) return;
      cleanup();
      try {
        if (typeof onCancel === 'function') onCancel();
      } catch (e) {}
    }

    function onKey(e) {
      var code = e && e.keyCode;
      if (
        code === 37 || code === 38 || code === 39 || code === 40 ||
        code === 19 || code === 20 || code === 21 || code === 22
      ) {
        trigger();
      }
    }

    $root.on('hover:focus' + ns, '.selector', trigger);
    $(document).on('keydown' + ns, onKey);

    function cleanup() {
      if (cleaned) return;
      cleaned = true;
      if (armTimer) {
        clearTimeout(armTimer);
        armTimer = null;
      }
      try {
        $root.off(ns);
        $(document).off(ns);
      } catch (e) {}
    }

    return cleanup;
  }

  function findComboPreset(presetId) {
    for (var i = 0; i < COMBO_PRESETS.length; i++) {
      if (COMBO_PRESETS[i].id === presetId) return COMBO_PRESETS[i];
    }
    return null;
  }

  function isValidConcreteMode(val) {
    if (val === 'combo' || val === 'ru' || val === 'world' || val === 'tr' || val === 'standard') return true;
    if (typeof val === 'string' && val.indexOf('combo_') === 0) {
      return !!findComboPreset(val.slice('combo_'.length));
    }
    return false;
  }

  function getStartMode() {
    try {
      var val = Lampa.Storage.get(PLUGIN_ID + '_start_mode', 'ask');
      if (val === 'ask' || isValidConcreteMode(val)) return val;
    } catch (e) {
      logWarn('getStartMode', e);
    }
    return 'ask';
  }

  function getLastModalMode() {
    try {
      var val = Lampa.Storage.get(PLUGIN_ID + '_last_modal_mode', 'ru');
      if (isValidConcreteMode(val)) return val;
    } catch (e) {}
    return 'ru';
  }

  function setLastModalMode(mode) {
    try {
      if (isValidConcreteMode(mode)) {
        Lampa.Storage.set(PLUGIN_ID + '_last_modal_mode', mode);
      }
    } catch (e) {}
  }

  function getBestPosition() {
    try {
      var val = Lampa.Storage.get(PLUGIN_ID + '_best_position', 'default');
      if (val === 'best_end' || val === 'section_end' || val === 'global_end') return 'best_end';
      if (val === 'best_start' || val === 'section_start' || val === 'global_start') return 'best_start';
    } catch (e) {
      logWarn('getBestPosition', e);
    }
    return 'default';
  }

  function getBool(key, defaultVal) {
    try {
      var val = Lampa.Storage.get(PLUGIN_ID + '_' + key, defaultVal);
      if (val === false || val === 'false') return false;
      if (val === true || val === 'true') return true;
    } catch (e) {
      logWarn('getBool', e);
    }
    return defaultVal;
  }

  // --- Локальные списки с кэшем в памяти ---

  function getCardKey(card) {
    if (!card || !card.id) return '';
    var type = card.media_type;
    if (!type) {
      type = (card.first_air_date || card.name || card.original_name || card.number_of_seasons) ? 'tv' : 'movie';
    }
    return type + '_' + card.id;
  }

  function getCardTitle(card) {
    if (!card) return 'Без названия';
    return card.title || card.name || card.original_title || card.original_name || ('ID ' + card.id);
  }

  function compactTorrent(el) {
    if (!el) return null;
    if (typeof el === 'string') {
      return { Link: el, MagnetUri: el.indexOf('magnet:') === 0 ? el : '' };
    }
    if (typeof el !== 'object') return null;

    var link = el.Link || el.link || el.url || '';
    var magnet = el.MagnetUri || el.magnet || '';
    var hash = el.Hash || el.hash || '';
    if (!link && !magnet && !hash) return null;

    return {
      Title: el.Title || el.title || el.Name || el.name || '',
      MagnetUri: magnet,
      Link: link,
      Hash: hash,
      Size: el.Size || el.size || '',
      Tracker: el.Tracker || el.tracker || '',
      PublishDate: el.PublishDate || '',
      _android: !!el._android
    };
  }

  function compactCard(card, torrent, slim) {
    if (!card || !card.id) return null;
    var isTv = !!(card.media_type === 'tv' || card.first_air_date || card.name || card.original_name || card.number_of_seasons);
    var res = {
      id: card.id,
      media_type: isTv ? 'tv' : 'movie',
      source: 'tmdb',
      title: card.title || card.name || '',
      name: card.name || card.title || '',
      original_title: card.original_title || card.original_name || '',
      original_name: card.original_name || card.original_title || '',
      original_language: card.original_language || '',
      genre_ids: Array.isArray(card.genre_ids) ? card.genre_ids.slice(0, 8) : [],
      poster_path: card.poster_path || '',
      backdrop_path: card.backdrop_path || '',
      overview: slim ? '' : (card.overview || ''),
      vote_average: card.vote_average || 0,
      release_date: card.release_date || '',
      first_air_date: card.first_air_date || ''
    };
    var cleanTorrent = compactTorrent(torrent || card._ru_torrent);
    if (cleanTorrent) res._ru_torrent = cleanTorrent;
    return res;
  }

  function readStorageArray(key) {
    try {
      var val = Lampa.Storage.get(PLUGIN_ID + '_' + key, []);
      if (typeof val === 'string') val = JSON.parse(val);
      return Array.isArray(val) ? val : [];
    } catch (e) {
      logWarn('readStorageArray:' + key, e);
      return [];
    }
  }

  function writeStorageArray(key, arr) {
    try {
      Lampa.Storage.set(PLUGIN_ID + '_' + key, arr);
    } catch (e) {
      logWarn('writeStorageArray:' + key, e);
    }
  }

  function rebuildWatchedMap() {
    var list = getWatchedList();
    var map = {};
    for (var i = 0; i < list.length; i++) {
      var k = getCardKey(list[i]);
      if (k) map[k] = true;
    }
    memWatchedMap = map;
    return map;
  }

  function getWatchedList() {
    if (!memWatchedList) memWatchedList = readStorageArray('watched_list');
    return memWatchedList;
  }

  function setWatchedList(arr) {
    memWatchedList = arr;
    rebuildWatchedMap();
    writeStorageArray('watched_list', arr);
  }

  function slimWatchedListIfNeeded() {
    try {
      var list = getWatchedList();
      var dirty = false;
      for (var i = 0; i < list.length; i++) {
        if (list[i] && typeof list[i].overview === 'string' && list[i].overview.length > 0) {
          dirty = true;
          break;
        }
      }
      if (dirty) {
        var slimmed = list.map(function (item) {
          return compactCard(item, null, true);
        }).filter(Boolean);
        setWatchedList(slimmed);
      }
    } catch (e) {
      logWarn('slimWatchedListIfNeeded', e);
    }
  }

  function getWatchedMap() {
    if (!memWatchedMap) return rebuildWatchedMap();
    return memWatchedMap;
  }

  function isCardWatched(card) {
    var key = getCardKey(card);
    return !!(key && getWatchedMap()[key]);
  }

  function getWatchingList() {
    if (!memWatchingList) memWatchingList = readStorageArray('watching_list');
    return memWatchingList;
  }

  function setWatchingList(arr) {
    memWatchingList = arr;
    writeStorageArray('watching_list', arr);
  }

  function isCardWatching(card) {
    var key = getCardKey(card);
    if (!key) return false;
    var list = getWatchingList();
    for (var i = 0; i < list.length; i++) {
      if (getCardKey(list[i]) === key) return true;
    }
    return false;
  }

  function removeFromWatching(card) {
    var key = getCardKey(card);
    if (!key) return false;
    var list = getWatchingList();
    var filtered = list.filter(function (item) { return getCardKey(item) !== key; });
    if (filtered.length !== list.length) {
      setWatchingList(filtered);
      return true;
    }
    return false;
  }

  function removeFromWatched(card) {
    var key = getCardKey(card);
    if (!key) return false;
    var list = getWatchedList();
    var filtered = list.filter(function (item) { return getCardKey(item) !== key; });
    if (filtered.length !== list.length) {
      setWatchedList(filtered);
      return true;
    }
    return false;
  }

  function addToWatching(card, torrent) {
    var key = getCardKey(card);
    if (!key) return;

    var existingList = getWatchingList();
    var existingTorrent = null;
    for (var i = 0; i < existingList.length; i++) {
      if (getCardKey(existingList[i]) === key && existingList[i]._ru_torrent) {
        existingTorrent = existingList[i]._ru_torrent;
        break;
      }
    }

    var clean = compactCard(card, torrent || existingTorrent, false);
    if (!clean) return;

    removeFromWatched(clean);

    var list = existingList.filter(function (item) { return getCardKey(item) !== key; });
    list.unshift(clean);
    if (list.length > 30) list = list.slice(0, 30);
    setWatchingList(list);
  }

  function toggleWatching(card) {
    var clean = compactCard(card, null, false);
    if (!clean) return false;

    if (isCardWatching(clean)) {
      removeFromWatching(clean);
      if (Lampa.Noty) Lampa.Noty.show('Убрано из «Смотрю сейчас»: ' + getCardTitle(clean));
      return false;
    } else {
      addToWatching(clean, null);
      if (Lampa.Noty) Lampa.Noty.show('Добавлено в «Смотрю сейчас»: ' + getCardTitle(clean));
      return true;
    }
  }

  function toggleWatched(card) {
    var clean = compactCard(card, null, true);
    if (!clean) return false;
    var key = getCardKey(clean);
    if (!key) return false;

    if (isCardWatched(clean)) {
      removeFromWatched(clean);
      if (Lampa.Noty) Lampa.Noty.show('Убрано из просмотренного: ' + getCardTitle(clean));
      return false;
    } else {
      removeFromWatching(clean);
      var list = getWatchedList().filter(function (item) { return getCardKey(item) !== key; });
      list.unshift(clean);
      setWatchedList(list);
      if (Lampa.Noty) Lampa.Noty.show('Отмечено как просмотренное: ' + getCardTitle(clean));
      return true;
    }
  }

  function openSavedTorrent(torrent, card) {
    try {
      if (!torrent) return false;
      lastOpenedCard = card;

      if (torrent._android && window.Lampa && Lampa.Android && typeof Lampa.Android.openTorrent === 'function') {
        Lampa.Android.openTorrent(torrent.MagnetUri || torrent.Link);
        return true;
      }
      if (window.Lampa && Lampa.Torrent) {
        if (typeof Lampa.Torrent.start === 'function') {
          Lampa.Torrent.start(torrent, card);
          return true;
        }
        if (typeof Lampa.Torrent.open === 'function') {
          Lampa.Torrent.open(torrent, card);
          return true;
        }
      }
    } catch (e) {
      logWarn('openSavedTorrent', e);
    }
    return false;
  }

  function openCardFullForced(card) {
    try {
      Lampa.Activity.push({
        url: '',
        component: 'full',
        id: card.id,
        method: card.media_type === 'tv' ? 'tv' : 'movie',
        card: card,
        source: 'tmdb',
        _ru_force_full: true
      });
    } catch (e) {
      logWarn('openCardFullForced', e);
    }
  }

  function openTorrentSearchForCard(card) {
    try {
      if (!card) return;
      if (card.id) lastOpenedCard = card;
      var mainTitle = card.title || card.name || '';
      var origTitle = card.original_title || card.original_name || mainTitle;
      Lampa.Activity.push({
        url: '',
        title: 'Торренты',
        component: 'torrents',
        search: mainTitle,
        search_one: mainTitle,
        search_two: origTitle,
        movie: card,
        page: 1
      });
    } catch (e) {
      logWarn('openTorrentSearchForCard', e);
    }
  }

  // --- Полноэкранный источник («Смотрю сейчас», «Просмотрено» и фильтрованное «Ещё») ---

  function isPersonalListGrid(active) {
    return !!(
      active &&
      active.component === 'category_full' &&
      active.source === PLUGIN_ID &&
      (active.url === 'watching' || active.url === 'watched')
    );
  }

  function fetchFilteredGridPage(endpoint, requestedPage, meta, onDone) {
    if (requestedPage <= 1) {
      gridPageCursor[endpoint] = 0;
    }

    var startPage = Math.max(requestedPage, (gridPageCursor[endpoint] || 0) + 1);
    var collected = [];
    var seenKeys = {};
    var attempts = 0;
    var lastTotalPages = requestedPage;
    var lastFetchedPage = startPage;

    function step(p) {
      attempts += 1;
      lastFetchedPage = p;
      try {
        Lampa.Api.sources.tmdb.get(
          endpoint,
          { page: p },
          function (json) {
            json = json || {};
            lastTotalPages = json.total_pages || p;
            var cleaned = filterCards(
              json.results,
              !!meta.excludeRuTr,
              !!meta.requireRuLoc,
              !!meta.isWorldAnimation
            );
            var processed = postProcessResults(cleaned, null, !!meta.isWorldAnimation);
            for (var i = 0; i < processed.length; i++) {
              var item = processed[i];
              if (!item) continue;
              item.source = 'tmdb';
              var k = getCardKey(item);
              if (k && !seenKeys[k]) {
                seenKeys[k] = true;
                collected.push(item);
              }
            }

            gridPageCursor[endpoint] = p;

            if (collected.length < 12 && p < lastTotalPages && attempts < 3) {
              step(p + 1);
            } else {
              var hasMore = lastFetchedPage < lastTotalPages;
              onDone({
                results: collected,
                page: requestedPage,
                total_pages: hasMore ? Math.max(requestedPage + 1, lastTotalPages) : requestedPage
              });
            }
          },
          function () {
            onDone({
              results: collected,
              page: requestedPage,
              total_pages: collected.length ? Math.max(requestedPage + 1, lastTotalPages) : requestedPage
            });
          }
        );
      } catch (e) {
        logWarn('fetchFilteredGridPage', e);
        onDone({ results: collected, page: requestedPage, total_pages: requestedPage });
      }
    }

    step(startPage);
  }

  function registerCustomApiSource() {
    try {
      if (!window.Lampa || !Lampa.Api || !Lampa.Api.sources) return;
      var tmdb = Lampa.Api.sources.tmdb;

      var sourceObj = {
        list: function (params, oncomplite, onerror) {
          var url = (params && params.url) || '';
          if (url === 'watching' || url === 'watched') {
            var list = [];
            if (url === 'watching') {
              list = getWatchingList().map(function (item) {
                var copy = compactCard(item, item._ru_torrent, false);
                if (copy) copy._ru_watching_row = true;
                return copy;
              }).filter(Boolean);
            } else {
              list = getWatchedList().map(function (item) {
                var copy = compactCard(item, null, true);
                if (copy) copy._ru_watched_row = true;
                return copy;
              }).filter(Boolean);
            }

            oncomplite({
              results: list,
              page: 1,
              total_pages: 1,
              total_results: list.length
            });
            return;
          }

          if (url && tmdb && typeof tmdb.get === 'function') {
            ensureBlocksLoadedForMeta();
            var meta = endpointMetaMap[url] || {};
            var reqPage = (params && params.page) ? parseInt(params.page, 10) || 1 : 1;
            fetchFilteredGridPage(url, reqPage, meta, oncomplite);
            return;
          }

          if (tmdb && typeof tmdb.list === 'function') {
            return tmdb.list(params, oncomplite, onerror);
          }
          oncomplite({ results: [], page: 1, total_pages: 1 });
        }
      };

      ['full', 'person', 'seasons', 'get', 'search', 'category', 'clear', 'menu', 'menuCategory'].forEach(function (m) {
        sourceObj[m] = function () {
          var src = window.Lampa && Lampa.Api && Lampa.Api.sources && Lampa.Api.sources.tmdb;
          if (src && typeof src[m] === 'function') {
            return src[m].apply(src, arguments);
          }
        };
      });

      Lampa.Api.sources[PLUGIN_ID] = sourceObj;
    } catch (e) {
      logWarn('registerCustomApiSource', e);
    }
  }

  function openFullScreenList(type, title) {
    try {
      registerCustomApiSource();
      Lampa.Activity.push({
        url: type,
        title: title,
        component: 'category_full',
        source: PLUGIN_ID,
        page: 1,
        ru_ts: Date.now()
      });
    } catch (e) {
      logWarn('openFullScreenList', e);
    }
  }

  function refreshCurrentGrid(active) {
    try {
      if (!active || active.source !== PLUGIN_ID) return;
      if (active.url && active.url !== 'watching' && active.url !== 'watched') {
        gridPageCursor[active.url] = 0;
      }
      Lampa.Activity.replace({
        url: active.url,
        title: active.title,
        component: 'category_full',
        source: PLUGIN_ID,
        page: 1,
        ru_ts: Date.now()
      });
    } catch (e) {
      logWarn('refreshCurrentGrid', e);
    }
  }

  function refreshActiveWatchingView() {
    try {
      var active = Lampa.Activity && typeof Lampa.Activity.active === 'function'
        ? Lampa.Activity.active()
        : null;

      if (active && active.component === 'category_full' && active.source === PLUGIN_ID) {
        refreshCurrentGrid(active);
      } else if (!active || active.component === 'main') {
        settingsDirty = false;
        reloadMain((active && active.ru_mode) || currentMode, false);
      }
    } catch (e) {
      logWarn('refreshActiveWatchingView', e);
    }
  }

  function closeSelectOnly() {
    try {
      if (Lampa.Select && typeof Lampa.Select.close === 'function') {
        Lampa.Select.close();
      }
    } catch (e) {}
  }

  function openWatchingCardMenu(card) {
    try {
      if (!window.Lampa || !Lampa.Select) {
        if (!openSavedTorrent(card._ru_torrent, card)) openCardFullForced(card);
        return;
      }

      var hasTorrent = !!card._ru_torrent;
      var items = [];

      if (hasTorrent) {
        items.push({
          title: 'Открыть торрент',
          subtitle: card._ru_torrent.Title || 'Перейти к сохранённой раздаче',
          action: 'torrent',
          selected: true
        });
      } else {
        items.push({
          title: 'Открыть карточку фильма',
          subtitle: 'Описание, сезоны и раздачи',
          action: 'card',
          selected: true
        });
      }

      items.push({
        title: 'Отметить «Просмотрено»',
        subtitle: 'Убрать из «Смотрю сейчас» и скрыть с главной',
        action: 'watched'
      });

      items.push({
        title: 'Убрать из «Смотрю сейчас»',
        subtitle: 'Просто убрать с полки',
        action: 'remove'
      });

      if (hasTorrent) {
        items.push({
          title: 'Открыть карточку фильма',
          subtitle: 'Описание, сезоны и другие раздачи',
          action: 'card'
        });
      }

      var baseTitle = getCardTitle(card);
      var autoLabel = hasTorrent ? 'торрент' : 'карточка';
      var useTimer = getBool('auto_torrent_timer', true);
      var countdown = null;
      var detachCancel = function () {};

      Lampa.Select.show({
        title: useTimer ? (baseTitle + ' (' + autoLabel + ' через 5с)') : baseTitle,
        items: items,
        _ru_custom_select: true,
        onSelect: function (item) {
          if (countdown) countdown.stop();
          detachCancel();

          if (item.action === 'torrent') {
            if (!openSavedTorrent(card._ru_torrent, card)) openCardFullForced(card);
          } else if (item.action === 'watched') {
            toggleWatched(card);
            settingsDirty = true;
            closeSelectOnly();
            setTimeout(refreshActiveWatchingView, 60);
          } else if (item.action === 'remove') {
            removeFromWatching(card);
            settingsDirty = true;
            if (Lampa.Noty) Lampa.Noty.show('Убрано из «Смотрю сейчас»: ' + baseTitle);
            closeSelectOnly();
            setTimeout(refreshActiveWatchingView, 60);
          } else if (item.action === 'card') {
            openCardFullForced(card);
          }
        },
        onBack: function () {
          if (countdown) countdown.stop();
          detachCancel();
          backToController('content');
        }
      });

      if (useTimer) {
        countdown = createCountdown(
          5,
          function (left) {
            if (typeof window.$ === 'function') {
              $('.selectbox__title').text(baseTitle + ' (' + autoLabel + ' через ' + left + 'с)');
            }
          },
          function () {
            detachCancel();
            closeSelectOnly();
            if (hasTorrent) {
              if (!openSavedTorrent(card._ru_torrent, card)) openCardFullForced(card);
            } else {
              openCardFullForced(card);
            }
          },
          function () {
            return typeof window.$ !== 'function' || $('.selectbox').length > 0;
          },
          function () {
            detachCancel();
          }
        );

        setTimeout(function () {
          if (typeof window.$ === 'function') {
            var $box = $('.selectbox').last();
            detachCancel = attachCountdownCancel($box, function () {
              if (countdown) countdown.stop();
              $('.selectbox__title').text(baseTitle);
            });
          }
        }, 30);
      }
    } catch (e) {
      logWarn('openWatchingCardMenu', e);
      openCardFullForced(card);
    }
  }

  function extractCardFromElement(el) {
    if (!el) return null;
    try {
      var data = el.card_data || (typeof window.$ === 'function' ? $(el).data('item') : null);
      if (data && (data.title || data.name || data.original_title || data.original_name || data.id)) {
        return data;
      }
      if (typeof window.$ === 'function') {
        var titleText = $(el).find('.card__title').first().text().trim();
        if (titleText) return { title: titleText, name: titleText };
      }
    } catch (e) {}
    return null;
  }

  function hookCardTouchTracking() {
    try {
      if (typeof window.$ !== 'function') return;
      if (document._ruCardTouchTracked) return;
      document._ruCardTouchTracked = true;

      $(document).on('touchstart mousedown pointerdown hover:focus hover:long', '.card', function () {
        lastTouchedCardEl = this;
        lastTouchedAt = Date.now();
        var data = extractCardFromElement(this);
        if (data) lastTouchedCard = data;
      });
    } catch (e) {
      logWarn('hookCardTouchTracking', e);
    }
  }

  function isCardContextMenu(params) {
    if (!params || !Array.isArray(params.items)) return false;
    for (var i = 0; i < params.items.length; i++) {
      var it = params.items[i];
      if (!it) continue;
      if (it.where === 'book' || it.where === 'like' || it.where === 'wath' || it.where === 'history') {
        return true;
      }
    }
    return false;
  }

  function findFocusedCard(active) {
    try {
      var isTouchFresh = (Date.now() - lastTouchedAt) < 3000;
      if (typeof window.$ !== 'function') return isTouchFresh ? lastTouchedCard : null;

      if (isPersonalListGrid(active)) {
        var $render = active.activity && typeof active.activity.render === 'function'
          ? active.activity.render()
          : null;
        if ($render && $render.length) {
          var $cards = $render.find('.card');
          var $target = $render.find('.card.focus').first();
          if (!$target.length && isTouchFresh && lastTouchedCardEl) {
            $target = $(lastTouchedCardEl);
          }
          var idx = $target.length ? $cards.index($target) : -1;
          var list = active.url === 'watching' ? getWatchingList() : getWatchedList();
          if (idx >= 0 && idx < list.length) return list[idx];
        }
      }

      var $focused = $('.card.focus').filter(':visible').first();
      if ($focused.length) {
        var focusedData = extractCardFromElement($focused[0]);
        if (focusedData) return focusedData;
      }

      if (isTouchFresh) {
        if (lastTouchedCard) return lastTouchedCard;
        if (lastTouchedCardEl) return extractCardFromElement(lastTouchedCardEl);
      }
    } catch (e) {
      logWarn('findFocusedCard', e);
    }
    return null;
  }

  function patchSelectForGridContextMenu() {
    try {
      if (!window.Lampa || !Lampa.Select || typeof Lampa.Select.show !== 'function') return;
      if (Lampa.Select.show._ruGridMenuPatched) return;

      var origShow = Lampa.Select.show;
      var wrappedShow = function (params) {
        var countdown = null;
        var detachCancel = function () {};
        try {
          var ctrl = Lampa.Controller && typeof Lampa.Controller.enabled === 'function'
            ? Lampa.Controller.enabled()
            : null;
          var inSettings = ctrl && (ctrl.name === 'settings' || ctrl.name === 'settings_component');

          var active = Lampa.Activity && typeof Lampa.Activity.active === 'function'
            ? Lampa.Activity.active()
            : null;

          var isPersonalGrid = isPersonalListGrid(active);
          var isCardMenu = isCardContextMenu(params);

          if (
            !inSettings &&
            params &&
            Array.isArray(params.items) &&
            !params._ru_custom_select &&
            (isCardMenu || isPersonalGrid)
          ) {
            var card = findFocusedCard(active);
            if (card) {
              var extraItems = [
                {
                  title: 'Искать торренты',
                  _ru_grid_action: 'search_torrents',
                  _ru_card: card
                }
              ];

              if (card.id) {
                var watched = isCardWatched(card);
                var watching = isCardWatching(card);
                extraItems.push({
                  title: watched ? 'Убрать из «Просмотрено»' : 'Отметить «Просмотрено»',
                  _ru_grid_action: 'toggle_watched',
                  _ru_card: card
                });
                extraItems.push({
                  title: watching ? 'Убрать из «Смотрю сейчас»' : 'Добавить в «Смотрю сейчас»',
                  _ru_grid_action: 'toggle_watching',
                  _ru_card: card
                });
              }

              if (isPersonalGrid && active.url === 'watching') {
                extraItems.push({
                  title: 'Открыть карточку фильма',
                  _ru_grid_action: 'open_card',
                  _ru_card: card
                });
              }

              var baseTitle = params.title || getCardTitle(card);
              var useTimer = getBool('auto_torrent_timer', true);
              var origOnSelect = params.onSelect;
              var origOnBack = params.onBack;
              var origOnCheck = params.onCheck;

              params = Object.assign({}, params, {
                _ru_custom_select: true,
                title: useTimer ? (baseTitle + ' (торренты через 5с)') : baseTitle,
                items: extraItems.concat(params.items),
                onSelect: function (item) {
                  if (countdown) countdown.stop();
                  detachCancel();

                  if (item && item._ru_grid_action) {
                    if (item._ru_grid_action === 'search_torrents') {
                      openTorrentSearchForCard(item._ru_card);
                    } else if (item._ru_grid_action === 'toggle_watched') {
                      toggleWatched(item._ru_card);
                      settingsDirty = true;
                      closeSelectOnly();
                      setTimeout(refreshActiveWatchingView, 60);
                    } else if (item._ru_grid_action === 'toggle_watching') {
                      toggleWatching(item._ru_card);
                      settingsDirty = true;
                      closeSelectOnly();
                      setTimeout(refreshActiveWatchingView, 60);
                    } else if (item._ru_grid_action === 'open_card') {
                      openCardFullForced(item._ru_card);
                    }
                    return;
                  }
                  if (typeof origOnSelect === 'function') {
                    return origOnSelect.apply(this, arguments);
                  }
                },
                onCheck: function () {
                  if (countdown) countdown.stop();
                  detachCancel();
                  if (typeof window.$ === 'function') {
                    $('.selectbox__title').text(baseTitle);
                  }
                  if (typeof origOnCheck === 'function') {
                    return origOnCheck.apply(this, arguments);
                  }
                },
                onBack: function () {
                  if (countdown) countdown.stop();
                  detachCancel();
                  if (typeof origOnBack === 'function') {
                    return origOnBack.apply(this, arguments);
                  }
                }
              });

              var ret = origShow.call(this, params);

              if (useTimer) {
                countdown = createCountdown(
                  5,
                  function (left) {
                    if (typeof window.$ === 'function') {
                      $('.selectbox__title').text(baseTitle + ' (торренты через ' + left + 'с)');
                    }
                  },
                  function () {
                    detachCancel();
                    closeSelectOnly();
                    openTorrentSearchForCard(card);
                  },
                  function () {
                    return typeof window.$ !== 'function' || $('.selectbox').length > 0;
                  },
                  function () {
                    detachCancel();
                  }
                );

                setTimeout(function () {
                  if (typeof window.$ === 'function') {
                    var $box = $('.selectbox').last();
                    detachCancel = attachCountdownCancel($box, function () {
                      if (countdown) countdown.stop();
                      $('.selectbox__title').text(baseTitle);
                    });
                  }
                }, 30);
              }

              return ret;
            }
          }
        } catch (err) {
          if (countdown) countdown.stop();
          detachCancel();
          logWarn('selectGridContextMenu', err);
        }
        return origShow.call(this, params);
      };

      wrappedShow._ruGridMenuPatched = true;
      Lampa.Select.show = wrappedShow;
    } catch (e) {
      logWarn('patchSelectForGridContextMenu', e);
    }
  }

  // --- Унифицированная конфигурация блоков и рядов (Наше кино + Мир + Турецкое) ---

  function makeRow(id, title, media, opts) {
    var dateField = media === 'tv' ? 'first_air_date' : 'primary_release_date';
    var base = opts.world ? '' : (opts.country || 'with_origin_country=RU&with_original_language=ru');
    var q = [];
    if (base) q.push(base);
    if (opts.genres) q.push('with_genres=' + opts.genres);
    if (opts.dateGte) q.push(dateField + '.gte=' + opts.dateGte);
    if (opts.dateLte) q.push(dateField + '.lte=' + opts.dateLte);
    if (opts.without) q.push('without_genres=' + opts.without);
    q.push('sort_by=' + (opts.best ? 'vote_average.desc' : (dateField + '.desc')));
    if (opts.votes) q.push('vote_count.gte=' + opts.votes);
    var endpoint = 'discover/' + media + '?' + q.join('&');
    var row = {
      id: id,
      title: title,
      endpoint: endpoint,
      isBest: !!opts.best,
      excludeRuTr: !!opts.world,
      requireRuLoc: !!opts.requireRuLoc,
      isWorldAnimation: !!(opts.world && opts.isAnimation)
    };
    endpointMetaMap[endpoint] = {
      excludeRuTr: row.excludeRuTr,
      requireRuLoc: row.requireRuLoc,
      isWorldAnimation: row.isWorldAnimation
    };
    return row;
  }

  function ensureDayCache() {
    var today = formatToday();
    if (cachedDay !== today) {
      cachedDay = today;
      cachedRuBlocks = null;
      cachedWorldBlocks = null;
      cachedTrBlocks = null;
      responseCache = {};
      gridPageCursor = {};
    }
    return today;
  }

  function ensureBlocksLoadedForMeta() {
    getRuBlocksConfig();
    getWorldBlocksConfig();
    getTrBlocksConfig();
  }

  function buildUnifiedGenreRows(cfg) {
    var today = cfg.today;
    var recent = cfg.recent;
    var bestFrom = cfg.bestFrom;
    var tvJunk = '99,10763,10764,10767,' + GENRE.ANIMATION;
    var movieJunk = '99,' + GENRE.ANIMATION;

    function mPair(id, titleNew, titleBest, genres, votesNew, votesBest) {
      return [
        makeRow(cfg.prefix + '_m_' + id, titleNew, 'movie', {
          world: cfg.world, genres: genres, dateGte: recent, dateLte: today,
          without: movieJunk, votes: votesNew || cfg.mVotesNew
        }),
        makeRow(cfg.prefix + '_m_' + id + '_best', titleBest, 'movie', {
          world: cfg.world, genres: genres, dateGte: bestFrom, dateLte: today,
          without: movieJunk, best: true, votes: votesBest || cfg.mVotesBest
        })
      ];
    }

    function tvPair(id, label, genres, votesNew, votesBest) {
      return [
        makeRow(cfg.prefix + '_tv_' + id, 'Сериалы: ' + label, 'tv', {
          world: cfg.world, genres: genres, dateGte: recent, dateLte: today,
          without: tvJunk, votes: votesNew || cfg.tvVotesNew
        }),
        makeRow(cfg.prefix + '_tv_' + id + '_best', 'Лучшие сериалы: ' + label, 'tv', {
          world: cfg.world, genres: genres, dateGte: bestFrom, dateLte: today,
          without: tvJunk, best: true, votes: votesBest || cfg.tvVotesBest
        })
      ];
    }

    var movieRows = []
      .concat(mPair('scifi', 'Научная фантастика', 'Лучшая научная фантастика', GENRE.SCIFI))
      .concat(mPair('fantasy', 'Фэнтези', 'Лучшее фэнтези', GENRE.FANTASY))
      .concat(mPair('thriller', 'Триллеры', 'Лучшие триллеры', GENRE.THRILLER))
      .concat(mPair('detective', 'Детективы', 'Лучшие детективы', GENRE.MYSTERY))
      .concat(mPair('crime', 'Криминал', 'Лучший криминал', GENRE.CRIME))
      .concat(mPair('action', 'Боевики и приключения', 'Лучшие боевики и приключения', GENRE.ACTION + '%7C' + GENRE.ADVENTURE))
      .concat(mPair('comedy', 'Комедии', 'Лучшие комедии', GENRE.COMEDY))
      .concat(mPair('drama', 'Драмы и мелодрамы', 'Лучшие драмы и мелодрамы', GENRE.DRAMA + '%7C' + GENRE.MELODRAMA))
      .concat(mPair('horror', 'Ужасы', 'Лучшие ужасы', GENRE.HORROR))
      .concat(mPair('history', 'Исторические и военные', 'Лучшие исторические и военные', GENRE.HISTORY + '%7C' + GENRE.WAR))
      .concat(mPair('family', 'Семейные и детские', 'Лучшие семейные и детские', GENRE.FAMILY));

    var tvDramaGenre = cfg.world ? GENRE.DRAMA : (GENRE.DRAMA + '%7C' + GENRE.SOAP);
    var tvDramaLabel = cfg.world ? 'Драмы' : 'Драмы и мелодрамы';
    var tvCrimeLabel = cfg.world ? 'Криминал' : 'Криминал и триллеры';

    var tvRows = []
      .concat(tvPair('scifi', 'Фантастика и фэнтези', GENRE.TV_SCIFI_FANTASY))
      .concat(tvPair('detective', 'Детективы', GENRE.MYSTERY))
      .concat(tvPair('crime', tvCrimeLabel, GENRE.CRIME))
      .concat(tvPair('action', 'Боевики и приключения', GENRE.TV_ACTION_ADV))
      .concat(tvPair('comedy', 'Комедии', GENRE.COMEDY))
      .concat(tvPair('drama', tvDramaLabel, tvDramaGenre))
      .concat(tvPair('history', 'Исторические и военные', GENRE.TV_WAR_POLITICS));

    return { movieRows: movieRows, tvRows: tvRows };
  }

  function getRuBlocksConfig() {
    var today = ensureDayCache();
    if (cachedRuBlocks) return cachedRuBlocks;

    var recentFrom3Y = (new Date().getFullYear() - 3) + '-01-01';
    var y1992 = '1992-01-01';
    var tvJunk = '99,10763,10764,10767,' + GENRE.ANIMATION;
    var movieJunk = '99,' + GENRE.ANIMATION;
    var soviet = 'with_origin_country=SU%7CRU&with_original_language=ru';

    var genres = buildUnifiedGenreRows({
      prefix: 'ru',
      world: false,
      today: today,
      recent: recentFrom3Y,
      bestFrom: y1992,
      mVotesNew: 2,
      mVotesBest: 10,
      tvVotesNew: 2,
      tvVotesBest: 8
    });

    cachedRuBlocks = [
      {
        id: 'ru_new',
        group: 'main',
        title: 'Новинки (за 3 года)',
        rows: [
          makeRow('ru_new_movies', 'Кино', 'movie', { dateGte: recentFrom3Y, dateLte: today, without: movieJunk, votes: 3 }),
          makeRow('ru_new_series', 'Сериалы', 'tv', { dateGte: recentFrom3Y, dateLte: today, without: tvJunk, votes: 3 }),
          makeRow('ru_new_cartoons_m', 'Мультфильмы', 'movie', { genres: GENRE.ANIMATION, dateGte: recentFrom3Y, dateLte: today, votes: 2 }),
          makeRow('ru_new_cartoons_tv', 'Мультсериалы', 'tv', { genres: GENRE.ANIMATION, dateGte: recentFrom3Y, dateLte: today, votes: 2 })
        ]
      },
      {
        id: 'ru_best1992',
        group: 'main',
        title: 'Лучшее с 1992 года',
        rows: [
          makeRow('ru_best_movies', 'Лучшее кино', 'movie', { dateGte: y1992, dateLte: today, without: movieJunk, best: true, votes: 20 }),
          makeRow('ru_best_series', 'Лучшие сериалы', 'tv', { dateGte: y1992, dateLte: today, without: tvJunk, best: true, votes: 15 }),
          makeRow('ru_best_cartoons_m', 'Лучшие мультфильмы', 'movie', { genres: GENRE.ANIMATION, dateGte: y1992, dateLte: today, best: true, votes: 10 }),
          makeRow('ru_best_cartoons_tv', 'Лучшие мультсериалы', 'tv', { genres: GENRE.ANIMATION, dateGte: y1992, dateLte: today, best: true, votes: 5 })
        ]
      },
      {
        id: 'ru_soviet',
        group: 'soviet',
        inMain: true,
        title: 'Советское (до 1991)',
        rows: [
          makeRow('soviet_movies', 'Советские фильмы', 'movie', { country: soviet, dateLte: '1991-12-31', without: movieJunk, best: true, votes: 20 }),
          makeRow('soviet_series', 'Советские сериалы', 'tv', { country: soviet, dateLte: '1991-12-31', without: tvJunk, best: true, votes: 5 }),
          makeRow('soviet_cartoons_movie', 'Советские мультфильмы', 'movie', { country: soviet, genres: GENRE.ANIMATION, dateLte: '1991-12-31', best: true, votes: 10 }),
          makeRow('soviet_cartoons_tv', 'Советские мультсериалы', 'tv', { country: soviet, genres: GENRE.ANIMATION, dateLte: '1991-12-31', best: true, votes: 3 }),
          makeRow('soviet_kids', 'Советские детские фильмы', 'movie', { country: soviet, genres: GENRE.FAMILY, dateLte: '1991-12-31', without: movieJunk, best: true, votes: 10 })
        ]
      },
      {
        id: 'ru_genres_movie',
        group: 'movies',
        isGenreBlock: true,
        title: 'Фильмы по жанрам',
        rows: genres.movieRows
      },
      {
        id: 'ru_genres_tv',
        group: 'tv',
        isGenreBlock: true,
        title: 'Сериалы по жанрам',
        rows: genres.tvRows
      }
    ];

    return cachedRuBlocks;
  }

  function getWorldBlocksConfig() {
    var today = ensureDayCache();
    if (cachedWorldBlocks) return cachedWorldBlocks;

    var recentFrom3Y = (new Date().getFullYear() - 3) + '-01-01';
    var y2000 = '2000-01-01';
    var tvJunk = '99,10763,10764,10767,' + GENRE.ANIMATION;
    var movieJunk = '99,' + GENRE.ANIMATION;

    var genres = buildUnifiedGenreRows({
      prefix: 'w',
      world: true,
      today: today,
      recent: recentFrom3Y,
      bestFrom: y2000,
      mVotesNew: 40,
      mVotesBest: 250,
      tvVotesNew: 20,
      tvVotesBest: 100
    });

    cachedWorldBlocks = [
      {
        id: 'w_new',
        group: 'main',
        title: 'Новинки (за 3 года)',
        rows: [
          makeRow('w_new_movies', 'Кино', 'movie', { world: true, dateGte: recentFrom3Y, dateLte: today, without: movieJunk, votes: 50 }),
          makeRow('w_new_series', 'Сериалы', 'tv', { world: true, dateGte: recentFrom3Y, dateLte: today, without: tvJunk, votes: 25 }),
          makeRow('w_new_cartoons_m', 'Мультфильмы', 'movie', { world: true, isAnimation: true, genres: GENRE.ANIMATION, dateGte: recentFrom3Y, dateLte: today, votes: 30 }),
          makeRow('w_new_cartoons_tv', 'Мультсериалы', 'tv', { world: true, isAnimation: true, genres: GENRE.ANIMATION, dateGte: recentFrom3Y, dateLte: today, votes: 15 })
        ]
      },
      {
        id: 'w_best2000',
        group: 'main',
        title: 'Лучшее с 2000 года',
        rows: [
          makeRow('w_best_movies', 'Лучшее кино', 'movie', { world: true, dateGte: y2000, dateLte: today, without: movieJunk, best: true, votes: 400 }),
          makeRow('w_best_series', 'Лучшие сериалы', 'tv', { world: true, dateGte: y2000, dateLte: today, without: tvJunk, best: true, votes: 150 }),
          makeRow('w_best_cartoons_m', 'Лучшие мультфильмы', 'movie', { world: true, isAnimation: true, genres: GENRE.ANIMATION, dateGte: y2000, dateLte: today, best: true, votes: 200 }),
          makeRow('w_best_cartoons_tv', 'Лучшие мультсериалы', 'tv', { world: true, isAnimation: true, genres: GENRE.ANIMATION, dateGte: y2000, dateLte: today, best: true, votes: 100 })
        ]
      },
      {
        id: 'w_classic',
        group: 'classic',
        inMain: true,
        title: 'Мировая классика (1960–1999)',
        rows: [
          makeRow('w_classic_movies', 'Классика кино (1960–1999)', 'movie', { world: true, dateGte: '1960-01-01', dateLte: '1999-12-31', without: movieJunk, best: true, votes: 300 }),
          makeRow('w_classic_series', 'Классические сериалы (1960–1999)', 'tv', { world: true, dateGte: '1960-01-01', dateLte: '1999-12-31', without: tvJunk, best: true, votes: 50 }),
          makeRow('w_classic_cartoons', 'Классические мультфильмы (1960–1999)', 'movie', { world: true, isAnimation: true, genres: GENRE.ANIMATION, dateGte: '1960-01-01', dateLte: '1999-12-31', best: true, votes: 150 }),
          makeRow('w_classic_cartoons_tv', 'Классические мультсериалы (1960–1999)', 'tv', { world: true, isAnimation: true, genres: GENRE.ANIMATION, dateGte: '1960-01-01', dateLte: '1999-12-31', best: true, votes: 50 })
        ]
      },
      {
        id: 'w_genres_movie',
        group: 'movies',
        isGenreBlock: true,
        title: 'Фильмы по жанрам',
        rows: genres.movieRows
      },
      {
        id: 'w_genres_tv',
        group: 'tv',
        isGenreBlock: true,
        title: 'Сериалы по жанрам',
        rows: genres.tvRows
      }
    ];

    return cachedWorldBlocks;
  }

  function getTrBlocksConfig() {
    var today = ensureDayCache();
    if (cachedTrBlocks) return cachedTrBlocks;

    var recentFrom3Y = (new Date().getFullYear() - 3) + '-01-01';
    var y2005 = '2005-01-01';
    var trCountry = 'with_origin_country=TR&with_original_language=tr';
    var tvJunk = '99,10763,10764,10767,' + GENRE.ANIMATION;
    var movieJunk = '99,' + GENRE.ANIMATION;

    function trRow(id, title, media, opts) {
      opts.country = trCountry;
      opts.requireRuLoc = true;
      return makeRow(id, title, media, opts);
    }

    function trTvPair(id, label, genres, votesNew, votesBest) {
      return [
        trRow('tr_tv_' + id, 'Сериалы: ' + label, 'tv', {
          genres: genres, dateGte: recentFrom3Y, dateLte: today, without: tvJunk, votes: votesNew || 3
        }),
        trRow('tr_tv_' + id + '_best', 'Лучшие сериалы: ' + label, 'tv', {
          genres: genres, dateGte: y2005, dateLte: today, without: tvJunk, best: true, votes: votesBest || 10
        })
      ];
    }

    function trMoviePair(id, titleNew, titleBest, genres, votesNew, votesBest) {
      return [
        trRow('tr_m_' + id, titleNew, 'movie', {
          genres: genres, dateGte: recentFrom3Y, dateLte: today, without: movieJunk, votes: votesNew || 5
        }),
        trRow('tr_m_' + id + '_best', titleBest, 'movie', {
          genres: genres, dateGte: y2005, dateLte: today, without: movieJunk, best: true, votes: votesBest || 15
        })
      ];
    }

    var pairDrama = trTvPair('drama', 'Мелодрамы и драмы', GENRE.DRAMA + '%7C' + GENRE.SOAP, 3, 12);
    var pairRomcom = trTvPair('romcom', 'Романтические комедии', GENRE.COMEDY, 3, 10);
    var pairFamily = trTvPair('family', 'Семейные саги', GENRE.FAMILY, 2, 5);
    var pairHistory = trTvPair('history', 'Исторические и костюмированные', GENRE.TV_WAR_POLITICS, 2, 5);
    var pairDetective = trTvPair('detective', 'Детективы и интриги', GENRE.MYSTERY + '%7C' + GENRE.CRIME, 3, 10);

    var trTvGenreRows = []
      .concat(pairDrama)
      .concat(pairRomcom)
      .concat(pairFamily)
      .concat(pairHistory)
      .concat(pairDetective);

    var pairMeloM = trMoviePair('melo', 'Мелодрамы', 'Лучшие мелодрамы', GENRE.MELODRAMA, 5, 15);
    var trMovieGenreRows = []
      .concat(pairMeloM)
      .concat(trMoviePair('drama', 'Драмы', 'Лучшие драмы', GENRE.DRAMA, 5, 20))
      .concat(trMoviePair('comedy', 'Комедии', 'Лучшие комедии', GENRE.COMEDY, 5, 15))
      .concat(trMoviePair('family', 'Семейные фильмы', 'Лучшие семейные фильмы', GENRE.FAMILY, 3, 10))
      .concat(trMoviePair('detective', 'Детективы и триллеры', 'Лучшие детективы и триллеры', GENRE.MYSTERY + '%7C' + GENRE.THRILLER, 3, 10));

    cachedTrBlocks = [
      {
        id: 'tr_series_main',
        group: 'main',
        title: 'Турецкие сериалы',
        rows: [
          trRow('tr_new_series', 'Новые турецкие сериалы', 'tv', { dateGte: recentFrom3Y, dateLte: today, without: tvJunk, votes: 5 }),
          trRow('tr_best_series', 'Лучшие турецкие сериалы', 'tv', { dateGte: y2005, dateLte: today, without: tvJunk, best: true, votes: 15 }),
          pairRomcom[1],
          pairDrama[1],
          pairHistory[1]
        ]
      },
      {
        id: 'tr_movies_main',
        group: 'main',
        title: 'Турецкие фильмы',
        rows: [
          trRow('tr_new_movies', 'Новые турецкие фильмы', 'movie', { dateGte: recentFrom3Y, dateLte: today, without: movieJunk, votes: 5 }),
          trRow('tr_best_movies', 'Лучшие турецкие фильмы', 'movie', { dateGte: y2005, dateLte: today, without: movieJunk, best: true, votes: 20 }),
          pairMeloM[1]
        ]
      },
      {
        id: 'tr_genres_tv',
        group: 'tv',
        isGenreBlock: true,
        title: 'Турецкие сериалы по жанрам',
        rows: trTvGenreRows
      },
      {
        id: 'tr_genres_movie',
        group: 'movies',
        isGenreBlock: true,
        title: 'Турецкие фильмы по жанрам',
        rows: trMovieGenreRows
      }
    ];

    return cachedTrBlocks;
  }

  function getBlocksForScope(scope) {
    if (scope === 'world') return getWorldBlocksConfig();
    if (scope === 'tr') return getTrBlocksConfig();
    return getRuBlocksConfig();
  }

  // --- Реестр всех рядов и раздел «Комбинация» ---

  function getTagForBlock(scope, block) {
    if (scope === 'world') return '[Мир]';
    if (scope === 'tr') return '[Турция]';
    if (block && block.id === 'ru_soviet') return '[СССР]';
    return '[Наше]';
  }

  function getAllRowsIndex() {
    var map = {};
    var scopes = ['ru', 'world', 'tr'];
    for (var s = 0; s < scopes.length; s++) {
      var scope = scopes[s];
      var blocks = getBlocksForScope(scope);
      for (var i = 0; i < blocks.length; i++) {
        var block = blocks[i];
        var tag = getTagForBlock(scope, block);
        for (var j = 0; j < block.rows.length; j++) {
          var row = block.rows[j];
          if (!map[row.id]) {
            map[row.id] = {
              row: row,
              tag: tag,
              labeledTitle: row.title + ' ' + tag,
              blockTitle: block.title,
              scope: scope
            };
          }
        }
      }
    }
    return map;
  }

  function getCustomComboRowIds() {
    var index = getAllRowsIndex();
    var saved = null;
    try {
      saved = Lampa.Storage.get(PLUGIN_ID + '_combo_rows', null);
      if (typeof saved === 'string') saved = JSON.parse(saved);
    } catch (e) {
      saved = null;
    }

    if (!Array.isArray(saved) || !saved.length) {
      return DEFAULT_COMBO_ROWS.slice();
    }

    var out = [];
    var seen = {};
    for (var i = 0; i < saved.length; i++) {
      var id = mapLegacyRowId(saved[i]);
      if (index[id] && !seen[id]) {
        seen[id] = true;
        out.push(id);
      }
    }
    return out.length ? out : DEFAULT_COMBO_ROWS.slice();
  }

  function saveCustomComboRowIds(ids) {
    try {
      Lampa.Storage.set(PLUGIN_ID + '_combo_rows', ids);
    } catch (e) {
      logWarn('saveCustomComboRowIds', e);
    }
  }

  function migrateLegacyDataIfNeeded() {
    try {
      var saved = Lampa.Storage.get(PLUGIN_ID + '_combo_rows', null);
      if (typeof saved === 'string') saved = JSON.parse(saved);
      if (arraysEqual(saved, LEGACY_V44_COMBO_ROWS)) {
        saveCustomComboRowIds(DEFAULT_COMBO_ROWS.slice());
      } else if (Array.isArray(saved)) {
        var mapped = saved.map(mapLegacyRowId);
        if (!arraysEqual(saved, mapped)) saveCustomComboRowIds(mapped);
      }

      var trOrder = Lampa.Storage.get(getOrderStorageKey('tr'), null);
      if (typeof trOrder === 'string') trOrder = JSON.parse(trOrder);
      if (Array.isArray(trOrder)) {
        var mappedTr = trOrder.map(mapLegacyRowId);
        if (!arraysEqual(trOrder, mappedTr)) saveMainOrder('tr', mappedTr);
      }

      var bp = Lampa.Storage.get(PLUGIN_ID + '_best_position', 'default');
      if (bp === 'section_end' || bp === 'global_end') {
        Lampa.Storage.set(PLUGIN_ID + '_best_position', 'best_end');
      } else if (bp === 'section_start' || bp === 'global_start') {
        Lampa.Storage.set(PLUGIN_ID + '_best_position', 'best_start');
      }
    } catch (e) {}
  }

  function cloneLabeledRow(entry) {
    return {
      id: entry.row.id,
      title: entry.labeledTitle,
      endpoint: entry.row.endpoint,
      isBest: entry.row.isBest,
      excludeRuTr: entry.row.excludeRuTr,
      requireRuLoc: entry.row.requireRuLoc,
      isWorldAnimation: entry.row.isWorldAnimation
    };
  }

  function buildPartsForCombo(presetId, includeWatching) {
    var index = getAllRowsIndex();
    var batch = createScreenBatch();
    var parts = [];

    if (includeWatching && getBool('show_watching_now', true) && getWatchingList().length > 0) {
      parts.push(makeWatchingNowPart());
    }

    var rowIds;
    if (presetId === 'default') {
      rowIds = getCustomComboRowIds();
    } else {
      var preset = findComboPreset(presetId);
      if (preset) {
        var enabledPresetRows = preset.rows.filter(function (id) {
          return getBool('row_' + id, true);
        });
        rowIds = enabledPresetRows.length ? enabledPresetRows : preset.rows.slice();
      } else {
        rowIds = getCustomComboRowIds();
      }
    }

    for (var i = 0; i < rowIds.length; i++) {
      var entry = index[rowIds[i]];
      if (!entry) continue;
      parts.push(makeTmdbPart(cloneLabeledRow(entry), batch));
    }

    if (!parts.length) {
      for (var k = 0; k < DEFAULT_COMBO_ROWS.length; k++) {
        var defEntry = index[DEFAULT_COMBO_ROWS[k]];
        if (defEntry) parts.push(makeTmdbPart(cloneLabeledRow(defEntry), batch));
      }
    }
    return parts;
  }

  // --- Порядок рядов для главных страниц («Наше кино», «Мир», «Турецкое») ---

  function getMainRowsMap(scope) {
    var blocks = getBlocksForScope(scope);
    var map = {};
    var defaultOrder = [];

    for (var i = 0; i < blocks.length; i++) {
      var block = blocks[i];
      if (block.group !== 'main' && !block.inMain) continue;
      for (var j = 0; j < block.rows.length; j++) {
        var row = block.rows[j];
        if (!map[row.id]) {
          map[row.id] = {
            row: row,
            blockId: block.id,
            blockTitle: block.title,
            isBest: !!row.isBest
          };
          defaultOrder.push(row.id);
        }
      }
    }
    return { map: map, defaultOrder: defaultOrder };
  }

  function getOrderStorageKey(scope) {
    return PLUGIN_ID + '_order_' + scope;
  }

  function hasCustomMainOrder(scope) {
    try {
      var saved = Lampa.Storage.get(getOrderStorageKey(scope), null);
      if (typeof saved === 'string') saved = JSON.parse(saved);
      return Array.isArray(saved) && saved.length > 0;
    } catch (e) {
      return false;
    }
  }

  function getSavedMainOrder(scope) {
    var data = getMainRowsMap(scope);
    var map = data.map;
    var defaultOrder = data.defaultOrder;
    var saved = null;

    try {
      saved = Lampa.Storage.get(getOrderStorageKey(scope), null);
      if (typeof saved === 'string') saved = JSON.parse(saved);
    } catch (e) {
      saved = null;
    }

    if (!Array.isArray(saved) || !saved.length) return defaultOrder.slice();

    var result = [];
    var seen = {};
    for (var i = 0; i < saved.length; i++) {
      var id = mapLegacyRowId(saved[i]);
      if (map[id] && !seen[id]) {
        seen[id] = true;
        result.push(id);
      }
    }
    for (var j = 0; j < defaultOrder.length; j++) {
      var defId = defaultOrder[j];
      if (!seen[defId]) {
        seen[defId] = true;
        result.push(defId);
      }
    }
    return result;
  }

  function saveMainOrder(scope, order) {
    try {
      Lampa.Storage.set(getOrderStorageKey(scope), order);
    } catch (e) {
      logWarn('saveMainOrder', e);
    }
  }

  function isRussianItem(item) {
    if (!item) return false;
    if (item.original_language === 'ru') return true;
    if (Array.isArray(item.origin_country)) {
      if (item.origin_country.indexOf('RU') !== -1 || item.origin_country.indexOf('SU') !== -1) {
        return true;
      }
    }
    return false;
  }

  function isTurkishItem(item) {
    if (!item) return false;
    if (item.original_language === 'tr') return true;
    if (Array.isArray(item.origin_country) && item.origin_country.indexOf('TR') !== -1) {
      return true;
    }
    return false;
  }

  function hasCyrillic(str) {
    return typeof str === 'string' && /[а-яё]/i.test(str);
  }

  function filterCards(results, excludeRuTr, requireRuLoc, isWorldAnimation) {
    if (!Array.isArray(results)) return [];
    var base = excludeRuTr
      ? results.filter(function (item) { return item && !isRussianItem(item) && !isTurkishItem(item); })
      : results;

    if (isWorldAnimation && getBool('exclude_anime', true)) {
      base = base.filter(function (item) {
        return item && item.original_language !== 'ja';
      });
    }

    if (requireRuLoc) {
      var strictRu = base.filter(function (item) {
        if (!item || !item.poster_path) return false;
        var title = item.title || item.name || '';
        return hasCyrillic(title) && hasCyrillic(item.overview);
      });
      if (strictRu.length >= 3) return strictRu;

      var softRu = base.filter(function (item) {
        if (!item || !item.poster_path) return false;
        var title = item.title || item.name || '';
        return hasCyrillic(title) || hasCyrillic(item.overview);
      });
      return softRu;
    }

    var strict = base.filter(function (item) {
      return !!(item && item.poster_path && typeof item.overview === 'string' && item.overview.trim().length > 0);
    });
    if (strict.length >= 5) return
