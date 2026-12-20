export const dateKinds = [
  "deadline",
  "interview",
  "follow-up",
  "custom",
] as const;
export type DateKind = (typeof dateKinds)[number];

export const dateNames: Record<DateKind, string> = {
  deadline: "Deadline",
  interview: "Interview",
  "follow-up": "Follow-up",
  custom: "Custom",
};

export function dateTitle(date: { kind: DateKind; label: string | null }) {
  return date.label ?? dateNames[date.kind];
}
