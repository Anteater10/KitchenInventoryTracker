// src/utils/expiration.ts

const MS_PER_DAY = 1000 * 60 * 60 * 24;

export function calculateDaysToExpiration(expiration_date?: string): number | null {
  if (!expiration_date) return null;

  const expirationDate = new Date(expiration_date);
  if (isNaN(expirationDate.getTime())) return null;

  const today = new Date();
  
  const expirationMidnight = new Date(
    expirationDate.getFullYear(),
    expirationDate.getMonth(),
    expirationDate.getDate()
  );

  const todayMidnight = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );

  const expirationDiff =
    expirationMidnight.getTime() - todayMidnight.getTime();

  return Math.ceil(expirationDiff / MS_PER_DAY);
}
