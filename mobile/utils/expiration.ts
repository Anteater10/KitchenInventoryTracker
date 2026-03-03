// src/utils/expiration.ts
import { ExpirationStatus } from "../types/item";

const MS_PER_DAY = 1000 * 60 * 60 * 24;

export function calculateDaysToExpiration(expiration_date?: string | null): number | null {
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

  const diff = expirationMidnight.getTime() - todayMidnight.getTime();
  return Math.ceil(diff / MS_PER_DAY);
}

export function getExpirationStatus(daysLeft: number): ExpirationStatus {
  if (daysLeft < 0) return "EXPIRED";       // red
  if (daysLeft <= 3) return "IMMEDIATE";    // orange
  if (daysLeft <= 7) return "SOON";         // yellow
  return "GOOD_TO_GO";                      // green
}

export function getExpirationStatusFromDate(expiration_date?: string | null): ExpirationStatus | null {
  const days = calculateDaysToExpiration(expiration_date);
  if (days === null) return null; // unknown/unset
  return getExpirationStatus(days);
}

export function isWithinWarningBuffer(
  daysLeft: number | null,
  bufferDays: number,
): boolean {
  if (daysLeft === null) return false;
  if (!Number.isFinite(bufferDays) || bufferDays <= 0) return false;
  return daysLeft >= 0 && daysLeft <= bufferDays;
}

