"use client";

import { Fragment } from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink, Printer } from "lucide-react";
import { formatCurrency, formatDate, roundToPaise } from "@/lib/utils";
import { amountInWordsINR } from "@/lib/tax/amount-in-words";
import { computeGstSplit, isIntraStateTaxSplit } from "@/lib/tax/gst-split";
import { resolveGstStateInfo } from "@/lib/tax/state-codes";
import { getFallbackSellerInfo, type SellerInvoiceInfo } from "@/lib/tax/seller-config";

export interface InvoicePartyAddress {
  name: string;
  subName: string | null;
  businessName?: string | null;
  address: string;
  city: string;
  state: string;
  pincode: string;
  gstNumber: string | null;
  phone: string;
}

export interface InvoiceLineItem {
  quantity: number;
  unitPrice: number;
  gstRate: number;
  gstAmount: number;
  total: number;
  isSchemeItem: boolean;
  schemeDiscountAmount: number;
  variantLabel?: string | null;
  variantSku?: string | null;
  product: {
    name: string;
    partNumber: string;
    sku: string;
    hsnCode?: string | null;
    countryOfOrigin?: string | null;
    packageWeight?: number | null;
    brand?: string | null;
  };
}

export interface InvoiceViewData {
  id: string;
  invoiceNumber: string;
  issuedAt: string;
  dueDate?: string | null;
  channel?: "B2B" | "B2C" | string;
  subtotal: number;
  gstAmount: number;
  grandTotal: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  placeOfSupply: string | null;
  buyerGstin?: string | null;
  billTo: InvoicePartyAddress;
  shipTo?: {
    name: string;
    address: string;
    city: string;
    state: string;
    pincode: string;
    phone: string;
  } | null;
  order: {
    id?: string;
    orderNumber: string;
    channel?: "B2B" | "B2C" | string;
    paymentType: string;
    paymentStatus?: string;
    amountPaid: number;
    amountDue: number;
    shippingCost?: number;
    duesCollected?: number;
    transactionRef?: string | null;
    items: InvoiceLineItem[];
  };
}

interface InvoiceViewProps {
  invoice: InvoiceViewData;
  seller?: SellerInvoiceInfo;
  orderHref?: string;
  backHref?: string;
  backLabel?: string;
}

const PAYMENT_STATUS_BADGE: Record<string, { label: string; className: string }> = {
  PAID: { label: "PAID", className: "bg-emerald-50 text-emerald-800 border-emerald-300" },
  PARTIAL: { label: "PARTIAL", className: "bg-amber-50 text-amber-800 border-amber-300" },
  PENDING: { label: "PENDING", className: "bg-amber-50 text-amber-800 border-amber-300" },
  REFUNDED: { label: "REFUNDED", className: "bg-purple-50 text-purple-800 border-purple-300" },
  FAILED: { label: "FAILED", className: "bg-red-50 text-red-800 border-red-300" },
};

function formatPaymentMode(paymentType: string): string {
  switch (paymentType) {
    case "FULL_100":
      return "Full Payment (Prepaid)";
    case "ADVANCE_20":
      return "20% Advance + 80% Balance on Delivery";
    case "COD":
      return "Cash on Delivery (COD)";
    default:
      return paymentType;
  }
}

function normalizeComparable(val: string | null | undefined): string {
  return (val ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function isSameShippingAddress(
  billTo: InvoicePartyAddress,
  shipTo?: InvoiceViewData["shipTo"]
): boolean {
  if (!shipTo) return true;
  if (!shipTo.address && !shipTo.city && !shipTo.state && !shipTo.pincode) return true;
  return (
    normalizeComparable(billTo.address) === normalizeComparable(shipTo.address) &&
    normalizeComparable(billTo.city) === normalizeComparable(shipTo.city) &&
    normalizeComparable(billTo.state) === normalizeComparable(shipTo.state) &&
    normalizeComparable(billTo.pincode) === normalizeComparable(shipTo.pincode)
  );
}

export function InvoiceView({
  invoice,
  seller: sellerProp,
  orderHref,
  backHref,
  backLabel = "Back to Invoices",
}: InvoiceViewProps) {
  const seller = sellerProp ?? getFallbackSellerInfo();

  const handlePrint = () => {
    window.print();
  };

  const channel = invoice.channel ?? invoice.order.channel ?? "B2B";
  const isB2C = channel === "B2C";

  // Derive payment status badge if not explicitly passed
  const derivedPaymentStatus =
    invoice.order.paymentStatus ??
    (invoice.order.amountDue <= 0 ? "PAID" : invoice.order.amountPaid > 0 ? "PARTIAL" : "PENDING");
  const statusStyle =
    PAYMENT_STATUS_BADGE[derivedPaymentStatus] ?? {
      label: derivedPaymentStatus,
      className: "bg-neutral-100 text-neutral-800 border-neutral-300",
    };

  const billToState = resolveGstStateInfo(invoice.billTo.state, invoice.billTo.gstNumber);
  const shipAddress = invoice.shipTo && invoice.shipTo.address
    ? invoice.shipTo
    : {
        name: invoice.billTo.name,
        address: invoice.billTo.address,
        city: invoice.billTo.city,
        state: invoice.billTo.state,
        pincode: invoice.billTo.pincode,
        phone: invoice.billTo.phone,
      };
  const sameAsBilling = isSameShippingAddress(invoice.billTo, invoice.shipTo);
  const shipToState = resolveGstStateInfo(shipAddress.state);
  const placeOfSupplySource =
    invoice.placeOfSupply || shipAddress.state || invoice.billTo.state;
  const placeOfSupplyInfo = resolveGstStateInfo(
    placeOfSupplySource,
    invoice.billTo.gstNumber
  );

  const intraState = isIntraStateTaxSplit({
    cgstAmount: invoice.cgstAmount,
    sgstAmount: invoice.sgstAmount,
    igstAmount: invoice.igstAmount,
    placeOfSupply: placeOfSupplySource,
    sellerState: seller.stateCode || seller.stateName,
  });

  // Legacy invoices created before cgstAmount/sgstAmount/igstAmount were persisted
  // carry only gstAmount; derive the split from placeOfSupply so totals reconcile.
  const hasStoredSplit =
    invoice.cgstAmount > 0 || invoice.sgstAmount > 0 || invoice.igstAmount > 0;
  let displayCgst = invoice.cgstAmount;
  let displaySgst = invoice.sgstAmount;
  let displayIgst = invoice.igstAmount;
  if (!hasStoredSplit && invoice.gstAmount > 0) {
    try {
      const derived = computeGstSplit({
        placeOfSupply: placeOfSupplySource,
        buyerGstin: invoice.billTo.gstNumber,
        sellerState: seller.stateCode || seller.stateName,
        gstAmount: invoice.gstAmount,
      });
      displayCgst = derived.cgstAmount;
      displaySgst = derived.sgstAmount;
      displayIgst = derived.igstAmount;
    } catch {
      if (intraState) {
        displayCgst = roundToPaise(invoice.gstAmount / 2);
        displaySgst = roundToPaise(invoice.gstAmount - displayCgst);
        displayIgst = 0;
      } else {
        displayCgst = 0;
        displaySgst = 0;
        displayIgst = roundToPaise(invoice.gstAmount);
      }
    }
  }

  const shippingCost = roundToPaise(invoice.order.shippingCost ?? 0);
  const duesCollected = roundToPaise(invoice.order.duesCollected ?? 0);

  // Compute normalized line items so B2C inclusive MRP and B2B ex-GST rates
  // both reconcile cleanly with Subtotal (Taxable Value) and Grand Total.
  const computedLines = invoice.order.items.map((item) => {
    const hsnCode = item.product.hsnCode?.trim() || "8708";
    if (item.isSchemeItem) {
      const grossTaxable = roundToPaise(item.unitPrice * item.quantity);
      return {
        item,
        hsnCode,
        rateExclTax: item.unitPrice,
        taxableValue: grossTaxable,
        gstAmount: 0,
        totalInclTax: grossTaxable,
      };
    }

    if (isB2C) {
      const taxableValue = roundToPaise(item.total - item.gstAmount);
      const rateExclTax =
        item.quantity > 0
          ? roundToPaise(taxableValue / item.quantity)
          : roundToPaise(item.unitPrice / (1 + item.gstRate / 100));
      return {
        item,
        hsnCode,
        rateExclTax,
        taxableValue,
        gstAmount: item.gstAmount,
        totalInclTax: item.total,
      };
    }

    const taxableValue = roundToPaise(item.unitPrice * item.quantity);
    return {
      item,
      hsnCode,
      rateExclTax: item.unitPrice,
      taxableValue,
      gstAmount: item.gstAmount,
      totalInclTax: item.total,
    };
  });

  const totalQty = invoice.order.items.reduce((sum, item) => sum + item.quantity, 0);
  const lineItemsTotal = roundToPaise(invoice.subtotal + invoice.gstAmount);

  // Derive uniform GST rate label if all non-scheme items share one rate
  const nonSchemeRates = Array.from(
    new Set(invoice.order.items.filter((i) => !i.isSchemeItem).map((i) => i.gstRate))
  );
  const uniformGstRate = nonSchemeRates.length === 1 ? nonSchemeRates[0] : null;

  return (
    <div className="max-w-5xl mx-auto">
      {/* Screen-only Action Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 print:hidden no-print">
        <div>
          {backHref && (
            <Link
              href={backHref}
              className="inline-flex items-center gap-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] text-sm mb-2 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              {backLabel}
            </Link>
          )}
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-black text-[var(--text-primary)] tracking-tight font-mono">
              {invoice.invoiceNumber}
            </h1>
            <span
              className={`text-12 font-bold uppercase px-2.5 py-0.5 rounded-sm border ${statusStyle.className}`}
            >
              {statusStyle.label}
            </span>
          </div>
          <p className="text-[var(--text-muted)] text-sm mt-0.5">
            Issued on {formatDate(invoice.issuedAt)} · Order {invoice.order.orderNumber}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {orderHref && (
            <Link
              href={orderHref}
              className="inline-flex items-center gap-2 px-4 py-2.5 glass border border-[var(--border-color)] hover:border-red-600/50 text-[var(--text-primary)] font-semibold text-sm rounded-sm transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              View Order
            </Link>
          )}
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold px-4 py-2.5 rounded-sm transition-colors text-sm shadow-sm cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* Audit-Ready A4 GST Tax Invoice Sheet */}
      <article className="invoice-sheet bg-white text-neutral-900 border border-neutral-900 shadow-sm print:shadow-none print:border-neutral-900">
        {/* Top MotoXPlus Accent Bar */}
        <div className="h-1.5 bg-[#DC2626] w-full print-exact" />

        {/* 1. Company Masthead & Invoice Meta */}
        <header className="grid grid-cols-1 md:grid-cols-12 border-b border-neutral-900">
          {/* Seller Identity (Left) */}
          <div className="md:col-span-7 p-5 md:border-r border-b md:border-b-0 border-neutral-900 flex items-start gap-4">
            <div className="w-16 h-16 flex-shrink-0 border border-neutral-300 bg-white p-1.5 flex items-center justify-center">
              {/* Native img ensures immediate rendering during window.print() */}
              <img
                src="/motoxplus/logo.png"
                alt="MOTOXPLUS"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-bold uppercase tracking-widest text-[#DC2626]">
                Registered Supplier
              </div>
              <h2 className="text-base md:text-lg font-black uppercase tracking-tight text-neutral-950 leading-snug mt-0.5">
                {seller.legalName}
              </h2>
              <p className="text-xs text-neutral-700 leading-relaxed mt-1">
                {seller.address}
              </p>
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs">
                <div>
                  <span className="text-neutral-500 font-medium">GSTIN: </span>
                  <span className="font-mono font-bold text-neutral-950">{seller.gstin}</span>
                </div>
                <div>
                  <span className="text-neutral-500 font-medium">State: </span>
                  <span className="font-semibold text-neutral-950">
                    {seller.stateName} ({seller.stateCode})
                  </span>
                </div>
                <div>
                  <span className="text-neutral-500 font-medium">Reg. Type: </span>
                  <span className="font-semibold text-neutral-900">{seller.registrationType}</span>
                </div>
                <div>
                  <span className="text-neutral-500 font-medium">Phone: </span>
                  <span className="font-semibold text-neutral-900 tabular-nums">{seller.phone}</span>
                </div>
                <div className="sm:col-span-2 text-neutral-700">
                  <span className="text-neutral-500 font-medium">Email: </span>
                  <span>{seller.email}</span>
                  <span className="mx-1.5 text-neutral-400">|</span>
                  <span className="text-neutral-500 font-medium">Website: </span>
                  <span>{seller.website}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Tax Invoice Title & Metadata (Right) */}
          <div className="md:col-span-5 p-5 bg-neutral-50/70 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-neutral-300">
              <div>
                <span className="inline-block bg-neutral-950 text-white text-xs font-black tracking-widest uppercase px-2.5 py-1 print-exact">
                  TAX INVOICE
                </span>
                <div className="text-[11px] text-neutral-500 mt-1">
                  Original for Recipient
                </div>
              </div>
              <span
                className={`text-[11px] font-bold uppercase px-2 py-0.5 border ${statusStyle.className}`}
              >
                {statusStyle.label}
              </span>
            </div>

            <dl className="mt-3 space-y-1.5 text-xs">
              <div className="flex justify-between gap-3">
                <dt className="text-neutral-500 font-medium">Invoice No.</dt>
                <dd className="font-mono font-bold text-neutral-950 text-right">
                  {invoice.invoiceNumber}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-neutral-500 font-medium">Invoice Date</dt>
                <dd className="font-semibold text-neutral-900 text-right tabular-nums">
                  {formatDate(invoice.issuedAt)}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-neutral-500 font-medium">Order No.</dt>
                <dd className="font-mono font-semibold text-neutral-900 text-right">
                  {invoice.order.orderNumber}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-neutral-500 font-medium">Reverse Charge</dt>
                <dd className="font-semibold text-neutral-900 text-right">No</dd>
              </div>
            </dl>
          </div>
        </header>

        {/* 2. Billing, Shipping & Place of Supply Grid */}
        <section className="grid grid-cols-1 md:grid-cols-2 border-b border-neutral-900">
          {/* Billed To */}
          <div className="p-5 md:border-r border-b md:border-b-0 border-neutral-900">
            <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 mb-2 pb-1 border-b border-neutral-200">
              Details of Receiver (Billed To)
            </div>
            <div className="text-sm font-bold text-neutral-950">{invoice.billTo.name}</div>
            {(invoice.billTo.businessName || invoice.billTo.subName) && (
              <div className="text-xs font-semibold text-neutral-700 mt-0.5">
                {invoice.billTo.businessName
                  ? `Trade / Business Name: ${invoice.billTo.businessName}`
                  : invoice.billTo.subName}
              </div>
            )}
            <div className="text-xs text-neutral-700 mt-1.5 leading-relaxed">
              {invoice.billTo.address && <div>{invoice.billTo.address}</div>}
              <div>
                {[invoice.billTo.city, invoice.billTo.state]
                  .filter(Boolean)
                  .join(", ")}
                {invoice.billTo.pincode ? ` - ${invoice.billTo.pincode}` : ""}
              </div>
            </div>
            <div className="mt-2.5 space-y-1 text-xs">
              <div>
                <span className="text-neutral-500 font-medium">Customer GSTIN: </span>
                {invoice.billTo.gstNumber ? (
                  <span className="font-mono font-bold text-neutral-950">
                    {invoice.billTo.gstNumber}
                  </span>
                ) : (
                  <span className="font-semibold text-neutral-700">Unregistered / Not Provided</span>
                )}
              </div>
              <div>
                <span className="text-neutral-500 font-medium">State &amp; Code: </span>
                <span className="font-semibold text-neutral-900">{billToState.formatted}</span>
              </div>
              {invoice.billTo.phone && (
                <div>
                  <span className="text-neutral-500 font-medium">Phone: </span>
                  <span className="text-neutral-900 tabular-nums">{invoice.billTo.phone}</span>
                </div>
              )}
            </div>
          </div>

          {/* Shipped To & Place of Supply */}
          <div className="p-5 flex flex-col justify-between">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 mb-2 pb-1 border-b border-neutral-200">
                Details of Consignee (Shipped To)
              </div>
              {sameAsBilling ? (
                <div className="text-xs text-neutral-700 leading-relaxed">
                  <div className="font-semibold text-neutral-900 mb-1">
                    Same as Billing Address
                  </div>
                  {shipAddress.address && <div>{shipAddress.address}</div>}
                  <div>
                    {[shipAddress.city, shipAddress.state].filter(Boolean).join(", ")}
                    {shipAddress.pincode ? ` - ${shipAddress.pincode}` : ""}
                  </div>
                  <div className="mt-1.5">
                    <span className="text-neutral-500 font-medium">State &amp; Code: </span>
                    <span className="font-semibold text-neutral-900">{shipToState.formatted}</span>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-neutral-700 leading-relaxed">
                  <div className="text-sm font-bold text-neutral-950">{shipAddress.name}</div>
                  {shipAddress.address && <div className="mt-1">{shipAddress.address}</div>}
                  <div>
                    {[shipAddress.city, shipAddress.state].filter(Boolean).join(", ")}
                    {shipAddress.pincode ? ` - ${shipAddress.pincode}` : ""}
                  </div>
                  <div className="mt-2 space-y-1">
                    <div>
                      <span className="text-neutral-500 font-medium">State &amp; Code: </span>
                      <span className="font-semibold text-neutral-900">{shipToState.formatted}</span>
                    </div>
                    {shipAddress.phone && (
                      <div>
                        <span className="text-neutral-500 font-medium">Phone: </span>
                        <span className="text-neutral-900 tabular-nums">{shipAddress.phone}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-neutral-200 flex items-center justify-between gap-2 bg-neutral-50 px-3 py-2 border border-neutral-200">
              <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                Place of Supply
              </span>
              <span className="text-xs font-bold text-neutral-950">
                {placeOfSupplyInfo.formatted}
              </span>
            </div>
          </div>
        </section>

        {/* 3. GST-Compliant Line Items Table */}
        <section className="border-b border-neutral-900 overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-neutral-950 text-white print-exact">
                <th className="py-2.5 px-2.5 text-left font-bold border-r border-neutral-700 w-9">#</th>
                <th className="py-2.5 px-3 text-left font-bold border-r border-neutral-700">
                  Item Description &amp; Part No.
                </th>
                <th className="py-2.5 px-2.5 text-center font-bold border-r border-neutral-700 whitespace-nowrap">
                  HSN/SAC
                </th>
                <th className="py-2.5 px-2.5 text-right font-bold border-r border-neutral-700 w-12">
                  Qty
                </th>
                <th className="py-2.5 px-2.5 text-right font-bold border-r border-neutral-700 whitespace-nowrap">
                  Rate (Excl. Tax)
                </th>
                <th className="py-2.5 px-2.5 text-right font-bold border-r border-neutral-700 whitespace-nowrap">
                  Taxable Value
                </th>
                <th className="py-2.5 px-2 text-right font-bold border-r border-neutral-700 whitespace-nowrap">
                  GST %
                </th>
                <th className="py-2.5 px-2.5 text-right font-bold border-r border-neutral-700 whitespace-nowrap">
                  GST Amount
                </th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">
                  Total (Incl. Tax)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-300">
              {computedLines.map(({ item, hsnCode, rateExclTax, taxableValue, gstAmount, totalInclTax }, idx) => (
                <Fragment key={`${item.product.partNumber}-${idx}`}>
                  <tr className="hover:bg-neutral-50/70">
                    <td className="py-2.5 px-2.5 text-neutral-600 align-top border-r border-neutral-200 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 align-top border-r border-neutral-200">
                      <div className="font-semibold text-neutral-950 leading-snug">
                        {item.product.name}
                      </div>
                      <div className="text-[11px] text-neutral-600 mt-0.5 font-mono">
                        Part No: {item.product.partNumber}
                        {item.variantLabel ? ` · ${item.variantLabel}` : ""}
                      </div>
                      {item.product.countryOfOrigin && (
                        <div className="text-[10px] text-neutral-500 mt-0.5">
                          Country of Origin: {item.product.countryOfOrigin}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 text-center font-mono text-neutral-800 align-top border-r border-neutral-200">
                      {hsnCode}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-neutral-900 align-top border-r border-neutral-200 tabular-nums">
                      {item.quantity}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-neutral-900 align-top border-r border-neutral-200 tabular-nums whitespace-nowrap">
                      {formatCurrency(rateExclTax)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-neutral-900 align-top border-r border-neutral-200 tabular-nums whitespace-nowrap">
                      {formatCurrency(taxableValue)}
                    </td>
                    <td className="py-2.5 px-2 text-right text-neutral-800 align-top border-r border-neutral-200 tabular-nums">
                      {item.isSchemeItem ? "0%" : `${item.gstRate}%`}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-neutral-900 align-top border-r border-neutral-200 tabular-nums whitespace-nowrap">
                      {formatCurrency(gstAmount)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-neutral-950 align-top tabular-nums whitespace-nowrap">
                      {formatCurrency(totalInclTax)}
                    </td>
                  </tr>
                  {item.isSchemeItem && (
                    <tr className="bg-amber-50/50">
                      <td className="py-2 px-2.5 border-r border-neutral-200" />
                      <td colSpan={4} className="py-2 px-3 text-right text-amber-900 italic font-medium border-r border-neutral-200">
                        Less: Scheme Discount (100% GST Benefit — Sec. 15(3))
                      </td>
                      <td className="py-2 px-2.5 text-right text-amber-900 font-semibold border-r border-neutral-200 tabular-nums whitespace-nowrap">
                        -{formatCurrency(item.schemeDiscountAmount)}
                      </td>
                      <td className="py-2 px-2 border-r border-neutral-200" />
                      <td className="py-2 px-2.5 text-right text-amber-900 border-r border-neutral-200 tabular-nums">
                        {formatCurrency(0)}
                      </td>
                      <td className="py-2 px-3 text-right text-amber-900 font-bold tabular-nums whitespace-nowrap">
                        -{formatCurrency(item.schemeDiscountAmount)}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-neutral-900 bg-neutral-100 font-bold text-neutral-950">
                <td colSpan={3} className="py-2 px-3 text-right border-r border-neutral-300 uppercase text-[11px] tracking-wider">
                  Items Total
                </td>
                <td className="py-2 px-2.5 text-right border-r border-neutral-300 tabular-nums">
                  {totalQty}
                </td>
                <td className="py-2 px-2.5 border-r border-neutral-300" />
                <td className="py-2 px-2.5 text-right border-r border-neutral-300 tabular-nums whitespace-nowrap">
                  {formatCurrency(invoice.subtotal)}
                </td>
                <td className="py-2 px-2 border-r border-neutral-300" />
                <td className="py-2 px-2.5 text-right border-r border-neutral-300 tabular-nums whitespace-nowrap">
                  {formatCurrency(invoice.gstAmount)}
                </td>
                <td className="py-2 px-3 text-right tabular-nums whitespace-nowrap">
                  {formatCurrency(lineItemsTotal)}
                </td>
              </tr>
            </tfoot>
          </table>
        </section>

        {/* 4. Tax Summary, Totals & Amount in Words */}
        <section className="grid grid-cols-1 md:grid-cols-12 border-b border-neutral-900">
          {/* Left: Amount in Words, Payment Summary & Declaration */}
          <div className="md:col-span-7 p-5 md:border-r border-b md:border-b-0 border-neutral-900 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              {/* Amount Chargeable in Words */}
              <div className="bg-neutral-50 border border-neutral-300 p-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                  Amount Chargeable (in words)
                </div>
                <div className="text-xs font-bold text-neutral-950 mt-1">
                  {amountInWordsINR(invoice.grandTotal)}
                </div>
              </div>

              {/* Payment Summary */}
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 mb-2">
                  Payment Summary
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs border border-neutral-200 p-3">
                  <div className="text-neutral-600">Payment Mode</div>
                  <div className="font-semibold text-neutral-950 text-right">
                    {formatPaymentMode(invoice.order.paymentType)}
                  </div>
                  <div className="text-neutral-600">Amount Paid</div>
                  <div className="font-semibold text-emerald-700 text-right tabular-nums">
                    {formatCurrency(invoice.order.amountPaid)}
                  </div>
                  <div className="text-neutral-600">Balance Due</div>
                  <div
                    className={`font-semibold text-right tabular-nums ${
                      invoice.order.amountDue > 0 ? "text-[#DC2626]" : "text-neutral-900"
                    }`}
                  >
                    {formatCurrency(invoice.order.amountDue)}
                  </div>
                  {invoice.order.transactionRef && (
                    <>
                      <div className="text-neutral-600">Transaction Ref</div>
                      <div className="font-mono font-semibold text-neutral-950 text-right break-all">
                        {invoice.order.transactionRef}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* GST Declaration */}
            <div className="pt-2 border-t border-neutral-200">
              <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                Declaration
              </div>
              <p className="text-[11px] text-neutral-700 leading-relaxed">
                We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.
              </p>
            </div>
          </div>

          {/* Right: Totals Box */}
          <div className="md:col-span-5 flex flex-col justify-between bg-neutral-50/40">
            <div className="p-5 space-y-2.5 text-xs">
              <div className="flex justify-between gap-4">
                <span className="text-neutral-600 font-medium">Taxable Subtotal</span>
                <span className="font-semibold text-neutral-950 tabular-nums">
                  {formatCurrency(invoice.subtotal)}
                </span>
              </div>

              {intraState ? (
                <>
                  <div className="flex justify-between gap-4">
                    <span className="text-neutral-600 font-medium">
                      CGST{uniformGstRate !== null ? ` (${uniformGstRate / 2}%)` : ""}
                    </span>
                    <span className="font-semibold text-neutral-900 tabular-nums">
                      {formatCurrency(displayCgst)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-neutral-600 font-medium">
                      SGST{uniformGstRate !== null ? ` (${uniformGstRate / 2}%)` : ""}
                    </span>
                    <span className="font-semibold text-neutral-900 tabular-nums">
                      {formatCurrency(displaySgst)}
                    </span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between gap-4">
                  <span className="text-neutral-600 font-medium">
                    IGST{uniformGstRate !== null ? ` (${uniformGstRate}%)` : ""}
                  </span>
                  <span className="font-semibold text-neutral-900 tabular-nums">
                    {formatCurrency(displayIgst)}
                  </span>
                </div>
              )}

              <div className="flex justify-between gap-4 pt-2 border-t border-neutral-200">
                <div>
                  <div className="text-neutral-600 font-medium">Shipping &amp; Handling</div>
                  <div className="text-[10px] text-neutral-500">
                    {shippingCost > 0
                      ? "Freight / Courier (incl. GST if applicable)"
                      : "Free Delivery"}
                  </div>
                </div>
                <span className="font-semibold text-neutral-900 tabular-nums">
                  {formatCurrency(shippingCost)}
                </span>
              </div>

              {duesCollected > 0 && (
                <div className="flex justify-between gap-4">
                  <span className="text-neutral-600 font-medium">Previous Dues Settled</span>
                  <span className="font-semibold text-neutral-900 tabular-nums">
                    {formatCurrency(duesCollected)}
                  </span>
                </div>
              )}
            </div>

            {/* Grand Total Highlight */}
            <div className="bg-neutral-950 text-white px-5 py-3.5 border-t-2 border-[#DC2626] flex items-center justify-between gap-4 print-exact">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider">Grand Total</div>
                <div className="text-[10px] text-neutral-300">Inclusive of all taxes</div>
              </div>
              <div className="text-lg font-black tabular-nums">
                {formatCurrency(invoice.grandTotal)}
              </div>
            </div>
          </div>
        </section>

        {/* 5. Footer & Authorized Signatory */}
        <footer className="grid grid-cols-1 md:grid-cols-12">
          <div className="md:col-span-7 p-5 flex flex-col justify-end md:border-r border-b md:border-b-0 border-neutral-900">
            <p className="text-[11px] font-semibold text-neutral-800">
              Subject to New Delhi Jurisdiction. This is a computer-generated Tax Invoice.
            </p>
          </div>
          <div className="md:col-span-5 p-5 flex flex-col justify-between items-end text-right min-h-[110px]">
            <div className="text-xs font-bold text-neutral-950 uppercase">
              For {seller.legalName}
            </div>
            <div className="my-3 px-3 py-1 border border-dashed border-neutral-300 text-[10px] font-mono uppercase tracking-wider text-neutral-500">
              Digitally Verified Tax Invoice
            </div>
            <div className="text-xs font-semibold text-neutral-800 border-t border-neutral-400 pt-1 px-2">
              Authorized Signatory
            </div>
          </div>
        </footer>
      </article>
    </div>
  );
}
