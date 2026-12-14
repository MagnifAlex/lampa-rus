(function () {
  'use strict';

  var PLUGIN_ID = 'ru_only_main';
  var PLUGIN_VER = 'v39';
  var CACHE_TTL_MS = 15 * 60 * 1000; // 15 минут
  var MAX_CONCURRENT = 4;

  var initialized = false;
  var currentMode = 'ru'; // 'ru', 'world', 'standard'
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
  var cachedRuRowsMap = null;
  var cachedWorldBlocks = null;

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

  function logWarn(ctx, err) {
    try {
      if (window.console && typeof console.warn === 'function') {
        console.warn('[lampa_rus ' + PLUGIN_VER + '] ' + ctx + ':', err);
      }
    } catch (e) {}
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
      if (val === 'ru' || val === 'world' || val === 'standard' || val === 'ask') return val;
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

              if (isOurGrid) {
                if (active.url === 'watching') {
                  extraItems.push({
                    title: 'Убрать из «Смотрю сейчас»',
                    _ru_grid_action: 'remove_watching',
                    _ru_card: card
                  });
                  extraItems.push({
                    title: 'Открыть карточку фильма',
                    _ru_grid_action: 'open_card',
                    _ru_card: card
                  });
                } else if (active.url === 'watched') {
                  extraItems.push({
                    title: 'Убрать из «Просмотрено»',
                    _ru_grid_action: 'remove_watched',
                    _ru_card: card
                  });
                }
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
                    } else if (item._ru_grid_action === 'remove_watching') {
                      removeFromWatching(item._ru_card);
                      settingsDirty = true;
                      if (Lampa.Noty) Lampa.Noty.show('Убрано из «Смотрю сейчас»');
                      refreshCurrentGrid(active);
                    } else if (item._ru_grid_action === 'remove_watched') {
                      removeFromWatched(item._ru_card);
                      settingsDirty = true;
                      if (Lampa.Noty) Lampa.Noty.show('Убрано из «Просмотрено»');
                      refreshCurrentGrid(active);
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

  // --- Конфигурация блоков и рядов (Наше кино + Мир) ---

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
      excludeRu: !!opts.world
    };
  }

  function ensureDayCache() {
    var today = formatToday();
    if (cachedDay !== today) {
      cachedDay = today;
      cachedRuBlocks = null;
      cachedRuRowsMap = null;
      cachedWorldBlocks = null;
    }
    return today;
  }

  function getRuBlocksConfig() {
    var today = ensureDayCache();
    if (cachedRuBlocks) return cachedRuBlocks;

    var recentFrom3Y = (new Date().getFullYear() - 3) + '-01-01';
    var tvJunk = '99,10763,10764,10767,' + GENRE.ANIMATION;
    var tvMeloEx = '99,10763,10764,10767,16,80,9648,35,10759,10765';
    var movieJunk = '99,' + GENRE.ANIMATION;
    var soviet = 'with_origin_country=SU%7CRU&with_original_language=ru';

    cachedRuBlocks = [
      {
        id: 'series',
        title: 'Сериалы',
        rows: [
          makeRow('series_new', 'Сериалы', 'tv', { dateLte: today, without: tvJunk, votes: 3 }),
          makeRow('series_best', 'Лучшие сериалы', 'tv', { dateGte: recentFrom3Y, dateLte: today, without: tvJunk, best: true, votes: 10 }),
          makeRow('series_detective', 'Сериалы-детективы', 'tv', { genres: GENRE.MYSTERY + '%7C' + GENRE.CRIME, dateLte: today, without: tvJunk, votes: 2 }),
          makeRow('series_detective_best', 'Лучшие сериалы-детективы', 'tv', { genres: GENRE.MYSTERY + '%7C' + GENRE.CRIME, dateGte: recentFrom3Y, dateLte: today, without: tvJunk, best: true, votes: 5 }),
          makeRow('series_melo', 'Сериалы-мелодрамы', 'tv', { genres: GENRE.DRAMA + '%7C' + GENRE.SOAP, dateLte: today, without: tvMeloEx, votes: 2 }),
          makeRow('series_melo_best', 'Лучшие сериалы-мелодрамы', 'tv', { genres: GENRE.DRAMA + '%7C' + GENRE.SOAP, dateGte: recentFrom3Y, dateLte: today, without: tvMeloEx, best: true, votes: 5 }),
          makeRow('series_comedy', 'Сериалы-комедии', 'tv', { genres: GENRE.COMEDY, dateLte: today, without: tvJunk, votes: 2 }),
          makeRow('series_comedy_best', 'Лучшие сериалы-комедии', 'tv', { genres: GENRE.COMEDY, dateGte: recentFrom3Y, dateLte: today, without: tvJunk, best: true, votes: 5 }),
          makeRow('series_history', 'Исторические и военные сериалы', 'tv', { genres: GENRE.TV_WAR_POLITICS, dateLte: today, without: tvJunk, votes: 1 }),
          makeRow('series_history_best', 'Лучшие исторические и военные сериалы', 'tv', { genres: GENRE.TV_WAR_POLITICS, dateGte: recentFrom3Y, dateLte: today, without: tvJunk, best: true, votes: 2 }),
          makeRow('series_scifi', 'Фантастические сериалы', 'tv', { genres: GENRE.TV_SCIFI_FANTASY, dateLte: today, without: tvJunk, votes: 2 }),
          makeRow('series_scifi_best', 'Лучшие фантастические сериалы', 'tv', { genres: GENRE.TV_SCIFI_FANTASY, dateGte: recentFrom3Y, dateLte: today, without: tvJunk, best: true, votes: 3 })
        ]
      },
      {
        id: 'movies',
        title: 'Фильмы',
        rows: [
          makeRow('movies_new', 'Фильмы', 'movie', { dateLte: today, without: movieJunk, votes: 3 }),
          makeRow('movies_best', 'Лучшие фильмы', 'movie', { dateGte: recentFrom3Y, dateLte: today, without: movieJunk, best: true, votes: 10 }),
          makeRow('movies_detective', 'Детективы', 'movie', { genres: GENRE.MYSTERY + '%7C' + GENRE.CRIME, dateLte: today, without: movieJunk, votes: 2 }),
          makeRow('movies_detective_best', 'Лучшие детективы', 'movie', { genres: GENRE.MYSTERY + '%7C' + GENRE.CRIME, dateGte: recentFrom3Y, dateLte: today, without: movieJunk, best: true, votes: 5 }),
          makeRow('movies_melo', 'Мелодрамы', 'movie', { genres: GENRE.MELODRAMA, dateLte: today, without: movieJunk, votes: 2 }),
          makeRow('movies_melo_best', 'Лучшие мелодрамы', 'movie', { genres: GENRE.MELODRAMA, dateGte: recentFrom3Y, dateLte: today, without: movieJunk, best: true, votes: 5 }),
          makeRow('movies_comedy', 'Комедии', 'movie', { genres: GENRE.COMEDY, dateLte: today, without: movieJunk, votes: 3 }),
          makeRow('movies_comedy_best', 'Лучшие комедии', 'movie', { genres: GENRE.COMEDY, dateGte: recentFrom3Y, dateLte: today, without: movieJunk, best: true, votes: 5 }),
          makeRow('movies_history', 'Исторические и военные фильмы', 'movie', { genres: GENRE.HISTORY + '%7C' + GENRE.WAR, dateLte: today, without: movieJunk, votes: 2 }),
          makeRow('movies_history_best', 'Лучшие исторические и военные фильмы', 'movie', { genres: GENRE.HISTORY + '%7C' + GENRE.WAR, dateGte: recentFrom3Y, dateLte: today, without: movieJunk, best: true, votes: 5 }),
          makeRow('movies_scifi', 'Фантастические фильмы', 'movie', { genres: GENRE.SCIFI + '%7C' + GENRE.FANTASY, dateLte: today, without: movieJunk, votes: 2 }),
          makeRow('movies_scifi_best', 'Лучшие фантастические фильмы', 'movie', { genres: GENRE.SCIFI + '%7C' + GENRE.FANTASY, dateGte: recentFrom3Y, dateLte: today, without: movieJunk, best: true, votes: 5 })
        ]
      },
      {
        id: 'cartoons_tv',
        title: 'Мультсериалы',
        rows: [
          makeRow('cartoons_tv_new', 'Мультсериалы', 'tv', { genres: GENRE.ANIMATION, dateLte: today, votes: 2 }),
          makeRow('cartoons_tv_best', 'Лучшие мультсериалы', 'tv', { genres: GENRE.ANIMATION, dateLte: today, best: true, votes: 5 })
        ]
      },
      {
        id: 'cartoons_movie',
        title: 'Мультфильмы',
        rows: [
          makeRow('cartoons_movie_new', 'Мультфильмы', 'movie', { genres: GENRE.ANIMATION, dateLte: today, votes: 2 }),
          makeRow('cartoons_movie_best', 'Лучшие мультфильмы', 'movie', { genres: GENRE.ANIMATION, dateGte: recentFrom3Y, dateLte: today, best: true, votes: 5 })
        ]
      },
      {
        id: 'kids',
        title: 'Детские фильмы',
        rows: [
          makeRow('kids_best', 'Детские фильмы', 'movie', { genres: GENRE.FAMILY, dateLte: today, without: movieJunk, best: true, votes: 5 })
        ]
      },
      {
        id: 'soviet',
        title: 'Советское',
        rows: [
          makeRow('soviet_series', 'Советские сериалы', 'tv', { country: soviet, dateLte: '1991-12-31', without: tvJunk, best: true, votes: 5 }),
          makeRow('soviet_movies', 'Советские фильмы', 'movie', { country: soviet, dateLte: '1991-12-31', without: movieJunk, best: true, votes: 20 }),
          makeRow('soviet_cartoons_tv', 'Советские мультсериалы', 'tv', { country: soviet, genres: GENRE.ANIMATION, dateLte: '1991-12-31', best: true, votes: 3 }),
          makeRow('soviet_cartoons_movie', 'Советские мультфильмы', 'movie', { country: soviet, genres: GENRE.ANIMATION, dateLte: '1991-12-31', best: true, votes: 10 }),
          makeRow('soviet_kids', 'Советские детские фильмы', 'movie', { country: soviet, genres: GENRE.FAMILY, dateLte: '1991-12-31', without: movieJunk, best: true, votes: 10 })
        ]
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

    function wMoviePair(id, titleNew, titleBest, genres) {
      return [
        makeRow('w_m_' + id, titleNew, 'movie', { world: true, genres: genres, dateGte: recentFrom3Y, dateLte: today, without: movieJunk, votes: 40 }),
        makeRow('w_m_' + id + '_best', titleBest, 'movie', { world: true, genres: genres, dateGte: y2000, dateLte: today, without: movieJunk, best: true, votes: 250 })
      ];
    }

    function wTvPair(id, titleNew, titleBest, genres) {
      return [
        makeRow('w_tv_' + id, titleNew, 'tv', { world: true, genres: genres, dateGte: recentFrom3Y, dateLte: today, without: tvJunk, votes: 20 }),
        makeRow('w_tv_' + id + '_best', titleBest, 'tv', { world: true, genres: genres, dateGte: y2000, dateLte: today, without: tvJunk, best: true, votes: 100 })
      ];
    }

    var movieGenreRows = []
      .concat(wMoviePair('scifi', 'Научная фантастика', 'Лучшая научная фантастика', GENRE.SCIFI))
      .concat(wMoviePair('fantasy', 'Фэнтези', 'Лучшее фэнтези', GENRE.FANTASY))
      .concat(wMoviePair('thriller', 'Триллеры', 'Лучшие триллеры', GENRE.THRILLER))
      .concat(wMoviePair('action', 'Боевики и приключения', 'Лучшие боевики и приключения', GENRE.ACTION + '%7C' + GENRE.ADVENTURE))
      .concat(wMoviePair('detective', 'Детективы и криминал', 'Лучшие детективы и криминал', GENRE.MYSTERY + '%7C' + GENRE.CRIME))
      .concat(wMoviePair('comedy', 'Комедии', 'Лучшие комедии', GENRE.COMEDY))
      .concat(wMoviePair('drama', 'Драмы и мелодрамы', 'Лучшие драмы и мелодрамы', GENRE.DRAMA + '%7C' + GENRE.MELODRAMA))
      .concat(wMoviePair('horror', 'Ужасы', 'Лучшие ужасы', GENRE.HORROR))
      .concat(wMoviePair('history', 'Исторические и военные', 'Лучшие исторические и военные', GENRE.HISTORY + '%7C' + GENRE.WAR));

    var tvGenreRows = []
      .concat(wTvPair('scifi', 'Фантастика и фэнтези', 'Лучшие фантастика и фэнтези', GENRE.TV_SCIFI_FANTASY))
      .concat(wTvPair('detective', 'Триллеры и детективы', 'Лучшие триллеры и детективы', GENRE.MYSTERY + '%7C' + GENRE.CRIME))
      .concat(wTvPair('action', 'Боевики и приключения', 'Лучшие боевики и приключения', GENRE.TV_ACTION_ADV))
      .concat(wTvPair('comedy', 'Сериалы-комедии', 'Лучшие сериалы-комедии', GENRE.COMEDY))
      .concat(wTvPair('drama', 'Сериалы-драмы', 'Лучшие сериалы-драмы', GENRE.DRAMA))
      .concat(wTvPair('history', 'Исторические и военные', 'Лучшие исторические и военные', GENRE.TV_WAR_POLITICS));

    cachedWorldBlocks = [
      {
        id: 'w_new',
        group: 'new',
        title: 'Новинки (за 3 года)',
        rows: [
          makeRow('w_new_movies', 'Кино', 'movie', { world: true, dateGte: recentFrom3Y, dateLte: today, without: movieJunk, votes: 50 }),
          makeRow('w_new_series', 'Сериалы', 'tv', { world: true, dateGte: recentFrom3Y, dateLte: today, without: tvJunk, votes: 25 }),
          makeRow('w_new_cartoons_m', 'Мультфильмы', 'movie', { world: true, genres: GENRE.ANIMATION, dateGte: recentFrom3Y, dateLte: today, votes: 30 }),
          makeRow('w_new_cartoons_tv', 'Мультсериалы', 'tv', { world: true, genres: GENRE.ANIMATION, dateGte: recentFrom3Y, dateLte: today, votes: 15 })
        ]
      },
      {
        id: 'w_best2000',
        group: 'new',
        title: 'Лучшее с 2000 года',
        rows: [
          makeRow('w_best_movies', 'Лучшее кино', 'movie', { world: true, dateGte: y2000, dateLte: today, without: movieJunk, best: true, votes: 400 }),
          makeRow('w_best_series', 'Лучшие сериалы', 'tv', { world: true, dateGte: y2000, dateLte: today, without: tvJunk, best: true, votes: 150 }),
          makeRow('w_best_cartoons_m', 'Лучшие мультфильмы', 'movie', { world: true, genres: GENRE.ANIMATION, dateGte: y2000, dateLte: today, best: true, votes: 200 }),
          makeRow('w_best_cartoons_tv', 'Лучшие мультсериалы', 'tv', { world: true, genres: GENRE.ANIMATION, dateGte: y2000, dateLte: today, best: true, votes: 100 })
        ]
      },
      {
        id: 'w_genres_movie',
        group: 'genres',
        isGenreBlock: true,
        title: 'Фильмы по жанрам',
        rows: movieGenreRows
      },
      {
        id: 'w_genres_tv',
        group: 'genres',
        isGenreBlock: true,
        title: 'Сериалы по жанрам',
        rows: tvGenreRows
      },
      {
        id: 'w_classic',
        group: 'classic',
        title: 'Мировая классика (1960–1999)',
        rows: [
          makeRow('w_classic_movies', 'Классика кино (1960–1999)', 'movie', { world: true, dateGte: '1960-01-01', dateLte: '1999-12-31', without: movieJunk, best: true, votes: 300 }),
          makeRow('w_classic_series', 'Классические сериалы (1960–1999)', 'tv', { world: true, dateGte: '1960-01-01', dateLte: '1999-12-31', without: tvJunk, best: true, votes: 50 }),
          makeRow('w_classic_cartoons', 'Классические мультфильмы (1960–1999)', 'movie', { world: true, genres: GENRE.ANIMATION, dateGte: '1960-01-01', dateLte: '1999-12-31', best: true, votes: 150 })
        ]
      }
    ];

    return cachedWorldBlocks;
  }

  function getRuRowsMap() {
    var blocks = getRuBlocksConfig();
    if (cachedRuRowsMap) return cachedRuRowsMap;

    var map = {};
    var defaultOrder = [];
    for (var i = 0; i < blocks.length; i++) {
      var block = blocks[i];
      for (var j = 0; j < block.rows.length; j++) {
        var row = block.rows[j];
        map[row.id] = {
          row: row,
          blockId: block.id,
          blockTitle: block.title,
          isBest: row.title.indexOf('Лучшие') === 0
        };
        defaultOrder.push(row.id);
      }
    }

    cachedRuRowsMap = { map: map, defaultOrder: defaultOrder };
    return cachedRuRowsMap;
  }

  function getSavedRowOrder() {
    var data = getRuRowsMap();
    var map = data.map;
    var defaultOrder = data.defaultOrder;
    var saved = null;

    try {
      saved = Lampa.Storage.get(PLUGIN_ID + '_row_order', null);
      if (typeof saved === 'string') saved = JSON.parse(saved);
    } catch (e) {
      logWarn('getSavedRowOrder', e);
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

  function applyBestPosition(order, map, mode) {
    if (mode === 'default') return order.slice();

    if (mode === 'global_end' || mode === 'global_start') {
      var allRegular = [];
      var allBest = [];
      for (var g = 0; g < order.length; g++) {
        var gId = order[g];
        if (map[gId] && map[gId].isBest) allBest.push(gId);
        else allRegular.push(gId);
      }
      return mode === 'global_start' ? allBest.concat(allRegular) : allRegular.concat(allBest);
    }

    var result = order.slice();
    var blockIndices = {};
    for (var i = 0; i < result.length; i++) {
      var entry = map[result[i]];
      if (!entry) continue;
      if (!blockIndices[entry.blockId]) blockIndices[entry.blockId] = [];
      blockIndices[entry.blockId].push(i);
    }

    for (var blockId in blockIndices) {
      if (!blockIndices.hasOwnProperty(blockId)) continue;
      var indices = blockIndices[blockId];
      var regular = [];
      var best = [];

      for (var j = 0; j < indices.length; j++) {
        var rowId = result[indices[j]];
        if (map[rowId] && map[rowId].isBest) best.push(rowId);
        else regular.push(rowId);
      }

      var combined = mode === 'section_start' ? best.concat(regular) : regular.concat(best);
      for (var k = 0; k < indices.length; k++) {
        result[indices[k]] = combined[k];
      }
    }
    return result;
  }

  function getEffectiveRuRowOrder() {
    var data = getRuRowsMap();
    return applyBestPosition(getSavedRowOrder(), data.map, getBestPosition());
  }

  function saveRowOrder(order) {
    try {
      Lampa.Storage.set(PLUGIN_ID + '_row_order', order);
    } catch (e) {
      logWarn('saveRowOrder', e);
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

  function filterCards(results, excludeRu) {
    if (!Array.isArray(results)) return [];
    var base = excludeRu
      ? results.filter(function (item) { return item && !isRussianItem(item); })
      : results;

    var strict = base.filter(function (item) {
      return !!(item && item.poster_path && typeof item.overview === 'string' && item.overview.trim().length > 0);
    });
    if (strict.length >= 5) return strict;

    var withPoster = base.filter(function (item) { return !!(item && item.poster_path); });
    return withPoster.length ? withPoster : base;
  }

  function postProcessResults(results, screenSeen) {
    if (!Array.isArray(results)) return [];
    var out = results;

    if (getBool('hide_watched', true)) {
      var watchedMap = getWatchedMap();
      out = out.filter(function (item) {
        var key = getCardKey(item);
        return !key || !watchedMap[key];
      });
    }

    if (screenSeen && getBool('hide_duplicates', true)) {
      var deduped = [];
      for (var i = 0; i < out.length; i++) {
        var k = getCardKey(out[i]);
        if (!k || !screenSeen[k]) {
          if (k) screenSeen[k] = true;
          deduped.push(out[i]);
        }
      }
      out = deduped;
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
          var cleaned = filterCards(json.results, task.excludeRu);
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
            results: postProcessResults(cleaned, task.screenSeen),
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
          results: postProcessResults(cached.results.slice(), screenSeen),
          page: 1,
          total_pages: cached.total_pages
        });
        return;
      }

      requestQueue.push({
        title: row.title,
        endpoint: row.endpoint,
        excludeRu: !!row.excludeRu,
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

  function buildRuParts() {
    var data = getRuRowsMap();
    var map = data.map;
    var order = getEffectiveRuRowOrder();
    var screenSeen = {};
    var parts = [];

    if (getBool('show_watching_now', true) && getWatchingList().length > 0) {
      parts.push(makeWatchingNowPart());
    }

    for (var i = 0; i < order.length; i++) {
      var entry = map[order[i]];
      if (!entry) continue;
      if (!getBool('block_' + entry.blockId, true)) continue;
      if (!getBool('row_' + entry.row.id, true)) continue;
      parts.push(makeTmdbPart(entry.row, screenSeen));
    }

    if (!parts.length && data.defaultOrder.length) {
      parts.push(makeTmdbPart(map[data.defaultOrder[0]].row, screenSeen));
    }
    return parts;
  }

  function buildWorldParts(subview) {
    var blocks = getWorldBlocksConfig();
    var showGenreBest = getBool('world_genre_best', false);
    var bestPos = getBestPosition();
    var screenSeen = {};
    var parts = [];

    if (subview === 'all' && getBool('show_watching_now', true) && getWatchingList().length > 0) {
      parts.push(makeWatchingNowPart());
    }

    var rowList = [];
    for (var i = 0; i < blocks.length; i++) {
      var block = blocks[i];
      if (subview !== 'all' && block.group !== subview) continue;
      if (subview === 'all' && !getBool('block_' + block.id, true)) continue;

      var blockRows = [];
      for (var j = 0; j < block.rows.length; j++) {
        var row = block.rows[j];
        if (!getBool('row_' + row.id, true)) continue;
        if (block.isGenreBlock && row.isBest && !showGenreBest && subview !== 'genres') continue;
        blockRows.push(row);
      }

      if (block.isGenreBlock && (bestPos === 'section_end' || bestPos === 'section_start')) {
        var reg = blockRows.filter(function (r) { return !r.isBest; });
        var bst = blockRows.filter(function (r) { return r.isBest; });
        blockRows = bestPos === 'section_start' ? bst.concat(reg) : reg.concat(bst);
      }

      rowList = rowList.concat(blockRows);
    }

    for (var k = 0; k < rowList.length; k++) {
      parts.push(makeTmdbPart(rowList[k], screenSeen));
    }

    if (!parts.length && blocks.length && blocks[0].rows.length) {
      parts.push(makeTmdbPart(blocks[0].rows[0], screenSeen));
    }
    return parts;
  }

  function getTitleForMode(mode) {
    if (mode === 'ru') return 'Наше кино';
    if (mode === 'world') return 'Мир';
    if (mode === 'world_new') return 'Мировые новинки';
    if (mode === 'world_genres') return 'Мир: Жанры';
    if (mode === 'world_classic') return 'Мировая классика';
    return 'Главная';
  }

  function reloadMain(mode, pushNew) {
    try {
      requestQueue = [];
      pendingMode = mode;
      if (mode === 'ru' || mode === 'world' || mode === 'standard') {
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
    if (sm === 'standard') return 'standard';
    if (sm === 'world') return 'world';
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
      if (sm !== 'ru' && sm !== 'world') return;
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

        var mode = explicitMode || (getStartMode() === 'ask' ? currentMode : getStartMode());

        if (mode === 'standard' && typeof originalMain === 'function') {
          lastRenderedMode = 'standard';
          return originalMain.call(this, params, oncomplite, onerror);
        }

        lastRenderedMode = mode;
        var parts;
        if (mode === 'world') parts = buildWorldParts('all');
        else if (mode === 'world_new') parts = buildWorldParts('new');
        else if (mode === 'world_genres') parts = buildWorldParts('genres');
        else if (mode === 'world_classic') parts = buildWorldParts('classic');
        else parts = buildRuParts();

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
          '<div style="opacity:0.4;font-size:0.8em;margin-top:0.5em;">' + PLUGIN_VER + '</div>' +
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
        title: 'Главная страница',
        html: $html,
        size: 'small',
        buttons_position: 'outside',
        buttons: [
          { name: 'Наше кино', onSelect: function () { applyMode('ru'); } },
          { name: 'Мир', onSelect: function () { applyMode('world'); } },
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
      else if (sm === 'ru' || sm === 'world') setTimeout(ensureCustomMainIfNeeded, 300);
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
              if (settingsDirty) applyDirtySettings();
              else if (getStartMode() === 'ru' || getStartMode() === 'world') {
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

  // --- Боковое меню (включая подменю «Мир») ---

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
          { title: 'Весь «Мир»', subtitle: 'Новинки, лучшее с 2000 г., жанры и классика', mode: 'world', selected: true },
          { title: 'Мировые новинки', subtitle: 'Кино, сериалы, мультфильмы (за 3 года) и лучшее с 2000 г.', mode: 'world_new' },
          { title: 'Жанры (фильмы и сериалы)', subtitle: 'Новые и лучшие с 2000 года по всем жанрам', mode: 'world_genres' },
          { title: 'Мировая классика (1960–1999)', subtitle: 'Классические фильмы, сериалы и мультфильмы', mode: 'world_classic' }
        ],
        onSelect: function (item) {
          if (item && item.mode) {
            reloadMain(item.mode, true);
          }
        },
        onBack: function () {
          backToController('menu');
        }
      });
    } catch (e) {
      logWarn('openWorldMenuSelect', e);
      reloadMain('world', true);
    }
  }

  function addMenuItem($menuList, actionId, title, svgIco, onEnter) {
    if ($('.menu__item[data-action="' + actionId + '"]').length) return;
    var item = $(
      '<li class="menu__item selector" data-action="' + actionId + '">' +
        '<div class="menu__ico">' + svgIco + '</div>' +
        '<div class="menu__text">' + title + '</div>' +
      '</li>'
    );
    item.on('hover:enter', onEnter);
    $menuList.append(item);
  }

  function addLeftMenuButtons() {
    try {
      if (typeof window.$ !== 'function') return;
      var $menuList = $('.menu .menu__list').eq(0);
      if (!$menuList.length) return;

      var icoMain =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<rect x="2" y="4" width="20" height="16" rx="2"/><polygon points="10,9 16,12 10,15" fill="currentColor" stroke="none"/></svg>';
      var icoWorld =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/>' +
        '<path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';
      var icoWatching =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
      var icoWatched =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
        '<polyline points="20 6 9 17 4 12"/></svg>';

      addMenuItem($menuList, PLUGIN_ID, 'Наше кино', icoMain, function () {
        reloadMain('ru', true);
      });

      addMenuItem($menuList, PLUGIN_ID + '_menu_world', 'Мир', icoWorld, openWorldMenuSelect);

      addMenuItem($menuList, PLUGIN_ID + '_menu_watching', 'Смотрю сейчас', icoWatching, function () {
        openFullScreenList('watching', 'Смотрю сейчас');
      });

      addMenuItem($menuList, PLUGIN_ID + '_menu_watched', 'Просмотрено', icoWatched, function () {
        openFullScreenList('watched', 'Просмотрено');
      });
    } catch (e) {
      logWarn('addLeftMenuButtons', e);
    }
  }

  // --- Настройки (компактная структура с подменю) ---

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

  function getActiveRuRowIds() {
    var data = getRuRowsMap();
    var map = data.map;
    var fullOrder = getEffectiveRuRowOrder();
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

  function moveRowInOrder(rowId, action) {
    var fullOrder = getEffectiveRuRowOrder();
    var activeIds = getActiveRuRowIds();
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
      saveRowOrder(activeIds.concat(hiddenIds));
      settingsDirty = true;
    }
    return { pos: newIdx + 1, total: activeIds.length };
  }

  function openRowMoveActions(rowId, rowTitle, pos, total, focusAction) {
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
          var res = moveRowInOrder(rowId, item.action);
          if (item.action === 'up' || item.action === 'down') {
            openRowMoveActions(rowId, rowTitle, res.pos, res.total, item.action);
          } else {
            openRowOrderSelect(rowId);
          }
        },
        onBack: function () { openRowOrderSelect(rowId); }
      });
    } catch (e) {
      logWarn('openRowMoveActions', e);
      openRowOrderSelect(rowId);
    }
  }

  function openRowOrderSelect(focusRowId) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var map = getRuRowsMap().map;
      var activeIds = getActiveRuRowIds();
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

      var total = items.length;
      Lampa.Select.show({
        title: 'Порядок рядов «Наше кино»',
        _ru_custom_select: true,
        items: items,
        onSelect: function (item) {
          openRowMoveActions(item.rowId, item.rowTitle, item.pos, total, null);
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
      Lampa.Storage.set(PLUGIN_ID + '_hide_duplicates', true);
      Lampa.Storage.set(PLUGIN_ID + '_world_genre_best', false);
      currentMode = 'ru';

      var allBlocks = getRuBlocksConfig().concat(getWorldBlocksConfig());
      var ruDefaultOrder = [];
      for (var i = 0; i < allBlocks.length; i++) {
        var b = allBlocks[i];
        Lampa.Storage.set(PLUGIN_ID + '_block_' + b.id, true);
        for (var j = 0; j < b.rows.length; j++) {
          var rowId = b.rows[j].id;
          Lampa.Storage.set(PLUGIN_ID + '_row_' + rowId, true);
          if (i < getRuBlocksConfig().length) ruDefaultOrder.push(rowId);
        }
      }
      saveRowOrder(ruDefaultOrder);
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
        name: 'Наше кино и Мир',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><polygon points="10,9 16,12 10,15" fill="currentColor" stroke="none"/></svg>'
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: {
          name: PLUGIN_ID + '_start_mode',
          type: 'select',
          values: {
            'ask': 'Спрашивать при запуске (5 сек)',
            'ru': 'Всегда «Наше кино»',
            'world': 'Всегда «Мир»',
            'standard': 'Всегда «Стандарт»'
          },
          default: 'ask'
        },
        field: {
          name: 'Режим при запуске',
          description: 'Какую главную открывать при старте (' + PLUGIN_VER + ')'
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
          name: 'Расположение «Лучших»',
          description: 'Где показывать подборки «Лучшие…» относительно остальных'
        },
        onChange: function () { settingsDirty = true; }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_hide_duplicates', type: 'trigger', default: true },
        field: {
          name: 'Скрывать дубли между рядами',
          description: 'Не повторять фильм в нижних жанровых полках, если он уже был выше'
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
        field: { name: 'Наше кино' }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_ru_blocks_btn', type: 'button' },
        field: {
          name: 'Категории «Наше кино»',
          description: 'Включить или скрыть целые разделы (Сериалы, Фильмы, Советское...)'
        },
        onChange: function () {
          openBlocksToggleSelect('Категории «Наше кино»', getRuBlocksConfig(), null);
        }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_ru_rows_btn', type: 'button' },
        field: {
          name: 'Тонкая настройка рядов «Наше кино»',
          description: 'Включить или скрыть отдельные жанровые подборки'
        },
        onChange: function () {
          openRowsByBlockPicker('Ряды «Наше кино»', getRuBlocksConfig());
        }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_row_order_btn', type: 'button' },
        field: {
          name: 'Порядок рядов «Наше кино»',
          description: 'Переместить любой ряд выше, ниже, на самый верх или в самый низ'
        },
        onChange: function () { openRowOrderSelect(null); }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { type: 'title' },
        field: { name: 'Мир' }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_world_genre_best', type: 'trigger', default: false },
        field: {
          name: 'Показывать «Лучшие по жанрам» на главной «Мир»',
          description: 'В разделе «Мир → Жанры» лучшие показываются всегда; здесь — для компактности главной'
        },
        onChange: function () { settingsDirty = true; }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_world_blocks_btn', type: 'button' },
        field: {
          name: 'Категории «Мир»',
          description: 'Включить или скрыть Новинки, Лучшее с 2000 г., Жанры или Классику'
        },
        onChange: function () {
          openBlocksToggleSelect('Категории «Мир»', getWorldBlocksConfig(), null);
        }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { name: PLUGIN_ID + '_world_rows_btn', type: 'button' },
        field: {
          name: 'Тонкая настройка рядов «Мир»',
          description: 'Включить или скрыть отдельные жанры и подборки'
        },
        onChange: function () {
          openRowsByBlockPicker('Ряды «Мир»', getWorldBlocksConfig());
        }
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
          description: 'Вернуть все категории, порядок рядов и окно выбора'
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
      hookAppEvents();
      hookPlaybackAndCardEvents();

      var sm = getStartMode();
      if (sm === 'ask') setTimeout(showModeModal, 800);
      else if (sm === 'ru' || sm === 'world') setTimeout(ensureCustomMainIfNeeded, 800);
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
