// החיבור ליומן (server/Code.gs). כל עוד booking.api ריק בהגדרות, אין יומן: שום דבר לא נבדק ולא נשמר.
export function connect(url) {
  if (!url) return null;
  const read = async res => { if (!res.ok) throw new Error(`calendar ${res.status}`); return res.json(); };
  // text/plain, כי Apps Script לא עונה לבדיקת CORS מקדימה
  const post = request => fetch(url, {
    method: 'POST', body: JSON.stringify(request), headers: { 'content-type': 'text/plain' }, signal: AbortSignal.timeout(20000),
  }).then(read);
  return {
    // { '2027-01-15': [[660, 700]] } או null אם לא ידוע
    busy: () => fetch(url, { signal: AbortSignal.timeout(15000) }).then(read).then(r => r.busy || null, () => null),
    // ניסיון חוזר אחד אחרי נפילת רשת. requestId זהה, ולכן השרת לא ירשום פעמיים.
    create: request => post(request).catch(() => post(request)),
  };
}
