(function () {
  'use strict';

  var PLUGIN_ID = 'ru_only_main';

  var GENRE_ANIMATION = 16;
  var GENRE_DRAMA = 18;
  var GENRE_COMEDY = 35;
  var GENRE_CRIME = 80;
  var GENRE_MYSTERY = 9648;
  var GENRE_MELODRAMA = 10749;
  var GENRE_FAMILY = 10751;
  var GENRE_SOAP = 10766;

  function formatToday() {
    var d = new Date();
    var m = ('0' + (d.getMonth() + 1)).slice(-2);
    var day = ('0' + d.getDate()).slice(-2);
    return d.getFullYear() + '-' + m + '-' + day;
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
    var currentYear = new Date().getFullYear();
    var today = formatToday();
    var recentFrom3Y = (currentYear - 3) + '-01-01';
    var tvJunk = '&without_genres=99,10763,10764,10767,' + GENRE_ANIMATION;
    var tvMeloExclude = '&without_genres=99,10763,10764,10767,16,80,9648,35,10759,10765';
    var movieJunk = '&without_genres=99,' + GENRE_ANIMATION;

    return [
      // Блок 1. Сериалы
      makeTmdbPart(
        'Новые русские сериалы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&first_air_date.lte=' + today + tvJunk +
          '&sort_by=first_air_date.desc&vote_count.gte=3'
      ),
      makeTmdbPart(
        'Лучшие новые русские сериалы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&first_air_date.gte=' + recentFrom3Y +
          '&first_air_date.lte=' + today + tvJunk +
          '&sort_by=vote_average.desc&vote_count.gte=10'
      ),
      makeTmdbPart(
        'Русские сериалы-детективы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_MYSTERY + '%7C' + GENRE_CRIME +
          '&first_air_date.lte=' + today + tvJunk +
          '&sort_by=first_air_date.desc&vote_count.gte=2'
      ),
      makeTmdbPart(
        'Лучшие новые русские детективные сериалы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_MYSTERY + '%7C' + GENRE_CRIME +
          '&first_air_date.gte=' + recentFrom3Y +
          '&first_air_date.lte=' + today + tvJunk +
          '&sort_by=vote_average.desc&vote_count.gte=5'
      ),
      makeTmdbPart(
        'Новые русские сериалы-мелодрамы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_DRAMA + '%7C' + GENRE_SOAP +
          '&first_air_date.lte=' + today + tvMeloExclude +
          '&sort_by=first_air_date.desc&vote_count.gte=2'
      ),
      makeTmdbPart(
        'Лучшие новые русские сериалы-мелодрамы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_DRAMA + '%7C' + GENRE_SOAP +
          '&first_air_date.gte=' + recentFrom3Y +
          '&first_air_date.lte=' + today + tvMeloExclude +
          '&sort_by=vote_average.desc&vote_count.gte=5'
      ),
      makeTmdbPart(
        'Новые русские комедийные сериалы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_COMEDY +
          '&first_air_date.lte=' + today + tvJunk +
          '&sort_by=first_air_date.desc&vote_count.gte=2'
      ),
      makeTmdbPart(
        'Лучшие новые русские комедийные сериалы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_COMEDY +
          '&first_air_date.gte=' + recentFrom3Y +
          '&first_air_date.lte=' + today + tvJunk +
          '&sort_by=vote_average.desc&vote_count.gte=5'
      ),
      makeTmdbPart(
        'Лучшие советские сериалы',
        'discover/tv?with_origin_country=SU&with_original_language=ru' +
          '&first_air_date.lte=1991-12-31' + tvJunk +
          '&sort_by=popularity.desc&vote_average.gte=6.5&vote_count.gte=5'
      ),

      // Блок 2. Фильмы (без сериалов)
      makeTmdbPart(
        'Новые русские фильмы',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&primary_release_date.lte=' + today + movieJunk +
          '&sort_by=primary_release_date.desc&vote_count.gte=3'
      ),
      makeTmdbPart(
        'Русские мелодрамы',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_MELODRAMA +
          '&primary_release_date.lte=' + today + movieJunk +
          '&sort_by=primary_release_date.desc&vote_count.gte=2'
      ),
      makeTmdbPart(
        'Русские комедии',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_COMEDY +
          '&primary_release_date.lte=' + today + movieJunk +
          '&sort_by=primary_release_date.desc&vote_count.gte=3'
      ),
      makeTmdbPart(
        'Советская классика',
        'discover/movie?with_origin_country=SU&with_original_language=ru' +
          '&primary_release_date.lte=1991-12-31' + movieJunk +
          '&sort_by=popularity.desc&vote_average.gte=6.5&vote_count.gte=15'
      ),

      // Блок 3. Мультсериалы
      makeTmdbPart(
        'Новые русские мультсериалы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_ANIMATION +
          '&first_air_date.lte=' + today +
          '&sort_by=first_air_date.desc&vote_count.gte=2'
      ),
      makeTmdbPart(
        'Лучшие русские мультсериалы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_ANIMATION +
          '&first_air_date.lte=' + today +
          '&sort_by=popularity.desc&vote_average.gte=6.0&vote_count.gte=5'
      ),
      makeTmdbPart(
        'Лучшие советские мультсериалы',
        'discover/tv?with_origin_country=SU&with_original_language=ru' +
          '&with_genres=' + GENRE_ANIMATION +
          '&first_air_date.lte=1991-12-31' +
          '&sort_by=popularity.desc&vote_count.gte=3'
      ),

      // Блок 4. Мультфильмы (полнометражные)
      makeTmdbPart(
        'Новые русские мультфильмы',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_ANIMATION +
          '&primary_release_date.lte=' + today +
          '&sort_by=primary_release_date.desc&vote_count.gte=2'
      ),
      makeTmdbPart(
        'Лучшие новые русские мультфильмы',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_ANIMATION +
          '&primary_release_date.gte=' + recentFrom3Y +
          '&primary_release_date.lte=' + today +
          '&sort_by=vote_average.desc&vote_count.gte=5'
      ),
      makeTmdbPart(
        'Лучшие советские мультфильмы',
        'discover/movie?with_origin_country=SU&with_original_language=ru' +
          '&with_genres=' + GENRE_ANIMATION +
          '&primary_release_date.lte=1991-12-31' +
          '&sort_by=popularity.desc&vote_average.gte=6.5&vote_count.gte=5'
      ),

      // Блок 5. Детские фильмы
      makeTmdbPart(
        'Русские детские фильмы',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_FAMILY +
          '&primary_release_date.lte=' + today + movieJunk +
          '&sort_by=primary_release_date.desc&vote_count.gte=2'
      ),
      makeTmdbPart(
        'Советские детские фильмы',
        'discover/movie?with_origin_country=SU&with_original_language=ru' +
          '&with_genres=' + GENRE_FAMILY +
          '&primary_release_date.lte=1991-12-31' + movieJunk +
          '&sort_by=popularity.desc&vote_average.gte=6.5&vote_count.gte=5'
      )
    ];
  }

  function patchMainScreen() {
    try {
      if (!window.Lampa || !Lampa.Api || !Lampa.Api.sources || !Lampa.Api.sources.tmdb) return;

      var tmdb = Lampa.Api.sources.tmdb;
      if (tmdb._ruMainPatched) return;
      tmdb._ruMainPatched = true;

      tmdb.main = function (params, oncomplite, onerror) {
        var parts = buildRuParts();
        Lampa.Api.partNext(parts, parts.length, oncomplite, onerror);
      };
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
        Lampa.Activity.push({
          url: '',
          title: 'Наше кино',
          component: 'main',
          source: 'tmdb',
          page: 1
        });
      });

      $menuList.append(item);
    } catch (e) {}
  }

  function init() {
    try {
      patchMainScreen();
      setTimeout(addLeftMenuButton, 500);
    } catch (e) {}
  }

  try {
    if (window.appready) init();
    else if (window.Lampa && Lampa.Listener) {
      Lampa.Listener.follow('app', function (e) {
        if (e.type === 'ready') init();
      });
    }
  } catch (e) {}
})();
