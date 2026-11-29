"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { inter } from "@/lib/fonts";
import SiteHeader from "@/components/shop/SiteHeader";
import SiteFooter from "@/components/shop/SiteFooter";
import { site } from "@/lib/site";
import { useSession } from "@/api/auth";
import { useHydrated } from "@/lib/use-hydrated";
import { useAsyncData } from "@/lib/use-async-data";
import { listReturns, returnStatusTone } from "@/api/returns";

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function orderCode(id: string): string {
  return `#${id.padStart(6, "0")}`;
}

function returnCode(id: string): string {
  return `RET-${id.padStart(6, "0")}`;
}

export default function ReturnStatusPage() {
  const router = useRouter();
  const session = useSession();
  const hydrated = useHydrated();
  const { data, loading, error } = useAsyncData("returns:me", listReturns);
  const returns = data ?? [];

  useEffect(() => {
    if (hydrated && !session) {
      router.replace("/login?next=/pesanan/status-pengembalian");
    }
  }, [session, router, hydrated]);

  if (!session) return null;

  return (
    <div className={`${inter.className} flex min-h-screen flex-col bg-slate-50 text-slate-900`}>
      <SiteHeader />
      <main className="flex-1">
        <div className="mx-auto max-w-4xl px-4 py-6">
          <nav className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <Link href="/" className="hover:text-blue-600">
              Beranda
            </Link>
            <span>/</span>
            <Link href="/pesanan" className="hover:text-blue-600">
              Riwayat Pesanan
            </Link>
            <span>/</span>
            <span className="font-medium text-slate-700">Status Pengembalian</span>
          </nav>

          <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">
                Status Pengembalian
              </h1>
              <p className="mt-1 text-xs text-slate-500">
                Pantau pengajuan pengembalian dan informasi dana Anda di{" "}
                {site.school}.
              </p>
            </div>
            <Link
              href="/pesanan"
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Kembali ke Riwayat Pesanan
            </Link>
          </div>

          {loading ? (
            <div className="mt-6 space-y-4">
              {[0, 1].map((index) => (
                <div
                  key={index}
                  className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white"
                />
              ))}
            </div>
          ) : error ? (
            <p className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </p>
          ) : returns.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <p className="text-base font-semibold text-slate-900">
                Belum ada pengembalian
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Pengajuan pengembalian bisa dibuat dari pesanan berstatus Dikirim
                atau Selesai.
              </p>
              <Link
                href="/pesanan"
                className="mt-4 inline-block rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Lihat Riwayat Pesanan
              </Link>
            </div>
          ) : (
            <ul className="mt-6 space-y-4">
              {returns.map((item) => (
                <li
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {returnCode(item.id)}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Order {orderCode(item.orderId)} • Diajukan{" "}
                        {formatDateTime(item.submittedAt)}
                      </p>
                    </div>
                    <span
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${returnStatusTone(
                        item.status,
                      )}`}
                    >
                      {item.status}
                    </span>
                  </div>

                  <p className="mt-3 text-sm text-slate-700">
                    {item.items.length} item •{" "}
                    {item.items.reduce((sum, entry) => sum + entry.qty, 0)} pcs
                    {item.refundMethod
                      ? ` • Metode refund: ${item.refundMethod}`
                      : ""}
                  </p>

                  {item.adminNote && (
                    <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                      Catatan admin: {item.adminNote}
                    </p>
                  )}

                  <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
                    <Link
                      href={`/pesanan/status-pengembalian/${item.id}`}
                      className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Lihat Detail
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
