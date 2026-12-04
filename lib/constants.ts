import type {
  IssueCategory,
  ReportStatus,
  UrgencyLevel,
  ZoneType,
} from "@/types/campus";

export const ISSUE_CATEGORY_META: Record<
  IssueCategory,
  {
    label: string;
    shortLabel: string;
    examples: string;
    swatchColor: string;
  }
> = {
  GENERAL_WASTE: {
    label: "General Litter",
    shortLabel: "Litter",
    examples: "Paper scraps, wrappers, sweepings, corridor dust",
    swatchColor: "#525C68",
  },
  PLASTIC_BOTTLES: {
    label: "Plastic & Bottles",
    shortLabel: "Plastic",
    examples: "PET bottles, polybags, disposable cups, wrappers",
    swatchColor: "#2F6B6B",
  },
  FOOD_WASTE: {
    label: "Food & Organic",
    shortLabel: "Food Waste",
    examples: "Canteen leftovers, peels, spoiled food packets",
    swatchColor: "#8C5E3C",
  },
  OVERFLOWING_BIN: {
    label: "Overflowing Bin",
    shortLabel: "Full Bin",
    examples: "Dustbin full or spilling onto corridor or courtyard",
    swatchColor: "#B45309",
  },
  WASHROOM_HYGIENE: {
    label: "Washroom Hygiene",
    shortLabel: "Washroom",
    examples: "Dirty sink, clogged drain, washroom floor mess",
    swatchColor: "#1E5F74",
  },
  LIQUID_SPILL: {
    label: "Liquid Spill",
    shortLabel: "Spill",
    examples: "Water leakage, tea/coffee spill, slippery corridor",
    swatchColor: "#0F766E",
  },
  OTHER: {
    label: "Other Cleanup",
    shortLabel: "Other",
    examples: "Blocked walkway, fallen leaves, broken glass",
    swatchColor: "#5B7A62",
  },
};

export const ISSUE_CATEGORIES: IssueCategory[] = [
  "OVERFLOWING_BIN",
  "PLASTIC_BOTTLES",
  "FOOD_WASTE",
  "GENERAL_WASTE",
  "WASHROOM_HYGIENE",
  "LIQUID_SPILL",
  "OTHER",
];

export const URGENCY_LEVELS: UrgencyLevel[] = ["LOW", "NORMAL", "URGENT"];

export const ZONE_TYPES: ZoneType[] = [
  "ACADEMIC",
  "HALL",
  "ADMINISTRATION",
  "COMMON",
];

export const CAMPUS_FLOOR_PRESETS = [
  "Ground Floor",
  "1st Floor",
  "2nd Floor",
  "3rd Floor",
  "4th Floor",
  "5th Floor",
  "Outdoor",
];

export const DEPARTMENT_OR_HALL_PRESETS = [
  "CSE / Academic Building 1",
  "EEE / Academic Building 2",
  "BBA / Academic Building 3",
  "Administration Building (AD)",
  "Male Hall 1",
  "Male Hall 2",
  "Female Hall 1",
  "Campus Sanitation Team",
];

export const ACTIVE_REPORT_STATUSES: ReportStatus[] = [
  "OPEN",
  "IN_PROGRESS",
  "REOPENED",
];

export const REOPEN_REASONS = [
  "Spot still has waste",
  "Bin is still full",
  "Floor or washroom still dirty",
  "Wrong area cleaned",
  "Other issue",
];
