// בונה את האתר מ־config.js ומתיקיית src. הקבצים שנוצרים בתיקייה הראשית הם מה שעולה לאוויר.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { DAYS } from './src/booking.js';

const TODO = text => `<mark class="todo">[חסר: ${text}]</mark>`;
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ok = f => (f.approved && f.value ? f.value : '');
const list = (items, fn) => items.map(fn).join('\n');
const out = 'target="_blank" rel="noopener noreferrer"';

// פרטי חובה לפני שהאתר עולה כעסק פעיל
export function missing(c) {
  const need = [
    [ok(c.contact.whatsapp), 'contact.whatsapp'], [ok(c.contact.phone), 'contact.phone'],
    [ok(c.contact.address), 'contact.address'], [c.services.approved, 'services (מחירים וזמנים)'],
    [c.hours.approved, 'hours (שעות פתיחה)'],
    ...Object.keys(c.legal).map(k => [ok(c.legal[k]), `legal.${k}`]),
  ];
  return need.filter(([v]) => !v).map(([, k]) => k);
}

// עוצר על טעויות הקלדה שישברו קישורים
export function mistakes(c) {
  const bad = [], w = ok(c.contact.whatsapp), i = ok(c.contact.instagram), g = ok(c.reviews.googleUrl);
  if (!['demo', 'live'].includes(c.mode)) bad.push('mode חייב להיות demo או live');
  if (w && !/^9725\d{8}$/.test(w)) bad.push('contact.whatsapp חייב להיות בצורה 9725XXXXXXXX');
  if (i && !/^[\w.]{1,30}$/.test(i)) bad.push('contact.instagram הוא שם משתמש בלבד');
  if (g && !g.startsWith('https://')) bad.push('reviews.googleUrl חייב להתחיל ב־https://');
  if (c.booking.api && !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(c.booking.api)) bad.push('booking.api חייב להיות כתובת של Apps Script שמסתיימת ב־/exec');
  for (const r of c.reviews.items) if (!r.name || !r.text || !(r.rating >= 1 && r.rating <= 5)) bad.push('ביקורת בלי שם, טקסט או דירוג 1 עד 5');
  return bad;
}

const img = (photo, alt, sizes, extra = 'loading="lazy"') =>
  `<img src="photos/${photo}.webp" srcset="photos/${photo}-480.webp 480w, photos/${photo}.webp 900w" sizes="${sizes}" width="900" height="1125" alt="${esc(alt)}" decoding="async" ${extra}>`;
const stars = n => `<span class="stars" role="img" aria-label="דירוג ${n} מתוך 5">${[1, 2, 3, 4, 5].map(i => star(i <= n)).join('')}</span>`;
const star = full => `<svg viewBox="0 0 24 24" aria-hidden="true"${full ? ' class="full"' : ''}><path d="M12 2.5l2.9 6.2 6.6.8-4.9 4.6 1.3 6.7L12 17.5l-5.9 3.3 1.3-6.7L2.500 9.500l6.600-.8z"/></svg>`;

export function parts(c) {
  const demo = c.mode === 'demo', wa = ok(c.contact.whatsapp), tel = ok(c.contact.phone), addr = ok(c.contact.address);
  const ig = ok(c.contact.instagram), mail = ok(c.contact.email), google = ok(c.reviews.googleUrl);
  const telHref = `tel:${tel.replace(/[^\d+]/g, '')}`;
  const tag = (on, text) => (on ? ` <span class="tag">${text}</span>` : '');
  const site = c.url.replace(/\/?$/, '/');
  const faq = c.faq.filter(f => demo || f.approved);
  const showAbout = demo || c.about.approved, showReviews = demo || c.reviews.items.length > 0;
  const contactLinks = [
    wa && `<a href="https://wa.me/${wa}" ${out}>וואטסאפ</a>`, tel && `<a class="tel" href="${telHref}">${esc(tel)}</a>`,
    mail && `<a class="tel" href="mailto:${esc(mail)}">${esc(mail)}</a>`,
  ].filter(Boolean).join(', ') || TODO('פרטי קשר מאושרים');

  const ways = [
    ['וואטסאפ', wa && `<a class="btn" href="https://wa.me/${wa}" ${out}>הודעה בוואטסאפ</a>`],
    ['טלפון', tel && `<a class="btn" href="${telHref}">חיוג <span dir="ltr">${esc(tel)}</span></a>`],
    ['כתובת', addr && `<span>${esc(addr)}</span> <a class="btn" href="https://waze.com/ul?q=${encodeURIComponent(addr)}&amp;navigate=yes" ${out}>ניווט בוויז</a>`],
    ['אינסטגרם', ig && `<a class="btn" href="https://www.instagram.com/${ig}/" ${out}><span dir="ltr">@${ig}</span></a>`],
  ].filter(([, html]) => demo || html);

  // סוג העסק ב־schema.org הוא HairSalon. נכתב רק באתר פעיל, ורק מפרטים שאושרו.
  const schema = demo ? '' : `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org', '@type': 'HairSalon', name: c.name, url: site, image: `${site}share.jpg`,
    telephone: `+${wa}`, address: { '@type': 'PostalAddress', streetAddress: addr, addressCountry: 'IL' },
    makesOffer: c.services.items.map(s => ({ '@type': 'Offer', price: s.price, priceCurrency: 'ILS', itemOffered: { '@type': 'Service', name: s.name } })),
    ...(ig && { sameAs: [`https://www.instagram.com/${ig}/`] }),
    openingHoursSpecification: c.hours.week.flatMap((h, i) => h ? [{
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][i],
      opens: `${String(h[0]).padStart(2, '0')}:00`, closes: `${String(h[1]).padStart(2, '0')}:00`,
    }] : []),
  }).replace(/</g, '\\u003c')}</script>`;

  // Apps Script מפנה את התשובה לכתובת השנייה
  const connect = c.booking.api ? ' connect-src https://script.google.com https://script.googleusercontent.com;' : '';
  const api = Boolean(c.booking.api);
  const legal = Object.fromEntries(Object.entries({
    businessName: 'השם הרשום של העסק', businessId: 'ח.פ או מספר עוסק', retention: 'כמה זמן נשמרות הודעות של לקוחות',
    cancellation: 'מדיניות הביטולים של המספרה', placeAccess: 'כניסה, מדרגות, חניה ושירותים במקום',
    accessContact: 'שם איש הקשר לנגישות', accessReview: 'מי בדק את הנגישות ומתי',
  }).map(([k, text]) => [k, ok(c.legal[k]) ? esc(ok(c.legal[k])) : TODO(text)]));

  return {
    ...legal, name: esc(c.name), owner: esc(c.owner), site,
    csp: `default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self';${connect} base-uri 'none'; form-action 'none'`,
    robots: demo ? 'noindex' : 'index, follow',
    schema, contactLinks,
    pageClass: demo ? 'demo' : '',
    demoBar: demo ? '<aside class="demobar" aria-label="הודעת הדגמה">אתר הדגמה. המחירים, השעות והטקסטים לדוגמה.</aside>' : '',
    legalNote: missing(c).some(k => k.startsWith('legal') || k.startsWith('contact')) ? '<p class="draft">טיוטה. הסימונים הצהובים הם פרטים שחסרים, וצריך להשלים ולאמת אותם לפני שהאתר נפתח ללקוחות.</p>' : '',
    bookIntro: api ? 'בוחרים, משאירים שם וטלפון, והשעה שלך.' : 'בוחרים, משאירים שם וטלפון ושולחים בקשה. התור נקבע רק אחרי שהמספרה מאשרת.',
    timeNote: api ? 'שעות תפוסות מסומנות ואי אפשר לבחור אותן.' : `אלה שעות הפתיחה${tag(!c.hours.approved, 'לדוגמה')}. עדיין אין חיבור ליומן, ולכן האתר לא יודע אילו שעות תפוסות.`,
    formNote: api ? 'השם והטלפון נשמרים ביומן של המספרה, רק בשביל התור.' : 'השם והטלפון משמשים רק להכנת הבקשה לתור, והאתר לא שומר אותם.',
    apiNote: api ? 'השם, הטלפון והמועד נשמרים ביומן Google של המספרה, והיא מקבלת עליהם הודעה במייל. לאתר עצמו חוזרות רק השעות התפוסות, בלי שמות.' : 'האתר אינו שומר אותם.',
    apiThird: api ? '<li>Google, שביומן ובמייל שלה נשמר התור.</li>' : '',
    termsBook: api
      ? '<h2>קביעת תור</h2>\n<p>התור נקבע כשמופיעה באתר ההודעה "התור נקבע". השעה נשמרת ביומן של המספרה, ואף אחד אחר לא יכול לקבוע אותה. אם המספרה צריכה לשנות את התור, היא פונה אליך בטלפון שהשארת.</p>'
      : '<h2>בקשה לתור אינה תור</h2>\n<p>האתר מציג את שעות הפתיחה, ואינו יודע אילו תורים פנויים. שליחת בקשה אינה שומרת מקום. התור נקבע רק כשהמספרה מאשרת אותו.</p>',
    waNote: api ? '' : wa ? 'הפרטים מגיעים למספרה רק אם לוחצים על שליחה בוואטסאפ.' : 'כרגע האתר בהדגמה, ולכן ההודעה מוצגת על המסך ולא נשלחת לאף אחד.',
    servicesTag: tag(!c.services.approved || !c.gallery.approved, c.services.approved ? 'התמונות להמחשה' : 'המחירים והתמונות לדוגמה'),
    priceTag: tag(!c.services.approved, 'לדוגמה'), hoursTag: tag(!c.hours.approved, 'לדוגמה'),
    hoursLead: c.hours.approved ? '' : '<p class="lead"><span class="tag">השעות לדוגמה</span></p>',
    heroTag: tag(!c.gallery.approved, 'התמונה להמחשה'),
    ticketNote: api ? 'השעה נשמרת לך רק אחרי שמופיעה ההודעה "התור נקבע".' : 'זו בקשה. התור נקבע סופית רק אחרי שהמספרה מאשרת.',
    navAbout: showAbout ? '<a href="#about">אודות</a>' : '', navFaq: faq.length ? '<a href="#faq">שאלות</a>' : '',
    services: list(c.services.items, (s, n) => `    <li>
      <button type="button" data-g="service" data-v="${s.id}" aria-pressed="${n === 0}"><span><b>${esc(s.name)}</b> <small>${esc(s.line)} כ־${s.min} דקות</small></span> <i>${s.price} ₪</i></button>
      <div class="more"><div class="inside">
        <span class="shot">${img(s.photo, '', '(min-width:760px) 36vw, 46vw')}</span>
        <a class="btn" href="#book">לקביעת תור</a>
      </div></div>
    </li>`),
    serviceChips: list(c.services.items, s => `<button type="button" data-g="service" data-v="${s.id}" aria-pressed="false"><b>${esc(s.name)}</b> <span>כ־${s.min} דקות</span> <i>${s.price} ₪</i></button>`),
    galleryNote: c.gallery.approved ? 'עבודות מהמספרה.' : 'התמונות להמחשה בלבד, ולא צולמו במספרה.',
    galleryTag: c.gallery.approved ? '' : '<span class="tag">תמונה להמחשה</span>',
    galleryFirst: img(c.gallery.items[0].photo, c.gallery.items[0].alt, '(min-width:760px) 42vw, 90vw'),
    galleryList: list(c.gallery.items, (g, i) => `      <li><button type="button" data-look="${i}" aria-pressed="${i === 0}"><b lang="en" dir="ltr">${esc(g.name)}</b></button></li>`),
    closeups: list(c.closeups, (p, i) => `    <li class="rise"><button type="button" data-close-up="${i}" aria-haspopup="dialog">${img(p.photo, p.alt, '(min-width:760px) 24vw, 70vw')}<span>${esc(p.name)}</span></button></li>`),
    about: showAbout ? `<section class="band about" id="about">
  <div class="wrap">
    <figure class="wipe">${img(c.about.photo, c.about.photoAlt, '(min-width:760px) 40vw, 90vw')}${c.about.approved ? '' : `<figcaption><span class="tag">כאן תהיה תמונה של ${esc(c.owner)}</span></figcaption>`}</figure>
    <div>
      <h2>מי זה ${esc(c.owner)}</h2>
      <p class="lead">${esc(c.about.lead)}${tag(!c.about.approved, 'טקסט זמני')}</p>
      <dl>
${list(c.about.parts, p => `        <div class="rise"><dt>${esc(p.title)}</dt><dd>${esc(p.text)}</dd></div>`)}
      </dl>
    </div>
  </div>
</section>` : '',
    reviews: showReviews ? `<section class="band reviews" id="reviews">
  <div class="wrap">
    <h2>מה הלקוחות אומרים</h2>
    ${c.reviews.items.length ? `<ul class="quotes">
${list(c.reviews.items, r => `      <li class="rise">${stars(r.rating)}<blockquote>${esc(r.text)}</blockquote><p><b>${esc(r.name)}</b>${r.source === 'google' ? ' <span>מתוך גוגל</span>' : ''}</p></li>`)}
    </ul>` : `<p class="lead">עדיין אין כאן ביקורות. האזור ייפתח כשיגיעו ביקורות אמיתיות של לקוחות.</p>
    <ul class="quotes blank" aria-hidden="true">${`<li><span class="stars">${star(false).repeat(5)}</span><i></i><i></i><i></i><p>מקום לביקורת אמיתית</p></li>`.repeat(3)}</ul>`}
    ${google ? `<p><a class="btn" href="${esc(google)}" ${out}>כל הביקורות בגוגל</a></p>` : ''}
  </div>
</section>` : '',
    faq: faq.length ? `<section class="band sand faq" id="faq">
  <div class="wrap">
    <h2>שאלות נפוצות</h2>
    <div>
${list(faq, f => `      <details><summary>${esc(f.q)}</summary><p>${esc(f.a)}${tag(!f.approved, 'תשובה זמנית')}</p></details>`)}
    </div>
  </div>
</section>` : '',
    hours: list(c.hours.week, (h, i) => `        <li data-dow="${i}"><span>${DAYS[i]}</span><span>${h ? `<span dir="ltr">${h[0]}:00 – ${h[1]}:00</span>` : 'סגור'}</span></li>`),
    ways: list(ways, ([k, html]) => `        <div><dt>${k}</dt><dd>${html || '<span class="soon">יתווסף אחרי אישור העסק</span>'}</dd></div>`),
    sendLabel: api ? 'קביעת התור' : wa ? 'מעבר לוואטסאפ' : 'קביעת תור לדוגמה',
    sample: demo ? '<p class="sample">האתר בגרסת הדגמה. המחירים, השעות והטקסטים הם דוגמה, והתמונות הן ממאגר Unsplash, עד שיוחלפו בחומרים של המספרה.</p>' : '',
  };
}

export function fill(template, data) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (!(k in data)) throw new Error(`אין ערך עבור {{${k}}}`);
    return data[k];
  }).replace(/\n\s*\n+/g, '\n');
}

async function main() {
  const { default: c } = await import('./config.js');
  const bad = mistakes(c), gaps = missing(c);
  if (c.mode === 'live' && gaps.length) bad.push(`אי אפשר לעבור ל־live. חסרים או לא אושרו:\n  ${gaps.join('\n  ')}`);
  if (bad.length) { console.error(bad.join('\n')); process.exit(1); }

  const js = { bundle: true, minify: true, format: 'esm', target: 'es2022', legalComments: 'eof', logLevel: 'warning' };
  const hash = f => createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 8);
  await build({ ...js, entryPoints: ['src/pole.js'], outfile: 'pole.js' });
  await build({ ...js, entryPoints: ['src/app.js'], outfile: 'app.js', external: ['./pole.js*'], define: { POLE: JSON.stringify(`./pole.js?v=${hash('pole.js')}`) } });
  await build({ entryPoints: ['src/style.css'], outfile: 'style.css', minify: true, bundle: true, external: ['fonts/*'], target: ['safari16', 'chrome111'] });

  // הכללים שהיומן קורא מהאתר, והקוד שמדביקים ב־Apps Script
  mkdirSync('server', { recursive: true });
  writeFileSync('booking-rules.json', JSON.stringify({
    name: c.name, services: { items: c.services.items.map(({ id, name, min, price }) => ({ id, name, min, price })) },
    hours: { week: c.hours.week, closedDates: c.hours.closedDates },
    booking: { daysAhead: c.booking.daysAhead, stepMinutes: c.booking.stepMinutes, noticeMinutes: c.booking.noticeMinutes },
  }));
  await build({
    entryPoints: ['src/server.js'], outfile: 'server/Code.gs', bundle: true, format: 'iife', globalName: 'Shop', target: 'es2020', charset: 'utf8',
    define: { SITE: JSON.stringify(c.url.replace(/\/?$/, '/')) },
    banner: { js: '// נוצר אוטומטית מ־src/server.js. מדביקים את כל הקובץ ב־Apps Script.' },
    footer: { js: 'function doGet() { return Shop.doGet(); }\nfunction doPost(e) { return Shop.doPost(e); }\nfunction setup() { Shop.setup(); }' },
  });

  const data = { ...parts(c), v: hash('style.css'), av: hash('app.js') };
  data.head = fill(readFileSync('src/head.html', 'utf8'), data);
  const pages = ['index', 'privacy', 'terms', 'accessibility'];
  for (const p of pages) writeFileSync(`${p}.html`, fill(readFileSync(`src/${p}.html`, 'utf8'), data));
  writeFileSync('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
    pages.map(p => `  <url><loc>${data.site}${p === 'index' ? '' : `${p}.html`}</loc></url>`).join('\n')}\n</urlset>\n`);
  // לא חוסמים סריקה גם בהדגמה: גוגל צריך לקרוא את הדף כדי לראות את ה־noindex
  writeFileSync('robots.txt', `User-agent: *\nAllow: /\n${c.mode === 'live' ? `Sitemap: ${data.site}sitemap.xml\n` : ''}`);
  console.log(`נבנה במצב ${c.mode}. ${gaps.length ? `חסרים לפני השקה: ${gaps.join(', ')}` : 'כל פרטי החובה מולאו.'}`);
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await main();
