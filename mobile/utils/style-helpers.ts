// mobile/utils/style-helpers.ts

interface ColorTheme {
  bg: string;
  border: string;
  text: string;
  pill: string;
}

export const STATUS_COLORS: Record<string, ColorTheme> = {
  GOOD: {
    bg: "rgba(34,197,94,0.10)",
    border: "rgba(34,197,94,0.65)",
    text: "#15803d",
    pill: "rgba(34,197,94,0.18)",
  },
  GOOD_TO_GO: {
    bg: "rgba(34,197,94,0.10)",
    border: "rgba(34,197,94,0.65)",
    text: "#15803d",
    pill: "rgba(34,197,94,0.18)",
  },
  SOON: {
    bg: "rgba(234,179,8,0.10)",
    border: "rgba(234,179,8,0.70)",
    text: "#a16207",
    pill: "rgba(234,179,8,0.20)",
  },
  IMMEDIATE: {
    bg: "rgba(249,115,22,0.10)",
    border: "rgba(249,115,22,0.70)",
    text: "#c2410c",
    pill: "rgba(249,115,22,0.20)",
  },
  EXPIRED: {
    bg: "rgba(239,68,68,0.10)",
    border: "rgba(239,68,68,0.70)",
    text: "#b91c1c",
    pill: "rgba(239,68,68,0.20)",
  },
  UNKNOWN: {
    bg: "rgba(150,150,150,0.06)",
    border: "rgba(150,150,150,0.30)",
    text: "#4b5563",
    pill: "rgba(150,150,150,0.12)",
  },
};

export const getScoreStyle = (score: number): ColorTheme => {
  if (score >= 75) return STATUS_COLORS.GOOD;
  if (score >= 50) return STATUS_COLORS.SOON;
  if (score >= 25) return STATUS_COLORS.IMMEDIATE;
  return STATUS_COLORS.UNKNOWN;
};
