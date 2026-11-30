import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CATALOG_RU, CATALOG_RU_COUNT, CATEGORY_RU } from '../public/catalog-ru.js';
import {
  detectBrowserLocale,
  normalizeLocale,
  pluralRu,
  formatCount,
  translateText,
  translateError,
  translatePrice,
  translateLookTitle,
  translateCategory,
  translateDirection,
  matchesSearch,
  StudioLocale,
} from '../public/locale.js';

const catalog = JSON.parse(fs.readFileSync(new URL('../catalog.json', import.meta.url), 'utf8'));
const indexHtml = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');

test('all 308 built-in catalog looks have natural Russian titles and directions', () => {
  assert.equal(catalog.length, 308);
  assert.equal(CATALOG_RU_COUNT, 308);

  const missing = [];
  const mismatched = [];
  const nonCyrillic = [];

  for (const item of catalog) {
    const entry = CATALOG_RU[item.id];
    if (!entry) {
      missing.push(item.id);
      continue;
    }
    if (entry.enTitle !== item.title) {
      mismatched.push({ id: item.id, expected: item.title, got: entry.enTitle });
    }
    if (!/[а-яё]/i.test(entry.title) || !/[а-яё]/i.test(entry.direction)) {
      nonCyrillic.push(item.id);
    }
    assert.ok(CATEGORY_RU[item.category], `Missing Russian category for ${item.category}`);
  }

  assert.deepEqual(missing, []);
  assert.deepEqual(mismatched, []);
  assert.deepEqual(nonCyrillic, []);
});

test('browser default locale detection and normalization', () => {
  assert.equal(normalizeLocale('ru'), 'ru');
  assert.equal(normalizeLocale('ru-RU'), 'ru');
  assert.equal(normalizeLocale('RU_BY'), 'ru');
  assert.equal(normalizeLocale('en-US'), 'en');
  assert.equal(normalizeLocale('fr-FR'), null);

  assert.equal(detectBrowserLocale({ languages: ['ru-RU', 'en-US'], language: 'ru-RU' }), 'ru');
  assert.equal(detectBrowserLocale({ languages: ['de-DE', 'ru'], language: 'de-DE' }), 'ru');
  assert.equal(detectBrowserLocale({ languages: ['en-GB', 'ru-RU'], language: 'en-GB' }), 'en');
  assert.equal(detectBrowserLocale({ languages: ['fr-FR'], language: 'fr-FR' }), 'en');
  assert.equal(detectBrowserLocale({ language: 'ru' }), 'ru');
  assert.equal(detectBrowserLocale(null), 'en');
});

test('Russian pluralization and count formatting', () => {
  assert.equal(pluralRu(0, 'образ', 'образа', 'образов'), 'образов');
  assert.equal(pluralRu(1, 'образ', 'образа', 'образов'), 'образ');
  assert.equal(pluralRu(2, 'образ', 'образа', 'образов'), 'образа');
  assert.equal(pluralRu(4, 'образ', 'образа', 'образов'), 'образа');
  assert.equal(pluralRu(5, 'образ', 'образа', 'образов'), 'образов');
  assert.equal(pluralRu(11, 'образ', 'образа', 'образов'), 'образов');
  assert.equal(pluralRu(14, 'образ', 'образа', 'образов'), 'образов');
  assert.equal(pluralRu(21, 'образ', 'образа', 'образов'), 'образ');
  assert.equal(pluralRu(22, 'образ', 'образа', 'образов'), 'образа');
  assert.equal(pluralRu(308, 'образ', 'образа', 'образов'), 'образов');

  assert.equal(formatCount(1, 'model', 'ru'), '1 модель');
  assert.equal(formatCount(3, 'model', 'ru'), '3 модели');
  assert.equal(formatCount(5, 'model', 'ru'), '5 моделей');
  assert.equal(translateText('308 curated looks', { locale: 'ru' }), '308 образов в коллекции');
  assert.equal(translateText('Showing 12 of 308 looks', { locale: 'ru' }), 'Показано 12 из 308 образов');
  assert.equal(translateText('69 looks', { locale: 'ru' }), '69 образов');
  assert.equal(translateText('1 look', { locale: 'ru' }), '1 образ');
  assert.equal(translateText('Offline · 3 models', { locale: 'ru' }), 'Офлайн · 3 модели');
});

test('auth errors, backend errors, and accessibility labels translate cleanly', () => {
  assert.equal(translateError('Email or password is incorrect.', 'ru'), 'Неверный адрес эл. почты или пароль.');
  assert.equal(translateError('That email is already registered.', 'ru'), 'Этот адрес эл. почты уже зарегистрирован.');
  assert.equal(translateError('Enter a valid email address.', 'ru'), 'Введите корректный адрес эл. почты.');
  assert.equal(translateError('Use a password between 8 and 256 characters.', 'ru'), 'Пароль должен содержать от 8 до 256 символов.');
  assert.equal(translateError('Request failed (503)', 'ru'), 'Ошибка запроса (503)');
  assert.equal(translateError('Keep prompts under 2400 characters.', 'ru'), 'Промпт должен быть короче 2400 символов.');
  assert.equal(translateError('Daily studio allowance reached. Try again tomorrow.', 'ru'), 'Дневной лимит студии исчерпан. Попробуйте завтра.');

  assert.equal(
    translateText('Open Midnight Tree Toast (Photo) in studio', { locale: 'ru' }),
    'Открыть «Полуночный тост у ёлки» (фото) в студии'
  );
  assert.equal(
    translateText('Signed in as user@example.com (admin)', { locale: 'ru' }),
    'Вы вошли как user@example.com (admin)'
  );
  assert.equal(translateText('Skip to content', { locale: 'ru' }), 'Перейти к содержимому');
  assert.equal(translateText('Close studio composer', { locale: 'ru' }), 'Закрыть студию');
});

test('new features (variations, compare, estimated cost, recovery, favorites) translate accurately', () => {
  // Variations
  assert.equal(translateText('Make variation', { locale: 'ru' }), 'Сделать вариант');
  assert.equal(translateText('Keep reference photo for future variations', { locale: 'ru' }), 'Сохранить фото-референс для будущих вариантов');
  assert.equal(translateText('Saved reference photo', { locale: 'ru' }), 'Сохранённое фото-референс');
  assert.equal(
    translateText('Reusing original from "Midnight Tree Toast"', { locale: 'ru' }),
    'Используется оригинал из «Полуночный тост у ёлки»'
  );

  // Compare
  assert.equal(translateText('Compare photos', { locale: 'ru' }), 'Сравнить фото');
  assert.equal(translateText('Compare Photos', { locale: 'ru' }), 'Сравнение фото');
  assert.equal(translateText('Synchronized zoom controls', { locale: 'ru' }), 'Синхронное масштабирование');
  assert.equal(translateText('Swap left and right photos', { locale: 'ru' }), 'Поменять левое и правое фото местами');
  assert.equal(translateText('Default model', { locale: 'ru' }), 'Модель по умолчанию');
  assert.equal(translateText('No prompt recorded.', { locale: 'ru' }), 'Промпт не сохранён.');
  assert.equal(
    translateText('Midnight Tree Toast · Nano Banana 2 Lite · 5m ago', { locale: 'ru' }),
    'Полуночный тост у ёлки · Nano Banana 2 Lite · 5 мин назад'
  );

  // Estimated cost
  assert.equal(translatePrice('Est. $0.034 / 1K image', 'ru'), '≈ $0.034 / фото 1K');
  assert.equal(translatePrice('Est. $0.35 / 5-second clip (540p, silent)', 'ru'), '≈ $0.35 / ролик 5 с (540p, без звука)');
  assert.equal(translatePrice('Est. $0.075 / second (480p, reference clip length)', 'ru'), '≈ $0.075 / сек (480p, по длине референса)');
  assert.equal(translatePrice('Est. $0.90 total (12s at $0.075/sec)', 'ru'), '≈ $0.90 всего (12 с по $0.075/с)');
  assert.equal(
    translateText('Motion transfer estimate: Est. $0.90 total (12s at $0.075/sec)', { locale: 'ru' }),
    'Оценка переноса движения: ≈ $0.90 всего (12 с по $0.075/с)'
  );

  // Recovery
  assert.equal(translateText('Recoverable', { locale: 'ru' }), 'Можно восстановить');
  assert.equal(translateText('Recover result', { locale: 'ru' }), 'Восстановить результат');
  assert.equal(translateText('Recovering…', { locale: 'ru' }), 'Восстанавливаем…');
  assert.equal(
    translateText('"Midnight Tree Toast" was recovered.', { locale: 'ru' }),
    '«Полуночный тост у ёлки» восстановлено.'
  );

  // Favorites
  assert.equal(translateText('Favorites (5)', { locale: 'ru' }), 'Избранное (5)');
  assert.equal(
    translateText('Add Midnight Tree Toast to favorites', { locale: 'ru' }),
    'Добавить в избранное: «Полуночный тост у ёлки»'
  );
  assert.equal(
    translateText('Remove Midnight Tree Toast from favorites', { locale: 'ru' }),
    'Убрать из избранного: «Полуночный тост у ёлки»'
  );
  assert.equal(translateText('No favorite looks yet', { locale: 'ru' }), 'Избранных образов пока нет');
});

test('Russian search matches titles, categories, directions, and ё/е equivalence', () => {
  const treeToast = catalog.find((c) => c.id === 'photo-199');
  const peonies = catalog.find((c) => c.id === 'photo-12');
  const dance = catalog.find((c) => c.id === 'dance-billie-jean');

  // Russian title with ё / е equivalence
  assert.equal(matchesSearch(treeToast, 'ёлки'), true);
  assert.equal(matchesSearch(treeToast, 'елки'), true);
  assert.equal(matchesSearch(treeToast, 'полуночный тост'), true);
  // Russian category
  assert.equal(matchesSearch(treeToast, 'праздники'), true);
  // Russian direction
  assert.equal(matchesSearch(treeToast, 'игристого'), true);
  assert.equal(matchesSearch(peonies, 'пионы'), true);
  assert.equal(matchesSearch(dance, 'лунной походки'), true);
  // English search still works
  assert.equal(matchesSearch(treeToast, 'midnight tree'), true);
  // Non-match
  assert.equal(matchesSearch(treeToast, 'суперкар'), false);
});

test('safety invariants: custom user presets and model names are not overwritten', () => {
  // Custom preset title preserved even inside select option or aria-label
  assert.equal(
    translateText('Midnight Tree Toast (Photo)', { locale: 'ru', isCustom: true }),
    'Midnight Tree Toast (Фото)'
  );
  assert.equal(
    translateText('Open My Custom Preset (Photo) in studio', { locale: 'ru', isCustom: true }),
    'Открыть «My Custom Preset» (фото) в студии'
  );
  // Model names preserved inside price option
  assert.equal(
    translateText('Nano Banana 2 Lite · Est. $0.034 / 1K image', { locale: 'ru' }),
    'Nano Banana 2 Lite · ≈ $0.034 / фото 1K'
  );
  assert.equal(translateLookTitle('Midnight Tree Toast', 'photo-199', 'ru'), 'Полуночный тост у ёлки');
  assert.equal(translateCategory('Trending Dances', 'ru'), 'Трендовые танцы');
  assert.ok(translateDirection('', 'photo-199', 'ru').includes('ёлки'));
  assert.equal(typeof StudioLocale.setLocale, 'function');
  assert.equal(typeof StudioLocale.applyTranslations, 'function');
});

test('index.html has isolated locale switcher and loads /locale.js before /app.js', () => {
  assert.match(indexHtml, /id="locale-switch"/);
  assert.match(indexHtml, /data-locale-option="en"/);
  assert.match(indexHtml, /data-locale-option="ru"/);
  const localeScriptIdx = indexHtml.indexOf('<script type="module" src="/locale.js"></script>');
  const appScriptIdx = indexHtml.indexOf('<script type="module" src="/app.js"></script>');
  assert.ok(localeScriptIdx > 0, 'locale.js script tag missing');
  assert.ok(appScriptIdx > localeScriptIdx, 'locale.js must load before app.js');
});

test('Boob Coin credits copy, errors, and zero-balance states translate cleanly', () => {
  assert.equal(translateText('0 Boob Coins', { locale: 'ru' }), '0 Boob Coin');
  assert.equal(translateText('1 Boob Coin', { locale: 'ru' }), '1 Boob Coin');
  assert.equal(translateText('12 Boob Coins', { locale: 'ru' }), '12 Boob Coin');
  assert.equal(translateText('Balance: 0 Boob Coins', { locale: 'ru' }), 'Баланс: 0 Boob Coin');
  assert.equal(translateText('Balance: 1 Boob Coin', { locale: 'ru' }), 'Баланс: 1 Boob Coin');
  assert.equal(translateText('Cost: 1 Boob Coin', { locale: 'ru' }), 'Стоимость: 1 Boob Coin');
  assert.equal(translateText('Generate Photo · 1 Boob Coin', { locale: 'ru' }), 'Создать фото · 1 Boob Coin');
  assert.equal(translateText('Generate Video · 1 Boob Coin', { locale: 'ru' }), 'Создать видео · 1 Boob Coin');
  assert.equal(
    translateText('Generate Motion Video · 1 Boob Coin', { locale: 'ru' }),
    'Создать видео с движением · 1 Boob Coin'
  );
  assert.equal(translateText('Out of Boob Coins', { locale: 'ru' }), 'Нет Boob Coin');
  assert.equal(translateText('No Boob Coins left', { locale: 'ru' }), 'Boob Coin закончились');
  assert.equal(
    translateText('Each new photo, video, dance, or variation costs 1 Boob Coin. Coin purchases are unavailable right now.', { locale: 'ru' }),
    'Каждое новое фото, видео, танец или вариант стоит 1 Boob Coin. Покупка монет сейчас недоступна.'
  );
  assert.equal(translateText('Refresh balance', { locale: 'ru' }), 'Обновить баланс');
  assert.equal(translateText('Refreshing…', { locale: 'ru' }), 'Обновляем…');
  assert.equal(translateText('Balance updated.', { locale: 'ru' }), 'Баланс обновлён.');
  assert.equal(
    translateText('Prompt enhancement requires at least 1 Boob Coin (not charged separately).', { locale: 'ru' }),
    'Для улучшения промпта нужен минимум 1 Boob Coin (отдельно не списывается).'
  );
  assert.equal(
    translateText('Prompt enhancement requires at least 1 Boob Coin (not charged separately). Saved presets appear in Lookbook and My Presets.', { locale: 'ru' }),
    'Для улучшения промпта нужен минимум 1 Boob Coin (отдельно не списывается). Сохранённые пресеты появляются в «Лукбуке» и разделе «Мои пресеты».'
  );
  assert.equal(translateError('You need 1 Boob Coin to generate.', 'ru'), 'Для генерации нужен 1 Boob Coin.');
  assert.equal(
    translateError('You need a Boob Coin balance to enhance prompts.', 'ru'),
    'Для улучшения промпта нужен положительный баланс Boob Coin.'
  );
  assert.equal(
    translateError('Invalid generation request ID.', 'ru'),
    'Некорректный идентификатор запроса генерации.'
  );

  assert.match(indexHtml, /id="studio-credit-row"/);
  assert.match(indexHtml, /id="studio-zero-coins"/);
  assert.match(indexHtml, /id="studio-refresh-balance-btn"/);
});
