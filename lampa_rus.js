(function () {
  'use strict';

  var PLUGIN_ID = 'ru_only_main';
  var GENRE_MELODRAMA = 10749; // Мелодрама (Romance)
  var GENRE_MYSTERY = 9648;    // Детектив (Mystery)

  function formatToday() {
    var d = new Date();
    var m = ('0' + (d.getMonth() + 1)).slice(-2);
    var day = ('0' + d.getDate()).slice(-2);
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function getSettings() {
    var yearsBack = parseInt(Lampa.Storage.get(PLUGIN_ID + '_years', '2'), 10);
    if (isNaN(yearsBack) || yearsBack < 0) yearsBack = 2;

    var hideDefaults = Lampa.Storage.get(PLUGIN_ID + '_hide_defaults', true);
    var minYear = new Date().getFullYear() - yearsBack;

    return {
      minYear: minYear,
      hideDefaults: hideDefaults !== false && hideDefaults !== 'false'
    };
  }

  function makeTmdbPart(title, endpoint) {
    return function (call) {
      Lampa.Api.sources.tmdb.get(
        endpoint,
        { page: 1 },
        function (json) {
          json = json || {};
          json.title = title;
          json.url = endpoint;
          json.source = 'tmdb';
          if (!Array.isArray(json.results)) json.results = [];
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
    var dateFrom = cfg.minYear + '-01-01';
    var detectiveFrom = (cfg.minYear - 1) + '-01-01';
    var meloFrom = (cfg.minYear - 2) + '-01-01';

    return [
      makeTmdbPart(
        'Новые русские сериалы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&first_air_date.gte=' + dateFrom +
          '&first_air_date.lte=' + today +
          '&without_genres=99,10763,10764,10767' +
          '&sort_by=first_air_date.desc&vote_count.gte=3'
      ),
      makeTmdbPart(
        'Новые русские фильмы',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&primary_release_date.gte=' + dateFrom +
          '&primary_release_date.lte=' + today +
          '&without_genres=99' +
          '&sort_by=primary_release_date.desc&vote_count.gte=3'
      ),
      makeTmdbPart(
        'Русские мелодрамы',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_MELODRAMA +
          '&primary_release_date.gte=' + meloFrom +
          '&primary_release_date.lte=' + today +
          '&sort_by=primary_release_date.desc&vote_count.gte=2'
      ),
      makeTmdbPart(
        'Русские сериалы-детективы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_MYSTERY +
          '&first_air_date.gte=' + detectiveFrom +
          '&first_air_date.lte=' + today +
          '&without_genres=99,10763,10764,10767' +
          '&sort_by=first_air_date.desc&vote_count.gte=2'
      )
    ];
  }

  function patchMainScreen() {
    if (!window.Lampa || !Lampa.Api || !Lampa.Api.sources || !Lampa.Api.sources.tmdb) return;

    var tmdb = Lampa.Api.sources.tmdb;
    if (tmdb._ruMainPatched) return;
    tmdb._ruMainPatched = true;

    var originalMain = tmdb.main;

    tmdb.main = function (params, oncomplite, onerror) {
      var cfg = getSettings();

      if (!cfg.hideDefaults && typeof originalMain === 'function') {
        return originalMain.call(this, params, oncomplite, onerror);
      }

      var parts = buildRuParts();

      Lampa.Api.partNext(parts, parts.length, oncomplite, onerror);
    };
  }

  function addSettingsSection() {
    if (!window.Lampa || !Lampa.SettingsApi) return;

    Lampa.SettingsApi.addComponent({
      component: PLUGIN_ID,
      name: 'Только русское на главной',
      icon: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 6h16v4H4zm0 4h16v4H4zm0 4h16v4H4z"/></svg>'
    });

    Lampa.SettingsApi.addParam({
      component: PLUGIN_ID,
      param: {
        name: PLUGIN_ID + '_hide_defaults',
        type: 'trigger',
        default: true
      },
      field: {
        name: 'Только русские подборки',
        description: 'Заменяет стандартную главную страницу на 4 русских ряда (нужен перезапуск)'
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
        description: 'Насколько далеко назад искать релизы (нужен перезапуск)'
      }
    });
  }

  function init() {
    addSettingsSection();
    patchMainScreen();
  }

  if (window.appready) init();
  else if (window.Lampa && Lampa.Listener) {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') init();
    });
  }
})();
