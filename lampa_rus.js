(function () {
  'use strict';

  var PLUGIN_ID = 'ru_only_main';
  var GENRE_MELODRAMA = 10749; // Мелодрама (Romance) в TMDB
  var GENRE_MYSTERY = 9648;    // Детектив (Mystery) в TMDB

  function getSettings() {
    var yearsBack = parseInt(Lampa.Storage.get(PLUGIN_ID + '_years', '2'), 10);
    if (isNaN(yearsBack) || yearsBack < 0) yearsBack = 2;

    var hideDefaults = Lampa.Storage.get(PLUGIN_ID + '_hide_defaults', true);
    var minYear = new Date().getFullYear() - yearsBack;

    return {
      minYear: minYear,
      hideDefaults: hideDefaults !== false
    };
  }

  function allowedTitlesSet() {
    return {
      'Новые русские сериалы': true,
      'Новые русские фильмы': true,
      'Русские мелодрамы': true,
      'Русские сериалы-детективы': true
    };
  }

  function filterDefaultRows() {
    var cfg = getSettings();
    if (!cfg.hideDefaults) return;

    var allowed = allowedTitlesSet();

    // 1. Чистим реестр Lampa.ContentRows, если он доступен как массив
    if (Lampa.ContentRows && Array.isArray(Lampa.ContentRows.rows)) {
      Lampa.ContentRows.rows = Lampa.ContentRows.rows.filter(function (row) {
        return !!(row && allowed[row.title]);
      });
    }

    // 2. Удаляем уже отрисованные на главной стандартные ряды (.items-line)
    $('.items-line').each(function () {
      var $line = $(this);
      var titleText = ($line.find('.items-line__title').text() || '').trim();
      if (titleText && !allowed[titleText]) {
        $line.remove();
      }
    });
  }

  function fetchTmdb(endpoint, params, done) {
    Lampa.Api.sources.tmdb.get(
      endpoint,
      params,
      function (data) {
        done(data || { results: [] });
      },
      function () {
        done({ results: [] });
      }
    );
  }

  function registerRuMainRows() {
    if (!window.Lampa || !Lampa.ContentRows || !Lampa.Api) return;

    var cfg = getSettings();
    var dateFrom = cfg.minYear + '-01-01';
    var seriesAndDetectiveFrom = (cfg.minYear - 1) + '-01-01';
    var meloFrom = (cfg.minYear - 2) + '-01-01';

    filterDefaultRows();

    Lampa.ContentRows.add({
      name: PLUGIN_ID + '_series',
      title: 'Новые русские сериалы',
      index: 0,
      screen: ['main'],
      call: function (params) {
        return function (call) {
          var url =
            'discover/tv?with_origin_country=RU&with_original_language=ru' +
            '&first_air_date.gte=' + dateFrom +
            '&without_genres=99,10763,10764,10767' +
            '&sort_by=first_air_date.desc&vote_count.gte=3&page=1';
          fetchTmdb(url, params, call);
        };
      }
    });

    Lampa.ContentRows.add({
      name: PLUGIN_ID + '_movies',
      title: 'Новые русские фильмы',
      index: 1,
      screen: ['main'],
      call: function (params) {
        return function (call) {
          var url =
            'discover/movie?with_origin_country=RU&with_original_language=ru' +
            '&primary_release_date.gte=' + dateFrom +
            '&without_genres=99' +
            '&sort_by=primary_release_date.desc&vote_count.gte=3&page=1';
          fetchTmdb(url, params, call);
        };
      }
    });

    Lampa.ContentRows.add({
      name: PLUGIN_ID + '_melodramas',
      title: 'Русские мелодрамы',
      index: 2,
      screen: ['main'],
      call: function (params) {
        return function (call) {
          var url =
            'discover/movie?with_origin_country=RU&with_original_language=ru' +
            '&with_genres=' + GENRE_MELODRAMA +
            '&primary_release_date.gte=' + meloFrom +
            '&sort_by=primary_release_date.desc&vote_count.gte=2&page=1';
          fetchTmdb(url, params, call);
        };
      }
    });

    Lampa.ContentRows.add({
      name: PLUGIN_ID + '_detectives',
      title: 'Русские сериалы-детективы',
      index: 3,
      screen: ['main'],
      call: function (params) {
        return function (call) {
          var url =
            'discover/tv?with_origin_country=RU&with_original_language=ru' +
            '&with_genres=' + GENRE_MYSTERY +
            '&first_air_date.gte=' + seriesAndDetectiveFrom +
            '&without_genres=99,10763,10764,10767' +
            '&sort_by=first_air_date.desc&vote_count.gte=2&page=1';
          fetchTmdb(url, params, call);
        };
      }
    });
  }

  function addSettingsSection() {
    if (!window.Lampa || !Lampa.SettingsApi) return;

    Lampa.SettingsApi.addComponent({
      component: PLUGIN_ID,
      name: 'Только русское на главной'
    });

    Lampa.SettingsApi.addParam({
      component: PLUGIN_ID,
      param: {
        name: PLUGIN_ID + '_hide_defaults',
        type: 'trigger',
        default: true
      },
      field: {
        name: 'Скрывать стандартные ряды',
        description: 'Убирает с главной страницы зарубежные и общие подборки'
      }
    });

    Lampa.SettingsApi.addParam({
      component: PLUGIN_ID,
      param: {
        name: PLUGIN_ID + '_years',
        type: 'select',
        values: {
          '0': 'Только текущий год',
          '1': 'За последний год',
          '2': 'За последние 2 года',
          '4': 'За последние 4 года'
        },
        default: '2'
      },
      field: {
        name: 'Глубина новинок',
        description: 'Насколько далеко назад искать свежие релизы'
      }
    });
  }

  function hookActivityRender() {
    if (!window.Lampa || !Lampa.Listener) return;

    Lampa.Listener.follow('activity', function (e) {
      if (e.type === 'start' || e.type === 'render') {
        setTimeout(filterDefaultRows, 150);
        setTimeout(filterDefaultRows, 600);
      }
    });
  }

  function init() {
    addSettingsSection();
    registerRuMainRows();
    hookActivityRender();
  }

  if (window.appready) init();
  else if (window.Lampa && Lampa.Listener) {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') init();
    });
  }
})();