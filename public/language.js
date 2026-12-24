// The language of a page before the game is loaded: a link (?lang=es), the choice made on this device, the browser.
// src/language/languages.ts decides in the same way for the game, and src/test/lang/languages.test.ts compares the two.
// Of texts that stand in several languages (lang="...") only the right one stays; <title data-es="..."> and the description change their words.
(function () {
    var locales = { zh: 'zh-CN', en: 'en-US', es: 'es-ES' };
    function read(key) {
        try {
            return localStorage.getItem(key);
        }
        catch (error) {
            return null;
        }
    }
    var chosen = read('_r_language'), played = read('_r_hadPicture');
    var wishes = [new URLSearchParams(location.search).get('lang'), chosen, chosen === null && (played === 'true' || played === '1') ? 'zh' : null]
        .concat(navigator.languages || [navigator.language]);
    var language = 'en';
    for (var i = 0; i < wishes.length; i++) {
        var wish = String(wishes[i] || '').trim().toLowerCase().split(/[-_]/)[0];
        if (Object.prototype.hasOwnProperty.call(locales, wish)) {
            language = wish;
            break;
        }
    }
    document.documentElement.lang = locales[language];
    document.title = document.querySelector('title').getAttribute('data-' + language) || document.title;
    var description = document.querySelector('meta[name="description"][data-' + language + ']');
    if (description) {
        description.content = description.getAttribute('data-' + language);
    }
    document.querySelectorAll('body [lang]').forEach(function (element) {
        if (element.lang !== locales[language]) {
            element.remove();
        }
    });
})();
