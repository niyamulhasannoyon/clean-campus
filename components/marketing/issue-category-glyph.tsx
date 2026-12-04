import {
  AlertTriangle,
  Coffee,
  Droplets,
  Leaf,
  Sparkles,
  Trash2,
} from "lucide-react";
import { ISSUE_CATEGORY_META } from "@/lib/constants";
import type { IssueCategory } from "@/types/campus";

export function IssueCategoryGlyph({
  category,
  size = 18,
}: {
  category: IssueCategory;
  size?: number;
}) {
  const color = ISSUE_CATEGORY_META[category].swatchColor;

  if (category === "OVERFLOWING_BIN") {
    return <Trash2 size={size} style={{ color }} aria-hidden="true" />;
  }
  if (category === "PLASTIC_BOTTLES") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M9.5 3h5M10 3v2.4l-2.2 2.4A2 2 0 0 0 7.2 9.2V19a2 2 0 0 0 2 2h5.6a2 2 0 0 0 2-2V9.2a2 2 0 0 0-.6-1.4L14 5.4V3"
          stroke={color}
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M7.5 13h9"
          stroke={color}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeOpacity="0.65"
        />
      </svg>
    );
  }
  if (category === "FOOD_WASTE") {
    return <Coffee size={size} style={{ color }} aria-hidden="true" />;
  }
  if (category === "WASHROOM_HYGIENE") {
    return <Sparkles size={size} style={{ color }} aria-hidden="true" />;
  }
  if (category === "LIQUID_SPILL") {
    return <Droplets size={size} style={{ color }} aria-hidden="true" />;
  }
  if (category === "GENERAL_WASTE") {
    return <AlertTriangle size={size} style={{ color }} aria-hidden="true" />;
  }
  return <Leaf size={size} style={{ color }} aria-hidden="true" />;
}
