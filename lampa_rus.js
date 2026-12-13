(function () {
  'use strict';

  var PLUGIN_ID = 'ru_only_main';
  var PLUGIN_VER = 'v25';
  var CACHE_TTL_MS = 15 * 60 * 1000; // 15 минут
  var MAX_CONCURRENT = 4;

  var initialized = false;
  var currentMode = 'ru'; // 'ru' или 'standard'
  var lastRenderedMode = null;
  var isModalOpen = false;
  var lastModalAt = 0;
  var lastAutoReloadAt = 0;
  var settingsDirty = false;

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
          var filtered = filterCards(json.results);
          var payload = {
            title: task.title,
            url: task.endpoint,
            source: 'tmdb',
            results: filtered,
            page: json.page || 1,
            total_pages: json.total_pages || 1
          };
          if (filtered.length > 0) {
            responseCache[task.endpoint] = {
              ts: Date.now(),
              results: filtered,
              total_pages: payload.total_pages
            };
          }
          done(payload);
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
          results: cached.results.slice(),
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

  function buildRuParts() {
    var data = getAllRowsMap();
    var map = data.map;
    var order = getEffectiveRowOrder();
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
    settingsDirty = false;

    try {
      var sm = getStartMode();
      var targetMode = sm === 'standard' ? 'standard' : 'ru';
      currentMode = targetMode;

      var active = Lampa.Activity && typeof Lampa.Activity.active === 'function'
        ? Lampa.Activity.active()
        : null;

      if (!active || active.component === 'main') {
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
            if (e && e.type === 'start' && e.component === 'main') {
              if (getStartMode() === 'ru' && lastRenderedMode !== 'ru') {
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
    } catch (e) {
      logWarn('addLeftMenuButton', e);
    }
  }

  function backToSettings() {
    try {
      if (Lampa.Controller && typeof Lampa.Controller.toggle === 'function') {
        Lampa.Controller.toggle('settings_component');
      }
    } catch (e) {
      logWarn('backToSettings', e);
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
      addSettingsSection();
      patchMainScreen();
      setTimeout(addLeftMenuButton, 500);
      hookAppEvents();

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
