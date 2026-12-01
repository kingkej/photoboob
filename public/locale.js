import { CATALOG_RU, CATEGORY_RU, TITLE_EN_TO_RU } from './catalog-ru.js';

export const STORAGE_KEY = 'photoboob:locale';
export const SUPPORTED_LOCALES = Object.freeze(['en', 'ru']);

const BRAND_NAME = 'Photoboob';

/* ----------------------------- Pluralization ------------------------------ */

export function pluralRu(count, one, few, many) {
  const n = Math.abs(Number(count)) || 0;
  const mod100 = n % 100;
  const mod10 = n % 10;
  if (mod100 >= 11 && mod100 <= 19) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}

export function formatCount(count, type, locale = currentLocale) {
  const n = Number(count) || 0;
  if (locale !== 'ru') {
    const enForms = {
      look: [n === 1 ? 'look' : 'looks'],
      model: [n === 1 ? 'model' : 'models'],
      variation: [n === 1 ? 'variation' : 'variations'],
      photo: [n === 1 ? 'photo' : 'photos'],
      video: [n === 1 ? 'video' : 'videos'],
      creation: [n === 1 ? 'creation' : 'creations'],
      preset: [n === 1 ? 'preset' : 'presets'],
      favorite: [n === 1 ? 'favorite' : 'favorites'],
      item: [n === 1 ? 'item' : 'items'],
      job: [n === 1 ? 'job' : 'jobs'],
      second: [n === 1 ? 'second' : 'seconds'],
      minute: [n === 1 ? 'minute' : 'minutes'],
    };
    const word = enForms[type]?.[0] || type;
    return `${n} ${word}`;
  }
  const ruForms = {
    look: ['образ', 'образа', 'образов'],
    model: ['модель', 'модели', 'моделей'],
    variation: ['вариант', 'варианта', 'вариантов'],
    photo: ['фото', 'фото', 'фото'],
    video: ['видео', 'видео', 'видео'],
    creation: ['работа', 'работы', 'работ'],
    preset: ['пресет', 'пресета', 'пресетов'],
    favorite: ['избранный', 'избранных', 'избранных'],
    item: ['элемент', 'элемента', 'элементов'],
    job: ['задача', 'задачи', 'задач'],
    second: ['секунда', 'секунды', 'секунд'],
    minute: ['минута', 'минуты', 'минут'],
  };
  const forms = ruForms[type];
  return forms ? `${n} ${pluralRu(n, forms[0], forms[1], forms[2])}` : String(n);
}

/* -------------------------- Exact Translation Map ------------------------- */

export const EXACT_RU = Object.freeze({
  "The original engine is offline. Select an available engine to continue.": "Исходный сервис недоступен. Чтобы продолжить, выберите доступный сервис.",
  "Saved reference is unavailable. Upload the photo again.": "Сохранённый референс недоступен. Загрузите фотографию ещё раз.",
  "Submission failed before the studio received a task ID.": "При отправке возникла ошибка. Студия не получила номер задачи.",
  "Submission timed out before the studio received a task ID.": "Время отправки истекло. Студия не получила номер задачи.",
  "The output was received but could not be finalized. Recover it to try again.": "Файл получен, но его обработка не завершилась. Нажмите «Восстановить результат».",
  "The saved output is temporarily unavailable. Try recovery again.": "Сохранённый результат временно недоступен. Попробуйте восстановить его ещё раз.",
  "The saved output is no longer available.": "Сохранённый результат больше недоступен.",
  "There is no saved output to recover.": "Нет сохранённого результата для восстановления.",
  "Recovery is already in progress.": "Восстановление уже выполняется.",
  "Timed out while waiting for the result. Check the existing generation again.": "Время ожидания истекло. Проверьте результат ещё раз.",
  "The Flow runner did not pick up the job before it expired.": "Коннектор Flow не успел принять задачу.",
  "Generation timed out before a result arrived.": "Время ожидания истекло до получения результата.",
  "Flow could not download the reference photo.": "Flow не удалось загрузить исходную фотографию.",
  "Flow failed during generation.": "Ошибка Flow во время генерации.",
  "Flow finished but the runner could not read the output file.": "Flow завершил генерацию, но коннектор не смог прочитать файл.",
  "The generated output exceeds the 10 MiB limit.": "Размер готового файла превышает 10 МиБ.",
  "The runner could not deliver the generated output.": "Коннектор не смог передать готовый файл.",
  "Another delivery is still processing.": "Передача файла ещё выполняется.",
  // Document titles & meta
  'Photoboob — AI Photo & Motion Lookbook': 'Photoboob — AI-лукбук фото и видео',
  'My Presets — Photoboob': 'Мои пресеты — Photoboob',
  'Creations — Photoboob': 'Работы — Photoboob',
  'Photoboob — browse curated editorial portrait and motion looks, upload a reference photo, customize or enhance prompts, and generate studio results.':
    'Photoboob — коллекция портретных и видео-образов с ИИ: загрузите фото-референс, настройте или улучшите промпт и создайте студийный результат.',
  'Browse curated editorial portrait and motion looks, upload a reference photo, customize or enhance prompts, and generate studio results.':
    'Коллекция портретных и видео-образов с ИИ: загрузите фото-референс, настройте или улучшите промпт и создайте студийный результат.',

  // Chrome, navigation, accessibility
  'Skip to content': 'Перейти к содержимому',
  'Photoboob home': 'На главную Photoboob',
  'Studio views': 'Разделы студии',
  'Lookbook': 'Лукбук',
  'My Presets': 'Мои пресеты',
  'My presets': 'Мои пресеты',
  'Creations': 'Работы',
  'Active generation in progress': 'Идёт генерация',
  'Create': 'Создать',
  'Sign in': 'Войти',
  'Create account': 'Регистрация',
  'Sign out': 'Выйти',
  'Account': 'Аккаунт',
  'Language': 'Язык',
  'Switch language': 'Переключить язык',
  'Photo & motion lookbook': 'Лукбук фото и видео',

  // Gallery / Lookbook
  'Photoboob Lookbook': 'Лукбук Photoboob',
  'Studio modes': 'Режимы студии',
  'Animate a photo': 'Оживить фото',
  'Dance': 'Танцы',
  'Photo shoot': 'Фотосессия',
  'Face swap': 'Замена лица',
  'Close face swap': 'Закрыть окно замены лица',
  'Source portrait': 'Исходный портрет',
  'Choose the face to use. JPEG or PNG up to 5 MiB.': 'Выберите портрет с нужным лицом. JPEG или PNG до 5 МиБ.',
  'Target photo or video': 'Фото или видео для замены',
  'JPEG or PNG up to 5 MiB, or MP4 up to 10 MiB.': 'JPEG или PNG до 5 МиБ либо MP4 до 10 МиБ.',
  'Choose portrait': 'Выбрать портрет',
  'Choose target': 'Выбрать файл для замены',
  'In a photo, only the face changes.': 'На фото меняется только лицо.',
  'In a video, AI regenerates the main person’s appearance using your portrait.':
    'В видео ИИ заново создаёт внешность человека в кадре по вашему портрету.',
  'Starting a swap uploads both files to Wiro and charges 1 Boob Coin.':
    'При запуске оба файла будут отправлены в Wiro. С баланса спишется 1 Boob Coin.',
  'Start swap': 'Запустить замену',
  'Retry swap': 'Повторить замену',
  'Photo face swap': 'Замена лица на фото',
  'Video face swap': 'Замена внешности в видео',
  'Replace the face in the target photo.': 'Замените лицо на выбранном фото.',
  'Upload a source portrait.': 'Загрузите исходный портрет.',
  'Choose a target photo or video.': 'Выберите фото или видео для замены.',
  'Choose a JPEG, PNG, or MP4 target.': 'Для замены выберите файл JPEG, PNG или MP4.',
  'Choose a target MP4 up to 10 MiB.': 'Выберите видео MP4 до 10 МиБ.',
  'Choose a target JPEG or PNG up to 5 MiB.': 'Выберите фото для замены в формате JPEG или PNG до 5 МиБ.',
  'Choose an MP4 target video.': 'Для замены выберите видео в формате MP4.',
  'Choose a JPEG or PNG target photo.': 'Для замены выберите фото в формате JPEG или PNG.',
  'Face swaps require Wiro.': 'Для замены лица нужен Wiro.',
  'Wiro is offline. Try again later.': 'Wiro сейчас недоступен. Попробуйте позже.',
  'Sign in to start your swap. Your files will stay selected.': 'Войдите, чтобы запустить замену. Выбранные файлы сохранятся в форме.',
  'Retry with the same files to confirm your submission.': 'Повторите запрос с теми же файлами, чтобы проверить, принята ли работа.',
  'Filter styles': 'Фильтры стилей',
  'Media type': 'Тип медиа',
  'All': 'Все',
  'Photo': 'Фото',
  'Video': 'Видео',
  'Motion': 'Движение',
  'Search styles…': 'Поиск стилей…',
  'Search styles...': 'Поиск стилей…',
  'Search styles': 'Поиск стилей',
  'Clear search': 'Очистить поиск',
  'New Preset': 'Новый пресет',
  'New preset': 'Новый пресет',
  'Style categories': 'Категории стилей',
  'All Styles': 'Все стили',
  'Clear filters': 'Сбросить фильтры',
  'Use look': 'Выбрать',
  'Motion Ref': 'Реф. движения',
  'Video · Motion Ref': 'Видео · Реф. движения',
  'Preset': 'Пресет',
  'Delete preset': 'Удалить пресет',
  'Studio Look': 'Студийный образ',
  'Lookbook Style': 'Стиль лукбука',
  'Studio': 'Студия',
  'Editorial': 'Эдиториал',

  // Gallery empty & error states
  'Unable to load style catalog': 'Не удалось загрузить каталог стилей',
  'Could not load style catalog.': 'Не удалось загрузить каталог стилей.',
  'Try again': 'Повторить',
  'No styles available yet': 'Стилей пока нет',
  'No matching styles': 'Ничего не найдено',
  'Create your first personal preset to start shooting.': 'Создайте свой первый пресет, чтобы начать съёмку.',
  'Try broadening your search or clearing the active category and format filters.':
    'Попробуйте изменить запрос или сбросить фильтры категорий и формата.',
  'Create Custom Preset': 'Создать свой пресет',

  // My Presets view
  'Create Preset': 'Создать пресет',
  'Sign in to save personal presets': 'Войдите, чтобы сохранять пресеты',
  'Create reusable photo and video prompt recipes and launch them straight into your lookbook.':
    'Создавайте собственные промпты для фото и видео и запускайте их прямо из лукбука.',
  'Sign in to view and create personal presets.': 'Войдите, чтобы просматривать и создавать личные пресеты.',
  'Create an account to save custom presets.': 'Создайте аккаунт, чтобы сохранять свои пресеты.',
  'No custom presets yet': 'Своих пресетов пока нет',
  'Save your favorite lighting setups, styling notes, or motion directions as presets so you can reuse them anytime.':
    'Сохраняйте любимые схемы света, описания образов и движений как пресеты, чтобы использовать их снова.',
  'Create your first preset': 'Создать первый пресет',

  // Creations / History view
  'Refresh': 'Обновить',
  'New Generation': 'Новая генерация',
  'Filter creations by status': 'Фильтр работ по статусу',
  'Completed': 'Готово',
  'In Progress': 'В процессе',
  'Failed': 'Ошибка',
  'Processing': 'Обработка',
  'Queued': 'В очереди',
  'Submitting': 'Отправка',
  'Sign in to view your creations': 'Войдите, чтобы видеть ваши работы',
  'Your generated portraits, motion clips, and active render queue appear here once signed in.':
    'После входа здесь появятся ваши портреты, видеоролики и активная очередь генерации.',
  'Sign in to access your creation history.': 'Войдите, чтобы открыть историю ваших работ.',
  'Create an account to start generating portraits.': 'Создайте аккаунт, чтобы начать создавать портреты.',
  'Could not load creations': 'Не удалось загрузить работы',
  'Could not load creations.': 'Не удалось загрузить работы.',
  'Retry': 'Повторить',
  'No creations yet': 'Работ пока нет',
  'Pick a look from the gallery, upload your reference portrait, and start your first shoot.':
    'Выберите образ в лукбуке, загрузите фото-референс и начните первую съёмку.',
  'Browse Lookbook': 'Открыть лукбук',
  'No creations match this filter': 'Нет работ по этому фильтру',
  'Show all creations': 'Показать все работы',
  'Generation failed': 'Ошибка генерации',
  'The engine could not complete this request.': 'Движок не смог выполнить этот запрос.',
  'Updating automatically as your portrait renders.': 'Обновляется автоматически, пока создаётся портрет.',
  'Updating automatically as your motion clip renders.': 'Обновляется автоматически, пока создаётся видео.',
  'Studio Motion': 'Студийное видео',
  'Studio Portrait': 'Студийный портрет',
  'View': 'Открыть',
  'Download': 'Скачать',
  'Open in Studio': 'Открыть в студии',
  'Checking status…': 'Проверяем статус…',
  'Just now': 'Только что',

  // Studio Composer Modal
  'Studio Composer': 'Студия',
  'Close studio composer': 'Закрыть студию',
  'Select a look': 'Выберите образ',
  'Select a Look': 'Выберите образ',
  'Choose a look': 'Выберите образ',
  'Look': 'Образ',
  'Choose a look or preset': 'Выберите образ или пресет',
  'No looks available — create a preset': 'Нет доступных образов — создайте пресет',
  'Reference Photo': 'Фото-референс',
  'JPEG or PNG · up to 5 MiB': 'JPEG или PNG · до 5 МиБ',
  'Upload JPEG or PNG reference photo up to 5 MiB': 'Загрузите фото-референс JPEG или PNG до 5 МиБ',
  'Drop a portrait here, or': 'Перетащите портрет сюда или',
  'browse': 'выберите файл',
  'JPEG or PNG up to 5 MiB': 'JPEG или PNG до 5 МиБ',
  'Selected reference portrait': 'Выбранное фото-референс',
  'Replace': 'Заменить',
  'Remove': 'Удалить',
  'Reset template': 'Сбросить шаблон',
  'Undo enhance': 'Отменить улучшение',
  'Enhance': 'Улучшить',
  'Enhancing…': 'Улучшаем…',
  'Motion comes from the reference video. Prompt editing and enhancement are disabled for Wiro motion transfer.':
    'Движение берётся из видео-референса. Редактирование и улучшение промпта отключены для переноса движения Wiro.',
  'Describe lighting, wardrobe, framing, and mood…': 'Опишите свет, образ, ракурс и настроение…',
  'Save as preset': 'Сохранить как пресет',
  'Prompt enhancement is currently unavailable.': 'Улучшение промпта сейчас недоступно.',
  'Engine': 'Движок',
  'Generation engine': 'Движок генерации',
  'Checking…': 'Проверка…',
  'Available': 'Доступен',
  'Unavailable': 'Недоступен',
  'Motion Transfer': 'Перенос движения',
  'Photos, video & motion transfer': 'Фото, видео и перенос движения',
  'Motion transfer from reference video': 'Перенос движения с видео-референса',
  'Photos & video generation': 'Генерация фото и видео',
  'Prompt-driven photos & video': 'Фото и видео по промпту',
  'Wiro Photo Model': 'Модель Wiro для фото',
  'Wiro Video Model': 'Модель Wiro для видео',
  'Wiro Motion Model': 'Модель Wiro для движения',
  'Flow Photo Model': 'Модель Flow для фото',
  'Wiro models & pricing': 'Модели и цены Wiro',
  'Wiro Photo pricing': 'Цены Wiro (фото)',
  'Wiro Video pricing': 'Цены Wiro (видео)',
  'Wiro Motion pricing': 'Цены Wiro (движение)',
  'Offline': 'Офлайн',
  'Estimate unavailable': 'Оценка недоступна',
  'Wiro is offline. Model estimates are shown for reference only.':
    'Wiro офлайн. Ориентировочные цены моделей показаны только для справки.',
  'No generation engine (Wiro or Flow) is currently available. Please try again later.':
    'Ни один движок генерации (Wiro или Flow) сейчас не доступен. Попробуйте позже.',
  'Generation engines are currently offline. You can still browse looks, manage presets, and view saved creations.':
    'Движки генерации сейчас офлайн. Вы по-прежнему можете смотреть образы, управлять пресетами и открывать готовые работы.',
  'Sign in to generate — your photo and prompt stay right here.':
    'Войдите для генерации — ваше фото и промпт сохранятся.',
  'Generate Photo': 'Создать фото',
  'Generate Video': 'Создать видео',
  'Generate Motion Video': 'Создать видео с движением',
  'Generate Photo · 1 Boob Coin': 'Создать фото · 1 Boob Coin',
  'Generate Video · 1 Boob Coin': 'Создать видео · 1 Boob Coin',
  'Generate Motion Video · 1 Boob Coin': 'Создать видео с движением · 1 Boob Coin',
  'Out of Boob Coins': 'Нет Boob Coin',
  'No Boob Coins left': 'Boob Coin закончились',
  'Cost: 1 Boob Coin': 'Стоимость: 1 Boob Coin',
  'Each new photo, video, dance, or variation costs 1 Boob Coin. Coin purchases are unavailable right now.':
    'Каждое новое фото, видео, танец или вариант стоит 1 Boob Coin. Покупка монет сейчас недоступна.',
  'Refresh balance': 'Обновить баланс',
  'Refreshing…': 'Обновляем…',
  'The runner did not deliver the result. Your Boob Coin has been returned.': 'Коннектор не передал результат. Монета Boob Coin возвращена на баланс.',
  'Generation failed.': 'Генерация не удалась.',
  'Generation complete.': 'Генерация завершена.',
  'Balance updated.': 'Баланс обновлён.',
  'Prompt enhancement requires at least 1 Boob Coin (not charged separately).':
    'Для улучшения промпта нужен минимум 1 Boob Coin (отдельно не списывается).',
  'Prompt enhancement requires at least 1 Boob Coin (not charged separately). Saved presets appear in Lookbook and My Presets.':
    'Для улучшения промпта нужен минимум 1 Boob Coin (отдельно не списывается). Сохранённые пресеты появляются в «Лукбуке» и разделе «Мои пресеты».',
  'You need 1 Boob Coin to generate.': 'Для генерации нужен 1 Boob Coin.',
  'You need a Boob Coin balance to enhance prompts.': 'Для улучшения промпта нужен положительный баланс Boob Coin.',
  'Invalid generation request ID.': 'Некорректный идентификатор запроса генерации.',
  'Sign in to Generate': 'Войти для генерации',
  'Uploading & starting job…': 'Загружаем и запускаем…',
  'Ready': 'Готово',
  'Expand': 'Развернуть',
  'Show style preview': 'Показать превью стиля',
  'View in Creations': 'Открыть в «Работах»',
  'Pick a curated style or create a personal preset to begin.':
    'Выберите готовый образ или создайте свой пресет, чтобы начать.',
  'Please adjust your prompt or try again.': 'Измените промпт или попробуйте ещё раз.',

  // Auth Modal
  'Sign in to Photoboob': 'Вход в Photoboob',
  'Create your Photoboob account': 'Создать аккаунт Photoboob',
  'Close authentication dialog': 'Закрыть окно входа',
  'Account mode': 'Режим аккаунта',
  'Email': 'Эл. почта',
  'Password': 'Пароль',
  '8–256 characters': '8–256 символов',
  'Use 8–256 characters': 'От 8 до 256 символов',
  'Enter your password': 'Введите пароль',
  'Show': 'Показать',
  'Hide': 'Скрыть',
  'Show password': 'Показать пароль',
  'Hide password': 'Скрыть пароль',
  'Signing in…': 'Входим…',
  'Creating account…': 'Создаём аккаунт…',
  'Signed in.': 'Вы вошли в аккаунт.',
  'Signed out.': 'Вы вышли из аккаунта.',
  'Account created. Welcome to Photoboob.': 'Аккаунт создан. Добро пожаловать в Photoboob.',

  // Preset Modal
  'Close preset dialog': 'Закрыть окно пресета',
  'Preset Title': 'Название пресета',
  'e.g., Golden Hour Rooftop Editorial': 'например, Закатный эдиториал на крыше',
  'Format': 'Формат',
  'Preset format': 'Формат пресета',
  'Prompt Direction': 'Описание промпта',
  'Describe styling, camera angle, lighting, wardrobe, and mood…':
    'Опишите стиль, ракурс камеры, свет, одежду и настроение…',
  'Saved presets appear in both Lookbook and My Presets.':
    'Сохранённые пресеты появляются в «Лукбуке» и разделе «Мои пресеты».',
  'Prompt enhancement is unavailable right now. Saved presets appear in Lookbook and My Presets.':
    'Улучшение промпта сейчас недоступно. Сохранённые пресеты появляются в «Лукбуке» и разделе «Мои пресеты».',
  'Cancel': 'Отмена',
  'Save Preset': 'Сохранить пресет',
  'Saving…': 'Сохраняем…',
  'Preset prompt enhanced.': 'Промпт пресета улучшен.',

  // Confirm Delete Modal
  'Delete preset?': 'Удалить пресет?',
  'Close confirmation': 'Закрыть подтверждение',
  'Delete': 'Удалить',
  'Deleting…': 'Удаляем…',

  // Lightbox Modal
  'Creation': 'Работа',
  'Close preview': 'Закрыть просмотр',
  'Previous creation': 'Предыдущая работа',
  'Next creation': 'Следующая работа',

  // Studio & Validation & API & Auth Errors
  'Network error. Please check your connection and try again.':
    'Ошибка сети. Проверьте подключение и попробуйте снова.',
  'Could not check studio session.': 'Не удалось проверить сессию студии.',
  'Choose a JPEG or PNG photo.': 'Выберите фото в формате JPEG или PNG.',
  'Choose a JPEG or PNG photo up to 5 MiB.': 'Выберите фото JPEG или PNG размером до 5 МиБ.',
  'Choose a JPEG or PNG up to 5 MiB.': 'Выберите JPEG или PNG размером до 5 МиБ.',
  'Please upload a JPEG or PNG reference photo (up to 5 MiB).':
    'Загрузите фото-референс в формате JPEG или PNG (до 5 МиБ).',
  'Please select a look or create a preset first.': 'Сначала выберите образ или создайте пресет.',
  'Please enter a prompt describing your desired look.': 'Введите промпт с описанием желаемого образа.',
  'No generation engine is currently available.': 'Сейчас нет доступного движка генерации.',
  'Prompt enhanced.': 'Промпт улучшен.',
  'Sign in to enhance prompts.': 'Войдите, чтобы улучшать промпты.',
  'Could not enhance prompt.': 'Не удалось улучшить промпт.',
  'Sign in to start generating — your reference photo and selected look will stay loaded.':
    'Войдите, чтобы начать генерацию — фото-референс и выбранный образ сохранятся.',
  'Generation started. Tracking progress automatically.': 'Генерация запущена. Статус обновляется автоматически.',
  'Generation submitted.': 'Генерация отправлена.',
  'Your session expired. Sign in to submit this generation.': 'Сессия истекла. Войдите, чтобы запустить генерацию.',
  'Could not start generation.': 'Не удалось запустить генерацию.',
  'Enter a valid email address.': 'Введите корректный адрес эл. почты.',
  'Use a password between 8 and 256 characters.': 'Пароль должен содержать от 8 до 256 символов.',
  'That email is already registered.': 'Этот адрес эл. почты уже зарегистрирован.',
  'Email or password is incorrect.': 'Неверный адрес эл. почты или пароль.',
  'Authentication failed.': 'Не удалось выполнить вход.',
  'Could not sign out cleanly.': 'Не удалось корректно выйти из аккаунта.',
  'Sign in to create and save custom presets.': 'Войдите, чтобы создавать и сохранять свои пресеты.',
  'Sign in to save personal presets.': 'Войдите, чтобы сохранять личные пресеты.',
  'Enter a preset title (1–80 characters).': 'Введите название пресета (от 1 до 80 символов).',
  'Could not save preset.': 'Не удалось сохранить пресет.',
  'Could not delete preset.': 'Не удалось удалить пресет.',
  'Sign in to continue.': 'Войдите, чтобы продолжить.',
  'Cross-site request blocked.': 'Межсайтовый запрос заблокирован.',
  'Choose photo or video.': 'Выберите фото или видео.',
  'Your library holds 200 presets. Remove one to save another.':
    'В вашей библиотеке максимум 200 пресетов. Удалите один, чтобы сохранить новый.',
  'Preset not found.': 'Пресет не найден.',
  'The studio text service is offline.': 'Текстовый сервис студии сейчас офлайн.',
  'The studio text service is temporarily unavailable.': 'Текстовый сервис студии временно недоступен.',
  'The text service could not complete this request.': 'Текстовый сервис не смог выполнить запрос.',
  'The text provider declined this request.': 'Текстовый сервис отклонил этот запрос.',
  'Job not found.': 'Задача не найдена.',
  'Result is unavailable.': 'Результат недоступен.',
  'Choose a Wiro model compatible with this look.': 'Выберите модель Wiro, совместимую с этим образом.',
  'A request body is required.': 'Требуется тело запроса.',
  'The file or request is too large.': 'Файл или запрос слишком большой.',
  'Invalid JSON object.': 'Некорректный формат JSON.',
  'Send JSON.': 'Отправьте данные в формате JSON.',
  'Usage limit reached. Try again later.': 'Достигнут лимит запросов. Попробуйте позже.',
  'Please choose a family-friendly concept.': 'Пожалуйста, выберите корректный и безопасный сюжет.',
  'This concept or image could not be approved for the family-friendly studio.':
    'Этот сюжет или изображение не прошли проверку безопасности студии.',
  'Daily studio allowance reached. Try again tomorrow.': 'Дневной лимит студии исчерпан. Попробуйте завтра.',
  'Upload a reference photo.': 'Загрузите фото-референс.',
  'Invalid photo upload.': 'Не удалось обработать загруженное фото.',
  'The studio is busy uploading other swaps. Try again shortly.': 'Студия загружает другие файлы для замены. Попробуйте чуть позже.',
  'Template not found.': 'Образ не найден.',
  'Choose a generation provider.': 'Выберите движок генерации.',
  'Choose a supported Flow photo model.': 'Выберите поддерживаемую фото-модель Flow.',
  'This generation provider is offline.': 'Этот движок генерации сейчас офлайн.',
  'Restart the updated Flow runner to use this photo model.':
    'Перезапустите обновлённый Flow runner, чтобы использовать эту фото-модель.',
  'Provider returned an unsupported file.': 'Провайдер вернул неподдерживаемый формат файла.',
  'The generation has expired.': 'Срок действия генерации истёк.',
  'Invalid motion reference.': 'Некорректный видео-референс движения.',
  'Wiro could not accept the generation.': 'Wiro не смог принять задачу на генерацию.',
  'Wiro did not accept the generation.': 'Wiro отклонил задачу на генерацию.',
  'Wiro status is temporarily unavailable.': 'Статус Wiro временно недоступен.',
  'Wiro cancelled this generation.': 'Wiro отменил эту генерацию.',
  'Wiro could not produce this generation.': 'Wiro не смог завершить эту генерацию.',
  'Unrecognized Wiro output location.': 'Некорректный адрес результата Wiro.',
  'Wiro output is temporarily unavailable.': 'Результат Wiro временно недоступен.',
  'The completed Wiro video exceeds the 100 MiB storage limit.': 'Готовое видео Wiro превышает лимит хранения в 100 МиБ.',
  'The completed Wiro video exceeds the 100 MiB storage limit. Your Boob Coin has been returned.': 'Готовое видео Wiro превышает лимит хранения в 100 МиБ. На ваш баланс возвращён 1 Boob Coin.',
  'Wiro finished the video, but the studio could not save it. Recover the result to try again.': 'Wiro создал видео, но студии не удалось его сохранить. Нажмите «Восстановить результат», чтобы попробовать снова.',
  'The studio could not complete this request.': 'Студия не смогла выполнить этот запрос.',
  'Unknown API route.': 'Неизвестный маршрут API.',

  // New features: Variations
  'Variations': 'Варианты',
  'Variation': 'Вариант',
  'Number of variations': 'Количество вариантов',
  'Generate variations': 'Создать варианты',
  'Generate Variations': 'Создать варианты',
  'Create variation': 'Создать вариант',
  'Make variation': 'Сделать вариант',
  'More variations': 'Ещё варианты',
  'Same setup': 'С теми же настройками',
  'Batch': 'Серия',
  'Batch size': 'Размер серии',
  'Results': 'Результаты',
  'Single': 'Один',
  'Keep reference photo for future variations': 'Сохранить фото-референс для будущих вариантов',
  'Saved reference photo': 'Сохранённое фото-референс',
  'Reusing original photo from previous creation': 'Используется оригинал из предыдущей работы',
  'Upload a reference photo to create a variation. Your look, model, and prompt are kept below.':
    'Загрузите фото-референс для создания варианта. Образ, модель и промпт уже заполнены ниже.',

  // New features: Compare
  'Compare': 'Сравнить',
  'Compare photos': 'Сравнить фото',
  'Compare Photos': 'Сравнение фото',
  'Close comparison dialog': 'Закрыть сравнение',
  'Synchronized zoom controls': 'Синхронное масштабирование',
  'Zoom out': 'Уменьшить',
  'Zoom in': 'Увеличить',
  'Synchronized zoom': 'Синхронный масштаб',
  'Reset': 'Сброс',
  'Swap left and right photos': 'Поменять левое и правое фото местами',
  'Left photo': 'Левое фото',
  'Right photo': 'Правое фото',
  'Left photo preview': 'Превью левого фото',
  'Right photo preview': 'Превью правого фото',
  'Model': 'Модель',
  'Prompt': 'Промпт',
  'Default model': 'Модель по умолчанию',
  'No prompt recorded.': 'Промпт не сохранён.',
  'Completed photo': 'Готовое фото',
  'Generate at least two completed photos to compare side by side.':
    'Создайте хотя бы два готовых фото, чтобы сравнить их рядом.',
  'Compare mode': 'Режим сравнения',
  'Compare with reference': 'Сравнить с оригиналом',
  'Compare results': 'Сравнить результаты',
  'Before / After': 'До / После',
  'Before & After': 'До и после',
  'Before': 'До',
  'After': 'После',
  'Original': 'Оригинал',
  'Reference': 'Референс',
  'Result': 'Результат',
  'Side by side': 'Рядом',
  'Side-by-side': 'Рядом',
  'Split view': 'Шторка',
  'Split': 'Шторка',
  'Slider': 'Ползунок',
  'Drag to compare': 'Потяните для сравнения',
  'Comparison slider': 'Ползунок сравнения',
  'Show reference': 'Показать оригинал',
  'Hide reference': 'Скрыть оригинал',
  'Exit compare': 'Выйти из сравнения',
  'Close compare': 'Закрыть сравнение',
  'Swap': 'Поменять местами',

  // New features: Estimated cost
  'Estimated cost': 'Оценка стоимости',
  'Estimated Cost': 'Оценка стоимости',
  'Est. cost': 'Оценка',
  'Estimated total': 'Итоговая оценка',
  'Cost estimate': 'Ориентировочная стоимость',
  'Price estimate': 'Ориентировочная цена',
  'Estimated price': 'Ориентировочная цена',
  'Cost': 'Стоимость',
  'Pricing': 'Цены',
  'Free': 'Бесплатно',
  'Included': 'Включено',
  'Included with Flow': 'Включено в Flow',
  'No extra cost': 'Без доплаты',
  'Local runner': 'Локальный движок',
  'Per image': 'За фото',
  'Per clip': 'За ролик',
  'Per second': 'За секунду',
  'Per variation': 'За вариант',

  // New features: Recovery & Drafts & Retry
  'Recover': 'Восстановить',
  'Recoverable': 'Можно восстановить',
  'Recover result': 'Восстановить результат',
  'Recovering…': 'Восстанавливаем…',
  'Recovery requested. Checking status…': 'Запрос на восстановление отправлен. Проверяем статус…',
  'Your session expired. Sign in to recover this creation.': 'Сессия истекла. Войдите, чтобы восстановить эту работу.',
  'Could not recover this creation.': 'Не удалось восстановить эту работу.',
  'Recovery': 'Восстановление',
  'Restore': 'Восстановить',
  'Restore draft': 'Восстановить черновик',
  'Draft restored': 'Черновик восстановлен',
  'Draft restored.': 'Черновик восстановлен.',
  'Draft saved': 'Черновик сохранён',
  'Draft saved.': 'Черновик сохранён.',
  'Session restored': 'Сессия восстановлена',
  'Session restored.': 'Сессия восстановлена.',
  'Recovered draft': 'Восстановленный черновик',
  'Resume': 'Продолжить',
  'Resume draft': 'Продолжить черновик',
  'Discard': 'Сбросить',
  'Discard draft': 'Удалить черновик',
  'Dismiss': 'Скрыть',
  'Reopen': 'Открыть снова',
  'Use again': 'Повторить',
  'Regenerate': 'Сгенерировать снова',
  'Retry generation': 'Повторить генерацию',
  'Edit & retry': 'Изменить и повторить',
  'Try with Flow': 'Попробовать через Flow',
  'Try with Wiro': 'Попробовать через Wiro',
  'Switch to Flow': 'Переключить на Flow',
  'Switch to Wiro': 'Переключить на Wiro',
  'Restore prompt': 'Восстановить промпт',
  'Unsaved changes': 'Несохранённые изменения',
  'Auto-saved': 'Сохранено автоматически',
  'Saved locally': 'Сохранено локально',

  // New features: Favorites
  'Favorites': 'Избранное',
  'Favorite': 'В избранное',
  'Favorited': 'В избранном',
  'Saved': 'Сохранённые',
  'Add look to favorites': 'Добавить образ в избранное',
  'Add to favorites': 'Добавить в избранное',
  'Remove from favorites': 'Убрать из избранного',
  'Save to favorites': 'Сохранить в избранное',
  'Sign in to save favorite looks.': 'Войдите, чтобы сохранять избранные образы.',
  'Sign in to view your favorite looks': 'Войдите, чтобы видеть избранные образы',
  'Save built-in looks you love and filter them here anytime.':
    'Сохраняйте понравившиеся образы и быстро открывайте их здесь.',
  'Sign in to view and manage your favorite looks.': 'Войдите, чтобы просматривать и управлять избранными образами.',
  'Create an account to save favorite looks.': 'Создайте аккаунт, чтобы сохранять избранные образы.',
  'Could not update favorite.': 'Не удалось обновить избранное.',
  'Only favorites': 'Только избранное',
  'Favorites only': 'Только избранное',
  'Show favorites': 'Показать избранное',
  'Filter favorites': 'Фильтр избранного',
  'No favorites yet': 'В избранном пока пусто',
  'No favorite looks yet': 'Избранных образов пока нет',
  'Tap the heart on any built-in look to save it to your favorites.':
    'Нажмите на сердечко у любого образа, чтобы добавить его в избранное.',
  'Tap the heart on any look to save it here for quick access.':
    'Нажмите на сердечко у любого образа, чтобы сохранить его для быстрого доступа.',
  'Added to favorites.': 'Добавлено в избранное.',
  'Removed from favorites.': 'Убрано из избранного.',
  'Added to favorites': 'Добавлено в избранное',
  'Removed from favorites': 'Убрано из избранного',

  // Categories
  ...CATEGORY_RU,
});

/* -------------------------- Dynamic Pattern Rules ------------------------- */

export function translatePrice(text, locale = currentLocale) {
  if (!text || locale !== 'ru') return text;
  const s = String(text);

  // e.g. "Motion transfer estimate: Est. $0.90 total (12s at $0.075/sec)"
  let m = s.match(/^Motion transfer estimate:\s*(.+)$/i);
  if (m) {
    return `Оценка переноса движения: ${translatePrice(m[1], 'ru')}`;
  }

  // e.g. "Est. $0.90 total (12s at $0.075/sec)"
  m = s.match(/^Est\.\s*(\$[0-9.,]+)\s+total\s*\(([0-9.]+)s\s+at\s+(\$[0-9.,]+)\/sec\)$/i);
  if (m) {
    return `≈ ${m[1]} всего (${m[2]} с по ${m[3]}/с)`;
  }

  // e.g. "Est. $0.034 / 1K image"
  m = s.match(/^Est\.\s*(\$[0-9.,]+)\s*\/\s*1K image$/i);
  if (m) return `≈ ${m[1]} / фото 1K`;

  // e.g. "Est. $0.35 / 5-second clip (540p, silent)"
  m = s.match(/^Est\.\s*(\$[0-9.,]+)\s*\/\s*(\d+)-second clip\s*\(([^)]+)\)$/i);
  if (m) {
    const details = m[3].replace(/\bsilent\b/i, 'без звука');
    return `≈ ${m[1]} / ролик ${m[2]} с (${details})`;
  }

  // e.g. "Est. $0.075 / second (480p, reference clip length)"
  m = s.match(/^Est\.\s*(\$[0-9.,]+)\s*\/\s*second\s*\(([^)]+)\)$/i);
  if (m) {
    const details = m[2].replace(/\breference clip length\b/i, 'по длине референса');
    return `≈ ${m[1]} / сек (${details})`;
  }

  // Generic Est. $X.XX patterns
  m = s.match(/^(?:Est\.|Estimated(?:\s+cost|\s+total)?)\s*:?\s*(\$[0-9.,]+)(?:\s*(.*))?$/i);
  if (m) {
    const tail = (m[2] || '')
      .replace(/\/\s*1K image/i, '/ фото 1K')
      .replace(/\/\s*image/i, '/ фото')
      .replace(/\/\s*photo/i, '/ фото')
      .replace(/\/\s*video/i, '/ видео')
      .replace(/\/\s*clip/i, '/ ролик')
      .replace(/\/\s*second/i, '/ сек')
      .replace(/\bfor (\d+) variations?\b/i, (_, n) => `за ${formatCount(n, 'variation', 'ru')}`)
      .replace(/\b(\d+) variations?\b/i, (_, n) => formatCount(n, 'variation', 'ru'))
      .replace(/\bsilent\b/i, 'без звука')
      .replace(/\breference clip length\b/i, 'по длине референса')
      .replace(/\bruntime-based\b/i, 'по времени обработки')
      .trim();
    const prefix = /^Estimated total/i.test(s)
      ? 'Итого ≈'
      : /^Estimated cost/i.test(s)
        ? 'Оценка:'
        : '≈';
    return tail ? `${prefix} ${m[1]} ${tail}` : `${prefix} ${m[1]}`;
  }

  return s;
}

export function translateLookTitle(title, id = null, locale = currentLocale) {
  if (!title || locale !== 'ru') return title;
  if (id && CATALOG_RU[id]) return CATALOG_RU[id].title;
  const trimmed = String(title).trim();
  if (TITLE_EN_TO_RU.has(trimmed)) return TITLE_EN_TO_RU.get(trimmed);
  if (trimmed === 'Photo face swap' || trimmed === 'Video face swap') return EXACT_RU[trimmed];
  return title;
}

export function translateCategory(category, locale = currentLocale) {
  if (!category || locale !== 'ru') return category;
  const trimmed = String(category).trim();
  return CATEGORY_RU[trimmed] || category;
}

export function translateDirection(prompt, id = null, locale = currentLocale) {
  if (locale !== 'ru') return prompt;
  if (id && CATALOG_RU[id]) return CATALOG_RU[id].direction;
  return prompt;
}

export function translateError(message, locale = currentLocale) {
  if (!message || locale !== 'ru') return message;
  const trimmed = String(message).trim();
  if (EXACT_RU[trimmed]) return EXACT_RU[trimmed];

  let m;
  if ((m = trimmed.match(/^Request failed \((\d+)\)$/))) {
    return `Ошибка запроса (${m[1]})`;
  }
  if ((m = trimmed.match(/^Keep prompts under (\d+) characters\.$/))) {
    return `Промпт должен быть короче ${m[1]} символов.`;
  }
  if ((m = trimmed.match(/^Enter a prompt \(1–(\d+) characters\)\.$/))) {
    return `Введите промпт (от 1 до ${m[1]} символов).`;
  }
  if ((m = trimmed.match(/^Enter a valid (.+)\.$/))) {
    const fieldMap = { title: 'название', prompt: 'промпт', email: 'адрес эл. почты', password: 'пароль' };
    return `Введите корректное поле «${fieldMap[m[1]] || m[1]}».`;
  }
  if ((m = trimmed.match(/^"(.+)" failed\.$/))) {
    const name = translateLookTitle(m[1], null, 'ru');
    return `Не удалось создать «${name}».`;
  }
  return trimmed;
}

export function translateText(raw, options = {}) {
  const locale = options.locale || currentLocale;
  if (raw == null || locale !== 'ru') return raw;
  const str = String(raw);
  if (!str.trim()) return str;

  // Preserve leading/trailing whitespace
  const lead = str.match(/^\s*/)[0];
  const trail = str.match(/\s*$/)[0];
  const trimmed = str.slice(lead.length, str.length - trail.length);
  if (!trimmed) return str;

  // 1. Exact UI / error / category match
  if (EXACT_RU[trimmed]) {
    return lead + EXACT_RU[trimmed] + trail;
  }

  // 2. Built-in catalog look title (unless explicitly marked custom)
  if (!options.isCustom && TITLE_EN_TO_RU.has(trimmed)) {
    return lead + TITLE_EN_TO_RU.get(trimmed) + trail;
  }

  // 3. Wiro pricing strings
  const priced = translatePrice(trimmed, 'ru');
  if (priced !== trimmed) {
    return lead + priced + trail;
  }

  // 4. Dynamic patterns
  let m;

  // Select option: "<title> (Photo|Video|Video · Motion Ref)"
  if ((m = trimmed.match(/^(.+)\s+\((Video · Motion Ref|Video|Photo)\)$/))) {
    const titlePart = options.isCustom ? m[1] : translateLookTitle(m[1], null, 'ru');
    const suffixPart = EXACT_RU[m[2]] || m[2];
    return lead + `${titlePart} (${suffixPart})` + trail;
  }

  // Model option with price: "<ModelLabel> · Est. $..."
  if ((m = trimmed.match(/^(.+?)\s+·\s+(Est\..+)$/))) {
    const p = translatePrice(m[2], 'ru');
    return lead + `${m[1]} · ${p}` + trail;
  }

  // Counts: "Showing 12 of 308 looks"
  if ((m = trimmed.match(/^Showing (\d+) of (\d+) looks?$/))) {
    const shown = Number(m[1]);
    const total = Number(m[2]);
    return lead + `Показано ${shown} из ${total} ${pluralRu(total, 'образа', 'образов', 'образов')}` + trail;
  }

  // Counts: "308 curated looks"
  if ((m = trimmed.match(/^(\d+) curated looks?$/))) {
    const n = Number(m[1]);
    return lead + `${n} ${pluralRu(n, 'образ', 'образа', 'образов')} в коллекции` + trail;
  }

  // Counts: "69 looks" / "1 look"
  if ((m = trimmed.match(/^(\d+) looks?$/))) {
    return lead + formatCount(Number(m[1]), 'look', 'ru') + trail;
  }

  // Boob Coin balances and costs
  if ((m = trimmed.match(/^(\d+) Boob Coins?$/))) {
    return lead + `${m[1]} Boob Coin` + trail;
  }
  if ((m = trimmed.match(/^Balance: (\d+) Boob Coins?$/))) {
    return lead + `Баланс: ${m[1]} Boob Coin` + trail;
  }
  if ((m = trimmed.match(/^Cost: (\d+) Boob Coins?$/))) {
    return lead + `Стоимость: ${m[1]} Boob Coin` + trail;
  }

  // Counts: "Offline · 3 models"
  if ((m = trimmed.match(/^Offline · (\d+) models?$/))) {
    return lead + `Офлайн · ${formatCount(Number(m[1]), 'model', 'ru')}` + trail;
  }

  // Counts: "2 variations", "4 photos", etc.
  if ((m = trimmed.match(/^(\d+) (variations?|models?|photos?|videos?|creations?|presets?|favorites?|items?|jobs?)$/i))) {
    const unit = m[2].toLowerCase().replace(/s$/, '');
    return lead + formatCount(Number(m[1]), unit, 'ru') + trail;
  }

  // Variations generate CTA: "Generate 2 Photos" / "Generate 4 Videos" / "Generate 3 Variations"
  if ((m = trimmed.match(/^Generate (\d+) (Photos?|Videos?|Variations?)$/i))) {
    const n = Number(m[1]);
    const kind = m[2].toLowerCase();
    if (kind.startsWith('photo')) return lead + `Создать ${n} фото` + trail;
    if (kind.startsWith('video')) return lead + `Создать ${n} видео` + trail;
    return lead + `Создать ${formatCount(n, 'variation', 'ru')}` + trail;
  }

  // Variation label: "Variation 2" / "Variation 1 of 4"
  if ((m = trimmed.match(/^Variation (\d+)(?: of (\d+))?$/i))) {
    return lead + (m[2] ? `Вариант ${m[1]} из ${m[2]}` : `Вариант ${m[1]}`) + trail;
  }

  // Progress counts: "2 of 4 ready" / "1 of 3 completed"
  if ((m = trimmed.match(/^(\d+) of (\d+) (ready|completed|done|failed)$/i))) {
    const stateWord = m[3].toLowerCase() === 'failed' ? 'с ошибкой' : 'готово';
    return lead + `${m[1]} из ${m[2]} ${stateWord}` + trail;
  }

  // Relative timestamps: "5m ago", "2h ago"
  if ((m = trimmed.match(/^(\d+)m ago$/))) {
    return lead + `${m[1]} мин назад` + trail;
  }
  if ((m = trimmed.match(/^(\d+)h ago$/))) {
    return lead + `${m[1]} ч назад` + trail;
  }

  // Favorites pill with count: "Favorites (5)"
  if ((m = trimmed.match(/^Favorites \((\d+)\)$/))) {
    return lead + `Избранное (${m[1]})` + trail;
  }

  // Recovered toast: "\"<title>\" was recovered."
  if ((m = trimmed.match(/^"(.+)" was recovered\.$/))) {
    const name = translateLookTitle(m[1], null, 'ru');
    return lead + `«${name}» восстановлено.` + trail;
  }

  // Reusing original reference photo: "Reusing original from \"<title>\""
  if ((m = trimmed.match(/^Reusing original from "(.+)"$/))) {
    const name = translateLookTitle(m[1], null, 'ru');
    return lead + `Используется оригинал из «${name}»` + trail;
  }

  // Compare fallback title: "Photo 1"
  if ((m = trimmed.match(/^Photo (\d+)$/))) {
    return lead + `Фото ${m[1]}` + trail;
  }

  // Job meta line / compare select: "Photo · Nano Banana 2 Lite · Just now" or "Midnight Tree Toast · Nano Banana 2 Lite · 5m ago"
  if (trimmed.includes(' · ')) {
    const parts = trimmed.split(' · ');
    let changed = false;
    const mapped = parts.map((part, idx) => {
      if (part === 'Photo' || part === 'Video' || part === 'Motion' || part === 'Just now' || part === 'Offline') {
        changed = true;
        return EXACT_RU[part];
      }
      if (idx === 0 && translateLookTitle(part, null, 'ru') !== part) {
        changed = true;
        return translateLookTitle(part, null, 'ru');
      }
      if (idx === 0 && /^Photo \d+$/.test(part)) {
        changed = true;
        return part.replace(/^Photo /, 'Фото ');
      }
      if (/^\d+[mh] ago$/.test(part)) {
        changed = true;
        return translateText(part, { locale: 'ru' });
      }
      if (/^Est\./i.test(part)) {
        changed = true;
        return translatePrice(part, 'ru');
      }
      if (/^\d+(?:\.\d+)?\s*(?:B|KB|MiB)$/.test(part)) {
        changed = true;
        return part.replace('MiB', 'МиБ').replace('KB', 'КБ').replace(/ B$/, ' Б').replace('.', ',');
      }
      if (/^\d+ models?$/.test(part)) {
        changed = true;
        return translateText(part, { locale: 'ru' });
      }
      return part;
    });
    if (changed) return lead + mapped.join(' · ') + trail;
  }

  // File size standalone
  if ((m = trimmed.match(/^(\d+(?:\.\d+)?)\s*(B|KB|MiB)$/))) {
    const unitMap = { B: 'Б', KB: 'КБ', MiB: 'МиБ' };
    return lead + `${m[1].replace('.', ',')} ${unitMap[m[2]]}` + trail;
  }

  // Status with ellipsis: "Processing…", "Queued…", "Submitting…"
  if ((m = trimmed.match(/^(Processing|Queued|Submitting|Generating|Uploading|Loading|Saving|Deleting|Enhancing|Checking)…$/))) {
    const map = {
      Processing: 'Обработка…',
      Queued: 'В очереди…',
      Submitting: 'Отправка…',
      Generating: 'Создаём…',
      Uploading: 'Загружаем…',
      Loading: 'Загрузка…',
      Saving: 'Сохраняем…',
      Deleting: 'Удаляем…',
      Enhancing: 'Улучшаем…',
      Checking: 'Проверка…',
    };
    return lead + map[m[1]] + trail;
  }

  // Toast: "\"<title>\" is ready."
  if ((m = trimmed.match(/^"(.+)" is ready\.$/))) {
    const name = translateLookTitle(m[1], null, 'ru');
    return lead + `«${name}» готово.` + trail;
  }

  // Toast: "Preset \"<title>\" saved."
  if ((m = trimmed.match(/^Preset "(.+)" saved\.$/))) {
    return lead + `Пресет «${m[1]}» сохранён.` + trail;
  }

  // Toast: "Deleted preset \"<title>\"."
  if ((m = trimmed.match(/^Deleted preset "(.+)"\.$/))) {
    return lead + `Пресет «${m[1]}» удалён.` + trail;
  }

  // Confirm delete modal description
  if ((m = trimmed.match(/^Delete "(.+)" from your presets\? Existing creations will not be affected\.$/))) {
    return lead + `Удалить пресет «${m[1]}»? Уже созданные работы останутся на месте.` + trail;
  }

  // Aria labels
  if ((m = trimmed.match(/^Open (.+) \((Photo|Video)\) in studio$/))) {
    const titlePart = options.isCustom ? m[1] : translateLookTitle(m[1], null, 'ru');
    const kindPart = m[2] === 'Video' ? 'видео' : 'фото';
    return lead + `Открыть «${titlePart}» (${kindPart}) в студии` + trail;
  }
  if ((m = trimmed.match(/^Delete preset (.+)$/))) {
    return lead + `Удалить пресет «${m[1]}»` + trail;
  }
  if ((m = trimmed.match(/^View (.+) full size$/))) {
    const titlePart = m[1] === 'creation' ? 'работу' : `«${translateLookTitle(m[1], null, 'ru')}»`;
    return lead + `Открыть ${titlePart} на весь экран` + trail;
  }
  if ((m = trimmed.match(/^Signed in as ([^()]+?)(?:\s*\((.+)\))?$/))) {
    return lead + (m[2] ? `Вы вошли как ${m[1]} (${m[2]})` : `Вы вошли как ${m[1]}`) + trail;
  }
  if ((m = trimmed.match(/^(.+) preview$/))) {
    const titlePart = options.isCustom ? m[1] : translateLookTitle(m[1], null, 'ru');
    return lead + `Превью: ${titlePart}` + trail;
  }
  if ((m = trimmed.match(/^(Add|Remove) (.+) (?:to|from) favorites$/i))) {
    const titlePart = options.isCustom ? m[2] : translateLookTitle(m[2], null, 'ru');
    const verb = m[1].toLowerCase() === 'add' ? 'Добавить в избранное' : 'Убрать из избранного';
    return lead + `${verb}: «${titlePart}»` + trail;
  }

  // Known error patterns
  const errTranslated = translateError(trimmed, 'ru');
  if (errTranslated !== trimmed) {
    return lead + errTranslated + trail;
  }

  return str;
}

/* ---------------------------- Search Helpers ------------------------------ */

export function normalizeSearch(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesSearch(template, query) {
  const q = normalizeSearch(query);
  if (!q) return true;
  if (!template) return false;

  const ruEntry = !template.custom && template.id ? CATALOG_RU[template.id] : null;
  const ruCat = template.category ? CATEGORY_RU[template.category] || '' : '';
  const ruKind = template.kind === 'video' ? 'видео анимация танец' : 'фото портрет';
  const haystack = normalizeSearch([
    template.title || '',
    template.category || '',
    template.prompt || '',
    ruEntry ? ruEntry.title : '',
    ruEntry ? ruEntry.direction : '',
    ruCat,
    ruKind,
  ].join(' '));

  return haystack.includes(q);
}

/* ----------------------------- Locale State ------------------------------- */

export function normalizeLocale(raw) {
  if (typeof raw !== 'string') return null;
  const lower = raw.trim().toLowerCase();
  if (lower === 'ru' || lower.startsWith('ru-') || lower.startsWith('ru_')) return 'ru';
  if (lower === 'en' || lower.startsWith('en-') || lower.startsWith('en_')) return 'en';
  return null;
}

export function detectBrowserLocale(nav = typeof navigator !== 'undefined' ? navigator : null) {
  if (!nav) return 'en';
  const candidates = [];
  if (Array.isArray(nav.languages)) candidates.push(...nav.languages);
  if (nav.language) candidates.push(nav.language);
  for (const lang of candidates) {
    const normalized = normalizeLocale(lang);
    if (normalized) return normalized;
  }
  return 'en';
}

function readPersistedLocale() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return normalizeLocale(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

function writePersistedLocale(locale) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, locale);
    }
  } catch {
    // Ignore storage failures in private browsing
  }
}

let currentLocale = readPersistedLocale() || detectBrowserLocale();
const listeners = new Set();

export function getLocale() {
  return currentLocale;
}

export function onLocaleChange(fn) {
  if (typeof fn !== 'function') return () => {};
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function t(key, params = null) {
  const base = currentLocale === 'ru' ? (EXACT_RU[key] || translateText(key, { locale: 'ru' })) : key;
  if (!params || typeof base !== 'string') return base;
  return base.replace(/\{(\w+)\}/g, (_, name) => (params[name] !== undefined ? String(params[name]) : `{${name}}`));
}

/* --------------------------- DOM Translation Engine ----------------------- */

const textNodeRecords = new WeakMap(); // Text -> { orig, translated }
const attrRecords = new WeakMap(); // Element -> Map<attrName, { orig, translated }>
const TRANSLATABLE_ATTRS = ['placeholder', 'aria-label', 'title', 'alt', 'label'];
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'CODE', 'PRE']);

let isApplying = false;
let titleRecord = { orig: null, translated: null };
function isInsideProtectedZone(node) {
  const el = node.nodeType === 1 ? node : node.parentElement;
  if (!el) return true;
  if (el.closest('[data-no-translate], .user-email, .brand-wordmark, .locale-switch')) {
    return true;
  }
  return false;
}

function isCustomPresetContext(el) {
  if (!el) return false;
  // Inside My Presets view
  if (el.closest('#presets-content')) return true;
  // Custom card in Lookbook
  const card = el.closest('.style-card');
  if (card && (card.querySelector('.badge-custom') || card.querySelector('.card-delete-btn'))) {
    return true;
  }
  // Option inside "My Presets" optgroup
  const optgroup = el.closest('optgroup');
  if (optgroup) {
    const rec = attrRecords.get(optgroup)?.get('label');
    const origLabel = rec ? rec.orig : optgroup.getAttribute('label');
    if (origLabel === 'My Presets') return true;
  }
  return false;
}

function isModelLabelContext(el) {
  if (!el) return false;
  if (el.closest('#studio-flow-model')) return true;
  return false;
}

function translateTextNode(node) {
  if (!node || node.nodeType !== 3) return;
  const parent = node.parentElement;
  if (!parent || SKIP_TAGS.has(parent.tagName)) return;
  if (isInsideProtectedZone(parent)) return;
  if (isModelLabelContext(parent)) return;

  const current = node.nodeValue;
  if (!current || !current.trim()) return;

  let record = textNodeRecords.get(node);
  if (!record) {
    record = { orig: current, translated: null };
    textNodeRecords.set(node, record);
  } else if (current !== record.translated && current !== record.orig) {
    // app.js wrote fresh text to this node
    record.orig = current;
    record.translated = null;
  }

  if (currentLocale === 'en') {
    if (current !== record.orig) {
      node.nodeValue = record.orig;
    }
    return;
  }

  const isCustom = isCustomPresetContext(parent);
  // Never translate custom preset card titles or custom prompts
  if (isCustom && (parent.classList.contains('style-card-title') || parent.classList.contains('style-plate-title') || parent.classList.contains('style-plate-prompt'))) {
    return;
  }

  const next = translateText(record.orig, { locale: 'ru', isCustom });
  record.translated = next;
  if (current !== next) {
    node.nodeValue = next;
  }
}

function translateElementAttrs(el) {
  if (!el || el.nodeType !== 1) return;
  if (SKIP_TAGS.has(el.tagName) && el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA') return;
  if (el.closest('[data-no-translate], .locale-switch')) return;

  let map = attrRecords.get(el);
  const isCustom = isCustomPresetContext(el);

  for (const attr of TRANSLATABLE_ATTRS) {
    if (attr === 'label' && el.tagName !== 'OPTGROUP') continue;
    if (!el.hasAttribute(attr)) continue;

    // Never touch input/textarea values — only placeholder & aria-label
    if ((el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && attr !== 'placeholder' && attr !== 'aria-label') {
      continue;
    }
    // Never translate user email tooltip on .user-pill
    if (attr === 'title' && el.classList.contains('user-pill')) continue;

    const current = el.getAttribute(attr);
    if (!current || !current.trim()) continue;

    if (!map) {
      map = new Map();
      attrRecords.set(el, map);
    }

    let rec = map.get(attr);
    if (!rec) {
      rec = { orig: current, translated: null };
      map.set(attr, rec);
    } else if (current !== rec.translated && current !== rec.orig) {
      rec.orig = current;
      rec.translated = null;
    }

    if (currentLocale === 'en') {
      if (current !== rec.orig) {
        el.setAttribute(attr, rec.orig);
      }
    } else {
      const next = translateText(rec.orig, { locale: 'ru', isCustom });
      rec.translated = next;
      if (current !== next) {
        el.setAttribute(attr, next);
      }
    }
  }
}

function syncDocumentHead() {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = currentLocale;
  document.documentElement.dataset.locale = currentLocale;

  // Title
  const curTitle = document.title;
  if (titleRecord.orig === null || (curTitle !== titleRecord.translated && curTitle !== titleRecord.orig)) {
    titleRecord.orig = curTitle;
    titleRecord.translated = null;
  }
  const nextTitle = currentLocale === 'ru'
    ? translateText(titleRecord.orig, { locale: 'ru' })
    : titleRecord.orig;
  titleRecord.translated = nextTitle;
  if (document.title !== nextTitle) {
    document.title = nextTitle;
  }

  // Meta description & OpenGraph
  const metaSelectors = [
    'meta[name="description"]',
    'meta[property="og:title"]',
    'meta[property="og:description"]',
  ];
  for (const sel of metaSelectors) {
    const meta = document.querySelector(sel);
    if (!meta) continue;
    let map = attrRecords.get(meta);
    if (!map) {
      map = new Map();
      attrRecords.set(meta, map);
    }
    const content = meta.getAttribute('content') || '';
    let rec = map.get('content');
    if (!rec) {
      rec = { orig: content, translated: null };
      map.set('content', rec);
    }
    const next = currentLocale === 'ru' ? translateText(rec.orig, { locale: 'ru' }) : rec.orig;
    rec.translated = next;
    if (content !== next) meta.setAttribute('content', next);
  }
}

function syncLocaleSwitchUI() {
  if (typeof document === 'undefined') return;
  const switcher = document.getElementById('locale-switch');
  if (!switcher) return;
  switcher.setAttribute('aria-label', currentLocale === 'ru' ? 'Язык интерфейса' : 'Language');
  switcher.querySelectorAll('[data-locale-option]').forEach((btn) => {
    const opt = btn.getAttribute('data-locale-option');
    const active = opt === currentLocale;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

export function applyTranslations(root = typeof document !== 'undefined' ? document.body : null) {
  if (typeof document === 'undefined' || !root) return;
  if (isApplying) return;
  isApplying = true;
  try {
    syncDocumentHead();
    syncLocaleSwitchUI();

    if (root.nodeType === 1) {
      translateElementAttrs(root);
    }

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeType === 1) {
        translateElementAttrs(node);
      } else if (node.nodeType === 3) {
        translateTextNode(node);
      }
    }

  } finally {
    isApplying = false;
  }
}

export function setLocale(nextLocale, { persist = true } = {}) {
  const normalized = normalizeLocale(nextLocale);
  if (!normalized) return currentLocale;
  const changed = normalized !== currentLocale;
  currentLocale = normalized;
  if (persist) writePersistedLocale(currentLocale);

  if (typeof document !== 'undefined') {
    applyTranslations(document.body);
    if (changed) {
      window.dispatchEvent(new CustomEvent('studio:localechange', { detail: { locale: currentLocale } }));
    }
  }
  if (changed) {
    listeners.forEach((fn) => {
      try {
        fn(currentLocale);
      } catch {
        // Ignore listener errors
      }
    });
  }
  return currentLocale;
}

export function toggleLocale() {
  return setLocale(currentLocale === 'ru' ? 'en' : 'ru');
}

function bindLocaleUI() {
  if (typeof document === 'undefined') return;

  // Language switcher click handler
  const switcher = document.getElementById('locale-switch');
  if (switcher) {
    switcher.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-locale-option]');
      if (!btn) return;
      const next = btn.getAttribute('data-locale-option');
      if (next) setLocale(next, { persist: true });
    });
  }

  // Observe dynamic DOM updates from app.js
  const observer = new MutationObserver((mutations) => {
    if (isApplying) return;
    isApplying = true;
    try {
      for (const mutation of mutations) {
        if (mutation.type === 'characterData') {
          if (mutation.target.parentElement?.tagName === 'TITLE') {
            syncDocumentHead();
          } else {
            translateTextNode(mutation.target);
          }
        } else if (mutation.type === 'attributes') {
          translateElementAttrs(mutation.target);
        } else if (mutation.type === 'childList') {
          for (const added of mutation.addedNodes) {
            if (added.nodeType === 3) {
              translateTextNode(added);
            } else if (added.nodeType === 1) {
              if (added.tagName === 'TITLE') {
                syncDocumentHead();
              } else {
                translateElementAttrs(added);
                const walker = document.createTreeWalker(added, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
                let node;
                while ((node = walker.nextNode())) {
                  if (node.nodeType === 1) translateElementAttrs(node);
                  else if (node.nodeType === 3) translateTextNode(node);
                }
              }
            }
          }
        }
      }
    } finally {
      isApplying = false;
    }
  });

  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: TRANSLATABLE_ATTRS,
  });
}

/* ------------------------------- Public API ------------------------------- */

export const StudioLocale = Object.freeze({
  STORAGE_KEY,
  SUPPORTED_LOCALES,
  getLocale,
  setLocale,
  toggleLocale,
  onLocaleChange,
  detectBrowserLocale,
  normalizeLocale,
  pluralRu,
  formatCount,
  t,
  translateText,
  translateError,
  translatePrice,
  translateLookTitle,
  translateCategory,
  translateDirection,
  matchesSearch,
  normalizeSearch,
  applyTranslations,
  catalogRu: CATALOG_RU,
  categoryRu: CATEGORY_RU,
});

if (typeof window !== 'undefined') {
  window.StudioLocale = StudioLocale;
  syncDocumentHead();

  const start = () => {
    bindLocaleUI();
    applyTranslations(document.body);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
}
