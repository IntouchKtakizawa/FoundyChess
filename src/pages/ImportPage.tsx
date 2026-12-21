import { Import } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { ImportPanel } from "@/components/imports/ImportPanel";

export default function ImportPage() {
  return (
    <>
      <PageHeader
        eyebrow="Library"
        icon={Import}
        title="Import games"
        intro="Bring your games in, then review them. Importing the same game twice keeps one copy."
      />
      <ImportPanel />
    </>
  );
}
