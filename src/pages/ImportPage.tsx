import { PageHeader } from "@/components/ui";
import { ImportPanel } from "@/components/imports/ImportPanel";

export default function ImportPage() {
  return (
    <>
      <PageHeader
        title="Import games"
        intro="Bring your games in, then review them. Importing the same game twice keeps one copy."
      />
      <ImportPanel />
    </>
  );
}
