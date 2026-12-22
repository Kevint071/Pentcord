import type { Metadata } from "next";
import { ExigeSesion } from "@/components/ui/ExigeSesion";
import { Revision } from "@/components/revision/Revision";

export const metadata: Metadata = { title: "Revisión" };

export default function Page() {
  return (
    <ExigeSesion>
      <Revision />
    </ExigeSesion>
  );
}
