(function () {
  'use strict';

  var PLUGIN_ID = 'ru_only_main';
  var PLUGIN_VER = 'v44';
  var CACHE_TTL_MS = 15 * 60 * 1000; // 15 минут
  var MAX_CONCURRENT = 6;

  var initialized = false;
  var currentMode = 'ru'; // 'combo', 'ru', 'world', 'tr', 'standard'
  var pendingMode = null;
  var lastRenderedMode = null;
  var isModalOpen = false;
  var lastModalAt = 0;
  var lastAutoReloadAt = 0;
  var settingsDirty = false;

  var lastOpenedCard = null;
  var lastTouchedCard = null;
  var lastTouchedCardEl = null;
  var lastTouchedAt = 0;

  var responseCache = {};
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

  var DEFAULT_COMBO_ROWS = [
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

  function createCountdown(seconds, onTick, onFinish, checkAlive) {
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
    }

    return { stop: stop };
  }

  function getStartMode() {
    try {
      var val = Lampa.Storage.get(PLUGIN_ID + '_start_mode', 'ask');
      if (
        val === 'combo' ||
        val === 'ru' ||
        val === 'world' ||
        val === 'tr' ||
        val === 'standard' ||
        val === 'ask'
      ) {
        return val;
      }
    } catch (e) {
      logWarn('getStartMode', e);
    }
    return 'ask';
  }

  function getBestPosition() {
    try {
      var val = Lampa.Storage.get(PLUGIN_ID + '_best_position', 'default');
      if (
        val === 'default' ||
        val === 'section_end' ||
        val === 'section_start' ||
        val === 'global_end' ||
        val === 'global_start'
      ) {
        return val;
      }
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

  function compactCard(card, torrent) {
    if (!card || !card.id) return null;
    var isTv = !!(card.media_type === 'tv' || card.first_air_date || card.name || card.original_name || card.number_of_seasons);
    var res = {
      id: card.id,
      media_type: isTv ? 'tv' : 'movie',
      source: card.source || 'tmdb',
      title: card.title || card.name || '',
      name: card.name || card.title || '',
      original_title: card.original_title || card.original_name || '',
      original_name: card.original_name || card.original_title || '',
      poster_path: card.poster_path || '',
      backdrop_path: card.backdrop_path || '',
      overview: card.overview || '',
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

    var clean = compactCard(card, torrent || existingTorrent);
    if (!clean) return;

    removeFromWatched(clean);

    var list = existingList.filter(function (item) { return getCardKey(item) !== key; });
    list.unshift(clean);
    if (list.length > 30) list = list.slice(0, 30);
    setWatchingList(list);
  }

  function toggleWatching(card) {
    var clean = compactCard(card, null);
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
    var clean = compactCard(card, null);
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
        source: card.source || 'tmdb',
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

  // --- Полноэкранный источник для списков «Смотрю сейчас» и «Просмотрено» ---

  function registerCustomApiSource() {
    try {
      if (!window.Lampa || !Lampa.Api || !Lampa.Api.sources) return;
      Lampa.Api.sources[PLUGIN_ID] = {
        list: function (params, oncomplite) {
          var list = [];
          if (params && params.url === 'watching') {
            list = getWatchingList().map(function (item) {
              var copy = compactCard(item, item._ru_torrent);
              if (copy) copy._ru_watching_row = true;
              return copy;
            }).filter(Boolean);
          } else if (params && params.url === 'watched') {
            list = getWatchedList().map(function (item) {
              var copy = compactCard(item, null);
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
        }
      };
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
      var countdown = null;

      Lampa.Select.show({
        title: baseTitle + ' (' + autoLabel + ' через 5с)',
        items: items,
        _ru_custom_select: true,
        onSelect: function (item) {
          if (countdown) countdown.stop();

          if (item.action === 'torrent') {
            if (!openSavedTorrent(card._ru_torrent, card)) openCardFullForced(card);
          } else if (item.action === 'watched') {
            toggleWatched(card);
            settingsDirty = true;
            refreshActiveWatchingView();
          } else if (item.action === 'remove') {
            removeFromWatching(card);
            settingsDirty = true;
            if (Lampa.Noty) Lampa.Noty.show('Убрано из «Смотрю сейчас»: ' + baseTitle);
            refreshActiveWatchingView();
          } else if (item.action === 'card') {
            openCardFullForced(card);
          }
        },
        onBack: function () {
          if (countdown) countdown.stop();
          backToController('content');
        }
      });

      countdown = createCountdown(
        5,
        function (left) {
          if (typeof window.$ === 'function') {
            $('.selectbox__title').text(baseTitle + ' (' + autoLabel + ' через ' + left + 'с)');
          }
        },
        function () {
          closeSelectOnly();
          if (hasTorrent) {
            if (!openSavedTorrent(card._ru_torrent, card)) openCardFullForced(card);
          } else {
            openCardFullForced(card);
          }
        },
        function () {
          return typeof window.$ !== 'function' || $('.selectbox').length > 0;
        }
      );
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

      if (active && active.component === 'category_full' && active.source === PLUGIN_ID) {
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
        try {
          var ctrl = Lampa.Controller && typeof Lampa.Controller.enabled === 'function'
            ? Lampa.Controller.enabled()
            : null;
          var inSettings = ctrl && (ctrl.name === 'settings' || ctrl.name === 'settings_component');

          var active = Lampa.Activity && typeof Lampa.Activity.active === 'function'
            ? Lampa.Activity.active()
            : null;

          var isOurGrid = !!(active && active.component === 'category_full' && active.source === PLUGIN_ID);
          var isCardMenu = isCardContextMenu(params);

          if (
            !inSettings &&
            params &&
            Array.isArray(params.items) &&
            !params._ru_custom_select &&
            (isCardMenu || isOurGrid)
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

              if (isOurGrid && active.url === 'watching') {
                extraItems.push({
                  title: 'Открыть карточку фильма',
                  _ru_grid_action: 'open_card',
                  _ru_card: card
                });
              }

              var baseTitle = params.title || getCardTitle(card);
              var origOnSelect = params.onSelect;
              var origOnBack = params.onBack;
              var origOnCheck = params.onCheck;

              params = Object.assign({}, params, {
                _ru_custom_select: true,
                title: baseTitle + ' (торренты через 5с)',
                items: extraItems.concat(params.items),
                onSelect: function (item) {
                  if (countdown) countdown.stop();

                  if (item && item._ru_grid_action) {
                    if (item._ru_grid_action === 'search_torrents') {
                      openTorrentSearchForCard(item._ru_card);
                    } else if (item._ru_grid_action === 'toggle_watched') {
                      toggleWatched(item._ru_card);
                      settingsDirty = true;
                      refreshActiveWatchingView();
                    } else if (item._ru_grid_action === 'toggle_watching') {
                      toggleWatching(item._ru_card);
                      settingsDirty = true;
                      refreshActiveWatchingView();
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
                  if (typeof window.$ === 'function') {
                    $('.selectbox__title').text(baseTitle);
                  }
                  if (typeof origOnCheck === 'function') {
                    return origOnCheck.apply(this, arguments);
                  }
                },
                onBack: function () {
                  if (countdown) countdown.stop();
                  if (typeof origOnBack === 'function') {
                    return origOnBack.apply(this, arguments);
                  }
                }
              });

              countdown = createCountdown(
                5,
                function (left) {
                  if (typeof window.$ === 'function') {
                    $('.selectbox__title').text(baseTitle + ' (торренты через ' + left + 'с)');
                  }
                },
                function () {
                  closeSelectOnly();
                  openTorrentSearchForCard(card);
                },
                function () {
                  return typeof window.$ !== 'function' || $('.selectbox').length > 0;
                }
              );
            }
          }
        } catch (err) {
          if (countdown) countdown.stop();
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
    return {
      id: id,
      title: title,
      endpoint: 'discover/' + media + '?' + q.join('&'),
      isBest: !!opts.best,
      excludeRuTr: !!opts.world,
      requireRuLoc: !!opts.requireRuLoc,
      isWorldAnimation: !!(opts.world && opts.isAnimation)
    };
  }

  function ensureDayCache() {
    var today = formatToday();
    if (cachedDay !== today) {
      cachedDay = today;
      cachedRuBlocks = null;
      cachedWorldBlocks = null;
      cachedTrBlocks = null;
    }
    return today;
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

    var tvRows = []
      .concat(tvPair('scifi', 'Фантастика и фэнтези', GENRE.TV_SCIFI_FANTASY))
      .concat(tvPair('detective', 'Детективы', GENRE.MYSTERY))
      .concat(tvPair('crime', 'Криминал и триллеры', GENRE.CRIME))
      .concat(tvPair('action', 'Боевики и приключения', GENRE.TV_ACTION_ADV))
      .concat(tvPair('comedy', 'Комедии', GENRE.COMEDY))
      .concat(tvPair('drama', 'Драмы и мелодрамы', tvDramaGenre))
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

    var trTvGenreRows = []
      .concat(trTvPair('drama', 'Мелодрамы и драмы', GENRE.DRAMA + '%7C' + GENRE.SOAP, 3, 12))
      .concat(trTvPair('romcom', 'Романтические комедии', GENRE.COMEDY, 3, 10))
      .concat(trTvPair('family', 'Семейные саги', GENRE.FAMILY, 2, 5))
      .concat(trTvPair('history', 'Исторические и костюмированные', GENRE.TV_WAR_POLITICS, 2, 5))
      .concat(trTvPair('detective', 'Детективы и интриги', GENRE.MYSTERY + '%7C' + GENRE.CRIME, 3, 10));

    var trMovieGenreRows = []
      .concat(trMoviePair('melo', 'Мелодрамы', 'Лучшие мелодрамы', GENRE.MELODRAMA, 5, 15))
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
          trRow('tr_main_romcom', 'Сериалы: Романтические комедии', 'tv', { genres: GENRE.COMEDY, dateGte: y2005, dateLte: today, without: tvJunk, best: true, votes: 10 }),
          trRow('tr_main_drama', 'Сериалы: Драмы и мелодрамы', 'tv', { genres: GENRE.DRAMA + '%7C' + GENRE.SOAP, dateGte: y2005, dateLte: today, without: tvJunk, best: true, votes: 15 }),
          trRow('tr_main_history', 'Сериалы: Исторические и костюмированные', 'tv', { genres: GENRE.TV_WAR_POLITICS, dateGte: y2005, dateLte: today, without: tvJunk, best: true, votes: 5 })
        ]
      },
      {
        id: 'tr_movies_main',
        group: 'main',
        title: 'Турецкие фильмы',
        rows: [
          trRow('tr_new_movies', 'Новые турецкие фильмы', 'movie', { dateGte: recentFrom3Y, dateLte: today, without: movieJunk, votes: 5 }),
          trRow('tr_best_movies', 'Лучшие турецкие фильмы', 'movie', { dateGte: y2005, dateLte: today, without: movieJunk, best: true, votes: 20 }),
          trRow('tr_main_melo_m', 'Фильмы: Мелодрамы', 'movie', { genres: GENRE.MELODRAMA, dateGte: y2005, dateLte: today, without: movieJunk, best: true, votes: 15 })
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
      var id = saved[i];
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

  function findComboPreset(presetId) {
    for (var i = 0; i < COMBO_PRESETS.length; i++) {
      if (COMBO_PRESETS[i].id === presetId) return COMBO_PRESETS[i];
    }
    return null;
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
    var screenSeen = {};
    var parts = [];

    if (includeWatching && getBool('show_watching_now', true) && getWatchingList().length > 0) {
      parts.push(makeWatchingNowPart());
    }

    var rowIds;
    if (presetId === 'default') {
      rowIds = getCustomComboRowIds();
    } else {
      var preset = findComboPreset(presetId);
      rowIds = preset ? preset.rows.slice() : getCustomComboRowIds();
    }

    for (var i = 0; i < rowIds.length; i++) {
      var entry = index[rowIds[i]];
      if (!entry) continue;
      parts.push(makeTmdbPart(cloneLabeledRow(entry), screenSeen));
    }

    if (!parts.length) {
      for (var k = 0; k < DEFAULT_COMBO_ROWS.length; k++) {
        var defEntry = index[DEFAULT_COMBO_ROWS[k]];
        if (defEntry) parts.push(makeTmdbPart(cloneLabeledRow(defEntry), screenSeen));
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
        map[row.id] = {
          row: row,
          blockId: block.id,
          blockTitle: block.title,
          isBest: !!row.isBest
        };
        defaultOrder.push(row.id);
      }
    }
    return { map: map, defaultOrder: defaultOrder };
  }

  function getOrderStorageKey(scope) {
    return PLUGIN_ID + '_order_' + scope;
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
      var id = saved[i];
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

  function filterCards(results, excludeRuTr, requireRuLoc) {
    if (!Array.isArray(results)) return [];
    var base = excludeRuTr
      ? results.filter(function (item) { return item && !isRussianItem(item) && !isTurkishItem(item); })
      : results;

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
    if (strict.length >= 5) return strict;

    var withPoster = base.filter(function (item) { return !!(item && item.poster_path); });
    return withPoster.length ? withPoster : base;
  }

  function postProcessResults(results, screenSeen, isWorldAnimation) {
    if (!Array.isArray(results)) return [];
    var out = results;

    if (isWorldAnimation && getBool('exclude_anime', true)) {
      out = out.filter(function (item) {
        return item && item.original_language !== 'ja';
      });
    }

    if (getBool('hide_watched', true)) {
      var watchedMap = getWatchedMap();
      out = out.filter(function (item) {
        var key = getCardKey(item);
        return !key || !watchedMap[key];
      });
    }

    if (screenSeen && getBool('hide_duplicates', false)) {
      var unique = [];
      var skipped = [];
      for (var i = 0; i < out.length; i++) {
        var k = getCardKey(out[i]);
        if (!k || !screenSeen[k]) {
          if (k) screenSeen[k] = true;
          unique.push(out[i]);
        } else {
          skipped.push(out[i]);
        }
      }
      if (unique.length < 10 && skipped.length > 0) {
        var need = Math.min(10 - unique.length, skipped.length);
        unique = unique.concat(skipped.slice(0, need));
      }
      out = unique;
    }

    return out;
  }

  function pumpQueue() {
    while (activeRequests < MAX_CONCURRENT && requestQueue.length > 0) {
      var task = requestQueue.shift();
      activeRequests += 1;
      executeTask(task);
    }
  }

  function executeTask(task) {
    var finished = false;
    function done(payload) {
      if (finished) return;
      finished = true;
      activeRequests = Math.max(0, activeRequests - 1);
      try { task.call(payload); } catch (e) { logWarn('task.call', e); }
      pumpQueue();
    }

    try {
      Lampa.Api.sources.tmdb.get(
        task.endpoint,
        { page: 1 },
        function (json) {
          json = json || {};
          var cleaned = filterCards(json.results, task.excludeRuTr, task.requireRuLoc);
          if (cleaned.length > 0) {
            responseCache[task.endpoint] = {
              ts: Date.now(),
              results: cleaned,
              total_pages: json.total_pages || 1
            };
          }
          done({
            title: task.title,
            url: task.endpoint,
            source: 'tmdb',
            results: postProcessResults(cleaned, task.screenSeen, task.isWorldAnimation),
            page: json.page || 1,
            total_pages: json.total_pages || 1
          });
        },
        function () {
          done({ title: task.title, url: task.endpoint, source: 'tmdb', results: [] });
        }
      );
    } catch (e) {
      logWarn('executeTask', e);
      done({ title: task.title, url: task.endpoint, source: 'tmdb', results: [] });
    }
  }

  function makeTmdbPart(row, screenSeen) {
    return function (call) {
      var cached = responseCache[row.endpoint];
      if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
        call({
          title: row.title,
          url: row.endpoint,
          source: 'tmdb',
          results: postProcessResults(cached.results.slice(), screenSeen, !!row.isWorldAnimation),
          page: 1,
          total_pages: cached.total_pages
        });
        return;
      }

      requestQueue.push({
        title: row.title,
        endpoint: row.endpoint,
        excludeRuTr: !!row.excludeRuTr,
        requireRuLoc: !!row.requireRuLoc,
        isWorldAnimation: !!row.isWorldAnimation,
        screenSeen: screenSeen,
        call: call
      });
      pumpQueue();
    };
  }

  function makeWatchingNowPart() {
    return function (call) {
      var list = getWatchingList().map(function (item) {
        var copy = compactCard(item, item._ru_torrent);
        if (copy) copy._ru_watching_row = true;
        return copy;
      }).filter(Boolean);

      call({
        title: 'Смотрю сейчас',
        url: '',
        source: 'tmdb',
        results: list,
        page: 1,
        total_pages: 1
      });
    };
  }

  function buildPartsForScope(scope, subview) {
    var blocks = getBlocksForScope(scope);
    var bestPos = getBestPosition();
    var screenSeen = {};
    var parts = [];

    if (subview === 'main') {
      if (getBool('show_watching_now', true) && getWatchingList().length > 0) {
        parts.push(makeWatchingNowPart());
      }

      var data = getMainRowsMap(scope);
      var order = getSavedMainOrder(scope);
      for (var i = 0; i < order.length; i++) {
        var entry = data.map[order[i]];
        if (!entry) continue;
        if (!getBool('block_' + entry.blockId, true)) continue;
        if (!getBool('row_' + entry.row.id, true)) continue;
        parts.push(makeTmdbPart(entry.row, screenSeen));
      }
    } else {
      for (var b = 0; b < blocks.length; b++) {
        var block = blocks[b];
        if (block.group !== subview) continue;

        var blockRows = [];
        for (var j = 0; j < block.rows.length; j++) {
          var row = block.rows[j];
          if (!getBool('row_' + row.id, true)) continue;
          blockRows.push(row);
        }

        if (block.isGenreBlock && bestPos !== 'default') {
          var reg = blockRows.filter(function (r) { return !r.isBest; });
          var bst = blockRows.filter(function (r) { return r.isBest; });
          blockRows = (bestPos === 'section_start' || bestPos === 'global_start')
            ? bst.concat(reg)
            : reg.concat(bst);
        }

        for (var k = 0; k < blockRows.length; k++) {
          parts.push(makeTmdbPart(blockRows[k], screenSeen));
        }
      }
    }

    if (!parts.length && blocks.length && blocks[0].rows.length) {
      parts.push(makeTmdbPart(blocks[0].rows[0], screenSeen));
    }
    return parts;
  }

  function getTitleForMode(mode) {
    var titles = {
      'combo': 'Моя комбинация',
      'combo_romance': 'Комбинация: Романтика',
      'combo_scifi_action': 'Комбинация: Фантастика, триллеры и приключения',
      'combo_thriller_drama': 'Комбинация: Триллеры, детективы и драмы',
      'combo_comedy': 'Комбинация: Комедии и лёгкое кино',
      'combo_family': 'Комбинация: Семейный и детский',
      'combo_golden': 'Комбинация: Золотой фонд',
      'ru': 'Наше кино',
      'ru_movies': 'Наше кино: Фильмы (жанры)',
      'ru_tv': 'Наше кино: Сериалы (жанры)',
      'ru_soviet': 'Советское кино',
      'world': 'Мир',
      'world_movies': 'Мир: Фильмы (жанры)',
      'world_tv': 'Мир: Сериалы (жанры)',
      'world_classic': 'Мировая классика',
      'tr': 'Турецкое',
      'tr_tv': 'Турецкие сериалы (жанры)',
      'tr_movies': 'Турецкие фильмы (жанры)',
      'standard': 'Главная'
    };
    return titles[mode] || 'Главная';
  }

  function reloadMain(mode, pushNew) {
    try {
      requestQueue = [];
      pendingMode = mode;
      if (mode === 'combo' || mode === 'ru' || mode === 'world' || mode === 'tr' || mode === 'standard') {
        currentMode = mode;
      }
      patchMainScreen();

      var activityParams = {
        url: '',
        title: getTitleForMode(mode),
        component: 'main',
        source: 'tmdb',
        page: 1,
        ru_mode: mode,
        ru_ts: Date.now()
      };

      var active = Lampa.Activity && typeof Lampa.Activity.active === 'function'
        ? Lampa.Activity.active()
        : null;

      if (!pushNew && active && active.component === 'main' && typeof Lampa.Activity.replace === 'function') {
        Lampa.Activity.replace(activityParams);
      } else if (Lampa.Activity && typeof Lampa.Activity.push === 'function') {
        Lampa.Activity.push(activityParams);
      }
    } catch (e) {
      logWarn('reloadMain', e);
    }
  }

  function getTargetStartMode() {
    var sm = getStartMode();
    if (sm === 'combo' || sm === 'standard' || sm === 'world' || sm === 'tr') return sm;
    return 'ru';
  }

  function applyDirtySettings() {
    if (!settingsDirty) return;
    try {
      var active = Lampa.Activity && typeof Lampa.Activity.active === 'function'
        ? Lampa.Activity.active()
        : null;

      if (!active || active.component === 'main') {
        settingsDirty = false;
        var targetMode = (active && active.ru_mode) ? active.ru_mode : getTargetStartMode();
        setTimeout(function () { reloadMain(targetMode, false); }, 150);
      }
    } catch (e) {
      logWarn('applyDirtySettings', e);
    }
  }

  function ensureCustomMainIfNeeded() {
    try {
      var sm = getStartMode();
      if (sm !== 'combo' && sm !== 'ru' && sm !== 'world' && sm !== 'tr') return;
      if (lastRenderedMode === sm) return;

      var active = Lampa.Activity && typeof Lampa.Activity.active === 'function'
        ? Lampa.Activity.active()
        : null;

      if (active && active.ru_mode) return;
      if (lastRenderedMode && lastRenderedMode !== 'standard') return;

      var now = Date.now();
      if (now - lastAutoReloadAt < 1500) return;

      if (!active || active.component === 'main') {
        lastAutoReloadAt = now;
        reloadMain(sm, false);
      }
    } catch (e) {
      logWarn('ensureCustomMainIfNeeded', e);
    }
  }

  function patchMainScreen() {
    try {
      if (!window.Lampa || !Lampa.Api || !Lampa.Api.sources || !Lampa.Api.sources.tmdb) return;
      var tmdb = Lampa.Api.sources.tmdb;
      if (tmdb._ruMainPatched) return;
      tmdb._ruMainPatched = true;

      var originalMain = tmdb.main;
      tmdb.main = function (params, oncomplite, onerror) {
        var active = Lampa.Activity && typeof Lampa.Activity.active === 'function'
          ? Lampa.Activity.active()
          : null;

        var explicitMode = (params && params.ru_mode) || pendingMode || (active && active.ru_mode);
        pendingMode = null;

        var startMode = getStartMode();
        var mode = explicitMode || (startMode === 'ask' ? currentMode : startMode);

        if (mode === 'standard' && typeof originalMain === 'function') {
          lastRenderedMode = 'standard';
          return originalMain.call(this, params, oncomplite, onerror);
        }

        lastRenderedMode = mode;
        var parts;
        if (mode === 'combo') parts = buildPartsForCombo('default', true);
        else if (mode.indexOf('combo_') === 0) {
          var presetId = mode.slice('combo_'.length);
          parts = buildPartsForCombo(presetId, startMode === mode);
        } else if (mode === 'ru_movies') parts = buildPartsForScope('ru', 'movies');
        else if (mode === 'ru_tv') parts = buildPartsForScope('ru', 'tv');
        else if (mode === 'ru_soviet') parts = buildPartsForScope('ru', 'soviet');
        else if (mode === 'world') parts = buildPartsForScope('world', 'main');
        else if (mode === 'world_movies') parts = buildPartsForScope('world', 'movies');
        else if (mode === 'world_tv') parts = buildPartsForScope('world', 'tv');
        else if (mode === 'world_classic') parts = buildPartsForScope('world', 'classic');
        else if (mode === 'tr') parts = buildPartsForScope('tr', 'main');
        else if (mode === 'tr_tv') parts = buildPartsForScope('tr', 'tv');
        else if (mode === 'tr_movies') parts = buildPartsForScope('tr', 'movies');
        else parts = buildPartsForScope('ru', 'main');

        Lampa.Api.partNext(parts, parts.length, oncomplite, onerror);
      };
    } catch (e) {
      logWarn('patchMainScreen', e);
    }
  }

  function patchActivityPushForWatching() {
    try {
      if (!window.Lampa || !Lampa.Activity || typeof Lampa.Activity.push !== 'function') return;
      if (Lampa.Activity.push._ruWatchingPatched) return;

      var origPush = Lampa.Activity.push;
      var wrappedPush = function (params) {
        try {
          if (
            params &&
            params.component === 'full' &&
            !params._ru_force_full &&
            params.card &&
            params.card._ru_watching_row
          ) {
            openWatchingCardMenu(params.card);
            return;
          }
        } catch (err) {
          logWarn('activityPushIntercept', err);
        }
        return origPush.apply(this, arguments);
      };

      wrappedPush._ruWatchingPatched = true;
      Lampa.Activity.push = wrappedPush;
    } catch (e) {
      logWarn('patchActivityPushForWatching', e);
    }
  }

  function showModeModal() {
    try {
      if (getStartMode() !== 'ask') return;
      var now = Date.now();
      if (isModalOpen || now - lastModalAt < 1500) return;
      if (!window.Lampa || !Lampa.Modal || typeof window.$ !== 'function') return;

      isModalOpen = true;
      lastModalAt = now;

      var closed = false;
      var countdown = null;
      var $html = $(
        '<div class="about">' +
          'Выберите режим главной страницы.<br>' +
          '<span class="ru-mode-countdown" style="opacity:0.75;">Автовыбор «Наше кино» через 5 сек...</span>' +
          '<div style="opacity:0.4;font-size:0.8em;margin-top:0.5em;">Торшер • ' + PLUGIN_VER + '</div>' +
        '</div>'
      );

      function applyMode(newMode) {
        if (closed) return;
        closed = true;
        isModalOpen = false;
        if (countdown) countdown.stop();
        var needReload = lastRenderedMode !== newMode;
        currentMode = newMode;
        try { Lampa.Modal.close(); } catch (e) {}
        if (needReload) reloadMain(newMode, false);
      }

      Lampa.Modal.open({
        title: 'Торшер — главная страница',
        html: $html,
        size: 'small',
        buttons_position: 'outside',
        buttons: [
          { name: 'Комбинация', onSelect: function () { applyMode('combo'); } },
          { name: 'Наше кино', onSelect: function () { applyMode('ru'); } },
          { name: 'Мир', onSelect: function () { applyMode('world'); } },
          { name: 'Турецкое', onSelect: function () { applyMode('tr'); } },
          { name: 'Стандарт', onSelect: function () { applyMode('standard'); } }
        ],
        onBack: function () { applyMode('ru'); }
      });

      countdown = createCountdown(
        5,
        function (left) {
          $html.find('.ru-mode-countdown').text('Автовыбор «Наше кино» через ' + left + ' сек...');
        },
        function () { applyMode('ru'); }
      );
    } catch (e) {
      logWarn('showModeModal', e);
      isModalOpen = false;
    }
  }

  function handleAppResume() {
    try {
      var sm = getStartMode();
      var active = Lampa.Activity && typeof Lampa.Activity.active === 'function'
        ? Lampa.Activity.active()
        : null;

      if (active && active.component !== 'main') return;
      if (sm === 'ask') setTimeout(showModeModal, 300);
      else if (sm === 'combo' || sm === 'ru' || sm === 'world' || sm === 'tr') setTimeout(ensureCustomMainIfNeeded, 300);
    } catch (e) {
      logWarn('handleAppResume', e);
    }
  }

  // --- Кнопки в карточке фильма ---

  function updateToggleBtn($btn, active, activeText, inactiveText) {
    $btn.find('span').text(active ? activeText : inactiveText);
    $btn.toggleClass('ru-is-active', !!active);
  }

  function injectCardButtons(e) {
    try {
      if (!e || !e.data || !e.data.movie || !e.object || !e.object.activity) return;
      var card = e.data.movie;
      lastOpenedCard = card;

      var $render = e.object.activity.render();
      if (!$render || !$render.length || $render.find('.button--ru-watched').length) return;

      var $buttons = $render.find('.full-start-new__buttons, .full-start__buttons').first();
      if (!$buttons.length) return;

      var eyeIcon =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
      var checkIcon =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
        '<polyline points="20 6 9 17 4 12"></polyline></svg>';
      var listIcon =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line>' +
        '<line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>';

      var $btnWatching = $('<div class="full-start__button selector button--ru-watching">' + eyeIcon + '<span></span></div>');
      var $btnWatched = $('<div class="full-start__button selector button--ru-watched">' + checkIcon + '<span></span></div>');
      var $btnWatchedList = $('<div class="full-start__button selector button--ru-watched-list">' + listIcon + '<span>Список просмотренного</span></div>');

      updateToggleBtn($btnWatching, isCardWatching(card), 'Смотрю ✓', 'Смотрю');
      updateToggleBtn($btnWatched, isCardWatched(card), 'Просмотрено ✓', 'Просмотрено');

      $btnWatching.on('hover:enter', function () {
        var nowWatching = toggleWatching(card);
        updateToggleBtn($btnWatching, nowWatching, 'Смотрю ✓', 'Смотрю');
        updateToggleBtn($btnWatched, isCardWatched(card), 'Просмотрено ✓', 'Просмотрено');
        settingsDirty = true;
      });

      $btnWatched.on('hover:enter', function () {
        var nowWatched = toggleWatched(card);
        updateToggleBtn($btnWatched, nowWatched, 'Просмотрено ✓', 'Просмотрено');
        updateToggleBtn($btnWatching, isCardWatching(card), 'Смотрю ✓', 'Смотрю');
        settingsDirty = true;
      });

      $btnWatchedList.on('hover:enter', function () {
        openFullScreenList('watched', 'Просмотрено');
      });

      var $book = $buttons.find('.button--book').first();
      if ($book.length) {
        $book.after($btnWatching);
        $btnWatching.after($btnWatched);
      } else {
        $buttons.append($btnWatching, $btnWatched);
      }
      $buttons.append($btnWatchedList);
    } catch (err) {
      logWarn('injectCardButtons', err);
    }
  }

  function resolveCurrentCard(candidate) {
    if (candidate && candidate.id) return candidate;
    try {
      var active = Lampa.Activity && typeof Lampa.Activity.active === 'function' ? Lampa.Activity.active() : null;
      if (active && active.card && active.card.id) return active.card;
      if (active && active.movie && active.movie.id) return active.movie;
    } catch (e) {}
    return lastOpenedCard;
  }

  function markCardAsWatching(candidate, torrent) {
    try {
      var card = resolveCurrentCard(candidate);
      if (card && card.id) {
        addToWatching(card, torrent);
        settingsDirty = true;
      }
    } catch (err) {
      logWarn('markCardAsWatching', err);
    }
  }

  function wrapMethod(obj, methodName, onCall) {
    try {
      if (!obj || typeof obj[methodName] !== 'function' || obj[methodName]._ruWrapped) return;
      var orig = obj[methodName];
      var wrapped = function () {
        try { onCall(arguments); } catch (err) { logWarn('wrap:' + methodName, err); }
        return orig.apply(this, arguments);
      };
      wrapped._ruWrapped = true;
      obj[methodName] = wrapped;
    } catch (e) {
      logWarn('wrapMethod:' + methodName, e);
    }
  }

  function extractCardFromArgs(args) {
    if (!args || !args.length) return null;
    for (var i = 0; i < args.length; i++) {
      var a = args[i];
      if (!a || typeof a !== 'object') continue;
      if (a.id && (a.title || a.name || a.original_title || a.original_name || a.poster_path)) return a;
      if (a.movie && a.movie.id) return a.movie;
      if (a.card && a.card.id) return a.card;
    }
    return null;
  }

  function extractTorrentFromArgs(args, isAndroid) {
    if (!args || !args.length) return null;
    for (var i = 0; i < args.length; i++) {
      var a = args[i];
      if (typeof a === 'string' && (a.indexOf('magnet:') === 0 || a.indexOf('.torrent') !== -1 || a.indexOf('http') === 0)) {
        return { Link: a, MagnetUri: a.indexOf('magnet:') === 0 ? a : '', _android: !!isAndroid };
      }
      if (a && typeof a === 'object' && (a.MagnetUri || a.Link || a.Hash || a.hash || a.magnet || a.link)) {
        var t = compactTorrent(a);
        if (t && isAndroid) t._android = true;
        return t;
      }
    }
    return null;
  }

  function patchTorrentDownloadHooks() {
    try {
      if (window.Lampa && Lampa.Torrent) {
        ['start', 'open', 'download', 'add'].forEach(function (fn) {
          wrapMethod(Lampa.Torrent, fn, function (args) {
            markCardAsWatching(extractCardFromArgs(args), extractTorrentFromArgs(args, false));
          });
        });
      }
      if (window.Lampa && Lampa.Android) {
        wrapMethod(Lampa.Android, 'openTorrent', function (args) {
          markCardAsWatching(extractCardFromArgs(args), extractTorrentFromArgs(args, true));
        });
        wrapMethod(Lampa.Android, 'openLink', function (args) {
          var url = args && args[0];
          if (typeof url === 'string' && (url.indexOf('magnet:') === 0 || url.indexOf('.torrent') !== -1)) {
            markCardAsWatching(null, { Link: url, MagnetUri: url.indexOf('magnet:') === 0 ? url : '', _android: true });
          }
        });
      }
      if (window.Lampa && Lampa.Listener) {
        Lampa.Listener.follow('torrent', function (e) {
          if (e && (e.type === 'start' || e.type === 'open' || e.type === 'download' || e.type === 'add')) {
            markCardAsWatching(
              e.movie || e.card || (e.data && e.data.movie),
              e.element || e.torrent || (e.data && e.data.element)
            );
          }
        });
      }
    } catch (e) {
      logWarn('patchTorrentDownloadHooks', e);
    }
  }

  function hookPlaybackAndCardEvents() {
    try {
      if (window.Lampa && Lampa.Listener) {
        Lampa.Listener.follow('full', function (e) {
          if (e && e.type === 'complite') injectCardButtons(e);
        });
      }
      if (window.Lampa && Lampa.Player && Lampa.Player.listener) {
        Lampa.Player.listener.follow('start', function (e) {
          markCardAsWatching(e && (e.card || e.movie || (e.data && e.data.card)), null);
        });
      }
      if (window.Lampa && Lampa.Favorite && Lampa.Favorite.listener) {
        Lampa.Favorite.listener.follow('add', function (e) {
          if (e && e.where === 'history') markCardAsWatching(e.card, null);
        });
      }

      patchTorrentDownloadHooks();
      patchActivityPushForWatching();
      hookCardTouchTracking();
      patchSelectForGridContextMenu();
    } catch (e) {
      logWarn('hookPlaybackAndCardEvents', e);
    }
  }

  function hookAppEvents() {
    try {
      document.addEventListener('resume', handleAppResume, false);
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) handleAppResume();
      });
      window.addEventListener('pageshow', function (e) {
        if (e && e.persisted) handleAppResume();
      });

      if (window.Lampa && Lampa.Listener) {
        Lampa.Listener.follow('activity', function (e) {
          try {
            if (e && (e.type === 'start' || e.type === 'back') && e.component === 'main') {
              var sm = getStartMode();
              if (settingsDirty) applyDirtySettings();
              else if (sm === 'combo' || sm === 'ru' || sm === 'world' || sm === 'tr') {
                setTimeout(ensureCustomMainIfNeeded, 200);
              }
            }
          } catch (err) {
            logWarn('activityListener', err);
          }
        });
        Lampa.Listener.follow('settings', function (e) {
          if (e && e.type === 'close') applyDirtySettings();
        });
      }

      if (window.Lampa && Lampa.Settings && Lampa.Settings.listener) {
        Lampa.Settings.listener.follow('close', applyDirtySettings);
      }

      if (window.Lampa && Lampa.Controller && Lampa.Controller.listener) {
        Lampa.Controller.listener.follow('toggle', function (e) {
          try {
            if (!settingsDirty || !e || !e.name) return;
            var stayInSettings =
              e.name === 'settings' ||
              e.name === 'settings_component' ||
              e.name === 'select' ||
              e.name === 'modal';
            if (!stayInSettings) applyDirtySettings();
          } catch (err) {
            logWarn('controllerToggle', err);
          }
        });
      }
    } catch (e) {
      logWarn('hookAppEvents', e);
    }
  }

  // --- Боковое меню «Торшер» (сразу под «Главной») ---

  function backToController(controllerName) {
    try {
      if (Lampa.Controller && typeof Lampa.Controller.toggle === 'function') {
        Lampa.Controller.toggle(controllerName || 'settings_component');
      }
    } catch (e) {
      logWarn('backToController', e);
    }
  }

  function backToSettings() {
    backToController('settings_component');
  }

  function openComboMenuSelect() {
    try {
      if (!window.Lampa || !Lampa.Select) {
        reloadMain('combo', true);
        return;
      }

      var customCount = getCustomComboRowIds().length;
      var items = [
        {
          title: 'Моя комбинация',
          subtitle: 'Настраиваемая витрина (' + customCount + ' рядов)',
          mode: 'combo',
          selected: true
        }
      ];

      for (var i = 0; i < COMBO_PRESETS.length; i++) {
        items.push({
          title: COMBO_PRESETS[i].title,
          subtitle: COMBO_PRESETS[i].subtitle,
          mode: COMBO_PRESETS[i].mode
        });
      }

      Lampa.Select.show({
        title: 'Комбинация — выберите вариант',
        _ru_custom_select: true,
        items: items,
        onSelect: function (item) {
          if (item && item.mode) reloadMain(item.mode, true);
        },
        onBack: function () { backToController('menu'); }
      });
    } catch (e) {
      logWarn('openComboMenuSelect', e);
      reloadMain('combo', true);
    }
  }

  function openRuMenuSelect() {
    try {
      if (!window.Lampa || !Lampa.Select) {
        reloadMain('ru', true);
        return;
      }

      Lampa.Select.show({
        title: 'Наше кино — выберите раздел',
        _ru_custom_select: true,
        items: [
          { title: 'Наше кино (главная)', subtitle: 'Новинки, лучшее с 1992 г. и советское (13 рядов)', mode: 'ru', selected: true },
          { title: 'Наше кино: Фильмы (жанры)', subtitle: '11 жанров — новые и лучшие с 1992 г.', mode: 'ru_movies' },
          { title: 'Наше кино: Сериалы (жанры)', subtitle: '7 жанров — новые и лучшие с 1992 г.', mode: 'ru_tv' },
          { title: 'Советское кино (до 1991)', subtitle: 'Фильмы, сериалы, мультфильмы и детское', mode: 'ru_soviet' }
        ],
        onSelect: function (item) {
          if (item && item.mode) reloadMain(item.mode, true);
        },
        onBack: function () { backToController('menu'); }
      });
    } catch (e) {
      logWarn('openRuMenuSelect', e);
      reloadMain('ru', true);
    }
  }

  function openWorldMenuSelect() {
    try {
      if (!window.Lampa || !Lampa.Select) {
        reloadMain('world', true);
        return;
      }

      Lampa.Select.show({
        title: 'Мир — выберите раздел',
        _ru_custom_select: true,
        items: [
          { title: 'Мир (главная)', subtitle: 'Новинки, лучшее с 2000 г. и классика (12 рядов)', mode: 'world', selected: true },
          { title: 'Мир: Фильмы (жанры)', subtitle: '11 жанров — новые и лучшие с 2000 г.', mode: 'world_movies' },
          { title: 'Мир: Сериалы (жанры)', subtitle: '7 жанров — новые и лучшие с 2000 г.', mode: 'world_tv' },
          { title: 'Мировая классика (1960–1999)', subtitle: 'Фильмы, сериалы, мультфильмы и мультсериалы', mode: 'world_classic' },
          { title: 'Стандартная главная Lampa', subtitle: 'Оригинальная витрина Lampa без фильтров', mode: 'standard' }
        ],
        onSelect: function (item) {
          if (item && item.mode) reloadMain(item.mode, true);
        },
        onBack: function () { backToController('menu'); }
      });
    } catch (e) {
      logWarn('openWorldMenuSelect', e);
      reloadMain('world', true);
    }
  }

  function openTrMenuSelect() {
    try {
      if (!window.Lampa || !Lampa.Select) {
        reloadMain('tr', true);
        return;
      }

      Lampa.Select.show({
        title: 'Турецкое — выберите раздел',
        _ru_custom_select: true,
        items: [
          { title: 'Турецкое (главная)', subtitle: 'Сериалы, ромкомы, мелодрамы и фильмы (8 рядов)', mode: 'tr', selected: true },
          { title: 'Турецкие сериалы (жанры)', subtitle: '5 жанров — новые и лучшие с 2005 г.', mode: 'tr_tv' },
          { title: 'Турецкие фильмы (жанры)', subtitle: '5 жанров — мелодрамы, драмы, комедии и др.', mode: 'tr_movies' }
        ],
        onSelect: function (item) {
          if (item && item.mode) reloadMain(item.mode, true);
        },
        onBack: function () { backToController('menu'); }
      });
    } catch (e) {
      logWarn('openTrMenuSelect', e);
      reloadMain('tr', true);
    }
  }

  function findMainMenuAnchor($menuList) {
    var $byAction = $menuList.children('.menu__item[data-action="main"]').first();
    if ($byAction.length) return $byAction;

    var $matched = null;
    $menuList.children('.menu__item').each(function () {
      if ($matched) return;
      var txt = ($(this).find('.menu__text').text() || '').trim().toLowerCase();
      if (txt === 'главная' || txt === 'home' || txt === 'main') {
        $matched = $(this);
      }
    });
    return $matched;
  }

  function buildTorsherMenuDefs() {
    var innerEye =
      '<path d="M7.2 8.2s2.1-2.8 4.8-2.8 4.8 2.8 4.8 2.8-2.1 2.8-4.8 2.8-4.8-2.8-4.8-2.8z" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
      '<circle cx="12" cy="8.2" r="1.3" fill="currentColor" stroke="none"/>';
    var innerCheck =
      '<polyline points="8.3,8.3 10.9,10.9 15.8,5.7" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>';
    var innerPlay =
      '<polygon points="10.1,5.2 15.7,8.2 10.1,11.2" fill="currentColor" stroke="none"/>';
    var innerStar =
      '<polygon points="12,4.6 13.05,7.15 15.8,7.35 13.7,9.15 14.35,11.8 12,10.35 9.65,11.8 10.3,9.15 8.2,7.35 10.95,7.15" fill="currentColor" stroke="none"/>';
    var innerGlobe =
      '<circle cx="12" cy="8.2" r="3.3" fill="none" stroke="currentColor" stroke-width="1.4"/>' +
      '<line x1="8.8" y1="8.2" x2="15.2" y2="8.2" stroke="currentColor" stroke-width="1.2"/>' +
      '<ellipse cx="12" cy="8.2" rx="1.5" ry="3.2" fill="none" stroke="currentColor" stroke-width="1.2"/>';
    var innerMoon =
      '<path d="M14.3 10.2A3.1 3.1 0 1 1 11.4 5.2a2.45 2.45 0 0 0 2.9 5z" fill="currentColor" stroke="none"/>';

    return [
      {
        id: PLUGIN_ID + '_menu_watching',
        title: 'Смотрю сейчас',
        ico: makeTorsherIcon(innerEye),
        onEnter: function () { openFullScreenList('watching', 'Смотрю сейчас'); }
      },
      {
        id: PLUGIN_ID + '_menu_watched',
        title: 'Просмотрено',
        ico: makeTorsherIcon(innerCheck),
        onEnter: function () { openFullScreenList('watched', 'Просмотрено'); }
      },
      {
        id: PLUGIN_ID + '_menu_combo',
        title: 'Комбинация',
        ico: makeTorsherIcon(innerPlay),
        onEnter: openComboMenuSelect
      },
      {
        id: PLUGIN_ID,
        title: 'Наше кино',
        ico: makeTorsherIcon(innerStar),
        onEnter: openRuMenuSelect
      },
      {
        id: PLUGIN_ID + '_menu_world',
        title: 'Мир',
        ico: makeTorsherIcon(innerGlobe),
        onEnter: openWorldMenuSelect
      },
      {
        id: PLUGIN_ID + '_menu_tr',
        title: 'Турецкое',
        ico: makeTorsherIcon(innerMoon),
        onEnter: openTrMenuSelect
      }
    ];
  }

  function addLeftMenuButtons() {
    try {
      if (typeof window.$ !== 'function') return;
      var $menuList = $('.menu .menu__list').eq(0);
      if (!$menuList.length) return;

      var defs = buildTorsherMenuDefs();
      var $anchor = findMainMenuAnchor($menuList);

      if (
        $anchor &&
        $anchor.length &&
        $anchor.next().attr('data-action') === defs[0].id
      ) {
        return;
      }

      var els = [];
      for (var i = 0; i < defs.length; i++) {
        var def = defs[i];
        var $existing = $menuList.children('.menu__item[data-action="' + def.id + '"]').first();
        if ($existing.length) {
          $existing.detach();
          els.push($existing);
        } else {
          var $item = $(
            '<li class="menu__item selector" data-action="' + def.id + '">' +
              '<div class="menu__ico">' + def.ico + '</div>' +
              '<div class="menu__text">' + def.title + '</div>' +
            '</li>'
          );
          $item.on('hover:enter', def.onEnter);
          els.push($item);
        }
      }

      if ($anchor && $anchor.length) {
        var $cursor = $anchor;
        for (var j = 0; j < els.length; j++) {
          $cursor.after(els[j]);
          $cursor = els[j];
        }
      } else {
        for (var k = els.length - 1; k >= 0; k--) {
          $menuList.prepend(els[k]);
        }
      }
    } catch (e) {
      logWarn('addLeftMenuButtons', e);
    }
  }

  // --- Настройки (раздел «Торшер» в правом меню) ---

  function closeSettingsCompletely() {
    try {
      if (Lampa.Settings && typeof Lampa.Settings.close === 'function') {
        Lampa.Settings.close();
        return;
      }
      if (Lampa.Controller && typeof Lampa.Controller.back === 'function') {
        Lampa.Controller.back();
        setTimeout(function () {
          try {
            var enabled = Lampa.Controller.enabled();
            if (enabled && (enabled.name === 'settings' || enabled.name === 'settings_component')) {
              Lampa.Controller.back();
            }
          } catch (e) {}
        }, 50);
      }
    } catch (e) {
      logWarn('closeSettingsCompletely', e);
    }
  }

  function confirmClearWatched() {
    try {
      var list = getWatchedList();
      if (!list.length) {
        if (Lampa.Noty) Lampa.Noty.show('Список просмотренного уже пуст');
        return;
      }
      Lampa.Select.show({
        title: 'Очистить «Просмотрено» (' + list.length + ')?',
        _ru_custom_select: true,
        items: [
          { title: 'Да, очистить весь список', confirm: true },
          { title: 'Отмена', confirm: false, selected: true }
        ],
        onSelect: function (item) {
          if (item.confirm) {
            setWatchedList([]);
            settingsDirty = true;
            if (Lampa.Noty) Lampa.Noty.show('Список просмотренного очищен');
          }
          backToSettings();
        },
        onBack: backToSettings
      });
    } catch (e) {
      logWarn('confirmClearWatched', e);
      backToSettings();
    }
  }

  // --- Настройка «Моей комбинации» ---

  function openComboPresetLoader() {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var items = [
        {
          title: 'Базовая: Наше + Мир (10 рядов)',
          subtitle: 'Новинки, лучшее и мультфильмы без классики',
          rows: DEFAULT_COMBO_ROWS.slice(),
          label: 'Наше + Мир'
        }
      ];

      for (var i = 0; i < COMBO_PRESETS.length; i++) {
        items.push({
          title: COMBO_PRESETS[i].title,
          subtitle: COMBO_PRESETS[i].subtitle,
          rows: COMBO_PRESETS[i].rows.slice(),
          label: COMBO_PRESETS[i].title
        });
      }

      Lampa.Select.show({
        title: 'Загрузить пресет в «Мою комбинацию»',
        _ru_custom_select: true,
        items: items,
        onSelect: function (item) {
          if (item && Array.isArray(item.rows)) {
            saveCustomComboRowIds(item.rows.slice());
            settingsDirty = true;
            if (Lampa.Noty) Lampa.Noty.show('Загружено за основу: ' + item.label);
          }
          backToSettings();
        },
        onBack: backToSettings
      });
    } catch (e) {
      logWarn('openComboPresetLoader', e);
      backToSettings();
    }
  }

  function openComboBlockRowsToggle(block, focusRowId, onBackFn) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var selectedIds = getCustomComboRowIds();
      var items = block.rows.map(function (row) {
        var inCombo = selectedIds.indexOf(row.id) !== -1;
        return {
          title: (inCombo ? '✓ ' : '✗ ') + row.title,
          subtitle: inCombo ? 'В «Моей комбинации»' : 'Не добавлен',
          rowId: row.id,
          inCombo: inCombo,
          selected: row.id === focusRowId
        };
      });

      Lampa.Select.show({
        title: 'В комбинацию: ' + block.title,
        _ru_custom_select: true,
        items: items,
        onSelect: function (item) {
          var current = getCustomComboRowIds();
          var pos = current.indexOf(item.rowId);
          if (pos !== -1) {
            if (current.length <= 1) {
              if (Lampa.Noty) Lampa.Noty.show('В комбинации должен остаться хотя бы 1 ряд');
            } else {
              current.splice(pos, 1);
              saveCustomComboRowIds(current);
              settingsDirty = true;
            }
          } else {
            current.push(item.rowId);
            saveCustomComboRowIds(current);
            settingsDirty = true;
          }
          openComboBlockRowsToggle(block, item.rowId, onBackFn);
        },
        onBack: onBackFn || backToSettings
      });
    } catch (e) {
      logWarn('openComboBlockRowsToggle', e);
      if (typeof onBackFn === 'function') onBackFn();
      else backToSettings();
    }
  }

  function openComboScopeBlocksPicker(scope, scopeTitle) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var blocks = getBlocksForScope(scope);
      var items = blocks.map(function (b) {
        return {
          title: b.title,
          subtitle: 'Рядов: ' + b.rows.length,
          block: b
        };
      });

      Lampa.Select.show({
        title: 'Комбинация: ' + scopeTitle,
        _ru_custom_select: true,
        items: items,
        onSelect: function (item) {
          openComboBlockRowsToggle(item.block, null, function () {
            openComboScopeBlocksPicker(scope, scopeTitle);
          });
        },
        onBack: openComboSourcePicker
      });
    } catch (e) {
      logWarn('openComboScopeBlocksPicker', e);
      openComboSourcePicker();
    }
  }

  function openComboSourcePicker() {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      Lampa.Select.show({
        title: 'Выбрать ряды — источник',
        _ru_custom_select: true,
        items: [
          { title: 'Наше кино', subtitle: 'Новинки, лучшее с 1992 г., СССР и жанры', scope: 'ru' },
          { title: 'Мир', subtitle: 'Новинки, лучшее с 2000 г., классика и жанры', scope: 'world' },
          { title: 'Турецкое', subtitle: 'Сериалы и фильмы с русской локализацией', scope: 'tr' }
        ],
        onSelect: function (item) {
          openComboScopeBlocksPicker(item.scope, item.title);
        },
        onBack: backToSettings
      });
    } catch (e) {
      logWarn('openComboSourcePicker', e);
      backToSettings();
    }
  }

  function moveComboRow(rowId, action) {
    var ids = getCustomComboRowIds();
    var idx = ids.indexOf(rowId);
    if (idx === -1) return { pos: 1, total: ids.length };

    var newIdx = idx;
    if (action === 'top') newIdx = 0;
    else if (action === 'up') newIdx = Math.max(0, idx - 1);
    else if (action === 'down') newIdx = Math.min(ids.length - 1, idx + 1);
    else if (action === 'bottom') newIdx = ids.length - 1;

    if (newIdx !== idx) {
      ids.splice(idx, 1);
      ids.splice(newIdx, 0, rowId);
      saveCustomComboRowIds(ids);
      settingsDirty = true;
    }
    return { pos: newIdx + 1, total: ids.length };
  }

  function openComboRowMoveActions(rowId, rowTitle, pos, total, focusAction) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      Lampa.Select.show({
        title: pos + '/' + total + ' — ' + rowTitle,
        _ru_custom_select: true,
        items: [
          { title: 'На самый верх (1-е место)', action: 'top', selected: focusAction === 'top' },
          { title: 'Поднять выше', action: 'up', selected: focusAction === 'up' },
          { title: 'Опустить ниже', action: 'down', selected: focusAction === 'down' },
          { title: 'В самый низ', action: 'bottom', selected: focusAction === 'bottom' }
        ],
        onSelect: function (item) {
          var res = moveComboRow(rowId, item.action);
          if (item.action === 'up' || item.action === 'down') {
            openComboRowMoveActions(rowId, rowTitle, res.pos, res.total, item.action);
          } else {
            openComboOrderSelect(rowId);
          }
        },
        onBack: function () { openComboOrderSelect(rowId); }
      });
    } catch (e) {
      logWarn('openComboRowMoveActions', e);
      openComboOrderSelect(rowId);
    }
  }

  function openComboOrderSelect(focusRowId) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var index = getAllRowsIndex();
      var ids = getCustomComboRowIds();
      var items = [];

      for (var i = 0; i < ids.length; i++) {
        var entry = index[ids[i]];
        if (!entry) continue;
        items.push({
          title: (i + 1) + '. ' + entry.labeledTitle,
          subtitle: entry.blockTitle,
          rowId: ids[i],
          rowTitle: entry.labeledTitle,
          pos: i + 1,
          selected: ids[i] === focusRowId
        });
      }

      if (!items.length) {
        if (Lampa.Noty) Lampa.Noty.show('Нет рядов в «Моей комбинации»');
        backToSettings();
        return;
      }

      var total = items.length;
      Lampa.Select.show({
        title: 'Порядок рядов: Моя комбинация',
        _ru_custom_select: true,
        items: items,
        onSelect: function (item) {
          openComboRowMoveActions(item.rowId, item.rowTitle, item.pos, total, null);
        },
        onBack: backToSettings
      });
    } catch (e) {
      logWarn('openComboOrderSelect', e);
      backToSettings();
    }
  }

  // --- Настройка категорий и рядов разделов ---

  function openBlocksToggleSelect(title, blocks, focusBlockId) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var items = blocks.map(function (b) {
        var enabled = getBool('block_' + b.id, true);
        return {
          title: (enabled ? '✓ ' : '✗ ') + b.title,
          subtitle: enabled ? 'Категория включена' : 'Скрыта',
          blockId: b.id,
          enabled: enabled,
          selected: b.id === focusBlockId
        };
      });

      Lampa.Select.show({
        title: title,
        _ru_custom_select: true,
        items: items,
        onSelect: function (item) {
          try {
            Lampa.Storage.set(PLUGIN_ID + '_block_' + item.blockId, !item.enabled);
            settingsDirty = true;
          } catch (e) {}
          openBlocksToggleSelect(title, blocks, item.blockId);
        },
        onBack: backToSettings
      });
    } catch (e) {
      logWarn('openBlocksToggleSelect', e);
      backToSettings();
    }
  }

  function openBlockRowsSelect(block, focusRowId, onBackFn) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var items = block.rows.map(function (row) {
        var enabled = getBool('row_' + row.id, true);
        return {
          title: (enabled ? '✓ ' : '✗ ') + row.title,
          subtitle: enabled ? 'Показывается' : 'Скрыт',
          rowId: row.id,
          enabled: enabled,
          selected: row.id === focusRowId
        };
      });

      Lampa.Select.show({
        title: 'Ряды: ' + block.title,
        _ru_custom_select: true,
        items: items,
        onSelect: function (item) {
          try {
            Lampa.Storage.set(PLUGIN_ID + '_row_' + item.rowId, !item.enabled);
            settingsDirty = true;
          } catch (e) {}
          openBlockRowsSelect(block, item.rowId, onBackFn);
        },
        onBack: onBackFn || backToSettings
      });
    } catch (e) {
      logWarn('openBlockRowsSelect', e);
      if (typeof onBackFn === 'function') onBackFn();
      else backToSettings();
    }
  }

  function openRowsByBlockPicker(title, blocks) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var items = blocks.map(function (b) {
        return {
          title: b.title,
          subtitle: 'Рядов: ' + b.rows.length,
          block: b
        };
      });

      Lampa.Select.show({
        title: title,
        _ru_custom_select: true,
        items: items,
        onSelect: function (item) {
          openBlockRowsSelect(item.block, null, function () {
            openRowsByBlockPicker(title, blocks);
          });
        },
        onBack: backToSettings
      });
    } catch (e) {
      logWarn('openRowsByBlockPicker', e);
      backToSettings();
    }
  }

  function getActiveMainRowIds(scope) {
    var data = getMainRowsMap(scope);
    var map = data.map;
    var fullOrder = getSavedMainOrder(scope);
    var activeIds = [];
    for (var i = 0; i < fullOrder.length; i++) {
      var id = fullOrder[i];
      var entry = map[id];
      if (entry && getBool('block_' + entry.blockId, true) && getBool('row_' + id, true)) {
        activeIds.push(id);
      }
    }
    return activeIds;
  }

  function moveRowInOrder(scope, rowId, action) {
    var fullOrder = getSavedMainOrder(scope);
    var activeIds = getActiveMainRowIds(scope);
    var idx = activeIds.indexOf(rowId);
    if (idx === -1) return { pos: 1, total: activeIds.length };

    var newIdx = idx;
    if (action === 'top') newIdx = 0;
    else if (action === 'up') newIdx = Math.max(0, idx - 1);
    else if (action === 'down') newIdx = Math.min(activeIds.length - 1, idx + 1);
    else if (action === 'bottom') newIdx = activeIds.length - 1;

    if (newIdx !== idx) {
      activeIds.splice(idx, 1);
      activeIds.splice(newIdx, 0, rowId);
      var hiddenIds = fullOrder.filter(function (id) { return activeIds.indexOf(id) === -1; });
      saveMainOrder(scope, activeIds.concat(hiddenIds));
      settingsDirty = true;
    }
    return { pos: newIdx + 1, total: activeIds.length };
  }

  function openRowMoveActions(scope, rowId, rowTitle, pos, total, focusAction) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      Lampa.Select.show({
        title: pos + '/' + total + ' — ' + rowTitle,
        _ru_custom_select: true,
        items: [
          { title: 'На самый верх (1-е место)', action: 'top', selected: focusAction === 'top' },
          { title: 'Поднять выше', action: 'up', selected: focusAction === 'up' },
          { title: 'Опустить ниже', action: 'down', selected: focusAction === 'down' },
          { title: 'В самый низ', action: 'bottom', selected: focusAction === 'bottom' }
        ],
        onSelect: function (item) {
          var res = moveRowInOrder(scope, rowId, item.action);
          if (item.action === 'up' || item.action === 'down') {
            openRowMoveActions(scope, rowId, rowTitle, res.pos, res.total, item.action);
          } else {
            openRowOrderSelect(scope, rowId);
          }
        },
        onBack: function () { openRowOrderSelect(scope, rowId); }
      });
    } catch (e) {
      logWarn('openRowMoveActions', e);
      openRowOrderSelect(scope, rowId);
    }
  }

  function openRowOrderSelect(scope, focusRowId) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var map = getMainRowsMap(scope).map;
      var activeIds = getActiveMainRowIds(scope);
      var items = [];

      for (var i = 0; i < activeIds.length; i++) {
        var id = activeIds[i];
        var entry = map[id];
        if (!entry) continue;
        items.push({
          title: (i + 1) + '. ' + entry.row.title,
          subtitle: entry.blockTitle,
          rowId: id,
          rowTitle: entry.row.title,
          pos: i + 1,
          selected: id === focusRowId
        });
      }

      if (!items.length) {
        if (Lampa.Noty) Lampa.Noty.show('Нет включённых рядов для сортировки');
        backToSettings();
        return;
      }

      var scopeLabel = scope === 'world' ? 'Мир' : (scope === 'tr' ? 'Турецкое' : 'Наше кино');
      var total = items.length;
      Lampa.Select.show({
        title: 'Порядок рядов: ' + scopeLabel,
        _ru_custom_select: true,
        items: items,
        onSelect: function (item) {
          openRowMoveActions(scope, item.rowId, item.rowTitle, item.pos, total, null);
        },
        onBack: backToSettings
      });
    } catch (e) {
      logWarn('openRowOrderSelect', e);
      backToSettings();
    }
  }

  function resetAllSettings() {
    try {
      Lampa.Storage.set(PLUGIN_ID + '_start_mode', 'ask');
      Lampa.Storage.set(PLUGIN_ID + '_best_position', 'default');
      Lampa.Storage.set(PLUGIN_ID + '_show_watching_now', true);
      Lampa.Storage.set(PLUGIN_ID + '_hide_watched', true);
      Lampa.Storage.set(PLUGIN_ID + '_hide_duplicates', false);
      Lampa.Storage.set(PLUGIN_ID + '_exclude_anime', true);
      saveCustomComboRowIds(DEFAULT_COMBO_ROWS.slice());
      currentMode = 'ru';

      var allBlocks = getRuBlocksConfig().concat(getWorldBlocksConfig()).concat(getTrBlocksConfig());
      for (var i = 0; i < allBlocks.length; i++) {
        var b = allBlocks[i];
        Lampa.Storage.set(PLUGIN_ID + '_block_' + b.id, true);
        for (var j = 0; j < b.rows.length; j++) {
          Lampa.Storage.set(PLUGIN_ID + '_row_' + b.rows[j].id, true);
        }
      }
      saveMainOrder('ru', getMainRowsMap('ru').defaultOrder);
      saveMainOrder('world', getMainRowsMap('world').defaultOrder);
      saveMainOrder('tr', getMainRowsMap('tr').defaultOrder);
      responseCache = {};
      settingsDirty = true;

      if (Lampa.Noty) Lampa.Noty.show('Настройки и порядок рядов сброшены');
      if (Lampa.Settings && typeof Lampa.Settings.update === 'function') Lampa.Settings.update();
    } catch (e) {
      logWarn('resetAllSettings', e);
    }
  }

  function addSettingsSection() {
    try {
      if (!window.Lampa || !Lampa.SettingsApi) return;

      Lampa.SettingsApi.addComponent({
        component: PLUGIN_ID,
        name: 'Торшер',
        icon: makeTorsherIcon('')
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: {
          name: PLUGIN_ID + '_start_mode',
          type: 'select',
          values: {
            'ask': 'Спрашивать при запуске (5 сек)',
            'combo': 'Всегда «Комбинация»',
            'ru': 'Всегда «Наше кино»',
            'world': 'Всегда «Мир»',
            'tr': 'Всегда «Турецкое»',
            'standard': 'Всегда «Стандарт»'
          },
          default: 'ask'
        },
        field: {
          name: 'Режим при запуске',
          description: 'Какую главную открывать при старте (Торшер ' + PLUGIN_VER + ')'
        },
        onChange: function (value) {
          currentMode = value === 'ask' ? 'ru' : value;
          settingsDirty = true;
        }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: {
          name: PLUGIN_ID + '_best_position',
          type: 'select',
          values: {
            'default': 'По умолчанию (парами)',
            'section_end': 'В конце разделов',
            'section_start': 'В начале разделов',
            'global_end': 'В самом конце',
            'global_start': 'В самом начале'
          },
          default: 'default'
        },
        field: {
          name: 'Расположение «Лучших» в жанрах',
          description: 'Где показывать подборки «Лучшие…» относительно новинок'
        },
        onChange: function () { settingsDirty = true; }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_hide_duplicates', type: 'trigger', default: false },
        field: {
          name: 'Скрывать дубли между рядами',
          description: 'Мягкий антидубль: убирает повторы, оставляя минимум 10 карточек в ряду'
        },
        onChange: function () { settingsDirty = true; }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_exclude_anime', type: 'trigger', default: true },
        field: {
          name: 'Исключать аниме из мультфильмов «Мир»',
          description: 'Убирает японское аниме из мировых мультфильмов и мультсериалов'
        },
        onChange: function () { settingsDirty = true; }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { type: 'title' },
        field: { name: 'Просмотры' }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_show_watching_now', type: 'trigger', default: true },
        field: {
          name: 'Показывать ряд «Смотрю сейчас»',
          description: 'Начатые фильмы и сериалы вверху главной до отметки «Просмотрено»'
        },
        onChange: function () { settingsDirty = true; }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_hide_watched', type: 'trigger', default: true },
        field: {
          name: 'Скрывать просмотренное с главной',
          description: 'Убирать отмеченные кнопкой «Просмотрено» фильмы и сериалы'
        },
        onChange: function () { settingsDirty = true; }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_watched_list_btn', type: 'button' },
        field: {
          name: 'Список просмотренного',
          description: 'Открыть полноэкранную сетку просмотренных фильмов и сериалов'
        },
        onChange: function () {
          closeSettingsCompletely();
          setTimeout(function () { openFullScreenList('watched', 'Просмотрено'); }, 150);
        }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_watched_clear_btn', type: 'button' },
        field: {
          name: 'Очистить список просмотренного',
          description: 'Вернуть все отмеченные фильмы и сериалы обратно на главную'
        },
        onChange: confirmClearWatched
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { type: 'title' },
        field: { name: 'Комбинация' }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_combo_preset_btn', type: 'button' },
        field: {
          name: 'Загрузить пресет за основу',
          description: 'Скопировать любой из 6 пресетов в «Мою комбинацию» для доработки'
        },
        onChange: openComboPresetLoader
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_combo_rows_btn', type: 'button' },
        field: {
          name: 'Выбрать ряды для «Моей комбинации»',
          description: 'Добавить или убрать ряды из «Нашего кино», «Мира» и «Турецкого»'
        },
        onChange: openComboSourcePicker
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_combo_order_btn', type: 'button' },
        field: {
          name: 'Порядок рядов «Моей комбинации»',
          description: 'Переместить любой ряд комбинации выше, ниже, наверх или вниз'
        },
        onChange: function () { openComboOrderSelect(null); }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_combo_reset_btn', type: 'button' },
        field: {
          name: 'Сбросить «Мою комбинацию»',
          description: 'Вернуть базовый набор: Наше + Мир (10 рядов)'
        },
        onChange: function () {
          saveCustomComboRowIds(DEFAULT_COMBO_ROWS.slice());
          settingsDirty = true;
          if (Lampa.Noty) Lampa.Noty.show('«Моя комбинация» сброшена к умолчанию');
        }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { type: 'title' },
        field: { name: 'Наше кино' }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_ru_blocks_btn', type: 'button' },
        field: {
          name: 'Категории главной «Наше кино»',
          description: 'Включить или скрыть Новинки, Лучшее с 1992 г. или Советское'
        },
        onChange: function () {
          var mainRuBlocks = getRuBlocksConfig().filter(function (b) {
            return b.group === 'main' || !!b.inMain;
          });
          openBlocksToggleSelect('Категории главной «Наше кино»', mainRuBlocks, null);
        }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_ru_rows_btn', type: 'button' },
        field: {
          name: 'Тонкая настройка рядов «Наше кино»',
          description: 'Включить или скрыть отдельные жанры фильмов, сериалов и советского'
        },
        onChange: function () {
          openRowsByBlockPicker('Ряды «Наше кино»', getRuBlocksConfig());
        }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_ru_order_btn', type: 'button' },
        field: {
          name: 'Порядок рядов главной «Наше кино»',
          description: 'Переместить любой ряд главной выше, ниже, наверх или вниз'
        },
        onChange: function () { openRowOrderSelect('ru', null); }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { type: 'title' },
        field: { name: 'Мир' }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_world_blocks_btn', type: 'button' },
        field: {
          name: 'Категории главной «Мир»',
          description: 'Включить или скрыть Новинки, Лучшее с 2000 г. или Классику'
        },
        onChange: function () {
          var mainWorldBlocks = getWorldBlocksConfig().filter(function (b) {
            return b.group === 'main' || !!b.inMain;
          });
          openBlocksToggleSelect('Категории главной «Мир»', mainWorldBlocks, null);
        }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_world_rows_btn', type: 'button' },
        field: {
          name: 'Тонкая настройка рядов «Мир»',
          description: 'Включить или скрыть отдельные жанры фильмов, сериалов и классики'
        },
        onChange: function () {
          openRowsByBlockPicker('Ряды «Мир»', getWorldBlocksConfig());
        }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_world_order_btn', type: 'button' },
        field: {
          name: 'Порядок рядов главной «Мир»',
          description: 'Переместить любой ряд главной выше, ниже, наверх или вниз'
        },
        onChange: function () { openRowOrderSelect('world', null); }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { type: 'title' },
        field: { name: 'Турецкое' }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_tr_blocks_btn', type: 'button' },
        field: {
          name: 'Категории главной «Турецкое»',
          description: 'Включить или скрыть Турецкие сериалы или Турецкие фильмы'
        },
        onChange: function () {
          var mainTrBlocks = getTrBlocksConfig().filter(function (b) {
            return b.group === 'main' || !!b.inMain;
          });
          openBlocksToggleSelect('Категории главной «Турецкое»', mainTrBlocks, null);
        }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_tr_rows_btn', type: 'button' },
        field: {
          name: 'Тонкая настройка рядов «Турецкое»',
          description: 'Включить или скрыть отдельные подборки сериалов и фильмов'
        },
        onChange: function () {
          openRowsByBlockPicker('Ряды «Турецкое»', getTrBlocksConfig());
        }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_tr_order_btn', type: 'button' },
        field: {
          name: 'Порядок рядов главной «Турецкое»',
          description: 'Переместить любой ряд главной выше, ниже, наверх или вниз'
        },
        onChange: function () { openRowOrderSelect('tr', null); }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { type: 'title' },
        field: { name: 'Управление' }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_apply_now', type: 'button' },
        field: {
          name: 'Применить и обновить главную',
          description: 'Закрыть настройки и перезагрузить главную страницу'
        },
        onChange: function () {
          settingsDirty = false;
          var targetMode = getTargetStartMode();
          closeSettingsCompletely();
          setTimeout(function () { reloadMain(targetMode, false); }, 200);
        }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_reset_all', type: 'button' },
        field: {
          name: 'Сбросить настройки по умолчанию',
          description: 'Вернуть все категории, комбинацию, порядок рядов и окно выбора'
        },
        onChange: resetAllSettings
      });
    } catch (e) {
      logWarn('addSettingsSection', e);
    }
  }

  function applyInitialMode() {
    currentMode = getTargetStartMode();
  }

  function init() {
    if (initialized) return;
    initialized = true;

    try {
      injectStyles();
      applyInitialMode();
      getWatchingList();
      getWatchedMap();
      registerCustomApiSource();
      addSettingsSection();
      patchMainScreen();
      setTimeout(addLeftMenuButtons, 500);
      setTimeout(addLeftMenuButtons, 1600);
      hookAppEvents();
      hookPlaybackAndCardEvents();

      var sm = getStartMode();
      if (sm === 'ask') setTimeout(showModeModal, 800);
      else if (sm === 'combo' || sm === 'ru' || sm === 'world' || sm === 'tr') setTimeout(ensureCustomMainIfNeeded, 800);
    } catch (e) {
      logWarn('init', e);
    }
  }

  applyInitialMode();
  patchMainScreen();

  try {
    if (window.appready) init();
    else if (window.Lampa && Lampa.Listener) {
      Lampa.Listener.follow('app', function (e) {
        if (e.type === 'ready') init();
      });
    }
  } catch (e) {
    logWarn('bootstrap', e);
  }
})();

