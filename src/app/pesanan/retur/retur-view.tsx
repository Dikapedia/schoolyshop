"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { inter } from "@/lib/fonts";
import SiteHeader from "@/components/shop/SiteHeader";
import SiteFooter from "@/components/shop/SiteFooter";
import ProductImage from "@/components/shop/ProductImage";
import { formatRupiah } from "@/lib/format";
import { resolveImageUrl } from "@/lib/image-url";
import { site } from "@/lib/site";
import { useSession } from "@/api/auth";
import { getApiErrorMessage } from "@/api/errors";
import {
  getCustomerInvoice,
  getCustomerOrder,
  type CustomerInvoice,
  type CustomerOrder,
} from "@/api/customer/orders";
import { createReturn, uploadReturnPhoto } from "@/api/returns";

const REASONS = [
  {
    value: "Barang rusak atau cacat",
    hint: "Kesalahan unit / cacat jahitan",
  },
  {
    value: "Produk tidak sesuai pesanan",
    hint: "Salah varian warna / ukuran / kirim",
  },
  {
    value: "Jumlah barang kurang",
    hint: "Ada item paket yang tertinggal",
  },
  {
    value: "Salah memilih ukuran",
    hint: "Tukar size sesuai panduan",
  },
] as const;

const MAX_PHOTOS = 5;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_NOTE = 400;

type PhotoDraft = { file: File; url: string };

function orderCode(id: number): string {
  return `#${String(id).padStart(6, "0")}`;
}

export default function ReturPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const session = useSession();
  const orderId = Number(searchParams.get("id") ?? "");
  const validOrderId = Number.isFinite(orderId) && orderId > 0;

  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [invoice, setInvoice] = useState<CustomerInvoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Record<number, number>>({});
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState<PhotoDraft[]>([]);
  const [photoError, setPhotoError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const photosRef = useRef<PhotoDraft[]>([]);

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  useEffect(() => {
    return () => {
      photosRef.current.forEach((photo) => URL.revokeObjectURL(photo.url));
    };
  }, []);

  useEffect(() => {
    if (!session) {
      router.replace("/login?next=/pesanan/retur");
      return;
    }
    if (!validOrderId) return;

    let active = true;
    Promise.all([
      getCustomerOrder(orderId),
      getCustomerInvoice(orderId).catch(() => null),
    ])
      .then(([found, inv]) => {
        if (!active) return;
        setOrder(found);
        setInvoice(inv);
      })
      .catch((cause: unknown) => {
        if (active) setError(getApiErrorMessage(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [session, router, orderId, validOrderId]);

  const selectedItems = useMemo(() => {
    if (!order) return [];
    return order.items.filter((item) => selected[item.id]);
  }, [order, selected]);

  const subtotal = selectedItems.reduce(
    (sum, item) => sum + item.unitPrice * (selected[item.id] ?? 0),
    0,
  );
  const totalQty = selectedItems.reduce(
    (sum, item) => sum + (selected[item.id] ?? 0),
    0,
  );
  const sellerLabels = useMemo(() => {
    if (!order) return [];
    const labels = new Set(order.items.map((item) => item.seller.label));
    return Array.from(labels);
  }, [order]);

  function toggleItem(itemId: number) {
    setSelected((prev) => {
      const next = { ...prev };
      if (next[itemId]) {
        delete next[itemId];
      } else {
        next[itemId] = 1;
      }
      return next;
    });
  }

  function setItemQty(itemId: number, qty: number, max: number) {
    setSelected((prev) => ({
      ...prev,
      [itemId]: Math.min(max, Math.max(1, qty)),
    }));
  }

  function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;

    setPhotoError("");
    const next = [...photos];

    for (const file of Array.from(files)) {
      if (next.length >= MAX_PHOTOS) {
        setPhotoError(`Maksimal ${MAX_PHOTOS} foto.`);
        break;
      }
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        setPhotoError("Gunakan foto JPEG, PNG, atau WebP.");
        continue;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        setPhotoError("Ukuran setiap foto maksimal 5 MB.");
        continue;
      }
      next.push({ file, url: URL.createObjectURL(file) });
    }

    setPhotos(next);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function removePhoto(index: number) {
    setPhotos((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((_, position) => position !== index);
    });
  }

  async function handleSubmit() {
    if (!order) return;

    if (selectedItems.length === 0) {
      setError("Pilih setidaknya satu item untuk dikembalikan.");
      return;
    }
    if (!reason) {
      setError("Pilih alasan pengembalian.");
      return;
    }

    const composedReason = note.trim() ? `${reason} - ${note.trim()}` : reason;
    if (composedReason.length > 500) {
      setError("Alasan pengembalian maksimal 500 karakter.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const created = await createReturn({
        orderId: order.id,
        items: selectedItems.map((item) => ({
          orderItemId: item.id,
          qty: selected[item.id] ?? 1,
          reason: composedReason,
        })),
      });

      if (photos.length > 0) {
        await uploadReturnPhoto(
          Number(created.id),
          photos.map((photo) => photo.file),
        );
      }

      router.push(`/pesanan/status-pengembalian/${created.id}`);
    } catch (cause: unknown) {
      setError(
        getApiErrorMessage(cause, "Gagal menyimpan permintaan pengembalian."),
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (!session) return null;

  if (validOrderId && loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-slate-500">
        Memuat...
      </div>
    );
  }

  if (!validOrderId || !order) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-slate-500">
        <p>{!validOrderId ? "ID pesanan tidak diberikan." : error || "Pesanan tidak ditemukan."}</p>
        <Link
          href="/pesanan"
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Kembali ke Riwayat Pesanan
        </Link>
      </div>
    );
  }

  const canSubmit = selectedItems.length > 0 && Boolean(reason) && !submitting;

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
            <span className="font-medium text-slate-700">Ajukan Pengembalian</span>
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
            <span className="rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700">
              Retur sesuai ketentuan
            </span>
          </div>

          <h1 className="mt-4 text-2xl font-bold text-slate-900">
            Ajukan Pengembalian
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Pilih item, isi alasan, dan lampirkan foto bukti untuk diproses Admin{" "}
            {site.school}.
          </p>

          <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="space-y-5">
              {/* 1. Pilih item */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      1. Pilih Item yang Dikembalikan
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Centang produk yang ingin diretur dan tentukan jumlahnya.
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700">
                    {selectedItems.length} Item Dipilih
                  </span>
                </div>

                <ul className="mt-4 space-y-3">
                  {order.items.map((item) => {
                    const checked = Boolean(selected[item.id]);
                    const qty = selected[item.id] ?? 1;
                    const image = resolveImageUrl(item.productImage);

                    return (
                      <li key={item.id}>
                        <label
                          className={`flex cursor-pointer gap-3 rounded-xl border p-3 transition ${
                            checked
                              ? "border-blue-300 bg-blue-50/50"
                              : "border-slate-200 bg-white hover:border-slate-300"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleItem(item.id)}
                            className="mt-1 h-4 w-4 shrink-0 accent-blue-600"
                          />
                          <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                            <ProductImage
                              src={image}
                              alt={item.productName}
                              sizes="64px"
                              iconSize={22}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-slate-900">
                              {item.productName}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {item.variantSize
                                ? `Ukuran ${item.variantSize}`
                                : "All Size"}{" "}
                              • {item.seller.label}
                            </p>
                            <p className="mt-1 text-sm font-bold text-blue-600">
                              {formatRupiah(item.unitPrice)}{" "}
                              <span className="text-[11px] font-normal text-slate-400">
                                / unit
                              </span>
                            </p>
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] text-slate-500">
                                Dibeli: {item.qty} pcs • Maks: {item.qty}
                              </span>
                              {checked && (
                                <div
                                  className="flex items-center gap-2"
                                  onClick={(event) => event.preventDefault()}
                                >
                                  <button
                                    type="button"
                                    aria-label="Kurangi jumlah"
                                    onClick={() =>
                                      setItemQty(item.id, qty - 1, item.qty)
                                    }
                                    className="grid h-7 w-7 place-items-center rounded-md border border-slate-200 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50"
                                  >
                                    −
                                  </button>
                                  <span className="w-6 text-center text-sm font-semibold">
                                    {qty}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label="Tambah jumlah"
                                    onClick={() =>
                                      setItemQty(item.id, qty + 1, item.qty)
                                    }
                                    className="grid h-7 w-7 place-items-center rounded-md border border-slate-200 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50"
                                  >
                                    +
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </section>

              {/* 2. Alasan */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      2. Alasan Pengembalian
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Pilih satu alasan utama yang paling sesuai.
                    </p>
                  </div>
                  <span className="rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-600">
                    *Wajib Diisi
                  </span>
                </div>

                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {REASONS.map((option) => (
                    <label
                      key={option.value}
                      className={`flex cursor-pointer gap-2 rounded-xl border p-3 transition ${
                        reason === option.value
                          ? "border-blue-300 bg-blue-50/50"
                          : "border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <input
                        type="radio"
                        name="return-reason"
                        value={option.value}
                        checked={reason === option.value}
                        onChange={() => setReason(option.value)}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-blue-600"
                      />
                      <span>
                        <span className="block text-sm font-semibold text-slate-800">
                          {option.value}
                        </span>
                        <span className="block text-[11px] text-slate-500">
                          {option.hint}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>

                <div className="mt-4">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="return-note"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Keterangan Tambahan
                    </label>
                    <span className="text-[11px] text-slate-400">
                      {note.length}/{MAX_NOTE}
                    </span>
                  </div>
                  <textarea
                    id="return-note"
                    rows={3}
                    maxLength={MAX_NOTE}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="Jelaskan kondisi barang, mis. ada sobek kecil di bagian jahitan."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                  />
                </div>
              </section>

              {/* 3. Foto */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      3. Unggah Foto Bukti Fisik
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Foto membantu admin memverifikasi kondisi barang.
                    </p>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    Maks. {MAX_PHOTOS} foto
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap gap-3">
                  {photos.map((photo, index) => (
                    <div
                      key={photo.url}
                      className="relative w-28 rounded-xl border border-slate-200 bg-slate-50 p-2"
                    >
                      <button
                        type="button"
                        aria-label={`Hapus ${photo.file.name}`}
                        onClick={() => removePhoto(index)}
                        className="absolute -right-2 -top-2 grid h-5 w-5 place-items-center rounded-full bg-red-500 text-xs font-bold text-white"
                      >
                        ×
                      </button>
                      <div className="relative h-16 w-full overflow-hidden rounded-lg bg-white">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={photo.url}
                          alt={photo.file.name}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <p className="mt-1 truncate text-[11px] font-medium text-slate-700">
                        {photo.file.name}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {(photo.file.size / (1024 * 1024)).toFixed(1)} MB • Selesai
                      </p>
                    </div>
                  ))}

                  {photos.length < MAX_PHOTOS && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="grid h-28 w-28 place-items-center rounded-xl border border-dashed border-slate-300 bg-white px-2 text-center text-[11px] font-semibold text-slate-500 transition hover:border-blue-400 hover:text-blue-600"
                    >
                      <span>
                        + Tambah Foto
                        <span className="mt-0.5 block text-[10px] font-normal text-slate-400">
                          Maks {MAX_PHOTOS}
                        </span>
                      </span>
                    </button>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="hidden"
                  onChange={(event) => handleFiles(event.target.files)}
                />
                {photoError && (
                  <p className="mt-2 text-[11px] text-red-600">{photoError}</p>
                )}
                <p className="mt-2 text-[11px] text-slate-400">
                  JPG, PNG, atau WebP. Maksimal 5 MB per foto.
                </p>
              </section>

              {/* Biaya */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-start gap-3 rounded-xl bg-blue-50 px-4 py-3 text-xs text-blue-800">
                  <svg
                    className="mt-0.5 h-4 w-4 shrink-0"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M3 7h11v10H3zM14 10h4l3 3v4h-7zM6.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM17.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z"
                    />
                  </svg>
                  <p>
                    Biaya pengiriman retur ditentukan Admin {site.school} setelah
                    pengajuan diperiksa. Total refund final akan diinformasikan di
                    halaman status pengembalian.
                  </p>
                </div>

                <dl className="mt-4 space-y-2 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-600">Harga barang yang dikembalikan</dt>
                    <dd className="font-semibold text-slate-900">
                      {formatRupiah(subtotal)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-600">Estimasi ongkir retur</dt>
                    <dd className="text-slate-500">Ditentukan admin</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2">
                    <dt className="font-semibold text-slate-900">
                      Estimasi dana bersih
                    </dt>
                    <dd className="font-bold text-blue-600">
                      {formatRupiah(subtotal)}
                    </dd>
                  </div>
                </dl>
              </section>
            </div>

            {/* Ringkasan */}
            <aside className="h-fit space-y-4 lg:sticky lg:top-24">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center gap-2">
                  <svg
                    className="h-5 w-5 text-blue-600"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M9 12h6m-6 4h6M9 8h6M6 3h9l3 3v15H6z"
                    />
                  </svg>
                  <h2 className="text-base font-bold text-slate-900">
                    Ringkasan Pengajuan
                  </h2>
                </div>

                <dl className="mt-4 space-y-2 text-sm">
                  <SummaryRow label="Kode Pesanan" value={orderCode(order.id)} />
                  <SummaryRow
                    label="Nomor Faktur"
                    value={invoice?.invoiceNumber ?? "-"}
                  />
                  <SummaryRow
                    label="Penjual"
                    value={sellerLabels.join(", ") || "-"}
                  />
                  <SummaryRow
                    label="Item Dipilih"
                    value={`${selectedItems.length} produk (${totalQty} pcs)`}
                  />
                  <SummaryRow
                    label="Subtotal Retur"
                    value={formatRupiah(subtotal)}
                  />
                  <SummaryRow
                    label="Biaya Kirim Retur"
                    value="Ditentukan admin"
                  />
                </dl>

                <div className="mt-4 rounded-xl bg-blue-50 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-blue-700">
                    Total Estimasi Refund
                  </p>
                  <p className="mt-1 text-2xl font-bold text-blue-700">
                    {formatRupiah(subtotal)}
                  </p>
                  <p className="mt-1 text-[10px] leading-relaxed text-blue-600">
                    Belum termasuk penyesuaian ongkir retur.
                  </p>
                </div>

                {error && (
                  <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-[11px] text-red-700">
                    {error}
                  </p>
                )}

                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={!canSubmit}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? "Mengirim..." : "Kirim Pengajuan Pengembalian"}
                </button>
                <button
                  type="button"
                  onClick={() => router.push("/pesanan")}
                  className="mt-2 w-full rounded-lg border border-slate-200 bg-white py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Batalkan & Kembali
                </button>

                <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                  Pengajuan akan diperiksa Admin {site.school}. Pantau statusnya di
                  halaman Status Pengembalian.
                </p>
              </div>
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
