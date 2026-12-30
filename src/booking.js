// כללי התורים, בלי תלות בדף. הזמן תמיד לפי ישראל, גם אם הטלפון מוגדר אחרת.
export const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const pad = n => String(n).padStart(2, '0');
export const time = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

// { key: '2027-01-15', minutes: דקות מאז חצות }
export function israelNow(date = new Date()) {
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jerusalem', hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  });
  const p = Object.fromEntries(clock.formatToParts(date).map(x => [x.type, x.value]));
  return { key: `${p.year}-${p.month}-${p.day}`, minutes: +p.hour * 60 + +p.minute };
}

export function dayInfo(key) {
  const [y, m, d] = key.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return { key, dow, name: DAYS[dow], short: `${d}.${m}`, date: d, month: MONTHS[m - 1] };
}

export function upcomingDays(cfg, now = israelNow()) {
  const [y, m, d] = now.key.split('-').map(Number);
  return Array.from({ length: cfg.booking.daysAhead }, (_, i) =>
    dayInfo(new Date(Date.UTC(y, m - 1, d + i)).toISOString().slice(0, 10)));
}

// שעות שבהן המספרה פתוחה והשירות מסתיים לפני הסגירה. תפוס או פנוי נבדק ב־isBusy.
export function openTimes(cfg, key, service, now = israelNow()) {
  const open = cfg.hours.week[dayInfo(key).dow];
  if (!open || key < now.key || cfg.hours.closedDates.includes(key)) return [];
  const from = key === now.key ? now.minutes + cfg.booking.noticeMinutes : 0, out = [];
  for (let m = open[0] * 60; m + service.min <= open[1] * 60; m += cfg.booking.stepMinutes) {
    if (m >= from) out.push(time(m));
  }
  return out;
}

export const minutes = t => +t.slice(0, 2) * 60 + +t.slice(3);

// האם המספרה פתוחה עכשיו, ומתי זה משתנה
export function openState(cfg, now = israelNow()) {
  const hours = key => (cfg.hours.closedDates.includes(key) ? null : cfg.hours.week[dayInfo(key).dow]);
  const h = hours(now.key);
  if (h && now.minutes >= h[0] * 60 && now.minutes < h[1] * 60) return { open: true, text: `פתוח עכשיו, עד ${time(h[1] * 60)}` };
  if (h && now.minutes < h[0] * 60) return { open: false, text: `סגור עכשיו. נפתח היום ב־${time(h[0] * 60)}` };
  const days = upcomingDays({ booking: { daysAhead: 15 } }, now), i = days.findIndex((d, n) => n && hours(d.key));
  if (i < 0) return { open: false, text: 'סגור עכשיו' };
  return { open: false, text: `סגור עכשיו. נפתח ${i === 1 ? 'מחר' : `ביום ${days[i].name}`} ב־${time(hours(days[i].key)[0] * 60)}` };
}

// busy: רשימת טווחים תפוסים בדקות, [[660, 700]]. תור חופף גם אם הוא מתחיל באמצע תור אחר.
export const isBusy = (busy, start, length) => busy.some(([from, to]) => start < to && start + length > from);

// מחזיר מספר נייד ישראלי בצורה 05XXXXXXXX, או מחרוזת ריקה אם אינו תקין
export function mobile(text) {
  const n = text.replace(/[\s\-().]/g, '').replace(/^(\+|00)?972/, '0').replace(/^00/, '0');
  return /^05\d{8}$/.test(n) ? n : '';
}

// המספר לקישורי וואטסאפ: 9725XXXXXXXX, או מחרוזת ריקה
export const waNumber = cfg => mobile(cfg.whatsapp || '').replace(/^0/, '972');

// אותיות, ספרות, גרש ומקף בלבד, כדי שאי אפשר יהיה להכניס קישורים להודעה שהמספרה מקבלת
export const cleanName = text => text.replace(/[^\p{L}\p{M}\p{N}\s'"׳״-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);

// בודק את כל הבקשה מחדש ברגע השליחה, כי הדף יכול להישאר פתוח שעות
export function check(cfg, r, now = israelNow()) {
  const service = cfg.services.items.find(s => s.id === r.service);
  if (!service) return { field: 'service', text: 'צריך לבחור שירות.' };
  if (!upcomingDays(cfg, now).some(d => d.key === r.day)) return { field: 'day', text: 'היום שנבחר כבר לא זמין. בחרו יום אחר.' };
  if (!r.time) return { field: 'time', text: 'צריך לבחור שעה.' };
  if (!openTimes(cfg, r.day, service, now).includes(r.time)) return { field: 'time', text: 'השעה הזאת כבר לא מתאימה. בחרו שעה אחרת.' };
  if (cleanName(r.name).length < 2) return { field: 'name', text: 'צריך למלא שם.' };
  if (!mobile(r.phone)) return { field: 'phone', text: 'צריך למלא מספר נייד תקין, 10 ספרות שמתחילות ב־05.' };
  if (!r.agree) return { field: 'agree', text: 'צריך לאשר את מדיניות הפרטיות ותנאי השימוש.' };
  return null;
}

export function message(cfg, r) {
  const s = cfg.services.items.find(x => x.id === r.service), d = dayInfo(r.day);
  return [
    `*בקשה לתור, ${cfg.name}*`,
    '',
    `שירות: ${s.name}`,
    `מחיר משוער: ${s.price} ₪, כ־${s.min} דקות`,
    `תאריך: יום ${d.name}, ${d.short}`,
    `שעה: ${r.time}`,
    '',
    `שם: ${cleanName(r.name)}`,
    `טלפון: ${mobile(r.phone)}`,
    '',
    'אשמח לאישור התור.',
  ].join('\n');
}

// ההודעה שהמספרה מקבלת על תור חדש
export function notice(cfg, r) {
  const s = cfg.services.items.find(x => x.id === r.service), d = dayInfo(r.day), start = minutes(r.time);
  return {
    title: `תור חדש: ${cleanName(r.name)}, יום ${d.name} ${d.short} בשעה ${r.time}`,
    lines: [`${s.name}, ${r.time} עד ${time(start + s.min)}`, `טלפון: ${mobile(r.phone)}`],
  };
}
