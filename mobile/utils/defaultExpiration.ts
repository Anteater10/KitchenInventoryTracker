// utils/defaultExpiration.ts

export function guessShelfLifeDays(rawName: string): number | null {
  const name = rawName.trim().toLowerCase();
  if (!name) return null;

  const rules: Array<{ match: RegExp; days: number }> = [
    { match: /\bmilk\b|\bdairy milk\b/, days: 7 },
    { match: /\byogurt\b/, days: 14 },
    { match: /\begg(s)?\b/, days: 21 },
    { match: /\bbread\b|\btoast\b|\bbun(s)?\b/, days: 5 },
    { match: /\blettuce\b|\bspinach\b|\bsalad\b/, days: 5 },
    { match: /\bbanana(s)?\b/, days: 5 },
    { match: /\bapple(s)?\b/, days: 21 },
    { match: /\bchicken\b|\braw chicken\b/, days: 2 },
    { match: /\bbeef\b|\braw beef\b/, days: 3 },
    { match: /\bfish\b|\bsalmon\b|\btuna\b/, days: 2 },
    { match: /\brice\b|\bpasta\b/, days: 365 },
    { match: /\bcereal\b/, days: 180 },
  ];

  for (const rule of rules) {
    if (rule.match.test(name)) return rule.days;
  }

  return null;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}
