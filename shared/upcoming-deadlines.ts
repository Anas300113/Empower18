export type TrackedDeadline = {
  id: string;
  title: string;
  deadline: Date | string | null;
};

export function getUpcomingDeadlines<T extends TrackedDeadline>(
  records: T[],
  now = new Date(),
  horizonDays = 30
): T[] {
  const end = now.getTime() + horizonDays * 24 * 60 * 60 * 1000;
  return records
    .filter(record => {
      if (!record.deadline) return false;
      const time = new Date(record.deadline).getTime();
      return Number.isFinite(time) && time >= now.getTime() && time <= end;
    })
    .sort((a, b) => new Date(a.deadline!).getTime() - new Date(b.deadline!).getTime());
}
