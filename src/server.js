/* global CalendarApp, CacheService, ContentService, LockService, MailApp, Session, UrlFetchApp, Utilities */
// היומן של המספרה. רץ ב־Google Apps Script בחשבון Google של המספרה.
// npm run build אורז את הקובץ הזה, יחד עם כללי התורים של האתר, ל־server/Code.gs.
import { check, cleanName, dayInfo, isBusy, minutes, mobile, notice } from './booking.js';

const ZONE = 'Asia/Jerusalem';
const MAX_PER_PHONE = 2;  // תורים עתידיים לאותו טלפון
const MAX_PER_HOUR = 20;  // תורים חדשים בשעה, נגד הצפה

const at = (day, hhmm) => Utilities.parseDate(`${day} ${hhmm}`, ZONE, 'yyyy-MM-dd HH:mm');
const format = (date, pattern) => Utilities.formatDate(date, ZONE, pattern);
const now = () => { const d = new Date(); return { key: format(d, 'yyyy-MM-dd'), minutes: minutes(format(d, 'HH:mm')) }; };
const json = data => ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);

// השעות, השירותים והימים הסגורים נקראים מהאתר, כך ששינוי שם מגיע גם לכאן
function rules() {
  const cache = CacheService.getScriptCache(), saved = cache.get('rules');
  if (saved) return JSON.parse(saved);
  const text = UrlFetchApp.fetch(`${SITE}booking-rules.json`).getContentText();
  cache.put('rules', text, 300);
  return JSON.parse(text);
}

function upcoming(cfg) {
  const from = at(now().key, '00:00');
  return CalendarApp.getDefaultCalendar().getEvents(from, new Date(from.getTime() + (cfg.booking.daysAhead + 1) * 864e5));
}

// מפת הטווחים התפוסים לפי יום. בלי שמות ובלי פרטים: זה מה שהאתר הציבורי רואה.
function busyMap(events) {
  const map = {}, add = (day, range) => (map[day] = map[day] || []).push(range);
  for (const e of events) {
    if (e.isAllDayEvent()) {
      // אירוע של יום שלם חוסם רק אם כתוב בו "סגור" או "חופש"
      if (!/סגור|חופש/.test(e.getTitle())) continue;
      for (let d = e.getAllDayStartDate().getTime() + 432e5; d < e.getAllDayEndDate().getTime(); d += 864e5) add(format(new Date(d), 'yyyy-MM-dd'), [0, 1440]);
      continue;
    }
    if (e.getTransparency() === CalendarApp.EventTransparency.TRANSPARENT) continue; // מסומן כ"פנוי"
    const start = e.getStartTime(), end = e.getEndTime();
    const first = format(start, 'yyyy-MM-dd'), last = format(end, 'yyyy-MM-dd');
    if (first === last) { add(first, [minutes(format(start, 'HH:mm')), minutes(format(end, 'HH:mm'))]); continue; }
    add(first, [minutes(format(start, 'HH:mm')), 1440]);
    for (let d = at(first, '12:00').getTime() + 864e5; format(new Date(d), 'yyyy-MM-dd') < last; d += 864e5) add(format(new Date(d), 'yyyy-MM-dd'), [0, 1440]);
    add(last, [0, minutes(format(end, 'HH:mm'))]);
  }
  return map;
}

export function doGet() {
  try { return json({ busy: busyMap(upcoming(rules())) }); } catch (e) { console.error(e); return json({ error: true }); }
}

export function doPost(e) {
  try {
    const raw = e.postData.contents;
    if (raw.length > 2000) return json({ status: 'invalid' });
    const b = JSON.parse(raw), cfg = rules(), text = k => String(b[k] ?? '');
    const r = { service: text('service'), day: text('day'), time: text('time'), name: text('name'), phone: text('phone'), agree: b.agree === true };
    const requestId = text('requestId');
    if (!/^[0-9a-f]{32}$/.test(requestId) || !/^\d{4}-\d\d-\d\d$/.test(r.day) || check(cfg, r, now())) return json({ status: 'invalid' });

    // רק בקשה אחת בכל רגע: בודקים ורושמים בלי שמישהו יוכל להיכנס באמצע
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(15000)) return json({ status: 'error' });
    try { return json(book(cfg, r, requestId)); } finally { lock.releaseLock(); }
  } catch (err) { console.error(err); return json({ status: 'error' }); }
}

function book(cfg, r, requestId) {
  const events = upcoming(cfg), cache = CacheService.getScriptCache();
  if (events.some(e => e.getTag('requestId') === requestId)) return { status: 'booked' };

  const service = cfg.services.items.find(s => s.id === r.service), start = minutes(r.time), phone = mobile(r.phone);
  // תורים מהדקות האחרונות, למקרה שהיומן עוד לא מציג אותם
  const recent = JSON.parse(cache.get('recent') || '[]');
  const busy = (busyMap(events)[r.day] || []).concat(recent.filter(x => x[0] === r.day).map(x => [x[1], x[2]]));
  if (isBusy(busy, start, service.min)) return { status: 'taken' };

  if (events.filter(e => e.getTag('phone') === phone && e.getEndTime() > new Date()).length >= MAX_PER_PHONE) return { status: 'limit' };
  const hour = `count-${format(new Date(), 'yyyyMMddHH')}`, count = +(cache.get(hour) || 0);
  if (count >= MAX_PER_HOUR) return { status: 'limit' };

  const n = notice(cfg, r);
  const event = CalendarApp.getDefaultCalendar().createEvent(`${cleanName(r.name)}, ${service.name}`,
    at(r.day, r.time), new Date(at(r.day, r.time).getTime() + service.min * 6e4), { description: `טלפון: ${phone}\nנקבע דרך האתר` });
  event.setTag('requestId', requestId).setTag('phone', phone).addPopupReminder(30);
  cache.put('recent', JSON.stringify(recent.concat([[r.day, start, start + service.min]]).slice(-50)), 120);
  cache.put(hour, String(count + 1), 3600);

  // ההודעה למספרה. אם המייל נכשל, התור עדיין רשום ביומן.
  try {
    const d = dayInfo(r.day);
    const hello = `היי ${cleanName(r.name)}, התור שלך ב${cfg.name.replace(/^ה/, '')} נקבע: ${service.name}, יום ${d.name} ${d.short} בשעה ${r.time}.`;
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), n.title,
      [...n.lines, '', 'לשליחת אישור ללקוח בוואטסאפ:', `https://wa.me/972${phone.slice(1)}?text=${encodeURIComponent(hello)}`, '', 'לביטול התור מוחקים אותו מהיומן, והשעה מתפנה באתר.'].join('\n'));
  } catch (e) { console.error(e); }
  return { status: 'booked' };
}

// מריצים פעם אחת מתוך Apps Script, כדי לאשר הרשאות ולבדוק שהכול מחובר
export function setup() {
  const cfg = rules();
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'היומן של האתר מחובר', `נמצאו ${cfg.services.items.length} שירותים ו־${upcoming(cfg).length} אירועים בשבועיים הקרובים.`);
}
