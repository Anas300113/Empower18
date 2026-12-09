export type DeadlineValue = string | Date | null | undefined;

export function parseDeadline(value: DeadlineValue): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function daysUntilDeadline(value: DeadlineValue, now = new Date()): number | null {
  const deadline = parseDeadline(value);
  if (!deadline) return null;
  const milliseconds = deadline.getTime() - now.getTime();
  return Math.ceil(milliseconds / 86_400_000);
}

export function formatDeadlineCountdown(value: DeadlineValue, now = new Date()): string {
  const days = daysUntilDeadline(value, now);
  if (days === null) return "No closing date";
  if (days < 0) return "Closed";
  if (days === 0) return "Closes today";
  if (days === 1) return "Closes tomorrow";
  return `Closes in ${days} days`;
}

export function isDeadlineUrgent(value: DeadlineValue, now = new Date()): boolean {
  const days = daysUntilDeadline(value, now);
  return days !== null && days >= 0 && days <= 2;
}
