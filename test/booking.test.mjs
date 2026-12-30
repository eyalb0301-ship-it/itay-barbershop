import test from 'node:test';
import assert from 'node:assert/strict';
import { check, dayInfo, israelNow, message, mobile, openTimes, upcomingDays } from '../src/booking.js';
import { mistakes, missing, parts } from '../build.mjs';
import config from '../config.js';

const cfg = structuredClone(config);
cfg.contact = Object.fromEntries(Object.keys(config.contact).map(k => [k, { value: '', approved: false }]));
cfg.mode = 'demo';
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
test('הדגמה: אין פרט לא מאושר, אין סכמה, חסום לגוגל', () => {
  const c = structuredClone(cfg);
  c.contact.whatsapp.value = '972500000000'; c.contact.phone.value = '050-000-0000';
  const html = JSON.stringify(parts(c));
  assert.doesNotMatch(html, /0{6}/); assert.equal(parts(c).robots, 'noindex'); assert.equal(parts(c).schema, '');
  assert.match(parts(c).reviews, /עדיין אין כאן ביקורות/);
});
test('אתר פעיל דורש את כל פרטי החובה, ואז נפתח לגוגל', () => {
  const c = structuredClone(cfg); c.mode = 'live';
  assert.ok(missing(c).length > 8);
  const yes = v => ({ value: v, approved: true });
  c.contact = { whatsapp: yes('972500000000'), phone: yes('050-000-0000'), address: yes('רחוב 1, עיר'), instagram: yes('a.b'), email: yes('') };
  c.legal = Object.fromEntries(Object.keys(c.legal).map(k => [k, yes('x')]));
  c.services.approved = c.hours.approved = true;
  c.reviews.items = [{ name: '<b>', rating: 4, text: '<script>', source: 'google' }];
  assert.deepEqual(missing(c), []); assert.deepEqual(mistakes(c), []);
  const p = parts(c);
  assert.equal(p.robots, 'index, follow'); assert.match(p.schema, /HairSalon/); assert.equal(p.demoBar, '');
  assert.doesNotMatch(p.reviews, /<script>|<b><b>/); assert.equal(p.faq, ''); assert.equal(p.about, '');
});
test('טעויות הקלדה נעצרות', () => {
  const c = structuredClone(cfg); c.contact.whatsapp = { value: '050-123', approved: true }; c.mode = 'x';
  assert.equal(mistakes(c).length, 2);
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
