import type { Metadata } from "next";
import { NotFoundView } from "@/components/site/not-found-view";

export const metadata: Metadata = {
  title: "404 · Page Not Found — Clean Campus",
  description:
    "The Clean Campus page or report you requested could not be found.",
};

export default function NotFoundPage() {
  return <NotFoundView />;
}
