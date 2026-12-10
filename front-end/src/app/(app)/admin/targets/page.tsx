import { Suspense } from "react";
import { AdminTargetsView } from "@/features/admin/components/AdminTargetsView";

export default function Page() {
  return <Suspense><AdminTargetsView /></Suspense>;
}
