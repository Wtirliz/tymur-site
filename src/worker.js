// Cloudflare Worker: віддає статичний сайт і приймає заявки з форми.
// POST /api/lead → перевірка Turnstile → Telegram + email (паралельно).
//
// Секрети (`npx wrangler secret put ...`):
//   TELEGRAM_BOT_TOKEN — токен бота від @BotFather
//   TELEGRAM_CHAT_ID   — твій chat id
//   TURNSTILE_SECRET   — секретний ключ Turnstile
// Змінні (wrangler.jsonc → "vars"):
//   LEAD_EMAIL_TO      — куди слати заявки (верифікована адреса в Email Routing)
//   LEAD_EMAIL_FROM    — від кого (адреса на твоєму домені, напр. site@tymur.dev)
// Binding EMAIL (send_email) — вмикається в wrangler.jsonc після налаштування Email Routing.

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/lead') {
      if (request.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
      return handleLead(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};

async function handleLead(request, env) {
  let form;
  try {
    form = await request.formData();
  } catch {
    return json({ ok: false, error: 'bad_request' }, 400);
  }

  // Honeypot
  if ((form.get('website') || '').toString().trim() !== '') return json({ ok: true });

  const lead = {
    name: clean(form.get('name'), 100),
    contact: clean(form.get('contact'), 200),
    message: clean(form.get('message'), 2000),
    lang: (clean(form.get('lang'), 5) || 'uk').toUpperCase(),
    service: clean(form.get('service'), 100),
    source: safePath(form.get('source_page')),
    page: clean(request.headers.get('Referer'), 300),
  };
  if (lead.name.length < 2 || !lead.contact || lead.message.length < 10) {
    return json({ ok: false, error: 'invalid' }, 400);
  }

  // Turnstile
  const token = (form.get('cf-turnstile-response') || '').toString();
  const verify = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({
      secret: env.TURNSTILE_SECRET || '',
      response: token,
      remoteip: request.headers.get('CF-Connecting-IP') || '',
    }),
  }).then((r) => r.json()).catch(() => ({ success: false }));
  if (!verify.success) return json({ ok: false, error: 'captcha' }, 403);

  // Telegram і пошта — паралельно. Успіх, якщо хоча б один канал спрацював.
  const channels = [];
  if (env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) channels.push(['telegram', sendTelegram(env, lead)]);
  if (env.EMAIL && env.LEAD_EMAIL_FROM) channels.push(['email', sendEmail(env, lead)]);
  if (!channels.length) return json({ ok: false, error: 'no_channels' }, 500);

  const results = await Promise.allSettled(channels.map((c) => c[1]));
  results.forEach((r, i) => {
    if (r.status === 'rejected') console.error(`lead ${channels[i][0]} failed:`, r.reason && (r.reason.code || r.reason.message || r.reason));
  });
  const anyOk = results.some((r) => r.status === 'fulfilled');
  return anyOk ? json({ ok: true }) : json({ ok: false, error: 'delivery' }, 502);
}

async function sendTelegram(env, l) {
  const text =
    `🆕 <b>Нова заявка з сайту</b> (${esc(l.lang)})\n\n` +
    `<b>Ім'я:</b> ${esc(l.name)}\n` +
    `<b>Контакт:</b> ${esc(l.contact)}\n` +
    (l.service ? `<b>Послуга:</b> ${esc(l.service)}\n` : '') +
    (l.source ? `<b>Сторінка:</b> ${esc(l.source)}\n` : '') +
    `\n<b>Задача:</b>\n${esc(l.message)}`;
  const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text, parse_mode: 'HTML', disable_web_page_preview: true }),
  });
  if (!r.ok) throw new Error('telegram ' + r.status);
}

async function sendEmail(env, l) {
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(l.contact);
  const row = (k, v) =>
    `<tr><td style="padding:8px 16px 8px 0;color:#666;vertical-align:top;white-space:nowrap">${k}</td><td style="padding:8px 0">${v}</td></tr>`;
  const html =
    `<div style="font-family:Arial,sans-serif;font-size:15px;color:#111;max-width:560px">` +
    `<h2 style="margin:0 0 16px">Нова заявка з сайту (${esc(l.lang)})</h2>` +
    `<table style="border-collapse:collapse">` +
    row("Ім'я", esc(l.name)) +
    row('Контакт', esc(l.contact)) +
    (l.service ? row('Послуга', esc(l.service)) : '') +
    (l.source ? row('Звідки', esc(l.source)) : '') +
    row('Задача', esc(l.message).replace(/\n/g, '<br>')) +
    (l.page ? row('Сторінка', esc(l.page)) : '') +
    `</table></div>`;
  const text = `Нова заявка з сайту (${l.lang})\n\nІм'я: ${l.name}\nКонтакт: ${l.contact}\n` +
    (l.service ? `Послуга: ${l.service}\n` : '') + (l.source ? `Звідки: ${l.source}\n` : '') +
    `\nЗадача:\n${l.message}\n`;

  const msg = {
    from: { email: env.LEAD_EMAIL_FROM, name: 'Сайт послуг' },
    subject: `Заявка з сайту: ${l.name}${l.service ? ' — ' + l.service : ''}`,
    html,
    text,
  };
  if (env.LEAD_EMAIL_TO) msg.to = env.LEAD_EMAIL_TO;
  if (isEmail) msg.replyTo = l.contact; // «Відповісти» в пошті — одразу клієнту
  await env.EMAIL.send(msg);
}

// Лише внутрішній шлях на кшталт /landing-page/ — без доменів і сміття
function safePath(v) {
  const s = (v || '').toString().trim().slice(0, 200);
  return /^\/[\w\-\/]*$/.test(s) ? s : '';
}

function clean(v, max) {
  return (v || '').toString().replace(/\s+\n/g, '\n').trim().slice(0, max);
}

function esc(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}
