// ═════ ההגדרות של המספרה. זה הקובץ היחיד שצריך לערוך ═════
// אחרי כל שינוי מריצים: npm run build
//
// כל פרט עסקי נכתב כך: { value: '...', approved: false }
// הפרט יופיע באתר רק אחרי שמשנים ל־approved: true, כלומר רק אחרי שהעסק אישר אותו.

export default {
  // 'demo' = אתר הדגמה: סרגל הדגמה, חסום לגוגל, תוכן לדוגמה מסומן.
  // 'live' = עסק פעיל. הבנייה תיעצר ותפרט מה חסר, אם חסרים פרטי חובה.
  mode: 'demo',

  url: 'https://eyalb0301-ship-it.github.io/itay-barbershop/',
  name: 'המספרה של איתי',
  owner: 'איתי',

  contact: {
    whatsapp: { value: '', approved: false },  // קידומת בינלאומית, ספרות בלבד: 9725XXXXXXXX
    phone: { value: '', approved: false },     // כפי שיוצג באתר: 05X-XXX-XXXX
    address: { value: '', approved: false },   // רחוב, מספר ועיר
    instagram: { value: '', approved: false }, // שם המשתמש בלבד, בלי @
    email: { value: '', approved: false },
  },

  // לדפי המדיניות
  legal: {
    businessName: { value: '', approved: false },     // השם הרשום של העסק
    businessId: { value: '', approved: false },       // ח.פ או עוסק
    retention: { value: '', approved: false },        // כמה זמן נשמרות הודעות של לקוחות
    cancellation: { value: '', approved: false },     // מדיניות ביטול תור
    placeAccess: { value: '', approved: false },      // נגישות המקום: כניסה, מדרגות, חניה, שירותים
    accessContact: { value: '', approved: false },    // איש קשר לפניות נגישות
    accessReview: { value: '', approved: false },     // בדיקת מורשה נגישות: מי ומתי
  },

  // המחירים והזמנים הם דוגמה, עד approved: true
  services: {
    approved: false,
    items: [
      { id: 'cut', name: 'תספורת', min: 40, price: 90, line: 'צדדים, למעלה, עורף. הכול.', photo: 'styles/fade' },
      { id: 'both', name: 'תספורת וזקן', min: 60, price: 130, line: 'שדרוג מלא, מהפוני ועד הסנטר.', photo: 'styles/taper' },
      { id: 'beard', name: 'עיצוב זקן', min: 25, price: 60, line: 'קו ישר, צורה ברורה.', photo: 'styles/beard' },
      { id: 'shave', name: 'גילוח בסכין ומגבת חמה', min: 35, price: 80, line: 'קצף, סכין ומגבת. לא ממהרים.', photo: 'brush' },
      { id: 'kid', name: 'תספורת ילדים עד גיל 12', min: 30, price: 70, line: 'גם למי שלא יושב בשקט.', photo: 'chair' },
      { id: 'line', name: 'קו ועורף בין תספורות', min: 15, price: 40, line: 'ריענון קצר, עד התספורת הבאה.', photo: 'clipper' },
    ],
  },

  // ראשון עד שבת: [פתיחה, סגירה] בשעות שלמות. null = סגור
  hours: {
    approved: false,
    week: [[10, 20], [10, 20], [10, 20], [10, 20], [10, 20], [9, 14], null],
    closedDates: [], // חגים וחופשות: '2027-04-21'
  },

  booking: {
    daysAhead: 14,     // כמה ימים קדימה אפשר לבקש
    stepMinutes: 30,   // קפיצות בין השעות
    noticeMinutes: 30, // כמה דקות מראש לפחות
    // כתובת היומן, אחרי ההתקנה שמתוארת ב־README: https://script.google.com/macros/s/.../exec
    // ריק = אין יומן: שום תור לא נשמר, והאתר לא יודע אילו שעות תפוסות
    api: '',
  },

  // approved: true = אלה עבודות אמיתיות של המספרה, והסימון "להמחשה" יורד
  gallery: {
    approved: false,
    items: [
      { photo: 'styles/fade', name: 'Fade', text: 'מעבר הדרגתי מהעור ועד לאורך', fits: 'למי שאוהב צדדים נקיים וניגוד חד. עובד עם רוב סוגי השיער.', care: 3, careText: 'גבוהה. כדי שיישאר חד, מחדשים כל שבועיים־שלושה.', alt: 'עורף וצד בדירוג קצר, מכונה עובדת בתחתית' },
      { photo: 'styles/taper', name: 'Taper', text: 'דירוג עדין רק בפאות ובעורף', fits: 'למי שרוצה מראה מסודר בלי צדדים קצרים מדי.', care: 2, careText: 'בינונית. מחדשים בערך פעם בחודש.', alt: 'פאה מדורגת מעל האוזן ושיער ארוך יותר למעלה' },
      { photo: 'styles/buzz', name: 'Buzz Cut', text: 'קצר ואחיד בכל הראש', fits: 'למי שלא רוצה להתעסק עם השיער בבוקר. מתאים גם לשיער דליל.', care: 1, careText: 'נמוכה. בלי סידור בבית, רק קיצור כשזה גדל.', alt: 'ראש מאחור בתספורת קצרה, מספריים ומסרק ביד' },
      { photo: 'styles/textured', name: 'Textured Crop', text: 'קצר בצדדים, מרקם למעלה', fits: 'לשיער גלי או עבה, ולמי שאוהב מראה קצת פרוע.', care: 2, careText: 'בינונית. מעט חומר עיצוב בבוקר, וחידוש כל שלושה־ארבעה שבועות.', alt: 'תקריב של שיער עם מרקם בחלק העליון' },
      { photo: 'styles/slick', name: 'Slick Back', text: 'אורך למעלה, מסורק לאחור', fits: 'למי שיש אורך למעלה וסבלנות לסרק. קל יותר בשיער חלק או גלי.', care: 3, careText: 'גבוהה. סירוק וחומר עיצוב כל יום.', alt: 'שיער מסורק לאחור עם צדדים מדורגים' },
      { photo: 'styles/beard', name: 'Beard Trim', text: 'קו זקן מסודר שמתחבר לשיער', fits: 'לזקן מלא או קצר שצריך צורה וקו ברור.', care: 2, careText: 'בינונית. מסדרים את הקו כל שבועיים בערך.', alt: 'מספריים מעצבים זקן מתחת לאוזן' },
    ],
  },

  closeups: [
    { photo: 'clipper', name: 'מכונה', alt: 'מכונת תספורת עוברת לאורך העורף' },
    { photo: 'scissors', name: 'מספריים', alt: 'מספריים חותכים את החלק העליון של השיער' },
    { photo: 'brush', name: 'קצף', alt: 'יד מחזיקה מברשת עם קצף גילוח מעל מגבת' },
    { photo: 'chair', name: 'כיסא', alt: 'כיסא ספרים מעור וכרום' },
  ],

  about: {
    approved: false,
    photo: 'owner',
    photoAlt: 'כיסא ספרים ריק מול מראה',
    lead: 'כאן יופיע סיפור קצר על איתי ועל המספרה, במילים שלו.',
    parts: [
      { title: 'המספרה', text: 'מתי נפתחה, איפה היא ומה האווירה בה.' },
      { title: 'הסגנון', text: 'אילו תספורות איתי הכי אוהב לעשות.' },
      { title: 'הניסיון', text: 'כמה שנים במקצוע ואיפה למד. רק פרטים שאיתי מאשר.' },
      { title: 'הגישה', text: 'איך נראה ביקור, מהרגע שמתיישבים בכיסא.' },
    ],
  },

  // רק ביקורות אמיתיות, באישור מי שכתב אותן:
  // { name: 'שם', rating: 5, text: '...', date: '2027-01-15', source: 'google' }
  reviews: {
    googleUrl: { value: '', approved: false }, // קישור לעמוד הביקורות בגוגל
    items: [],
  },

  faq: [
    { q: 'כמה זמן לוקחת תספורת?', a: 'הזמן המשוער כתוב ליד כל שירות. כרגע אלה זמנים לדוגמה.', approved: false },
    { q: 'האם צריך לקבוע תור מראש?', a: 'להשלמה: האם עובדים בתורים בלבד.', approved: false },
    { q: 'האם אפשר להגיע ללא תור?', a: 'להשלמה: האם מקבלים בלי תור, ובאילו שעות.', approved: false },
    { q: 'אילו אמצעי תשלום מתקבלים?', a: 'להשלמה: מזומן, אשראי, ביט או אחר. דרך האתר לא משלמים.', approved: false },
    { q: 'האם אפשר לבטל תור?', a: 'להשלמה: עד מתי מבטלים, ואיך.', approved: false },
    { q: 'האם המספרה מקבלת ילדים?', a: 'להשלמה: מאיזה גיל.', approved: false },
  ],
};
