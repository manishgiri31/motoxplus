import type { InvoiceViewData } from "@/components/invoice/invoice-view";

interface RawInvoiceInput {
  id: string;
  invoiceNumber: string;
  issuedAt: Date | string;
  dueDate: Date | string | null;
  channel: string;
  subtotal: number;
  gstAmount: number;
  grandTotal: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  placeOfSupply: string | null;
  buyerGstin: string | null;
  dealer?: {
    companyName: string;
    ownerName: string;
    gstLegalName: string | null;
    gstTradeName: string | null;
    address: string | null;
    companyAddress: string | null;
    shopAddress?: string | null;
    city: string;
    state: string;
    pincode: string | null;
    phone: string;
  } | null;
  customer?: {
    user: {
      name: string | null;
    };
  } | null;
  order: {
    id: string;
    orderNumber: string;
    channel: string;
    paymentType: string;
    paymentStatus: string;
    amountPaid: number;
    amountDue: number;
    shippingCost: number;
    duesCollected: number;
    shippingAddress: string | null;
    deliveryName: string | null;
    deliveryPhone: string | null;
    deliveryCity: string | null;
    deliveryState: string | null;
    deliveryPincode: string | null;
    payments?: Array<{
      status: string;
      razorpayPaymentId: string | null;
    }>;
    paymentSubmissions?: Array<{
      status: string;
      utrNumber: string;
    }>;
    items: Array<{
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
    }>;
  };
}

/**
 * Normalizes a Prisma Invoice (+ Order + Dealer/Customer) record into the
 * serializable `InvoiceViewData` shape shared across Admin, Dealer, and
 * Customer portals.
 */
export function normalizeInvoiceForView(invoice: RawInvoiceInput): InvoiceViewData {
  const { order, dealer, customer } = invoice;

  const transactionRef =
    order.payments?.find((p) => p.status === "PAID" && p.razorpayPaymentId)
      ?.razorpayPaymentId ??
    order.paymentSubmissions?.find((s) => s.status === "VERIFIED" && s.utrNumber)
      ?.utrNumber ??
    null;

  const billTo = dealer
    ? {
        name: dealer.ownerName || dealer.companyName,
        businessName:
          dealer.gstTradeName && dealer.gstTradeName !== dealer.companyName
            ? `${dealer.companyName} (${dealer.gstTradeName})`
            : dealer.companyName,
        subName: null,
        address: dealer.address?.trim() || dealer.shopAddress?.trim() || dealer.companyAddress?.trim() || "",
        city: dealer.city,
        state: dealer.state,
        pincode: dealer.pincode ?? "",
        gstNumber: invoice.buyerGstin,
        phone: dealer.phone,
      }
    : {
        name: order.deliveryName?.trim() || customer?.user.name?.trim() || "Customer",
        businessName: null,
        subName: null,
        address: order.shippingAddress?.trim() || "",
        city: order.deliveryCity?.trim() || "",
        state: order.deliveryState?.trim() || "",
        pincode: order.deliveryPincode?.trim() || "",
        gstNumber: null,
        phone: order.deliveryPhone?.trim() || "",
      };

  const shipTo = {
    name: order.deliveryName?.trim() || billTo.name,
    address: order.shippingAddress?.trim() || billTo.address,
    city: order.deliveryCity?.trim() || billTo.city,
    state: order.deliveryState?.trim() || billTo.state,
    pincode: order.deliveryPincode?.trim() || billTo.pincode,
    phone: order.deliveryPhone?.trim() || billTo.phone,
  };

  return {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    issuedAt:
      invoice.issuedAt instanceof Date
        ? invoice.issuedAt.toISOString()
        : String(invoice.issuedAt),
    dueDate: invoice.dueDate
      ? invoice.dueDate instanceof Date
        ? invoice.dueDate.toISOString()
        : String(invoice.dueDate)
      : null,
    channel: invoice.channel,
    subtotal: invoice.subtotal,
    gstAmount: invoice.gstAmount,
    grandTotal: invoice.grandTotal,
    cgstAmount: invoice.cgstAmount,
    sgstAmount: invoice.sgstAmount,
    igstAmount: invoice.igstAmount,
    placeOfSupply: invoice.placeOfSupply,
    buyerGstin: invoice.buyerGstin,
    billTo,
    shipTo,
    order: {
      id: order.id,
      orderNumber: order.orderNumber,
      channel: order.channel,
      paymentType: order.paymentType,
      paymentStatus: order.paymentStatus,
      amountPaid: order.amountPaid,
      amountDue: order.amountDue,
      shippingCost: order.shippingCost,
      duesCollected: order.duesCollected,
      transactionRef,
      items: order.items.map((item) => ({
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        gstRate: item.gstRate,
        gstAmount: item.gstAmount,
        total: item.total,
        isSchemeItem: item.isSchemeItem,
        schemeDiscountAmount: item.schemeDiscountAmount,
        variantLabel: item.variantLabel ?? null,
        variantSku: item.variantSku ?? null,
        product: {
          name: item.product.name,
          partNumber: item.product.partNumber,
          sku: item.product.sku,
          hsnCode: item.product.hsnCode ?? null,
          countryOfOrigin: item.product.countryOfOrigin ?? null,
          packageWeight: item.product.packageWeight ?? null,
          brand: item.product.brand ?? null,
        },
      })),
    },
  };
}
