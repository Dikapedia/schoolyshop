import { Suspense } from "react";
import ReturnDetailView from "./return-detail-view";

export default function ReturnDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
          Memuat status pengembalian...
        </div>
      }
    >
      <ReturnDetailView />
    </Suspense>
  );
}
