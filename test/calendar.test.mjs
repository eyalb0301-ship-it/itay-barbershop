import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fakeGoogle } from './fake-google.mjs';
import { isBusy } from '../src/booking.js';
import config from '../config.js';

const now = () => new Date('2027-01-13T08:00:00Z'); // יום רביעי, 10:00 בישראל
const day = '2027-01-14';
let n = 0;
const ask = (o = {}) => ({ requestId: (++n).toString(16).padStart(32, '0'), service: 'cut', day, time: '11:00', name: 'שמואל', phone: '0501234567', agree: true, ...o });
const il = (d, t) => new Date(`${d}T${t}:00+02:00`);

test('שני אנשים לא יכולים לקבוע אותה שעה', () => {
  const g = fakeGoogle({ now });
  assert.equal(g.post(ask()).status, 'booked');
  assert.equal(g.post(ask({ name: 'משה', phone: '0521111111' })).status, 'taken');
  assert.equal(g.events.length, 1);
  assert.deepEqual(g.get().busy[day], [[660, 700]]);
});
test('גם תור שחופף בחלקו נחסם, ותור צמוד מתקבל', () => {
  const g = fakeGoogle({ now });
  g.post(ask());
  assert.equal(g.post(ask({ service: 'both', time: '10:30', phone: '0521111111' })).status, 'taken');
  assert.equal(g.post(ask({ service: 'line', time: '11:30', phone: '0521111112' })).status, 'taken');
  assert.equal(g.post(ask({ service: 'line', time: '10:30', phone: '0521111113' })).status, 'booked');
  assert.equal(g.post(ask({ time: '12:00', phone: '0521111114' })).status, 'booked');
  assert.ok(!isBusy([[660, 700]], 700, 30) && !isBusy([[660, 700]], 620, 40) && isBusy([[660, 700]], 699, 30));
});
test('הבדיקה והרישום נעשים כשהיומן נעול', () => {
  const g = fakeGoogle({ now }); g.post(ask());
  assert.deepEqual(g.log, ['read true', 'create true']);
});
test('תור נחסם גם אם היומן עוד לא מציג אותו', () => {
  const g = fakeGoogle({ now }); g.post(ask()); g.events.length = 0;
  assert.equal(g.post(ask({ phone: '0521111111' })).status, 'taken');
});
test('ניסיון חוזר של אותה בקשה לא רושם פעמיים', () => {
  const g = fakeGoogle({ now }), a = ask();
  assert.equal(g.post(a).status, 'booked'); assert.equal(g.post(a).status, 'booked');
  assert.equal(g.events.length, 1); assert.equal(g.mails.length, 1);
});
test('הודעה לבעל העסק עם שם, שעה וקישור לאישור', () => {
  const g = fakeGoogle({ now }); g.post(ask());
  assert.equal(g.mails[0].subject, 'תור חדש: שמואל, יום חמישי 14.1 בשעה 11:00');
  assert.match(g.mails[0].body, /11:00 עד 11:40/); assert.match(g.mails[0].body, /https:\/\/wa\.me\/972501234567\?text=/);
  assert.equal(g.events[0].getTitle(), 'שמואל, תספורת'); assert.equal(+g.events[0].getStartTime(), +il(day, '11:00'));
});
test('כשלון במייל לא מבטל את התור', () => {
  const g = fakeGoogle({ now }); g.failMail();
  assert.equal(g.post(ask()).status, 'booked'); assert.equal(g.events.length, 1);
});
test('אירועים שהספר רשם ביומן חוסמים שעות, ופנוי או יום הולדת לא', () => {
  const g = fakeGoogle({ now });
  g.add('רופא', il(day, '13:00'), il(day, '14:00'));
  g.add('תזכורת', il(day, '15:00'), il(day, '16:00'), { free: true });
  g.add('יום הולדת', il(day, '00:00'), il('2027-01-15', '00:00'), { allDay: true });
  g.add('סגור', il('2027-01-17', '00:00'), il('2027-01-19', '00:00'), { allDay: true });
  g.add('טיול', il('2027-01-19', '18:00'), il('2027-01-21', '12:00'));
  const { busy } = g.get();
  assert.deepEqual(busy[day], [[780, 840]]);
  assert.deepEqual([busy['2027-01-17'], busy['2027-01-18']], [[[0, 1440]], [[0, 1440]]]);
  assert.deepEqual([busy['2027-01-19'], busy['2027-01-20'], busy['2027-01-21']], [[[1080, 1440]], [[0, 1440]], [[0, 720]]]);
  assert.equal(g.post(ask({ time: '13:30' })).status, 'taken'); assert.equal(g.post(ask({ day: '2027-01-17' })).status, 'taken');
});
test('השרת לא מוסר שמות או טלפונים', () => {
  const g = fakeGoogle({ now }); g.post(ask());
  assert.doesNotMatch(JSON.stringify(g.get()), /שמואל|050|972|תספורת/);
});
test('בקשות פסולות נדחות בשרת, גם אם עקפו את האתר', () => {
  const g = fakeGoogle({ now });
  for (const x of [{ time: '11:07' }, { time: '23:00' }, { day: '2027-01-12' }, { day: '2027-01-16' }, { day: '2028-01-01' }, { service: 'x' }, { phone: '1' }, { name: '' }, { agree: false }, { requestId: 'x' }, { name: null }]) {
    assert.equal(g.post(ask(x)).status, 'invalid', JSON.stringify(x));
  }
  assert.equal(g.post('x'.repeat(3000)).status, 'invalid'); assert.equal(g.post('{').status, 'error');
  assert.equal(g.events.length, 0);
});
test('הגבלות נגד הצפה, וקישור בשם לא עובר', () => {
  const g = fakeGoogle({ now });
  assert.equal(g.post(ask({ name: 'דנה https://evil.com/x', time: '10:00' })).status, 'booked');
  assert.doesNotMatch(g.mails[0].subject, /:\/\/|evil\.com/);
  assert.equal(g.post(ask({ time: '12:00' })).status, 'booked'); assert.equal(g.post(ask({ time: '14:00' })).status, 'limit');
  g.cache.set('count-yyyyMMddHH', '0'); for (const k of g.cache.keys()) if (k.startsWith('count-')) g.cache.set(k, '20');
  assert.equal(g.post(ask({ time: '15:00', phone: '0529999999' })).status, 'limit');
});
test('הקוד ליומן מצביע על האתר הנכון', () => {
  assert.ok(readFileSync(new URL('../server/Code.gs', import.meta.url), 'utf8').includes(`"${config.url}"`));
  assert.doesNotThrow(() => fakeGoogle({ now }).setup());
});
