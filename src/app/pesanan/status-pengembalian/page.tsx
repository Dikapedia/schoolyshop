"use client";

import Image from "next/image";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { inter } from "@/lib/fonts";
import SiteHeader from "@/components/shop/SiteHeader";
import SiteFooter from "@/components/shop/SiteFooter";
import { useSession } from "@/api/auth";
import { useHydrated } from "@/lib/use-hydrated";
import { useAsyncData } from "@/lib/use-async-data";
import { listReturns, returnStatusTone } from "@/api/returns";
import { resolveImageUrl } from "@/lib/image-url";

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

function TimelineStep({
  title,
  at,
  done,
}: {
  title: string;
  at: string | null;
  done: boolean;
}) {
  return (
    <li className="flex gap-3">
      <span
        className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ${
          done ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-400"
        }`}
      >
        {done ? "✓" : "•"}
      </span>
      <span>
        <span
          className={`block text-sm font-semibold ${
            done ? "text-slate-900" : "text-slate-400"
          }`}
        >
          {title}
        </span>
        <span className="block text-xs text-slate-500">
          {at ? formatDateTime(at) : "Menunggu"}
        </span>
      </span>
    </li>
  );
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

  useEffect(() => {
    if (!data) return;

    const hash = window.location.hash.replace("#", "");
    if (!hash) return;

    const target = document.getElementById(hash);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [data]);

  if (!session) return null;

  return (
    <div
      className={`${inter.className} flex min-h-screen flex-col bg-slate-50 text-slate-900`}
    >
      <SiteHeader />
      <main className="flex-1">
        <div className="mx-auto max-w-4xl px-4 py-6">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">
                Status Pengembalian
              </h1>
              <p className="mt-1 text-xs text-slate-500">
                Pantau pengajuan pengembalian dan informasi dana Anda.
              </p>
            </div>
            <button
              onClick={() => router.push("/pesanan")}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Kembali ke Riwayat Pesanan
            </button>
          </div>

          {loading ? (
            <div className="space-y-4">
              {[0, 1].map((index) => (
                <div
                  key={index}
                  className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white"
                />
              ))}
            </div>
          ) : error ? (
            <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </p>
          ) : returns.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <p className="text-base font-semibold text-slate-900">
                Belum ada pengembalian
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Pengajuan pengembalian bisa dibuat dari pesanan berstatus Dikirim
                atau Selesai.
              </p>
              <button
                onClick={() => router.push("/pesanan")}
                className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Lihat Riwayat Pesanan
              </button>
            </div>
          ) : (
            <ul className="space-y-4">
              {returns.map((item) => (
                <li
                  key={item.id}
                  id={`retur-${item.id}`}
                  className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        Pengembalian {returnCode(item.id)}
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

                  <ol className="mt-4 grid gap-3 sm:grid-cols-2">
                    <TimelineStep
                      title="Pengajuan dikirim"
                      at={item.submittedAt}
                      done
                    />
                    <TimelineStep
                      title={
                        item.status === "Disetujui"
                          ? "Disetujui admin"
                          : item.status === "Ditolak"
                            ? "Ditolak admin"
                            : "Menunggu keputusan admin"
                      }
                      at={item.decisionAt}
                      done={Boolean(item.decisionAt)}
                    />
                  </ol>

                  <div className="mt-5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Item yang dikembalikan
                    </p>
                    <ul className="mt-2 space-y-2">
                      {item.items.map((entry, index) => (
                        <li
                          key={`${item.id}-${index}`}
                          className="rounded-lg bg-slate-50 px-3 py-2"
                        >
                          <p className="text-sm font-medium text-slate-800">
                            {entry.name}
                            {entry.variantSize
                              ? ` • Ukuran ${entry.variantSize}`
                              : ""}
                          </p>
                          <p className="text-xs text-slate-500">
                            Qty {entry.qty} • Alasan: {entry.reason}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {item.photos.length > 0 && (
                    <div className="mt-5">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Foto bukti
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {item.photos.map((photo) => {
                          const src = resolveImageUrl(photo.url);

                          return (
                            <a
                              key={photo.id}
                              href={src ?? photo.url}
                              target="_blank"
                              rel="noreferrer"
                              title={photo.originalName}
                              className="relative h-20 w-20 overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
                            >
                              {src ? (
                                <Image
                                  src={src}
                                  alt={photo.originalName}
                                  fill
                                  sizes="80px"
                                  className="object-cover"
                                />
                              ) : (
                                <span className="grid h-full w-full place-items-center text-xs text-slate-400">
                                  Foto
                                </span>
                              )}
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {(item.refundMethod || item.refundProofUrl) && (
                    <div className="mt-5 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3">
                      <p className="text-xs font-semibold text-emerald-800">
                        Informasi pengembalian dana
                      </p>
                      <p className="mt-1 text-sm text-emerald-900">
                        Metode: {item.refundMethod ?? "Belum ditentukan"}
                      </p>
                      {item.refundProofUrl && (
                        <a
                          href={
                            resolveImageUrl(item.refundProofUrl) ??
                            item.refundProofUrl
                          }
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-block text-xs font-semibold text-emerald-700 underline"
                        >
                          Lihat bukti pengembalian dana
                        </a>
                      )}
                    </div>
                  )}

                  {item.adminNote && (
                    <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                      Catatan admin: {item.adminNote}
                    </p>
                  )}

                  {item.status === "Ditolak" && (
                    <p className="mt-3 text-xs text-slate-500">
                      Pengajuan ditolak. Anda dapat mengajukan pengembalian baru
                      dari halaman Riwayat Pesanan selama pesanan masih berstatus
                      Dikirim atau Selesai.
                    </p>
                  )}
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
