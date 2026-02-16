// mobile/utils/style-helpers.ts

export const STATUS_COLORS = {
  GOOD: { bg: "rgba(34,197,94,0.1)", border: "rgba(34,197,94,0.6)", text: "#166534" },
  SOON: { bg: "rgba(234,179,8,0.1)", border: "rgba(234,179,8,0.7)", text: "#854d0e" },
  IMMEDIATE: { bg: "rgba(249,115,22,0.1)", border: "rgba(249,115,22,0.7)", text: "#9a3412" },
  EXPIRED: { bg: "rgba(239,68,68,0.1)", border: "rgba(239,68,68,0.7)", text: "#991b1b" },
  UNKNOWN: { bg: "rgba(150,150,150,0.06)", border: "rgba(150,150,150,0.3)", text: "#4b5563" },
};

export const getScoreStyle = (score: number) => {
  if (score >= 75) return STATUS_COLORS.GOOD;
  if (score >= 50) return STATUS_COLORS.SOON;
  if (score >= 25) return STATUS_COLORS.IMMEDIATE;
  return STATUS_COLORS.UNKNOWN;
};
