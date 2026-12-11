const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

const BENGALI_WEEKDAYS: Record<string, string> = {
  Sun: 'রবিবার',
  Mon: 'সোমবার',
  Tue: 'মঙ্গলবার',
  Wed: 'বুধবার',
  Thu: 'বৃহস্পতিবার',
  Fri: 'শুক্রবার',
  Sat: 'শনিবার',
};

const BENGALI_GREGORIAN_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

const BANGLA_MONTHS = [
  'বৈশাখ',
  'জ্যৈষ্ঠ',
  'আষাঢ়',
  'শ্রাবণ',
  'ভাদ্র',
  'আশ্বিন',
  'কার্তিক',
  'অগ্রহায়ণ',
  'পৌষ',
  'মাঘ',
  'ফাল্গুন',
  'চৈত্র',
];

export function toBengaliDigits(value: number | string): string {
  return String(value)
    .split('')
    .map((ch) => (ch >= '0' && ch <= '9' ? BENGALI_DIGITS[Number(ch)] : ch))
    .join('');
}

export interface DhakaDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number; // 0-23
  minute: number; // 0-59
  weekdayBn: string;
}

export function getDhakaDateParts(date: Date = new Date()): DhakaDateParts {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      weekday: 'short',
      hour12: false,
    });
    const parts = formatter.formatToParts(date);
    const map: Record<string, string> = {};
    for (const part of parts) {
      if (part.type !== 'literal') {
        map[part.type] = part.value;
      }
    }
    const rawHour = Number(map.hour ?? date.getUTCHours());
    return {
      year: Number(map.year ?? date.getUTCFullYear()),
      month: Number(map.month ?? date.getUTCMonth() + 1),
      day: Number(map.day ?? date.getUTCDate()),
      hour: rawHour === 24 ? 0 : rawHour,
      minute: Number(map.minute ?? date.getUTCMinutes()),
      weekdayBn: BENGALI_WEEKDAYS[map.weekday || ''] || 'সোমবার',
    };
  } catch {
    // Fallback offset (+06:00 for Asia/Dhaka)
    const dhakaMs = date.getTime() + 6 * 60 * 60 * 1000;
    const d = new Date(dhakaMs);
    const weekdayKeys = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return {
      year: d.getUTCFullYear(),
      month: d.getUTCMonth() + 1,
      day: d.getUTCDate(),
      hour: d.getUTCHours(),
      minute: d.getUTCMinutes(),
      weekdayBn: BENGALI_WEEKDAYS[weekdayKeys[d.getUTCDay()]] || 'সোমবার',
    };
  }
}

export function formatBengaliDayAndDate(date: Date = new Date()): string {
  const { year, month, day, weekdayBn } = getDhakaDateParts(date);
  const monthName = BENGALI_GREGORIAN_MONTHS[month - 1] || 'জানুয়ারি';
  return `${weekdayBn}, ${toBengaliDigits(day)} ${monthName} ${toBengaliDigits(year)}`;
}

export function formatBengaliDateTime(date: Date = new Date()): string {
  const parts = getDhakaDateParts(date);
  const dayAndDate = formatBengaliDayAndDate(date);
  const h = parts.hour;
  let period = 'রাত';
  if (h >= 4 && h < 12) period = 'সকাল';
  else if (h >= 12 && h < 15) period = 'দুপুর';
  else if (h >= 15 && h < 18) period = 'বিকেল';
  else if (h >= 18 && h < 20) period = 'সন্ধ্যা';

  const hour12 = h % 12 === 0 ? 12 : h % 12;
  const hh = String(hour12).padStart(2, '0');
  const mm = String(parts.minute).padStart(2, '0');
  return `${dayAndDate} · ${period} ${toBengaliDigits(`${hh}:${mm}`)}`;
}

function isGregorianLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function formatBanglaCalendarDate(date: Date = new Date()): string {
  const { year, month, day } = getDhakaDateParts(date);
  const isBeforePohelaBoishakh = month < 4 || (month === 4 && day < 14);
  const boishakhGregorianYear = isBeforePohelaBoishakh ? year - 1 : year;
  const banglaYear = boishakhGregorianYear - 593;

  const currentUtc = Date.UTC(year, month - 1, day);
  const boishakhUtc = Date.UTC(boishakhGregorianYear, 3, 14);
  let remainingDays = Math.floor((currentUtc - boishakhUtc) / 86400000);

  // Bangla Academy revised calendar (official Bangladesh):
  // First 6 months = 31 days; next 5 months = 30 days (Falgun = 30 in leap year of boishakhGregorianYear + 1, else 29); Chaitra = 30 days.
  const falgunDays = isGregorianLeapYear(boishakhGregorianYear + 1) ? 30 : 29;
  const monthLengths = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, falgunDays, 30];

  let banglaMonthIndex = 0;
  for (let i = 0; i < monthLengths.length; i += 1) {
    if (remainingDays < monthLengths[i]) {
      banglaMonthIndex = i;
      break;
    }
    remainingDays -= monthLengths[i];
  }

  const banglaDay = remainingDays + 1;
  return `${toBengaliDigits(banglaDay)} ${BANGLA_MONTHS[banglaMonthIndex]} ${toBengaliDigits(banglaYear)}`;
}

export function formatBengaliYear(date: Date = new Date()): string {
  const { year } = getDhakaDateParts(date);
  return toBengaliDigits(year);
}
