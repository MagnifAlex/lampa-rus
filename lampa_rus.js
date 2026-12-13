(function () {
  'use strict';

  var PLUGIN_ID = 'ru_only_main';
  var PLUGIN_VER = 'v16';
  var currentMode = 'ru'; // 'ru' или 'standard'
  var lastRenderedMode = null;
  var isModalOpen = false;
  var lastModalAt = 0;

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
        'Сериалы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&first_air_date.lte=' + today + tvJunk +
          '&sort_by=first_air_date.desc&vote_count.gte=3'
      ),
      makeTmdbPart(
        'Лучшие сериалы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&first_air_date.gte=' + recentFrom3Y +
          '&first_air_date.lte=' + today + tvJunk +
          '&sort_by=vote_average.desc&vote_count.gte=10'
      ),
      makeTmdbPart(
        'Сериалы-детективы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_MYSTERY + '%7C' + GENRE_CRIME +
          '&first_air_date.lte=' + today + tvJunk +
          '&sort_by=first_air_date.desc&vote_count.gte=2'
      ),
      makeTmdbPart(
        'Лучшие сериалы-детективы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_MYSTERY + '%7C' + GENRE_CRIME +
          '&first_air_date.gte=' + recentFrom3Y +
          '&first_air_date.lte=' + today + tvJunk +
          '&sort_by=vote_average.desc&vote_count.gte=5'
      ),
      makeTmdbPart(
        'Сериалы-мелодрамы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_DRAMA + '%7C' + GENRE_SOAP +
          '&first_air_date.lte=' + today + tvMeloExclude +
          '&sort_by=first_air_date.desc&vote_count.gte=2'
      ),
      makeTmdbPart(
        'Лучшие сериалы-мелодрамы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_DRAMA + '%7C' + GENRE_SOAP +
          '&first_air_date.gte=' + recentFrom3Y +
          '&first_air_date.lte=' + today + tvMeloExclude +
          '&sort_by=vote_average.desc&vote_count.gte=5'
      ),
      makeTmdbPart(
        'Сериалы-комедии',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_COMEDY +
          '&first_air_date.lte=' + today + tvJunk +
          '&sort_by=first_air_date.desc&vote_count.gte=2'
      ),
      makeTmdbPart(
        'Лучшие сериалы-комедии',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_COMEDY +
          '&first_air_date.gte=' + recentFrom3Y +
          '&first_air_date.lte=' + today + tvJunk +
          '&sort_by=vote_average.desc&vote_count.gte=5'
      ),
      makeTmdbPart(
        'Исторические сериалы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_TV_WAR_POLITICS +
          '&first_air_date.lte=' + today + tvJunk +
          '&sort_by=first_air_date.desc&vote_count.gte=1'
      ),
      makeTmdbPart(
        'Лучшие исторические сериалы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_TV_WAR_POLITICS +
          '&first_air_date.gte=' + recentFrom3Y +
          '&first_air_date.lte=' + today + tvJunk +
          '&sort_by=vote_average.desc&vote_count.gte=2'
      ),
      makeTmdbPart(
        'Фантастические сериалы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_TV_SCIFI_FANTASY +
          '&first_air_date.lte=' + today + tvJunk +
          '&sort_by=first_air_date.desc&vote_count.gte=2'
      ),
      makeTmdbPart(
        'Лучшие фантастические сериалы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_TV_SCIFI_FANTASY +
          '&first_air_date.gte=' + recentFrom3Y +
          '&first_air_date.lte=' + today + tvJunk +
          '&sort_by=vote_average.desc&vote_count.gte=3'
      ),

      // Блок 2. Фильмы
      makeTmdbPart(
        'Фильмы',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&primary_release_date.lte=' + today + movieJunk +
          '&sort_by=primary_release_date.desc&vote_count.gte=3'
      ),
      makeTmdbPart(
        'Лучшие фильмы',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&primary_release_date.gte=' + recentFrom3Y +
          '&primary_release_date.lte=' + today + movieJunk +
          '&sort_by=vote_average.desc&vote_count.gte=10'
      ),
      makeTmdbPart(
        'Детективы',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_MYSTERY + '%7C' + GENRE_CRIME +
          '&primary_release_date.lte=' + today + movieJunk +
          '&sort_by=primary_release_date.desc&vote_count.gte=2'
      ),
      makeTmdbPart(
        'Лучшие детективы',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_MYSTERY + '%7C' + GENRE_CRIME +
          '&primary_release_date.gte=' + recentFrom3Y +
          '&primary_release_date.lte=' + today + movieJunk +
          '&sort_by=vote_average.desc&vote_count.gte=5'
      ),
      makeTmdbPart(
        'Мелодрамы',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_MELODRAMA +
          '&primary_release_date.lte=' + today + movieJunk +
          '&sort_by=primary_release_date.desc&vote_count.gte=2'
      ),
      makeTmdbPart(
        'Лучшие мелодрамы',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_MELODRAMA +
          '&primary_release_date.gte=' + recentFrom3Y +
          '&primary_release_date.lte=' + today + movieJunk +
          '&sort_by=vote_average.desc&vote_count.gte=5'
      ),
      makeTmdbPart(
        'Комедии',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_COMEDY +
          '&primary_release_date.lte=' + today + movieJunk +
          '&sort_by=primary_release_date.desc&vote_count.gte=3'
      ),
      makeTmdbPart(
        'Лучшие комедии',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_COMEDY +
          '&primary_release_date.gte=' + recentFrom3Y +
          '&primary_release_date.lte=' + today + movieJunk +
          '&sort_by=vote_average.desc&vote_count.gte=5'
      ),
      makeTmdbPart(
        'Исторические фильмы',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_HISTORY +
          '&primary_release_date.lte=' + today + movieJunk +
          '&sort_by=primary_release_date.desc&vote_count.gte=2'
      ),
      makeTmdbPart(
        'Лучшие исторические фильмы',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_HISTORY +
          '&primary_release_date.gte=' + recentFrom3Y +
          '&primary_release_date.lte=' + today + movieJunk +
          '&sort_by=vote_average.desc&vote_count.gte=5'
      ),
      makeTmdbPart(
        'Фантастические фильмы',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_SCIFI + '%7C' + GENRE_FANTASY +
          '&primary_release_date.lte=' + today + movieJunk +
          '&sort_by=primary_release_date.desc&vote_count.gte=2'
      ),
      makeTmdbPart(
        'Лучшие фантастические фильмы',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_SCIFI + '%7C' + GENRE_FANTASY +
          '&primary_release_date.gte=' + recentFrom3Y +
          '&primary_release_date.lte=' + today + movieJunk +
          '&sort_by=vote_average.desc&vote_count.gte=5'
      ),

      // Блок 3. Мультсериалы
      makeTmdbPart(
        'Мультсериалы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_ANIMATION +
          '&first_air_date.lte=' + today +
          '&sort_by=first_air_date.desc&vote_count.gte=2'
      ),
      makeTmdbPart(
        'Лучшие мультсериалы',
        'discover/tv?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_ANIMATION +
          '&first_air_date.lte=' + today +
          '&sort_by=vote_average.desc&vote_count.gte=5'
      ),

      // Блок 4. Мультфильмы
      makeTmdbPart(
        'Мультфильмы',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_ANIMATION +
          '&primary_release_date.lte=' + today +
          '&sort_by=primary_release_date.desc&vote_count.gte=2'
      ),
      makeTmdbPart(
        'Лучшие мультфильмы',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_ANIMATION +
          '&primary_release_date.gte=' + recentFrom3Y +
          '&primary_release_date.lte=' + today +
          '&sort_by=vote_average.desc&vote_count.gte=5'
      ),

      // Блок 5. Детские фильмы
      makeTmdbPart(
        'Детские фильмы',
        'discover/movie?with_origin_country=RU&with_original_language=ru' +
          '&with_genres=' + GENRE_FAMILY +
          '&primary_release_date.lte=' + today + movieJunk +
          '&sort_by=vote_average.desc&vote_count.gte=5'
      ),

      // Блок 6. Советское
      makeTmdbPart(
        'Советские сериалы',
        'discover/tv?with_origin_country=SU&with_original_language=ru' +
          '&first_air_date.lte=1991-12-31' + tvJunk +
          '&sort_by=vote_average.desc&vote_count.gte=5'
      ),
      makeTmdbPart(
        'Советские фильмы',
        'discover/movie?with_origin_country=SU&with_original_language=ru' +
          '&primary_release_date.lte=1991-12-31' + movieJunk +
          '&sort_by=vote_average.desc&vote_count.gte=20'
      ),
      makeTmdbPart(
        'Советские мультсериалы',
        'discover/tv?with_origin_country=SU&with_original_language=ru' +
          '&with_genres=' + GENRE_ANIMATION +
          '&first_air_date.lte=1991-12-31' +
          '&sort_by=vote_average.desc&vote_count.gte=3'
      ),
      makeTmdbPart(
        'Советские мультфильмы',
        'discover/movie?with_origin_country=SU&with_original_language=ru' +
          '&with_genres=' + GENRE_ANIMATION +
          '&primary_release_date.lte=1991-12-31' +
          '&sort_by=vote_average.desc&vote_count.gte=10'
      ),
      makeTmdbPart(
        'Советские детские фильмы',
        'discover/movie?with_origin_country=SU&with_original_language=ru' +
          '&with_genres=' + GENRE_FAMILY +
          '&primary_release_date.lte=1991-12-31' + movieJunk +
          '&sort_by=vote_average.desc&vote_count.gte=10'
      )
    ];
  }

  function patchMainScreen() {
    try {
      if (!window.Lampa || !Lampa.Api || !Lampa.Api.sources || !Lampa.Api.sources.tmdb) return;

      var tmdb = Lampa.Api.sources.tmdb;
      if (tmdb._ruMainPatched) return;
      tmdb._ruMainPatched = true;

      var originalMain = tmdb.main;

      tmdb.main = function (params, oncomplite, onerror) {
        var forced = !!(params && params.ru_only_force);

        if (currentMode === 'standard' && !forced && typeof originalMain === 'function') {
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
        patchMainScreen();

        if (needReload) {
          var activityParams = {
            url: '',
            title: newMode === 'ru' ? 'Наше кино' : 'Главная',
            component: 'main',
            source: 'tmdb',
            page: 1
          };
          if (newMode === 'ru') activityParams.ru_only_force = true;

          if (Lampa.Activity && typeof Lampa.Activity.replace === 'function') {
            Lampa.Activity.replace(activityParams);
          } else if (Lampa.Activity && typeof Lampa.Activity.push === 'function') {
            Lampa.Activity.push(activityParams);
          }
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

  function tryShowOnResume() {
    try {
      var active = Lampa.Activity && typeof Lampa.Activity.active === 'function'
        ? Lampa.Activity.active()
        : null;

      if (!active || active.component === 'main') {
        setTimeout(showModeModal, 300);
      }
    } catch (e) {}
  }

  function hookAppResume() {
    try {
      document.addEventListener('resume', tryShowOnResume, false);

      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) tryShowOnResume();
      });

      window.addEventListener('pageshow', function (e) {
        if (e && e.persisted) tryShowOnResume();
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
          ru_only_force: true,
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
      setTimeout(showModeModal, 800);
      hookAppResume();
    } catch (e) {}
  }

  // Пытаемся перехватить главную сразу при загрузке скрипта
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
