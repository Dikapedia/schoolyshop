"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { inter } from "@/lib/fonts";
import SiteHeader from "@/components/shop/SiteHeader";
import SiteFooter from "@/components/shop/SiteFooter";
import ProductImage from "@/components/shop/ProductImage";
import { formatRupiah } from "@/lib/format";
import { resolveImageUrl } from "@/lib/image-url";
import { site, whatsappLink } from "@/lib/site";
import { useSession } from "@/api/auth";
import { useHydrated } from "@/lib/use-hydrated";
import { useAsyncData } from "@/lib/use-async-data";
import {
  getCustomerInvoice,
  getCustomerOrder,
  type CustomerInvoice,
  type CustomerOrder,
} from "@/api/customer/orders";
import {
  listReturns,
  returnStatusTone,
  type ReturnItem,
  type ReturnRequest,
  type ReturnStatus,
} from "@/api/returns";

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function orderCode(id: number | string): string {
  return `#${String(id).padStart(6, "0")}`;
}

function returnCode(id: string): string {
  return `RET-${id.padStart(6, "0")}`;
}

function findOrderItem(order: CustomerOrder, item: ReturnItem) {
  if (item.orderItemId !== null) {
    const byId = order.items.find((entry) => entry.id === item.orderItemId);
    if (byId) return byId;
  }

  return (
    order.items.find(
      (entry) =>
        entry.productName === item.name &&
        entry.variantSize === item.variantSize,
    ) ?? null
  );
}

function refundStatusLabel(status: ReturnStatus): string {
  switch (status) {
    case "Menunggu Keputusan":
      return "Menunggu keputusan admin";
    case "Disetujui":
      return "Disetujui — menunggu proses admin";
    case "Ditolak":
      return "Tidak ada pengembalian dana";
  }
}

function TimelineStep({
  title,
  detail,
  at,
  done,
}: {
  title: string;
  detail: string;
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
      <span className="min-w-0">
        <span
          className={`block text-sm font-semibold ${
            done ? "text-slate-900" : "text-slate-400"
          }`}
        >
          {title}
        </span>
        <span className="block text-xs text-slate-500">{detail}</span>
        <span className="block text-[11px] text-slate-400">
          {at ? formatDateTime(at) : done ? "Tercatat" : "Menunggu"}
        </span>
      </span>
    </li>
  );
}

export default function ReturnDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const rawId = params?.id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const session = useSession();
  const hydrated = useHydrated();

  const { data, loading, error } = useAsyncData(
    `customer-return-${id ?? "unknown"}`,
    async () => {
      if (!id) return null;

      const list = await listReturns();
      const found = list.find((entry) => entry.id === id);
      if (!found) return null;

      const orderId = Number(found.orderId);
      const [order, invoice] = await Promise.all([
        getCustomerOrder(orderId),
        getCustomerInvoice(orderId).catch(() => null),
      ]);

      return { ret: found, order, invoice };
    },
  );

  useEffect(() => {
    if (hydrated && !session) {
      router.replace(
        `/login?next=/pesanan/status-pengembalian/${id ?? ""}`,
      );
    }
  }, [session, router, hydrated, id]);

  if (!session) return null;

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-slate-500">
        Memuat...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center text-slate-500">
        <p>{error || "Pengembalian tidak ditemukan."}</p>
        <Link
          href="/pesanan/status-pengembalian"
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Kembali ke Status Pengembalian
        </Link>
      </div>
    );
  }

  const { ret, order, invoice } = data as {
    ret: ReturnRequest;
    order: CustomerOrder;
    invoice: CustomerInvoice | null;
  };

  const subtotal = ret.items.reduce((sum, item) => {
    const orderItem = findOrderItem(order, item);
    return sum + (orderItem?.unitPrice ?? 0) * item.qty;
  }, 0);

  const decisionTitle =
    ret.status === "Disetujui"
      ? "Disetujui admin"
      : ret.status === "Ditolak"
        ? "Ditolak admin"
        : "Menunggu keputusan admin";

  const decisionDetail =
    ret.status === "Disetujui"
      ? "Pengajuan disetujui. Dana diproses sesuai metode di samping."
      : ret.status === "Ditolak"
        ? "Pengajuan ditolak. Lihat catatan admin di bawah."
        : "Admin sedang memeriksa pengajuan dan foto bukti.";

  return (
    <div className={`${inter.className} flex min-h-screen flex-col bg-slate-50 text-slate-900`}>
      <SiteHeader />
      <main className="flex-1">
        <div className="mx-auto max-w-6xl px-4 py-6">
          <nav className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <Link href="/" className="hover:text-blue-600">
              Beranda
            </Link>
            <span>/</span>
            <Link href="/pesanan" className="hover:text-blue-600">
              Riwayat Pesanan
            </Link>
            <span>/</span>
            <Link
              href="/pesanan/status-pengembalian"
              className="hover:text-blue-600"
            >
              Status Pengembalian
            </Link>
          </nav>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">
              Order: {orderCode(order.id)}
            </span>
            {invoice && (
              <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs text-slate-600">
                Invoice: {invoice.invoiceNumber}
              </span>
            )}
            <span
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${returnStatusTone(
                ret.status,
              )}`}
            >
              {ret.status}
            </span>
          </div>

          <h1 className="mt-4 text-2xl font-bold text-slate-900">
            Status Pengembalian Barang &amp; Refund
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Pantau proses pengembalian dan pencairan dana oleh {site.school}.
          </p>

          <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="space-y-5">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      No. Pengembalian
                    </p>
                    <p className="text-sm font-bold text-slate-900">
                      {returnCode(ret.id)}
                    </p>
                  </div>
                  <p className="text-xs text-slate-500">
                    Terakhir diperbarui{" "}
                    {formatDateTime(ret.decisionAt ?? ret.submittedAt)}
                  </p>
                </div>

                <ol className="mt-5 space-y-4">
                  <TimelineStep
                    title="Pengajuan dikirim"
                    detail="Formulir dan foto bukti diterima sistem."
                    at={ret.submittedAt}
                    done
                  />
                  <TimelineStep
                    title={decisionTitle}
                    detail={decisionDetail}
                    at={ret.decisionAt}
                    done={Boolean(ret.decisionAt)}
                  />
                  <TimelineStep
                    title="Bukti pengembalian dana"
                    detail={
                      ret.refundProofUrl
                        ? "Bukti transfer tersedia."
                        : "Belum ada bukti transfer dari admin."
                    }
                    at={null}
                    done={Boolean(ret.refundProofUrl)}
                  />
                </ol>

                {ret.adminNote && (
                  <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                    Catatan admin: {ret.adminNote}
                  </p>
                )}
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="text-base font-bold text-slate-900">
                  Rincian Item &amp; Bukti Retur
                </h2>

                <ul className="mt-4 space-y-3">
                  {ret.items.map((item, index) => {
                    const orderItem = findOrderItem(order, item);
                    const image = resolveImageUrl(orderItem?.productImage);

                    return (
                      <li
                        key={`${ret.id}-${index}`}
                        className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3 sm:flex-row"
                      >
                        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                          <ProductImage
                            src={image}
                            alt={item.name}
                            sizes="64px"
                            iconSize={22}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-900">
                            {item.name}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {item.variantSize
                              ? `Ukuran ${item.variantSize}`
                              : "All Size"}{" "}
                            • Qty {item.qty}
                            {orderItem ? ` • ${orderItem.seller.label}` : ""}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            Alasan: {item.reason}
                          </p>
                          <p className="mt-1 text-sm font-bold text-blue-600">
                            {formatRupiah((orderItem?.unitPrice ?? 0) * item.qty)}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                {ret.photos.length > 0 && (
                  <div className="mt-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Foto bukti ({ret.photos.length} file)
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {ret.photos.map((photo) => {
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
              </section>
            </div>

            <aside className="h-fit space-y-4 lg:sticky lg:top-24">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900">
                    Ringkasan Refund
                  </h2>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${returnStatusTone(
                      ret.status,
                    )}`}
                  >
                    {ret.status}
                  </span>
                </div>

                <div className="mt-4 rounded-xl bg-slate-50 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Total Estimasi Pengembalian Dana
                  </p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">
                    {formatRupiah(subtotal)}
                  </p>
                  <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
                    Dihitung dari harga item yang diretur. Nominal final
                    ditentukan admin setelah pemeriksaan.
                  </p>
                </div>

                <dl className="mt-4 space-y-2 text-sm">
                  <SummaryRow label="Harga Barang" value={formatRupiah(subtotal)} />
                  <SummaryRow label="Potongan Retur" value="Ditentukan admin" />
                  <SummaryRow
                    label="Metode Pengembalian"
                    value={ret.refundMethod ?? "Belum ditentukan"}
                  />
                  <SummaryRow
                    label="Status Pencairan"
                    value={refundStatusLabel(ret.status)}
                  />
                </dl>

                {ret.refundProofUrl && (
                  <a
                    href={
                      resolveImageUrl(ret.refundProofUrl) ?? ret.refundProofUrl
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-block text-xs font-semibold text-blue-600 underline"
                  >
                    Lihat bukti pengembalian dana
                  </a>
                )}
              </section>

              <div className="space-y-2">
                {order.status === "Dikirim" && (
                  <Link
                    href={`/pesanan/lacak?id=${order.id}`}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    Lacak Pengiriman Pesanan
                  </Link>
                )}
                <a
                  href={whatsappLink(
                    `Halo, saya ingin menanyakan pengembalian ${returnCode(
                      ret.id,
                    )} untuk pesanan ${orderCode(order.id)}.`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  Hubungi Petugas via WhatsApp
                </a>
                <Link
                  href="/pesanan"
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Kembali ke Riwayat Pesanan
                </Link>
              </div>

              <section className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-sm font-bold text-slate-900">
                  Layanan {site.school}
                </p>
                <p className="mt-1 text-xs text-slate-500">{site.address}</p>
                <p className="mt-1 text-xs text-slate-500">
                  WhatsApp: {site.whatsapp.display}
                </p>
              </section>
            </aside>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-slate-900">{value}</dd>
    </div>
  );
}
