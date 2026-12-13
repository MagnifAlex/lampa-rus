(function () {
  'use strict';

  var PLUGIN_ID = 'ru_only_main';

  // ID жанров TMDB
  var GENRE_MELODRAMA = 10749;
  var GENRE_MYSTERY = 9648;
  var GENRE_CRIME = 80;
  var GENRE_COMEDY = 35;
  var GENRE_HISTORY = 36;
  var GENRE_WAR = 10752;
  var GENRE_FAMILY = 10751;

  function formatToday() {
    var d = new Date();
    var m = ('0' + (d.getMonth() + 1)).slice(-2);
    var day = ('0' + d.getDate()).slice(-2);
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function getBool(key, defaultVal) {
    var val = Lampa.Storage.get(PLUGIN_ID + '_' + key, defaultVal);
    if (val === false || val === 'false') return false;
    if (val === true || val === 'true') return true;
    return defaultVal;
  }

  function getSettings() {
    var currentYear = new Date().getFullYear();
    var period = Lampa.Storage.get(PLUGIN_ID + '_period', '2');
    var sort = Lampa.Storage.get(PLUGIN_ID + '_sort', 'date');
    var minRating = parseFloat(Lampa.Storage.get(PLUGIN_ID + '_min_rating', '0'));
    if (isNaN(minRating)) minRating = 0;

    var minYear = null;
    if (period === 'current') minYear = currentYear;
    else if (period === '1') minYear = currentYear - 1;
    else if (period === '2') minYear = currentYear - 2;
    else if (period === '2020') minYear = 2020;
    else if (period === '2010') minYear = 2010;
    else if (period === 'all') minYear = null;
    else minYear = currentYear - 2;

    return {
      minYear: minYear,
      sort: sort,
      minRating: minRating,
      hideDefaults: getBool('hide_defaults', true),
      hideEmpty: getBool('hide_empty', true),
      detectiveCrime: getBool('detective_crime', true),
      showMenuBtn: getBool('show_menu_btn', true),
      rows: {
        series: getBool('row_series', true),
        movies: getBool('row_movies', true),
        melodramas_movie: getBool('row_melodramas_movie', true),
        melodramas_tv: getBool('row_melodramas_tv', true),
        detectives: getBool('row_detectives', true),
        comedies: getBool('row_comedies', true),
        soviet: getBool('row_soviet', true),
        history_war: getBool('row_history_war', false),
        family: getBool('row_family', false)
      }
    };
  }

  function filterCards(results, hideEmpty) {
    if (!Array.isArray(results)) return [];
    if (!hideEmpty) return results;

    var strict = results.filter(function (item) {
      return !!(item && item.poster_path && item.overview && item.overview.trim().length > 0);
    });

    if (strict.length >= 5) return strict;

    var withPoster = results.filter(function (item) {
      return !!(item && item.poster_path);
    });

    return withPoster.length ? withPoster : results;
  }

  function makeTmdbPart(title, endpoint, hideEmpty) {
    return function (call) {
      Lampa.Api.sources.tmdb.get(
        endpoint,
        { page: 1 },
        function (json) {
          json = json || {};
          json.title = title;
          json.url = endpoint;
          json.source = 'tmdb';
          json.results = filterCards(json.results, hideEmpty);
          call(json);
        },
        function () {
          call({ title: title, url: endpoint, source: 'tmdb', results: [] });
        }
      );
    };
  }

  function buildRuParts() {
    var cfg = getSettings();
    var today = formatToday();
    var parts = [];

    var tvDateFilter = '&first_air_date.lte=' + today;
    var movieDateFilter = '&primary_release_date.lte=' + today;

    if (cfg.minYear !== null) {
      tvDateFilter += '&first_air_date.gte=' + cfg.minYear + '-01-01';
      movieDateFilter += '&primary_release_date.gte=' + cfg.minYear + '-01-01';
    }

    var tvSort = cfg.sort === 'popularity' ? 'popularity.desc' : 'first_air_date.desc';
    var movieSort = cfg.sort === 'popularity' ? 'popularity.desc' : 'primary_release_date.desc';

    var ratingFilter = cfg.minRating > 0 ? '&vote_average.gte=' + cfg.minRating : '';
    var tvJunkFilter = '&without_genres=99,10763,10764,10767';

    if (cfg.rows.series) {
      parts.push(makeTmdbPart(
        'Новые русские сериалы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          tvDateFilter + tvJunkFilter + ratingFilter +
          '&sort_by=' + tvSort + '&vote_count.gte=3',
        cfg.hideEmpty
      ));
    }

    if (cfg.rows.movies) {
      parts.push(makeTmdbPart(
        'Новые русские фильмы',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          movieDateFilter + '&without_genres=99' + ratingFilter +
          '&sort_by=' + movieSort + '&vote_count.gte=3',
        cfg.hideEmpty
      ));
    }

    if (cfg.rows.melodramas_movie) {
      parts.push(makeTmdbPart(
        'Русские мелодрамы',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_MELODRAMA +
          movieDateFilter + ratingFilter +
          '&sort_by=' + movieSort + '&vote_count.gte=2',
        cfg.hideEmpty
      ));
    }

    if (cfg.rows.melodramas_tv) {
      parts.push(makeTmdbPart(
        'Сериалы-мелодрамы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_MELODRAMA +
          tvDateFilter + tvJunkFilter + ratingFilter +
          '&sort_by=' + tvSort + '&vote_count.gte=2',
        cfg.hideEmpty
      ));
    }

    if (cfg.rows.detectives) {
      var detectiveGenres = cfg.detectiveCrime
        ? GENRE_MYSTERY + '%7C' + GENRE_CRIME
        : String(GENRE_MYSTERY);

      parts.push(makeTmdbPart(
        'Русские сериалы-детективы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + detectiveGenres +
          tvDateFilter + tvJunkFilter + ratingFilter +
          '&sort_by=' + tvSort + '&vote_count.gte=2',
        cfg.hideEmpty
      ));
    }

    if (cfg.rows.comedies) {
      parts.push(makeTmdbPart(
        'Русские комедии',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_COMEDY +
          movieDateFilter + '&without_genres=99' + ratingFilter +
          '&sort_by=' + movieSort + '&vote_count.gte=3',
        cfg.hideEmpty
      ));
    }

    if (cfg.rows.soviet) {
      parts.push(makeTmdbPart(
        'Советская классика',
        'discover/movie?with_origin_country=SU&with_original_language=ru' +
          '&primary_release_date.lte=1991-12-31&without_genres=99' + ratingFilter +
          '&sort_by=popularity.desc&vote_count.gte=15',
        cfg.hideEmpty
      ));
    }

    if (cfg.rows.history_war) {
      parts.push(makeTmdbPart(
        'Исторические и военные',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_HISTORY + '%7C' + GENRE_WAR +
          movieDateFilter + '&without_genres=99' + ratingFilter +
          '&sort_by=' + movieSort + '&vote_count.gte=3',
        cfg.hideEmpty
      ));
    }

    if (cfg.rows.family) {
      parts.push(makeTmdbPart(
        'Семейное кино',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_FAMILY +
          movieDateFilter + '&without_genres=99' + ratingFilter +
          '&sort_by=' + movieSort + '&vote_count.gte=3',
        cfg.hideEmpty
      ));
    }

    // Защита на случай, если отключены все полки сразу
    if (!parts.length) {
      parts.push(makeTmdbPart(
        'Новые русские сериалы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          tvDateFilter + tvJunkFilter +
          '&sort_by=' + tvSort + '&vote_count.gte=3',
        cfg.hideEmpty
      ));
    }

    return parts;
  }

  function patchMainScreen() {
    if (!window.Lampa || !Lampa.Api || !Lampa.Api.sources || !Lampa.Api.sources.tmdb) return;

    var tmdb = Lampa.Api.sources.tmdb;
    if (tmdb._ruMainPatched) return;
    tmdb._ruMainPatched = true;

    var originalMain = tmdb.main;

    tmdb.main = function (params, oncomplite, onerror) {
      var cfg = getSettings();
      var forced = !!(params && params.ru_only_force);

      if (!cfg.hideDefaults && !forced && typeof originalMain === 'function') {
        return originalMain.call(this, params, oncomplite, onerror);
      }

      var parts = buildRuParts();
      Lampa.Api.partNext(parts, parts.length, oncomplite, onerror);
    };
  }

  function addLeftMenuButton() {
    var cfg = getSettings();
    if (!cfg.showMenuBtn) return;
    if ($('.menu__item[data-action="' + PLUGIN_ID + '"]').length) return;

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
      Lampa.Activity.push({
        url: '',
        title: 'Наше кино',
        component: 'main',
        source: 'tmdb',
        ru_only_force: true,
        page: 1
      });
    });

    var $menuList =$('.menu .menu__list').eq(0);
    if ($menuList.length) {$menuList.append(item);
    }
  }

  function addToggleParam(key, title, desc, defaultVal) {
    Lampa.SettingsApi.addParam({
      component: PLUGIN_ID,
      param: {
        name: PLUGIN_ID + '_' + key,
        type: 'trigger',
        default: defaultVal
      },
      field: {
        name: title,
        description: desc
      }
    });
  }

  function addSettingsSection() {
    if (!window.Lampa || !Lampa.SettingsApi) return;

    var currentYear = new Date().getFullYear();

    Lampa.SettingsApi.addComponent({
      component: PLUGIN_ID,
      name: 'Наше кино (главная)',
      icon: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 6h16v4H4zm0 4h16v4H4zm0 4h16v4H4z"/></svg>'
    });

    addToggleParam(
      'hide_defaults',
      'Заменять главную страницу',
      'Показывать на главной только русские подборки (нужен перезапуск)',
      true
    );

    addToggleParam(
      'show_menu_btn',
      'Кнопка «Наше кино» в меню',
      'Быстрый переход к русским подборкам из левого меню (нужен перезапуск)',
      true
    );

    Lampa.SettingsApi.addParam({
      component: PLUGIN_ID,
      param: {
        name: PLUGIN_ID + '_period',
        type: 'select',
        values: {
          'current': 'Только ' + currentYear + ' год',
          '1': 'С ' + (currentYear - 1) + ' года',
          '2': 'С ' + (currentYear - 2) + ' года',
          '2020': 'С 2020 года',
          '2010': 'С 2010 года',
          'all': 'Все годы (без ограничений)'
        },
        default: '2'
      },
      field: {
        name: 'Период выхода',
        description: 'Не влияет на полку «Советская классика» (нужен перезапуск)'
      }
    });

    Lampa.SettingsApi.addParam({
      component: PLUGIN_ID,
      param: {
        name: PLUGIN_ID + '_sort',
        type: 'select',
        values: {
          'date': 'Сначала новые',
          'popularity': 'Сначала популярные'
        },
        default: 'date'
      },
      field: {
        name: 'Сортировка подборок',
        description: 'Порядок карточек в рядах (нужен перезапуск)'
      }
    });

    Lampa.SettingsApi.addParam({
      component: PLUGIN_ID,
      param: {
        name: PLUGIN_ID + '_min_rating',
        type: 'select',
        values: {
          '0': 'Без фильтра',
          '5.5': 'Не ниже 5.5',
          '6.0': '
