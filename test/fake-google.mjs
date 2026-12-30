// חיקוי של שירותי Google שהיומן משתמש בהם, כדי להריץ את server/Code.gs המקורי בבדיקות
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const parts = (d, zone) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(d).map(x => [x.type, x.value]));

export function fakeGoogle({ now = () => new Date() } = {}) {
  const events = [], mails = [], log = [], cache = new Map();
  let locked = false, mailFails = false;
  const add = (title, start, end, o = {}) => {
    const tags = {}, e = {
      getTitle: () => title, getStartTime: () => start, getEndTime: () => end, isAllDayEvent: () => !!o.allDay,
      getAllDayStartDate: () => start, getAllDayEndDate: () => end, getTransparency: () => (o.free ? 'TRANSPARENT' : 'OPAQUE'),
      getTag: k => tags[k] ?? null, setTag(k, v) { tags[k] = v; return e; }, addPopupReminder: () => e, description: o.description,
    };
    events.push(e); return e;
  };
  class FakeDate extends Date { constructor(...a) { a.length ? super(...a) : super(now()); } static now() { return +now(); } }
  const context = vm.createContext({
    Date: FakeDate, Intl, console: { error: e => log.push(`error ${e}`) },
    CalendarApp: {
      EventTransparency: { TRANSPARENT: 'TRANSPARENT' },
      getDefaultCalendar: () => ({
        getEvents(a, b) { log.push(`read ${locked}`); return events.filter(e => e.getStartTime() < b && e.getEndTime() > a); },
        createEvent(t, a, b, o) { log.push(`create ${locked}`); return add(t, a, b, o); },
      }),
    },
    CacheService: { getScriptCache: () => ({ get: k => cache.get(k) ?? null, put: (k, v) => cache.set(k, v) }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ setMimeType: () => t }) },
    LockService: { getScriptLock: () => ({ tryLock: () => (locked ? false : (locked = true)), releaseLock: () => { locked = false; } }) },
    MailApp: { sendEmail(to, subject, body) { if (mailFails) throw new Error('mail'); mails.push({ to, subject, body }); } },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@example.com' }) },
    UrlFetchApp: { fetch: () => ({ getContentText: () => readFileSync(new URL('../booking-rules.json', import.meta.url), 'utf8') }) },
    Utilities: {
      formatDate(d, zone, f) { const p = parts(d, zone); return f.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute); },
      parseDate(s, zone) {
        const guess = new Date(`${s.replace(' ', 'T')}:00Z`), p = parts(guess, zone);
        return new Date(2 * guess - Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`));
      },
    },
  });
  vm.runInContext(readFileSync(new URL('../server/Code.gs', import.meta.url), 'utf8'), context);
  return {
    events, mails, log, cache, add, failMail: () => { mailFails = true; },
    get: () => JSON.parse(context.doGet()),
    post: body => JSON.parse(context.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } })),
    setup: () => context.setup(),
  };
}
