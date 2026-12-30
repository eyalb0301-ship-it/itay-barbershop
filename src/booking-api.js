// החיבור למערכת תורים. כל עוד booking.api ריק בהגדרות, אין מערכת: שום דבר לא נבדק ולא נשמר.
// מבנה הבקשות והתשובות מתואר ב־README.
export function connect(base) {
  if (!base) return null;
  const call = async (path, options) => {
    const res = await fetch(base.replace(/\/$/, '') + path, { ...options, signal: AbortSignal.timeout(8000) });
    if (res.status === 409) return { status: 'taken' };
    if (!res.ok) throw new Error(`booking api ${res.status}`);
    return res.json();
  };
  return {
    // שעות תפוסות ביום מסוים, או null אם לא ידוע
    async taken(day, service) {
      try {
        const { taken } = await call(`/availability?${new URLSearchParams({ day, service })}`);
        return Array.isArray(taken) ? taken : null;
      } catch { return null; }
    },
    // requestId זהה בניסיון חוזר, כדי שהשרת לא ישמור פעמיים
    create: request => call('/requests', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request),
    }),
  };
}
