# tymur-site — сайт послуг на Cloudflare Workers

Статичний сайт (UA + EN) + Worker, який приймає заявки з форми і надсилає їх у Telegram та на пошту.

```
public/            ← сам сайт (усе, що бачить відвідувач)
  index.html       ← українська версія  (/)
  en/index.html    ← англійська версія  (/en/)
  app.js           ← анімація цифр + відправка форми
  img/             ← скріншоти кейсів + og.png для соцмереж
  404.html, robots.txt, sitemap.xml, favicon.svg
src/worker.js      ← обробник POST /api/lead → Turnstile → Telegram
wrangler.jsonc     ← налаштування Cloudflare
```

## 1. Запуск локально (Windows, VS Code)

```bash
cd D:\Project\tymur-site
npm install
copy .dev.vars.example .dev.vars     # впиши свій токен бота і chat id
npm run dev                          # http://localhost:8787
```

Локально форма працює з **тестовими** ключами Turnstile (капча завжди проходить).

## 2. Telegram-бот для заявок

1. У Telegram напиши **@BotFather** → `/newbot` → отримаєш **токен**.
2. Напиши своєму новому боту будь-що (`/start`).
3. Відкрий у браузері `https://api.telegram.org/bot<ТОКЕН>/getUpdates` — знайди `"chat":{"id": 123456789` — це твій **chat id**.

## 3. Turnstile (захист від спаму)

1. Cloudflare Dashboard → **Turnstile** → **Add widget**.
2. Domain: твій домен (наприклад `tymur.dev`), а також `localhost`.
3. Отримаєш **Site key** і **Secret key**.
4. **Site key** заміни в обох файлах: `public/index.html` і `public/en/index.html`
   (шукай `1x00000000000000000000AA` — це тестовий ключ).

## 4. Деплой

```bash
npx wrangler login                          # відкриє браузер, увійди в Cloudflare
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put TELEGRAM_CHAT_ID
npx wrangler secret put TURNSTILE_SECRET
npm run deploy
```

Після деплою сайт буде на `https://tymur-site.<твій-акаунт>.workers.dev`.

## 5. Свій домен

1. Додай домен у Cloudflare (Websites → Add a site) і зміни NS-сервери у реєстратора.
2. Workers & Pages → **tymur-site** → Settings → **Domains & Routes** → Add → **Custom domain**.
3. Якщо домен не `tymur.dev` — заміни `https://tymur.dev` на свій у
   `public/index.html`, `public/en/index.html`, `public/robots.txt`, `public/sitemap.xml`.

## 5.1 Заявки на пошту

Worker шле заявку **і в Telegram, і на пошту** одночасно. Якщо один канал впаде — спрацює інший.
Пошта працює тільки після підключення свого домену (крок 5):

1. Cloudflare Dashboard → твій домен → **Email** → **Email Routing** → Enable (Cloudflare сам додасть DNS-записи).
2. **Destination addresses** → додай `timyr.l1511@gmail.com` → підтверди лист, що прийде на пошту.
3. У `wrangler.jsonc`:
   - у `vars` вкажи `LEAD_EMAIL_FROM` на своєму домені (напр. `site@твійдомен`), `LEAD_EMAIL_TO` — свою пошту;
   - розкоментуй блок `"send_email"`.
4. `npm run deploy`

У листі кнопка «Відповісти» одразу пише клієнту, якщо він залишив email.
Відправка на свою підтверджену адресу — безкоштовна на будь-якому плані.

## 6. Аналітика

Workers & Pages → tymur-site → **Metrics**, або увімкни **Web Analytics** (безкоштовно, без cookie-банера).

## Що змінювати найчастіше

- **Тексти, ціни, кейси** — прямо в `public/index.html` та `public/en/index.html`.
- **Цифри зі статистики** — атрибути `data-to="50"` і `data-suf="+"` у `<span class="count">`.
- **Акцентний колір** — `#C6F432` (пошук/заміна по файлах).
- **Новий скріншот** — поклади `.webp` у `public/img/` і зміни `src`.

## Перевірка після деплою

- [ ] Обидві мови відкриваються, перемикач UA/EN працює
- [ ] Тестова заявка приходить у Telegram і на пошту
- [ ] Сайт нормально виглядає з телефона
- [ ] PageSpeed Insights (pagespeed.web.dev) — 90+
