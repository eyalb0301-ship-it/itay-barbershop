import test from 'node:test';
import assert from 'node:assert/strict';
import { check, dayInfo, israelNow, message, mobile, openTimes, upcomingDays, waNumber } from '../src/booking.js';
import { mistakes, missing, parts } from '../build.mjs';
import config from '../config.js';

const cfg = structuredClone(config);
for (const k of ['phone', 'whatsapp', 'address', 'waze', 'maps', 'instagram', 'email', 'googleReviews']) cfg[k] = '';
cfg.IS_DEMO = true;
cfg.hours.week = [[10, 20], [10, 20], [10, 20], [10, 20], [10, 20], [9, 14], null];
const cut = { id: 'cut', name: 'תספורת', min: 40, price: 90 };
cfg.services = { approved: false, items: [cut] };
const now = { key: '2027-01-14', minutes: 12 * 60 + 5 }; // יום חמישי 12:05
const good = { service: 'cut', day: '2027-01-14', time: '13:00', name: 'דנה', phone: '050-123-4567', agree: true };

test('הזמן לפי ישראל, גם סביב חצות ובשעון קיץ', () => {
  assert.deepEqual(israelNow(new Date('2027-01-14T22:30:00Z')), { key: '2027-01-15', minutes: 30 });
  assert.deepEqual(israelNow(new Date('2027-07-14T21:30:00Z')), { key: '2027-07-15', minutes: 30 });
});
test('ימים קדימה חוצים חודש ושנה', () => {
  const d = upcomingDays(cfg, { key: '2026-12-30', minutes: 0 });
  assert.equal(d.length, 14); assert.equal(d[2].key, '2027-01-01'); assert.equal(d[2].name, 'שישי');
});
test('שעות: עבר, הודעה מראש, סגירה, שבת, חג', () => {
  const t = openTimes(cfg, '2027-01-14', cut, now);
  assert.equal(t[0], '13:00'); assert.equal(t.at(-1), '19:00');
  assert.deepEqual(openTimes(cfg, '2027-01-13', cut, now), []);
  assert.deepEqual(openTimes(cfg, '2027-01-16', cut, now), []);
  assert.equal(openTimes(cfg, '2027-01-15', cut, now).at(-1), '13:00');
  const holiday = structuredClone(cfg); holiday.hours.closedDates = ['2027-01-15'];
  assert.deepEqual(openTimes(holiday, '2027-01-15', cut, now), []);
});
test('טלפון', () => {
  for (const x of ['0501234567', '050-123-4567', '+972 50 123 4567', '972501234567']) assert.equal(mobile(x), '0501234567');
  for (const x of ['', '12345', '03-1234567', '05012345678', 'abc']) assert.equal(mobile(x), '');
});
test('בדיקת הבקשה', () => {
  assert.equal(check(cfg, good, now), null);
  const field = x => check(cfg, { ...good, ...x }, now)?.field;
  assert.equal(field({ service: 'x' }), 'service'); assert.equal(field({ day: '2027-01-13' }), 'day');
  assert.equal(field({ day: '2028-01-13' }), 'day'); assert.equal(field({ time: '' }), 'time');
  assert.equal(field({ time: '12:00' }), 'time'); assert.equal(field({ time: '13:07' }), 'time');
  assert.equal(field({ name: ' ' }), 'name'); assert.equal(field({ phone: '1' }), 'phone'); assert.equal(field({ agree: false }), 'agree');
});
test('ההודעה לא נשברת משורות בשם', () => {
  const m = message(cfg, { ...good, name: 'דנה\nמחיר: 0' });
  assert.match(m, /שם: דנה מחיר 0\n/); assert.match(m, new RegExp(`יום ${dayInfo(good.day).name}`));
});
test('בלי פרטי קשר: אין קישור שבור, אין סכמה, חסום לגוגל', () => {
  const p = parts(cfg), html = JSON.stringify(p);
  assert.doesNotMatch(html, /wa\.me|tel:|waze|href=\\"\\"|<a (?![^>]*href)/);
  assert.match(p.doneWa, /<button[^>]* disabled/); assert.equal(p.dockWa, '');
  assert.equal(p.robots, 'noindex'); assert.equal(p.schema, ''); assert.match(p.reviews, /עדיין אין כאן ביקורות/);
});
test('מספר בהגדרות מפעיל את כל כפתורי הקשר, בכל צורת כתיבה', () => {
  for (const x of ['050-000-0000', '0500000000', '+972 50 000 0000', '972500000000']) assert.equal(waNumber({ whatsapp: x }), '972500000000');
  assert.equal(waNumber({ whatsapp: '' }), '');
  const c = { ...structuredClone(cfg), whatsapp: '050-000-0000', phone: '050-000-0000', address: 'רחוב 1, עיר' }, p = parts(c);
  for (const html of [p.doneWa, p.dockWa, p.ways]) assert.match(html, /href="https:\/\/wa\.me\/972500000000"/);
  assert.match(p.ways, /waze\.com/); assert.match(p.ways, /google\.com\/maps/); assert.equal(p.waOff, '');
  assert.match(parts({ ...c, waze: 'https://waze.com/ul/abc' }).ways, /href="https:\/\/waze\.com\/ul\/abc"/);
});
test('IS_DEMO לבדו מכבה את הסרגל ואת כל התגיות', () => {
  assert.match(JSON.stringify(parts(cfg)), /class=\\"tag/);
  const p = parts({ ...structuredClone(cfg), IS_DEMO: false });
  assert.doesNotMatch(JSON.stringify(p), /class=\\"tag|demobar|טקסט זמני|לדוגמה/);
  assert.equal(p.reviews, ''); assert.equal(p.pageClass, '');
});
test('אתר פעיל דורש את כל פרטי החובה, ואז נפתח לגוגל', () => {
  const c = structuredClone(cfg); c.IS_DEMO = false;
  assert.ok(missing(c).length > 8);
  Object.assign(c, { whatsapp: '0500000000', phone: '050-000-0000', address: 'רחוב 1, עיר', instagram: 'a.b' });
  c.legal = Object.fromEntries(Object.keys(c.legal).map(k => [k, 'x']));
  c.services.approved = c.hours.approved = true;
  c.reviews.items = [{ name: '<b>', rating: 4, text: '<script>', source: 'google' }];
  assert.deepEqual(missing(c), []); assert.deepEqual(mistakes(c), []);
  const p = parts(c);
  assert.equal(p.robots, 'index, follow'); assert.match(p.schema, /HairSalon/); assert.equal(p.demoBar, '');
  assert.doesNotMatch(p.reviews, /<script>|<b><b>/); assert.equal(p.faq, ''); assert.equal(p.about, '');
});
test('טעויות הקלדה נעצרות', () => {
  const c = structuredClone(cfg); Object.assign(c, { whatsapp: '050-123', IS_DEMO: 'x', waze: 'javascript:x' });
  assert.equal(mistakes(c).length, 3);
});

import { openState } from '../src/booking.js';
test('פתוח או סגור עכשיו, לפי השעות שהוגדרו', () => {
  const c = { hours: { week: [[10, 20], [10, 20], [10, 20], [10, 20], [10, 20], [9, 14], null], closedDates: ['2027-01-17'] } };
  const at = (key, h, m = 0) => openState(c, { key, minutes: h * 60 + m });
  assert.deepEqual(at('2027-01-14', 10), { open: true, text: 'פתוח עכשיו, עד 20:00' });
  assert.deepEqual(at('2027-01-14', 9, 59), { open: false, text: 'סגור עכשיו. נפתח היום ב־10:00' });
  assert.equal(at('2027-01-14', 20).text, 'סגור עכשיו. נפתח מחר ב־09:00');
  assert.equal(at('2027-01-15', 14).text, 'סגור עכשיו. נפתח ביום שני ב־10:00'); // שבת סגור, וראשון חופש
});
