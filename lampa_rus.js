(function () {
  'use strict';

  var PLUGIN_ID = 'ru_only_main';
  var PLUGIN_VER = 'v21';
  var currentMode = 'ru'; // 'ru' или 'standard'
  var lastRenderedMode = null;
  var isModalOpen = false;
  var lastModalAt = 0;
  var lastAutoReloadAt = 0;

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
  var GENRE_TV_SCIFI_FANTASY = 10765;
  var GENRE_SOAP = 10766;
  var GENRE_TV_WAR_POLITICS = 10768;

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
    } catch (e) {}
    return 'ask';
  }

  function getBool(key, defaultVal) {
    try {
      var val = Lampa.Storage.get(PLUGIN_ID + '_' + key, defaultVal);
      if (val === false || val === 'false') return false;
      if (val === true || val === 'true') return true;
    } catch (e) {}
    return defaultVal;
  }

  function getBlocksConfig() {
    var currentYear = new Date().getFullYear();
    var today = formatToday();
    var recentFrom3Y = (currentYear - 3) + '-01-01';
    var tvJunk = '&without_genres=99,10763,10764,10767,' + GENRE_ANIMATION;
    var tvMeloExclude = '&without_genres=99,10763,10764,10767,16,80,9648,35,10759,10765';
    var movieJunk = '&without_genres=99,' + GENRE_ANIMATION;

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
            title: 'Исторические сериалы',
            endpoint: 'discover/tv?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_TV_WAR_POLITICS +
              '&first_air_date.lte=' + today + tvJunk +
              '&sort_by=first_air_date.desc&vote_count.gte=1'
          },
          {
            id: 'series_history_best',
            title: 'Лучшие исторические сериалы',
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
            title: 'Исторические фильмы',
            endpoint: 'discover/movie?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_HISTORY +
              '&primary_release_date.lte=' + today + movieJunk +
              '&sort_by=primary_release_date.desc&vote_count.gte=2'
          },
          {
            id: 'movies_history_best',
            title: 'Лучшие исторические фильмы',
            endpoint: 'discover/movie?with_origin_country=RU&with_original_language=ru' +
              '&with_genres=' + GENRE_HISTORY +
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
            endpoint: 'discover/tv?with_origin_country=SU&with_original_language=ru' +
              '&first_air_date.lte=1991-12-31' + tvJunk +
              '&sort_by=vote_average.desc&vote_count.gte=5'
          },
          {
            id: 'soviet_movies',
            title: 'Советские фильмы',
            endpoint: 'discover/movie?with_origin_country=SU&with_original_language=ru' +
              '&primary_release_date.lte=1991-12-31' + movieJunk +
              '&sort_by=vote_average.desc&vote_count.gte=20'
          },
          {
            id: 'soviet_cartoons_tv',
            title: 'Советские мультсериалы',
            endpoint: 'discover/tv?with_origin_country=SU&with_original_language=ru' +
              '&with_genres=' + GENRE_ANIMATION +
              '&first_air_date.lte=1991-12-31' +
              '&sort_by=vote_average.desc&vote_count.gte=3'
          },
          {
            id: 'soviet_cartoons_movie',
            title: 'Советские мультфильмы',
            endpoint: 'discover/movie?with_origin_country=SU&with_original_language=ru' +
              '&with_genres=' + GENRE_ANIMATION +
              '&primary_release_date.lte=1991-12-31' +
              '&sort_by=vote_average.desc&vote_count.gte=10'
          },
          {
            id: 'soviet_kids',
            title: 'Советские детские фильмы',
            endpoint: 'discover/movie?with_origin_country=SU&with_original_language=ru' +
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
          blockTitle: block.title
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

  function saveRowOrder(order) {
    try {
      Lampa.Storage.set(PLUGIN_ID + '_row_order', order);
    } catch (e) {}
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

  function makeTmdbPart(title, endpoint) {
    return function (call) {
      try {
        Lampa.Api.sources.tmdb.get(
          endpoint,
          { page: 1 },
          function (json) {
            json = json || {};
            json.title = title;
            json.url = endpoint;
            json.source = 'tmdb';
            json.results = filterCards(json.results);
            call(json);
          },
          function () {
            call({ title: title, url: endpoint, source: 'tmdb', results: [] });
          }
        );
      } catch (e) {
        call({ title: title, url: endpoint, source: 'tmdb', results: [] });
      }
    };
  }

  function buildRuParts() {
    var data = getAllRowsMap();
    var map = data.map;
    var order = getSavedRowOrder();
    var parts = [];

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

      if (Lampa.Activity && typeof Lampa.Activity.replace === 'function') {
        Lampa.Activity.replace(activityParams);
      } else if (Lampa.Activity && typeof Lampa.Activity.push === 'function') {
        Lampa.Activity.push(activityParams);
      }
    } catch (e) {}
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
    } catch (e) {}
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
    } catch (e) {}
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
        } catch (e) {}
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
    } catch (e) {}
  }

  function hookAppResume() {
    try {
      document.addEventListener('resume', handleAppResume, false);

      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) handleAppResume();
      });

      window.addEventListener('pageshow', function (e) {
        if (e && e.persisted) handleAppResume();
      });
    } catch (e) {}
  }

  function addLeftMenuButton() {
    try {
      if (typeof window.$ !== 'function') return;
      if ($('.menu__item[data-action="' + PLUGIN_ID + '"]').length) return;

      var $menuList = $('.menu .menu__list').eq(0);
      if (!$menuList.length) return;

      var ico =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<rect x="2" y="4" width="20" height="16" rx="2"/>' +
        '<polygon points="10,9 16,12 10,15" fill="currentColor" stroke="none"/>' +
        '</svg>';

      var item = $(
        '<li class="menu__item selector" data-action="' + PLUGIN_ID + '">' +
          '<div class="menu__ico">' + ico + '</div>' +
          '<div class="menu__text">Наше кино</div>' +
        '</li>'
      );

      item.on('hover:enter', function () {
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

      $menuList.append(item);
    } catch (e) {}
  }

  function backToSettings() {
    try {
      if (Lampa.Controller && typeof Lampa.Controller.toggle === 'function') {
        Lampa.Controller.toggle('settings_component');
      }
    } catch (e) {}
  }

  function openBlockRowsSelect(block) {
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
          enabled: enabled
        });
      }

      Lampa.Select.show({
        title: 'Ряды: ' + block.title,
        items: items,
        onSelect: function (item) {
          try {
            Lampa.Storage.set(PLUGIN_ID + '_row_' + item.rowId, !item.enabled);
          } catch (e) {}
          openBlockRowsSelect(block);
        },
        onBack: function () {
          backToSettings();
        }
      });
    } catch (e) {
      backToSettings();
    }
  }

  function moveRowInOrder(rowId, action) {
    var data = getAllRowsMap();
    var map = data.map;
    var fullOrder = getSavedRowOrder();

    // Список только видимых (включённых) рядов в текущем порядке
    var activeIds = [];
    for (var i = 0; i < fullOrder.length; i++) {
      var id = fullOrder[i];
      var entry = map[id];
      if (!entry) continue;
      if (getBool('block_' + entry.blockId, true) && getBool('row_' + id, true)) {
        activeIds.push(id);
      }
    }

    var idx = activeIds.indexOf(rowId);
    if (idx === -1) return;

    var newIdx = idx;
    if (action === 'top') newIdx = 0;
    else if (action === 'up') newIdx = Math.max(0, idx - 1);
    else if (action === 'down') newIdx = Math.min(activeIds.length - 1, idx + 1);
    else if (action === 'bottom') newIdx = activeIds.length - 1;

    if (newIdx === idx) return;

    activeIds.splice(idx, 1);
    activeIds.splice(newIdx, 0, rowId);

    // Собираем обратно полный список: сначала новый порядок активных, затем скрытые
    var hiddenIds = [];
    for (var j = 0; j < fullOrder.length; j++) {
      if (activeIds.indexOf(fullOrder[j]) === -1) {
        hiddenIds.push(fullOrder[j]);
      }
    }

    saveRowOrder(activeIds.concat(hiddenIds));
  }

  function openRowMoveActions(rowId, rowTitle, pos, total) {
    try {
      if (!window.Lampa || !Lampa.Select) return;

      var actions = [
        { title: 'На самый верх (1-е место)', action: 'top' },
        { title: 'Поднять выше', action: 'up' },
        { title: 'Опустить ниже', action: 'down' },
        { title: 'В самый низ', action: 'bottom' }
      ];

      Lampa.Select.show({
        title: pos + '/' + total + ' — ' + rowTitle,
        items: actions,
        onSelect: function (item) {
          moveRowInOrder(rowId, item.action);
          openRowOrderSelect();
        },
        onBack: function () {
          openRowOrderSelect();
        }
      });
    } catch (e) {
      openRowOrderSelect();
    }
  }

  function openRowOrderSelect() {
    try {
      if (!window.Lampa || !Lampa.Select) return;

      var data = getAllRowsMap();
      var map = data.map;
      var order = getSavedRowOrder();
      var items = [];
      var pos = 0;

      for (var i = 0; i < order.length; i++) {
        var id = order[i];
        var entry = map[id];
        if (!entry) continue;
        if (!getBool('block_' + entry.blockId, true)) continue;
        if (!getBool('row_' + id, true)) continue;

        pos += 1;
        items.push({
          title: pos + '. ' + entry.row.title,
          subtitle: entry.blockTitle,
          rowId: id,
          rowTitle: entry.row.title,
          pos: pos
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
          openRowMoveActions(item.rowId, item.rowTitle, item.pos, total);
        },
        onBack: function () {
          backToSettings();
        }
      });
    } catch (e) {
      backToSettings();
    }
  }

  function resetAllSettings() {
    try {
      Lampa.Storage.set(PLUGIN_ID + '_start_mode', 'ask');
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

      if (Lampa.Noty && typeof Lampa.Noty.show === 'function') {
        Lampa.Noty.show('Настройки и порядок рядов сброшены');
      }
      if (Lampa.Settings && typeof Lampa.Settings.update === 'function') {
        Lampa.Settings.update();
      }
    } catch (e) {}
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
              openBlockRowsSelect(block);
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
          openRowOrderSelect();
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
          description: 'Перезагрузить главную страницу с новыми настройками'
        },
        onChange: function () {
          var sm = getStartMode();
          var targetMode = sm === 'standard' ? 'standard' : 'ru';
          if (Lampa.Controller && typeof Lampa.Controller.back === 'function') {
            Lampa.Controller.back();
          }
          setTimeout(function () {
            reloadMain(targetMode);
          }, 150);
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
    } catch (e) {}
  }

  function applyInitialMode() {
    var sm = getStartMode();
    currentMode = sm === 'standard' ? 'standard' : 'ru';
  }

  function init() {
    try {
      applyInitialMode();
      addSettingsSection();
      patchMainScreen();
      setTimeout(addLeftMenuButton, 500);

      var sm = getStartMode();
      if (sm === 'ask') {
        setTimeout(showModeModal, 800);
      } else if (sm === 'ru') {
        setTimeout(ensureRuMainIfNeeded, 800);
        setTimeout(ensureRuMainIfNeeded, 2000);
      }

      hookAppResume();
    } catch (e) {}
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
  } catch (e) {}
})();
