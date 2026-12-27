import { Suspense } from "react";
import MovementsPage from "@/components/MovementsPage";
import { Spinner } from "@/components/ui";

export default function MovementsRoutePage() {
  return (
    <Suspense fallback={<Spinner label="Cargando movimientos..." />}>
      <MovementsPage />
    </Suspense>
  );
}
