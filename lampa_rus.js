(function () {
  'use strict';

  var PLUGIN_ID = 'ru_only_main';
  var PLUGIN_VER = 'v34';
  var CACHE_TTL_MS = 15 * 60 * 1000; // 15 минут
  var MAX_CONCURRENT = 4;

  var initialized = false;
  var currentMode = 'ru'; // 'ru' или 'standard'
  var lastRenderedMode = null;
  var isModalOpen = false;
  var lastModalAt = 0;
  var lastAutoReloadAt = 0;
  var settingsDirty = false;
  var lastOpenedCard = null;
  var lastTouchedCard = null;
  var lastTouchedCardEl = null;

  var responseCache = {};
  var requestQueue = [];
  var activeRequests = 0;

  var GENRE_FANTASY = 14;
  var GENRE_ANIMATION = 16;
  var GENRE_DRAMA = 18;
  var GENRE_COMEDY = 35;
  var GENRE_HISTORY = 36;
  var GENRE_CRIME = 80;
  var GENRE_SCIFI = 878;
  var GENRE_MYSTERY = 9648;
  var GENRE_MELODRAMA = 10749;
  var GENRE_FAMILY = 10751;
  var GENRE_WAR = 10752;
  var GENRE_TV_SCIFI_FANTASY = 10765;
  var GENRE_SOAP = 10766;
  var GENRE_TV_WAR_POLITICS = 10768;

  function logWarn(ctx, err) {
    try {
      if (window.console && typeof console.warn === 'function') {
        console.warn('[lampa_rus ' + PLUGIN_VER + '] ' + ctx + ':', err);
      }
    } catch (e) {}
  }

  function formatToday() {
    var d = new Date();
    var m = ('0' + (d.getMonth() + 1)).slice(-2);
    var day = ('0' + d.getDate()).slice(-2);
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function getStartMode() {
    try {
      var val = Lampa.Storage.get(PLUGIN_ID + '_start_mode', 'ask');
      if (val === 'ru' || val === 'standard' || val === 'ask') return val;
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

  // --- Локальные списки: «Просмотрено» и «Смотрю сейчас» ---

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
    if (cleanTorrent) {
      res._ru_torrent = cleanTorrent;
    }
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

  function getWatchedList() {
    return readStorageArray('watched_list');
  }

  function getWatchedMap() {
    var list = getWatchedList();
    var map = {};
    for (var i = 0; i < list.length; i++) {
      var k = getCardKey(list[i]);
      if (k) map[k] = true;
    }
    return map;
  }

  function isCardWatched(card) {
    var key = getCardKey(card);
    if (!key) return false;
    return !!getWatchedMap()[key];
  }

  function getWatchingList() {
    return readStorageArray('watching_list');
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
    var filtered = list.filter(function (item) {
      return getCardKey(item) !== key;
    });
    if (filtered.length !== list.length) {
      writeStorageArray('watching_list', filtered);
      return true;
    }
    return false;
  }

  function removeFromWatched(card) {
    var key = getCardKey(card);
    if (!key) return false;
    var list = getWatchedList();
    var filtered = list.filter(function (item) {
      return getCardKey(item) !== key;
    });
    if (filtered.length !== list.length) {
      writeStorageArray('watched_list', filtered);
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

    var list = existingList.filter(function (item) {
      return getCardKey(item) !== key;
    });
    list.unshift(clean);
    if (list.length > 30) list = list.slice(0, 30);
    writeStorageArray('watching_list', list);
  }

  function toggleWatching(card) {
    var clean = compactCard(card, null);
    if (!clean) return false;

    if (isCardWatching(clean)) {
      removeFromWatching(clean);
      if (Lampa.Noty && typeof Lampa.Noty.show === 'function') {
        Lampa.Noty.show('Убрано из «Смотрю сейчас»: ' + getCardTitle(clean));
      }
      return false;
    } else {
      addToWatching(clean, null);
      if (Lampa.Noty && typeof Lampa.Noty.show === 'function') {
        Lampa.Noty.show('Добавлено в «Смотрю сейчас»: ' + getCardTitle(clean));
      }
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
      if (Lampa.Noty && typeof Lampa.Noty.show === 'function') {
        Lampa.Noty.show('Убрано из просмотренного: ' + getCardTitle(clean));
      }
      return false;
    } else {
      removeFromWatching(clean);
      var list = getWatchedList().filter(function (item) {
        return getCardKey(item) !== key;
      });
      list.unshift(clean);
      writeStorageArray('watched_list', list);
      if (Lampa.Noty && typeof Lampa.Noty.show === 'function') {
        Lampa.Noty.show('Отмечено как просмотренное: ' + getCardTitle(clean));
      }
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
        reloadMain(currentMode === 'standard' ? 'standard' : 'ru');
      }
    } catch (e) {
      logWarn('refreshActiveWatchingView', e);
    }
  }

  function openWatchingCardMenu(card) {
    try {
      if (!window.Lampa || !Lampa.Select) {
        if (!openSavedTorrent(card._ru_torrent, card)) {
          openCardFullForced(card);
        }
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

      var seconds = 5;
      var closed = false;
      var timer = null;
      var baseTitle = getCardTitle(card);
      var autoLabel = hasTorrent ? 'торрент' : 'карточка';

      function stopTimer() {
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
      }

      function closeMenuOnly() {
        try {
          if (Lampa.Select && typeof Lampa.Select.close === 'function') {
            Lampa.Select.close();
          }
        } catch (e) {}
      }

      Lampa.Select.show({
        title: baseTitle + ' (' + autoLabel + ' через ' + seconds + 'с)',
        items: items,
        _ru_custom_select: true,
        onSelect: function (item) {
          closed = true;
          stopTimer();

          if (item.action === 'torrent') {
            if (!openSavedTorrent(card._ru_torrent, card)) {
              openCardFullForced(card);
            }
          } else if (item.action === 'watched') {
            toggleWatched(card);
            settingsDirty = true;
            refreshActiveWatchingView();
          } else if (item.action === 'remove') {
            removeFromWatching(card);
            settingsDirty = true;
            if (Lampa.Noty && typeof Lampa.Noty.show === 'function') {
              Lampa.Noty.show('Убрано из «Смотрю сейчас»: ' + baseTitle);
            }
            refreshActiveWatchingView();
          } else if (item.action === 'card') {
            openCardFullForced(card);
          }
        },
        onBack: function () {
          closed = true;
          stopTimer();
          backToController('content');
        }
      });

      timer = setInterval(function () {
        if (closed) {
          stopTimer();
          return;
        }
        if (typeof window.$ === 'function' && !$('.selectbox').length) {
          closed = true;
          stopTimer();
          return;
        }
        seconds -= 1;
        if (seconds <= 0) {
          closed = true;
          stopTimer();
          closeMenuOnly();
          if (hasTorrent) {
            if (!openSavedTorrent(card._ru_torrent, card)) {
              openCardFullForced(card);
            }
          } else {
            openCardFullForced(card);
          }
        } else {
          try {
            if (typeof window.$ === 'function') {
              $('.selectbox__title').text(baseTitle + ' (' + autoLabel + ' через ' + seconds + 'с)');
            }
          } catch (e) {}
        }
      }, 1000);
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
        if (titleText) {
          return { title: titleText, name: titleText };
        }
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
      if (typeof window.$ !== 'function') return lastTouchedCard;

      if (active && active.component === 'category_full' && active.source === PLUGIN_ID) {
        var $render = active.activity && typeof active.activity.render === 'function'
          ? active.activity.render()
          : null;
        if ($render && $render.length) {
          var $cards = $render.find('.card');
          var $target = $render.find('.card.focus').first();
          if (!$target.length && lastTouchedCardEl) {
            $target = $(lastTouchedCardEl);
          }
          var idx = $target.length ? $cards.index($target) : -1;
          var list = active.url === 'watching' ? getWatchingList() : getWatchedList();
          if (idx >= 0 && idx < list.length) return list[idx];
        }
      }

      if (lastTouchedCard) return lastTouchedCard;

      var $focused = $('.card.focus').filter(':visible').first();
      if ($focused.length) {
        var data = extractCardFromElement($focused[0]);
        if (data) return data;
      }

      if (lastTouchedCardEl) {
        return extractCardFromElement(lastTouchedCardEl);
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
        var autoTimer = null;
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
              var seconds = 5;
              var closed = false;

              function stopAutoTimer() {
                if (autoTimer) {
                  clearInterval(autoTimer);
                  autoTimer = null;
                }
              }

              function closeSelectOnly() {
                try {
                  if (Lampa.Select && typeof Lampa.Select.close === 'function') {
                    Lampa.Select.close();
                  }
                } catch (e) {}
              }

              var origOnSelect = params.onSelect;
              var origOnBack = params.onBack;

              params = Object.assign({}, params, {
                _ru_custom_select: true,
                title: baseTitle + ' (торренты через ' + seconds + 'с)',
                items: extraItems.concat(params.items),
                onSelect: function (item) {
                  closed = true;
                  stopAutoTimer();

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
                onBack: function () {
                  closed = true;
                  stopAutoTimer();
                  if (typeof origOnBack === 'function') {
                    return origOnBack.apply(this, arguments);
                  }
                }
              });

              autoTimer = setInterval(function () {
                if (closed) {
                  stopAutoTimer();
                  return;
                }
                if (typeof window.$ === 'function' && !$('.selectbox').length) {
                  closed = true;
                  stopAutoTimer();
                  return;
                }
                seconds -= 1;
                if (seconds <= 0) {
                  closed = true;
                  stopAutoTimer();
                  closeSelectOnly();
                  openTorrentSearchForCard(card);
                } else {
                  try {
                    if (typeof window.$ === 'function') {
                      $('.selectbox__title').text(baseTitle + ' (торренты через ' + seconds + 'с)');
                    }
                  } catch (e) {}
                }
              }, 1000);
            }
          }
        } catch (err) {
          if (autoTimer) clearInterval(autoTimer);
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

  // --- Конфигурация блоков и рядов ---

  function getBlocksConfig() {
    var currentYear = new Date().getFullYear();
    var today = formatToday();
    var recentFrom3Y = (currentYear - 3) + '-01-01';
    var tvJunk = '&without_genres=99,10763,10764,10767,' + GENRE_ANIMATION;
    var tvMeloExclude = '&without_genres=99,10763,10764,10767,16,80,9648,35,10759,10765';
    var movieJunk = '&without_genres=99,' + GENRE_ANIMATION;
    var sovietCountry = 'with_origin_country=SU%7CRU&with_original_language=ru';

    return [
      {
        id: 'series',
        title: 'Сериалы',
        rows: [
          {
            id: 'series_new',
            title: 'Сериалы',
            endpoint: 'discover/tv?with_origin_country=RU&with_original_language=ru' +
              '&first_air_date.lte=' + today + tvJunk +
              '&sort_by=first_air_date.desc&vote_count.gte=3'
          },
          {
            id: 'series_best',
            title: 'Лучшие сериалы',
            endpoint: 'discover/tv?with_origin_country=RU&with_original_language=ru' +
              '&first_air_date.gte=' + recentFrom3Y +
              '&first_air_date.lte=' + today + tvJunk +
              '&sort_by=vote_average.desc&vote_count.gte=10'
          },
          {
            id: 'series_detective',
            title: 'Сериалы-детективы',
            endpoint: 'discover/tv?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_MYSTERY + '%7C' + GENRE_CRIME +
              '&first_air_date.lte=' + today + tvJunk +
              '&sort_by=first_air_date.desc&vote_count.gte=2'
          },
          {
            id: 'series_detective_best',
            title: 'Лучшие сериалы-детективы',
            endpoint: 'discover/tv?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_MYSTERY + '%7C' + GENRE_CRIME +
              '&first_air_date.gte=' + recentFrom3Y +
              '&first_air_date.lte=' + today + tvJunk +
              '&sort_by=vote_average.desc&vote_count.gte=5'
          },
          {
            id: 'series_melo',
            title: 'Сериалы-мелодрамы',
            endpoint: 'discover/tv?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_DRAMA + '%7C' + GENRE_SOAP +
              '&first_air_date.lte=' + today + tvMeloExclude +
              '&sort_by=first_air_date.desc&vote_count.gte=2'
          },
          {
            id: 'series_melo_best',
            title: 'Лучшие сериалы-мелодрамы',
            endpoint: 'discover/tv?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_DRAMA + '%7C' + GENRE_SOAP +
              '&first_air_date.gte=' + recentFrom3Y +
              '&first_air_date.lte=' + today + tvMeloExclude +
              '&sort_by=vote_average.desc&vote_count.gte=5'
          },
          {
            id: 'series_comedy',
            title: 'Сериалы-комедии',
            endpoint: 'discover/tv?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_COMEDY +
              '&first_air_date.lte=' + today + tvJunk +
              '&sort_by=first_air_date.desc&vote_count.gte=2'
          },
          {
            id: 'series_comedy_best',
            title: 'Лучшие сериалы-комедии',
            endpoint: 'discover/tv?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_COMEDY +
              '&first_air_date.gte=' + recentFrom3Y +
              '&first_air_date.lte=' + today + tvJunk +
              '&sort_by=vote_average.desc&vote_count.gte=5'
          },
          {
            id: 'series_history',
            title: 'Исторические и военные сериалы',
            endpoint: 'discover/tv?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_TV_WAR_POLITICS +
              '&first_air_date.lte=' + today + tvJunk +
              '&sort_by=first_air_date.desc&vote_count.gte=1'
          },
          {
            id: 'series_history_best',
            title: 'Лучшие исторические и военные сериалы',
            endpoint: 'discover/tv?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_TV_WAR_POLITICS +
              '&first_air_date.gte=' + recentFrom3Y +
              '&first_air_date.lte=' + today + tvJunk +
              '&sort_by=vote_average.desc&vote_count.gte=2'
          },
          {
            id: 'series_scifi',
            title: 'Фантастические сериалы',
            endpoint: 'discover/tv?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_TV_SCIFI_FANTASY +
              '&first_air_date.lte=' + today + tvJunk +
              '&sort_by=first_air_date.desc&vote_count.gte=2'
          },
          {
            id: 'series_scifi_best',
            title: 'Лучшие фантастические сериалы',
            endpoint: 'discover/tv?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_TV_SCIFI_FANTASY +
              '&first_air_date.gte=' + recentFrom3Y +
              '&first_air_date.lte=' + today + tvJunk +
              '&sort_by=vote_average.desc&vote_count.gte=3'
          }
        ]
      },
      {
        id: 'movies',
        title: 'Фильмы',
        rows: [
          {
            id: 'movies_new',
            title: 'Фильмы',
            endpoint: 'discover/movie?with_origin_country=RU&with_original_language=ru' +
              '&primary_release_date.lte=' + today + movieJunk +
              '&sort_by=primary_release_date.desc&vote_count.gte=3'
          },
          {
            id: 'movies_best',
            title: 'Лучшие фильмы',
            endpoint: 'discover/movie?with_origin_country=RU&with_original_language=ru' +
              '&primary_release_date.gte=' + recentFrom3Y +
              '&primary_release_date.lte=' + today + movieJunk +
              '&sort_by=vote_average.desc&vote_count.gte=10'
          },
          {
            id: 'movies_detective',
            title: 'Детективы',
            endpoint: 'discover/movie?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_MYSTERY + '%7C' + GENRE_CRIME +
              '&primary_release_date.lte=' + today + movieJunk +
              '&sort_by=primary_release_date.desc&vote_count.gte=2'
          },
          {
            id: 'movies_detective_best',
            title: 'Лучшие детективы',
            endpoint: 'discover/movie?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_MYSTERY + '%7C' + GENRE_CRIME +
              '&primary_release_date.gte=' + recentFrom3Y +
              '&primary_release_date.lte=' + today + movieJunk +
              '&sort_by=vote_average.desc&vote_count.gte=5'
          },
          {
            id: 'movies_melo',
            title: 'Мелодрамы',
            endpoint: 'discover/movie?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_MELODRAMA +
              '&primary_release_date.lte=' + today + movieJunk +
              '&sort_by=primary_release_date.desc&vote_count.gte=2'
          },
          {
            id: 'movies_melo_best',
            title: 'Лучшие мелодрамы',
            endpoint: 'discover/movie?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_MELODRAMA +
              '&primary_release_date.gte=' + recentFrom3Y +
              '&primary_release_date.lte=' + today + movieJunk +
              '&sort_by=vote_average.desc&vote_count.gte=5'
          },
          {
            id: 'movies_comedy',
            title: 'Комедии',
            endpoint: 'discover/movie?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_COMEDY +
              '&primary_release_date.lte=' + today + movieJunk +
              '&sort_by=primary_release_date.desc&vote_count.gte=3'
          },
          {
            id: 'movies_comedy_best',
            title: 'Лучшие комедии',
            endpoint: 'discover/movie?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_COMEDY +
              '&primary_release_date.gte=' + recentFrom3Y +
              '&primary_release_date.lte=' + today + movieJunk +
              '&sort_by=vote_average.desc&vote_count.gte=5'
          },
          {
            id: 'movies_history',
            title: 'Исторические и военные фильмы',
            endpoint: 'discover/movie?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_HISTORY + '%7C' + GENRE_WAR +
              '&primary_release_date.lte=' + today + movieJunk +
              '&sort_by=primary_release_date.desc&vote_count.gte=2'
          },
          {
            id: 'movies_history_best',
            title: 'Лучшие исторические и военные фильмы',
            endpoint: 'discover/movie?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_HISTORY + '%7C' + GENRE_WAR +
              '&primary_release_date.gte=' + recentFrom3Y +
              '&primary_release_date.lte=' + today + movieJunk +
              '&sort_by=vote_average.desc&vote_count.gte=5'
          },
          {
            id: 'movies_scifi',
            title: 'Фантастические фильмы',
            endpoint: 'discover/movie?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_SCIFI + '%7C' + GENRE_FANTASY +
              '&primary_release_date.lte=' + today + movieJunk +
              '&sort_by=primary_release_date.desc&vote_count.gte=2'
          },
          {
            id: 'movies_scifi_best',
            title: 'Лучшие фантастические фильмы',
            endpoint: 'discover/movie?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_SCIFI + '%7C' + GENRE_FANTASY +
              '&primary_release_date.gte=' + recentFrom3Y +
              '&primary_release_date.lte=' + today + movieJunk +
              '&sort_by=vote_average.desc&vote_count.gte=5'
          }
        ]
      },
      {
        id: 'cartoons_tv',
        title: 'Мультсериалы',
        rows: [
          {
            id: 'cartoons_tv_new',
            title: 'Мультсериалы',
            endpoint: 'discover/tv?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_ANIMATION +
              '&first_air_date.lte=' + today +
              '&sort_by=first_air_date.desc&vote_count.gte=2'
          },
          {
            id: 'cartoons_tv_best',
            title: 'Лучшие мультсериалы',
            endpoint: 'discover/tv?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_ANIMATION +
              '&first_air_date.lte=' + today +
              '&sort_by=vote_average.desc&vote_count.gte=5'
          }
        ]
      },
      {
        id: 'cartoons_movie',
        title: 'Мультфильмы',
        rows: [
          {
            id: 'cartoons_movie_new',
            title: 'Мультфильмы',
            endpoint: 'discover/movie?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_ANIMATION +
              '&primary_release_date.lte=' + today +
              '&sort_by=primary_release_date.desc&vote_count.gte=2'
          },
          {
            id: 'cartoons_movie_best',
            title: 'Лучшие мультфильмы',
            endpoint: 'discover/movie?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_ANIMATION +
              '&primary_release_date.gte=' + recentFrom3Y +
              '&primary_release_date.lte=' + today +
              '&sort_by=vote_average.desc&vote_count.gte=5'
          }
        ]
      },
      {
        id: 'kids',
        title: 'Детские фильмы',
        rows: [
          {
            id: 'kids_best',
            title: 'Детские фильмы',
            endpoint: 'discover/movie?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_FAMILY +
              '&primary_release_date.lte=' + today + movieJunk +
              '&sort_by=vote_average.desc&vote_count.gte=5'
          }
        ]
      },
      {
        id: 'soviet',
        title: 'Советское',
        rows: [
          {
            id: 'soviet_series',
            title: 'Советские сериалы',
            endpoint: 'discover/tv?' + sovietCountry +
              '&first_air_date.lte=1991-12-31' + tvJunk +
              '&sort_by=vote_average.desc&vote_count.gte=5'
          },
          {
            id: 'soviet_movies',
            title: 'Советские фильмы',
            endpoint: 'discover/movie?' + sovietCountry +
              '&primary_release_date.lte=1991-12-31' + movieJunk +
              '&sort_by=vote_average.desc&vote_count.gte=20'
          },
          {
            id: 'soviet_cartoons_tv',
            title: 'Советские мультсериалы',
            endpoint: 'discover/tv?' + sovietCountry +
              '&with_genres=' + GENRE_ANIMATION +
              '&first_air_date.lte=1991-12-31' +
              '&sort_by=vote_average.desc&vote_count.gte=3'
          },
          {
            id: 'soviet_cartoons_movie',
            title: 'Советские мультфильмы',
            endpoint: 'discover/movie?' + sovietCountry +
              '&with_genres=' + GENRE_ANIMATION +
              '&primary_release_date.lte=1991-12-31' +
              '&sort_by=vote_average.desc&vote_count.gte=10'
          },
          {
            id: 'soviet_kids',
            title: 'Советские детские фильмы',
            endpoint: 'discover/movie?' + sovietCountry +
              '&with_genres=' + GENRE_FAMILY +
              '&primary_release_date.lte=1991-12-31' + movieJunk +
              '&sort_by=vote_average.desc&vote_count.gte=10'
          }
        ]
      }
    ];
  }

  function getAllRowsMap() {
    var blocks = getBlocksConfig();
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

    return { map: map, defaultOrder: defaultOrder };
  }

  function getSavedRowOrder() {
    var data = getAllRowsMap();
    var map = data.map;
    var defaultOrder = data.defaultOrder;
    var saved = null;

    try {
      saved = Lampa.Storage.get(PLUGIN_ID + '_row_order', null);
      if (typeof saved === 'string') {
        saved = JSON.parse(saved);
      }
    } catch (e) {
      logWarn('getSavedRowOrder', e);
      saved = null;
    }

    if (!Array.isArray(saved) || !saved.length) {
      return defaultOrder.slice();
    }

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
        if (map[gId] && map[gId].isBest) {
          allBest.push(gId);
        } else {
          allRegular.push(gId);
        }
      }
      return mode === 'global_start'
        ? allBest.concat(allRegular)
        : allRegular.concat(allBest);
    }

    var result = order.slice();
    var blockIndices = {};

    for (var i = 0; i < result.length; i++) {
      var entry = map[result[i]];
      if (!entry) continue;
      if (!blockIndices[entry.blockId]) {
        blockIndices[entry.blockId] = [];
      }
      blockIndices[entry.blockId].push(i);
    }

    for (var blockId in blockIndices) {
      if (!blockIndices.hasOwnProperty(blockId)) continue;
      var indices = blockIndices[blockId];
      var regular = [];
      var best = [];

      for (var j = 0; j < indices.length; j++) {
        var rowId = result[indices[j]];
        if (map[rowId] && map[rowId].isBest) {
          best.push(rowId);
        } else {
          regular.push(rowId);
        }
      }

      var combined = mode === 'section_start'
        ? best.concat(regular)
        : regular.concat(best);

      for (var k = 0; k < indices.length; k++) {
        result[indices[k]] = combined[k];
      }
    }

    return result;
  }

  function getEffectiveRowOrder() {
    var data = getAllRowsMap();
    var order = getSavedRowOrder();
    return applyBestPosition(order, data.map, getBestPosition());
  }

  function saveRowOrder(order) {
    try {
      Lampa.Storage.set(PLUGIN_ID + '_row_order', order);
    } catch (e) {
      logWarn('saveRowOrder', e);
    }
  }

  function filterWatched(results) {
    if (!Array.isArray(results)) return [];
    if (!getBool('hide_watched', true)) return results;

    var watchedMap = getWatchedMap();
    return results.filter(function (item) {
      var key = getCardKey(item);
      return !key || !watchedMap[key];
    });
  }

  function filterCards(results) {
    if (!Array.isArray(results)) return [];

    var strict = results.filter(function (item) {
      return !!(
        item &&
        item.poster_path &&
        typeof item.overview === 'string' &&
        item.overview.trim().length > 0
      );
    });

    if (strict.length >= 5) return strict;

    var withPoster = results.filter(function (item) {
      return !!(item && item.poster_path);
    });

    return withPoster.length ? withPoster : results;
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
      try {
        task.call(payload);
      } catch (e) {
        logWarn('task.call', e);
      }
      pumpQueue();
    }

    try {
      Lampa.Api.sources.tmdb.get(
        task.endpoint,
        { page: 1 },
        function (json) {
          json = json || {};
          var cleaned = filterCards(json.results);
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
            results: filterWatched(cleaned),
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

  function makeTmdbPart(title, endpoint) {
    return function (call) {
      var cached = responseCache[endpoint];
      if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
        call({
          title: title,
          url: endpoint,
          source: 'tmdb',
          results: filterWatched(cached.results.slice()),
          page: 1,
          total_pages: cached.total_pages
        });
        return;
      }

      requestQueue.push({
        title: title,
        endpoint: endpoint,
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
    var data = getAllRowsMap();
    var map = data.map;
    var order = getEffectiveRowOrder();
    var parts = [];

    if (getBool('show_watching_now', true) && getWatchingList().length > 0) {
      parts.push(makeWatchingNowPart());
    }

    for (var i = 0; i < order.length; i++) {
      var entry = map[order[i]];
      if (!entry) continue;
      if (!getBool('block_' + entry.blockId, true)) continue;
      if (!getBool('row_' + entry.row.id, true)) continue;

      parts.push(makeTmdbPart(entry.row.title, entry.row.endpoint));
    }

    if (!parts.length && data.defaultOrder.length) {
      var fallback = map[data.defaultOrder[0]].row;
      parts.push(makeTmdbPart(fallback.title, fallback.endpoint));
    }

    return parts;
  }

  function reloadMain(mode) {
    try {
      currentMode = mode;
      patchMainScreen();

      var activityParams = {
        url: '',
        title: mode === 'ru' ? 'Наше кино' : 'Главная',
        component: 'main',
        source: 'tmdb',
        page: 1,
        ru_mode: mode,
        ru_ts: Date.now()
      };

      var active = Lampa.Activity && typeof Lampa.Activity.active === 'function'
        ? Lampa.Activity.active()
        : null;

      if (active && active.component === 'main' && typeof Lampa.Activity.replace === 'function') {
        Lampa.Activity.replace(activityParams);
      } else if (Lampa.Activity && typeof Lampa.Activity.push === 'function') {
        Lampa.Activity.push(activityParams);
      }
    } catch (e) {
      logWarn('reloadMain', e);
    }
  }

  function applyDirtySettings() {
    if (!settingsDirty) return;

    try {
      var active = Lampa.Activity && typeof Lampa.Activity.active === 'function'
        ? Lampa.Activity.active()
        : null;

      if (!active || active.component === 'main') {
        settingsDirty = false;
        var sm = getStartMode();
        var targetMode = sm === 'standard' ? 'standard' : 'ru';
        currentMode = targetMode;

        setTimeout(function () {
          reloadMain(targetMode);
        }, 150);
      }
    } catch (e) {
      logWarn('applyDirtySettings', e);
    }
  }

  function ensureRuMainIfNeeded() {
    try {
      if (getStartMode() !== 'ru') return;
      if (lastRenderedMode === 'ru') return;

      var now = Date.now();
      if (now - lastAutoReloadAt < 1500) return;

      var active = Lampa.Activity && typeof Lampa.Activity.active === 'function'
        ? Lampa.Activity.active()
        : null;

      if (!active || active.component === 'main') {
        lastAutoReloadAt = now;
        reloadMain('ru');
      }
    } catch (e) {
      logWarn('ensureRuMainIfNeeded', e);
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
        var sm = getStartMode();
        var forcedRu = !!(params && params.ru_mode === 'ru');
        var useStandard = !forcedRu && (sm === 'standard' || (sm === 'ask' && currentMode === 'standard'));

        if (useStandard && typeof originalMain === 'function') {
          lastRenderedMode = 'standard';
          return originalMain.call(this, params, oncomplite, onerror);
        }

        lastRenderedMode = 'ru';
        var parts = buildRuParts();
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

      var seconds = 5;
      var closed = false;
      var timer = null;

      var $html = $(
        '<div class="about">' +
          'Выберите режим главной страницы.<br>' +
          '<span class="ru-mode-countdown" style="opacity:0.75;">Автовыбор «Русское» через ' + seconds + ' сек...</span>' +
          '<div style="opacity:0.4;font-size:0.8em;margin-top:0.5em;">' + PLUGIN_VER + '</div>' +
        '</div>'
      );

      function stopTimer() {
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
      }

      function closeSafe() {
        if (closed) return;
        closed = true;
        isModalOpen = false;
        stopTimer();
        try {
          Lampa.Modal.close();
        } catch (e) {
          logWarn('Modal.close', e);
        }
      }

      function applyMode(newMode) {
        var needReload = lastRenderedMode !== newMode;
        currentMode = newMode;
        closeSafe();

        if (needReload) {
          reloadMain(newMode);
        }
      }

      Lampa.Modal.open({
        title: 'Главная страница',
        html: $html,
        size: 'small',
        buttons_position: 'outside',
        buttons: [
          {
            name: 'Русское',
            onSelect: function () {
              applyMode('ru');
            }
          },
          {
            name: 'Стандарт',
            onSelect: function () {
              applyMode('standard');
            }
          }
        ],
        onBack: function () {
          applyMode('ru');
        }
      });

      timer = setInterval(function () {
        seconds -= 1;
        if (seconds <= 0) {
          applyMode('ru');
        } else {
          $html.find('.ru-mode-countdown').text('Автовыбор «Русское» через ' + seconds + ' сек...');
        }
      }, 1000);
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

      if (sm === 'ask') {
        setTimeout(showModeModal, 300);
      } else if (sm === 'ru') {
        setTimeout(ensureRuMainIfNeeded, 300);
      }
    } catch (e) {
      logWarn('handleAppResume', e);
    }
  }

  // --- Кнопки «Смотрю», «Просмотрено» и «Список просмотренного» в карточке фильма ---

  function updateWatchingButtonUI($btn, watching) {
    $btn.find('span').text(watching ? 'Смотрю ✓' : 'Смотрю');
    $btn.css('opacity', watching ? '1' : '0.85');
    if (watching) {
      $btn.addClass('active');
    } else {
      $btn.removeClass('active');
    }
  }

  function updateWatchedButtonUI($btn, watched) {
    $btn.find('span').text(watched ? 'Просмотрено ✓' : 'Просмотрено');
    $btn.css('opacity', watched ? '1' : '0.85');
    if (watched) {
      $btn.addClass('active');
    } else {
      $btn.removeClass('active');
    }
  }

  function injectCardButtons(e) {
    try {
      if (!e || !e.data || !e.data.movie || !e.object || !e.object.activity) return;
      var card = e.data.movie;
      lastOpenedCard = card;

      var $render = e.object.activity.render();
      if (!$render || !$render.length) return;
      if ($render.find('.button--ru-watched').length) return;

      var $buttons = $render.find('.full-start-new__buttons, .full-start__buttons').first();
      if (!$buttons.length) return;

      var eyeIcon =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>' +
        '<circle cx="12" cy="12" r="3"></circle>' +
        '</svg>';

      var checkIcon =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
        '<polyline points="20 6 9 17 4 12"></polyline>' +
        '</svg>';

      var listIcon =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<line x1="8" y1="6" x2="21" y2="6"></line>' +
        '<line x1="8" y1="12" x2="21" y2="12"></line>' +
        '<line x1="8" y1="18" x2="21" y2="18"></line>' +
        '<line x1="3" y1="6" x2="3.01" y2="6"></line>' +
        '<line x1="3" y1="12" x2="3.01" y2="12"></line>' +
        '<line x1="3" y1="18" x2="3.01" y2="18"></line>' +
        '</svg>';

      var $btnWatching = $(
        '<div class="full-start__button selector button--ru-watching">' +
          eyeIcon +
          '<span></span>' +
        '</div>'
      );

      var $btnWatched = $(
        '<div class="full-start__button selector button--ru-watched">' +
          checkIcon +
          '<span></span>' +
        '</div>'
      );

      var $btnWatchedList = $(
        '<div class="full-start__button selector button--ru-watched-list">' +
          listIcon +
          '<span>Список просмотренного</span>' +
        '</div>'
      );

      updateWatchingButtonUI($btnWatching, isCardWatching(card));
      updateWatchedButtonUI($btnWatched, isCardWatched(card));

      $btnWatching.on('hover:enter', function () {
        var nowWatching = toggleWatching(card);
        updateWatchingButtonUI($btnWatching, nowWatching);
        updateWatchedButtonUI($btnWatched, isCardWatched(card));
        settingsDirty = true;
      });

      $btnWatched.on('hover:enter', function () {
        var nowWatched = toggleWatched(card);
        updateWatchedButtonUI($btnWatched, nowWatched);
        updateWatchingButtonUI($btnWatching, isCardWatching(card));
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
        $buttons.append($btnWatching);
        $buttons.append($btnWatched);
      }

      $buttons.append($btnWatchedList);
    } catch (err) {
      logWarn('injectCardButtons', err);
    }
  }

  function resolveCurrentCard(candidate) {
    if (candidate && candidate.id) return candidate;
    try {
      var active = Lampa.Activity && typeof Lampa.Activity.active === 'function'
        ? Lampa.Activity.active()
        : null;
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
      if (!obj || typeof obj[methodName] !== 'function') return;
      if (obj[methodName]._ruWrapped) return;
      var orig = obj[methodName];
      var wrapped = function () {
        try {
          onCall(arguments);
        } catch (err) {
          logWarn('wrap:' + methodName, err);
        }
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
      if (a.id && (a.title || a.name || a.original_title || a.original_name || a.poster_path)) {
        return a;
      }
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
            markCardAsWatching(
              extractCardFromArgs(args),
              extractTorrentFromArgs(args, false)
            );
          });
        });
      }

      if (window.Lampa && Lampa.Android) {
        wrapMethod(Lampa.Android, 'openTorrent', function (args) {
          markCardAsWatching(
            extractCardFromArgs(args),
            extractTorrentFromArgs(args, true)
          );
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
          if (e && e.type === 'complite') {
            injectCardButtons(e);
          }
        });
      }

      // 1. Встроенный плеер (торрент или онлайн)
      if (window.Lampa && Lampa.Player && Lampa.Player.listener) {
        Lampa.Player.listener.follow('start', function (e) {
          markCardAsWatching(e && (e.card || e.movie || (e.data && e.data.card)), null);
        });
      }

      // 2. Внешний плеер (Vimu / MX Player): Lampa пишет карточку в «Историю» при открытии торрента
      if (window.Lampa && Lampa.Favorite && Lampa.Favorite.listener) {
        Lampa.Favorite.listener.follow('add', function (e) {
          if (e && e.where === 'history') {
            markCardAsWatching(e.card, null);
          }
        });
      }

      // 3. Отправка торрента в торрент-качалку (Android / клиент / magnet)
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
              if (settingsDirty) {
                applyDirtySettings();
              } else if (getStartMode() === 'ru' && lastRenderedMode !== 'ru') {
                setTimeout(ensureRuMainIfNeeded, 200);
              }
            }
          } catch (err) {
            logWarn('activityListener', err);
          }
        });

        Lampa.Listener.follow('settings', function (e) {
          if (e && e.type === 'close') {
            applyDirtySettings();
          }
        });
      }

      if (window.Lampa && Lampa.Settings && Lampa.Settings.listener) {
        Lampa.Settings.listener.follow('close', function () {
          applyDirtySettings();
        });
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

            if (!stayInSettings) {
              applyDirtySettings();
            }
          } catch (err) {
            logWarn('controllerToggle', err);
          }
        });
      }
    } catch (e) {
      logWarn('hookAppEvents', e);
    }
  }

  // --- Боковое меню и списки ---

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

  function openWatchedListSelect(returnController) {
    var targetBack = returnController || 'settings_component';
    try {
      if (!window.Lampa || !Lampa.Select) return;

      var list = getWatchedList();
      if (!list.length) {
        if (Lampa.Noty && typeof Lampa.Noty.show === 'function') {
          Lampa.Noty.show('Список просмотренного пуст');
        }
        backToController(targetBack);
        return;
      }

      var items = [
        {
          title: 'Очистить весь список (' + list.length + ')',
          subtitle: 'Вернуть все фильмы и сериалы на главную',
          clearAll: true
        }
      ];

      for (var i = 0; i < list.length; i++) {
        var card = list[i];
        items.push({
          title: getCardTitle(card),
          subtitle: 'Нажмите, чтобы убрать из просмотренного',
          card: card
        });
      }

      Lampa.Select.show({
        title: 'Просмотрено (' + list.length + ')',
        items: items,
        onSelect: function (item) {
          if (item.clearAll) {
            writeStorageArray('watched_list', []);
            settingsDirty = true;
            if (Lampa.Noty && typeof Lampa.Noty.show === 'function') {
              Lampa.Noty.show('Список просмотренного очищен');
            }
            backToController(targetBack);
          } else if (item.card) {
            removeFromWatched(item.card);
            settingsDirty = true;
            openWatchedListSelect(targetBack);
          }
        },
        onBack: function () {
          backToController(targetBack);
        }
      });
    } catch (e) {
      logWarn('openWatchedListSelect', e);
      backToController(targetBack);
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
        '<rect x="2" y="4" width="20" height="16" rx="2"/>' +
        '<polygon points="10,9 16,12 10,15" fill="currentColor" stroke="none"/>' +
        '</svg>';

      var icoWatching =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>' +
        '<circle cx="12" cy="12" r="3"/>' +
        '</svg>';

      var icoWatched =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
        '<polyline points="20 6 9 17 4 12"/>' +
        '</svg>';

      addMenuItem($menuList, PLUGIN_ID, 'Наше кино', icoMain, function () {
        currentMode = 'ru';
        patchMainScreen();
        Lampa.Activity.push({
          url: '',
          title: 'Наше кино',
          component: 'main',
          source: 'tmdb',
          page: 1,
          ru_mode: 'ru',
          ru_ts: Date.now()
        });
      });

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

  function openBlockRowsSelect(block, focusRowId) {
    try {
      if (!window.Lampa || !Lampa.Select) return;

      var items = [];
      for (var i = 0; i < block.rows.length; i++) {
        var row = block.rows[i];
        var enabled = getBool('row_' + row.id, true);
        items.push({
          title: (enabled ? '✓ ' : '✗ ') + row.title,
          subtitle: enabled ? 'Показывается на главной' : 'Скрыт',
          rowId: row.id,
          enabled: enabled,
          selected: row.id === focusRowId
        });
      }

      Lampa.Select.show({
        title: 'Ряды: ' + block.title,
        items: items,
        onSelect: function (item) {
          try {
            Lampa.Storage.set(PLUGIN_ID + '_row_' + item.rowId, !item.enabled);
            settingsDirty = true;
          } catch (e) {
            logWarn('toggleRow', e);
          }
          openBlockRowsSelect(block, item.rowId);
        },
        onBack: function () {
          backToSettings();
        }
      });
    } catch (e) {
      logWarn('openBlockRowsSelect', e);
      backToSettings();
    }
  }

  function getActiveRowIds() {
    var data = getAllRowsMap();
    var map = data.map;
    var fullOrder = getEffectiveRowOrder();
    var activeIds = [];

    for (var i = 0; i < fullOrder.length; i++) {
      var id = fullOrder[i];
      var entry = map[id];
      if (!entry) continue;
      if (getBool('block_' + entry.blockId, true) && getBool('row_' + id, true)) {
        activeIds.push(id);
      }
    }

    return activeIds;
  }

  function moveRowInOrder(rowId, action) {
    var fullOrder = getEffectiveRowOrder();
    var activeIds = getActiveRowIds();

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

      var hiddenIds = [];
      for (var j = 0; j < fullOrder.length; j++) {
        if (activeIds.indexOf(fullOrder[j]) === -1) {
          hiddenIds.push(fullOrder[j]);
        }
      }

      saveRowOrder(activeIds.concat(hiddenIds));
      settingsDirty = true;
    }

    return { pos: newIdx + 1, total: activeIds.length };
  }

  function openRowMoveActions(rowId, rowTitle, pos, total, focusAction) {
    try {
      if (!window.Lampa || !Lampa.Select) return;

      var actions = [
        { title: 'На самый верх (1-е место)', action: 'top', selected: focusAction === 'top' },
        { title: 'Поднять выше', action: 'up', selected: focusAction === 'up' },
        { title: 'Опустить ниже', action: 'down', selected: focusAction === 'down' },
        { title: 'В самый низ', action: 'bottom', selected: focusAction === 'bottom' }
      ];

      Lampa.Select.show({
        title: pos + '/' + total + ' — ' + rowTitle,
        items: actions,
        onSelect: function (item) {
          var res = moveRowInOrder(rowId, item.action);
          if (item.action === 'up' || item.action === 'down') {
            openRowMoveActions(rowId, rowTitle, res.pos, res.total, item.action);
          } else {
            openRowOrderSelect(rowId);
          }
        },
        onBack: function () {
          openRowOrderSelect(rowId);
        }
      });
    } catch (e) {
      logWarn('openRowMoveActions', e);
      openRowOrderSelect(rowId);
    }
  }

  function openRowOrderSelect(focusRowId) {
    try {
      if (!window.Lampa || !Lampa.Select) return;

      var data = getAllRowsMap();
      var map = data.map;
      var activeIds = getActiveRowIds();
      var items = [];

      for (var i = 0; i < activeIds.length; i++) {
        var id = activeIds[i];
        var entry = map[id];
        if (!entry) continue;

        var pos = i + 1;
        items.push({
          title: pos + '. ' + entry.row.title,
          subtitle: entry.blockTitle,
          rowId: id,
          rowTitle: entry.row.title,
          pos: pos,
          selected: id === focusRowId
        });
      }

      if (!items.length) {
        if (Lampa.Noty && typeof Lampa.Noty.show === 'function') {
          Lampa.Noty.show('Нет включённых рядов для сортировки');
        }
        backToSettings();
        return;
      }

      var total = items.length;

      Lampa.Select.show({
        title: 'Порядок рядов (выберите ряд)',
        items: items,
        onSelect: function (item) {
          openRowMoveActions(item.rowId, item.rowTitle, item.pos, total, null);
        },
        onBack: function () {
          backToSettings();
        }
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
      currentMode = 'ru';
      var blocks = getBlocksConfig();
      var defaultOrder = [];
      for (var i = 0; i < blocks.length; i++) {
        Lampa.Storage.set(PLUGIN_ID + '_block_' + blocks[i].id, true);
        for (var j = 0; j < blocks[i].rows.length; j++) {
          var rowId = blocks[i].rows[j].id;
          Lampa.Storage.set(PLUGIN_ID + '_row_' + rowId, true);
          defaultOrder.push(rowId);
        }
      }
      saveRowOrder(defaultOrder);
      responseCache = {};
      settingsDirty = true;

      if (Lampa.Noty && typeof Lampa.Noty.show === 'function') {
        Lampa.Noty.show('Настройки и порядок рядов сброшены');
      }
      if (Lampa.Settings && typeof Lampa.Settings.update === 'function') {
        Lampa.Settings.update();
      }
    } catch (e) {
      logWarn('resetAllSettings', e);
    }
  }

  function addSettingsSection() {
    try {
      if (!window.Lampa || !Lampa.SettingsApi) return;

      var blocks = getBlocksConfig();

      Lampa.SettingsApi.addComponent({
        component: PLUGIN_ID,
        name: 'Наше кино',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><polygon points="10,9 16,12 10,15" fill="currentColor" stroke="none"/></svg>'
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: {
          name: PLUGIN_ID + '_start_mode',
          type: 'select',
          values: {
            'ask': 'Спрашивать при запуске (5 сек)',
            'ru': 'Всегда «Русское»',
            'standard': 'Всегда «Стандарт»'
          },
          default: 'ask'
        },
        field: {
          name: 'Режим при запуске',
          description: 'Как открывать главную страницу при старте (' + PLUGIN_VER + ')'
        },
        onChange: function (value) {
          currentMode = value === 'standard' ? 'standard' : 'ru';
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
        onChange: function () {
          settingsDirty = true;
        }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { type: 'title' },
        field: { name: 'Просмотры' }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: {
          name: PLUGIN_ID + '_show_watching_now',
          type: 'trigger',
          default: true
        },
        field: {
          name: 'Показывать ряд «Смотрю сейчас»',
          description: 'Начатые фильмы и сериалы вверху главной до отметки «Просмотрено»'
        },
        onChange: function () {
          settingsDirty = true;
        }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: {
          name: PLUGIN_ID + '_hide_watched',
          type: 'trigger',
          default: true
        },
        field: {
          name: 'Скрывать просмотренное с главной',
          description: 'Убирать отмеченные кнопкой «Просмотрено» фильмы и сериалы'
        },
        onChange: function () {
          settingsDirty = true;
        }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: {
          name: PLUGIN_ID + '_watched_list_btn',
          type: 'button'
        },
        field: {
          name: 'Список просмотренного',
          description: 'Посмотреть, вернуть на главную или очистить отмеченные'
        },
        onChange: function () {
          openWatchedListSelect('settings_component');
        }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { type: 'title' },
        field: { name: 'Главные категории' }
      });

      for (var i = 0; i < blocks.length; i++) {
        (function (block) {
          Lampa.SettingsApi.addParam({
            component: PLUGIN_ID,
            param: {
              name: PLUGIN_ID + '_block_' + block.id,
              type: 'trigger',
              default: true
            },
            field: {
              name: 'Блок: ' + block.title,
              description: 'Включить или скрыть всю категорию целиком'
            },
            onChange: function () {
              settingsDirty = true;
            }
          });
        })(blocks[i]);
      }

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { type: 'title' },
        field: { name: 'Тонкая настройка рядов' }
      });

      for (var k = 0; k < blocks.length; k++) {
        (function (block) {
          Lampa.SettingsApi.addParam({
            component: PLUGIN_ID,
            param: {
              name: PLUGIN_ID + '_open_' + block.id,
              type: 'button'
            },
            field: {
              name: 'Ряды: ' + block.title,
              description: 'Включить или скрыть отдельные подборки (' + block.rows.length + ' шт.)'
            },
            onChange: function () {
              openBlockRowsSelect(block, null);
            }
          });
        })(blocks[k]);
      }

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: {
          name: PLUGIN_ID + '_row_order_btn',
          type: 'button'
        },
        field: {
          name: 'Порядок рядов',
          description: 'Переместить любой ряд выше, ниже, на самый верх или в самый низ'
        },
        onChange: function () {
          openRowOrderSelect(null);
        }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: { type: 'title' },
        field: { name: 'Управление' }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: {
          name: PLUGIN_ID + '_apply_now',
          type: 'button'
        },
        field: {
          name: 'Применить и обновить главную',
          description: 'Закрыть настройки и перезагрузить главную страницу'
        },
        onChange: function () {
          settingsDirty = false;
          var sm = getStartMode();
          var targetMode = sm === 'standard' ? 'standard' : 'ru';
          closeSettingsCompletely();
          setTimeout(function () {
            reloadMain(targetMode);
          }, 200);
        }
      });

      Lampa.SettingsApi.addParam({
        component: PLUGIN_ID,
        param: {
          name: PLUGIN_ID + '_reset_all',
          type: 'button'
        },
        field: {
          name: 'Сбросить настройки по умолчанию',
          description: 'Включить все категории, сбросить порядок рядов и вернуть окно выбора'
        },
        onChange: function () {
          resetAllSettings();
        }
      });
    } catch (e) {
      logWarn('addSettingsSection', e);
    }
  }

  function applyInitialMode() {
    var sm = getStartMode();
    currentMode = sm === 'standard' ? 'standard' : 'ru';
  }

  function init() {
    if (initialized) return;
    initialized = true;

    try {
      applyInitialMode();
      registerCustomApiSource();
      addSettingsSection();
      patchMainScreen();
      setTimeout(addLeftMenuButtons, 500);
      hookAppEvents();
      hookPlaybackAndCardEvents();

      var sm = getStartMode();
      if (sm === 'ask') {
        setTimeout(showModeModal, 800);
      } else if (sm === 'ru') {
        setTimeout(ensureRuMainIfNeeded, 800);
      }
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
