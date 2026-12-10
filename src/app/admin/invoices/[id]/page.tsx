import { prisma } from "@/lib/prisma";
import { formatCurrency, formatDate } from "@/lib/utils";
import { notFound } from "next/navigation";
import { InvoiceView } from "@/components/invoice/invoice-view";
import { normalizeInvoiceForView } from "@/lib/invoicing/normalize-invoice";
import { getSellerInvoiceInfo } from "@/lib/tax/seller-state";

const paymentStatusColors: Record<string, string> = {
  PENDING: "bg-yellow-900/20 text-yellow-400",
  PARTIAL: "bg-blue-900/20 text-blue-400",
  PAID: "bg-green-900/20 text-green-400",
  REFUNDED: "bg-purple-900/20 text-purple-400",
  FAILED: "bg-red-900/20 text-red-400",
};

export default async function AdminInvoiceDetailPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const [invoice, seller] = await Promise.all([
    prisma.invoice.findUnique({
      where: { id: params.id },
      include: {
        dealer: true,
        customer: { include: { user: true } },
        order: {
          include: {
            items: {
              include: {
                product: {
                  select: {
                    name: true,
                    partNumber: true,
                    sku: true,
                    hsnCode: true,
                    countryOfOrigin: true,
                    packageWeight: true,
                    brand: true,
                  },
                },
              },
            },
            payments: { orderBy: { createdAt: "desc" } },
            paymentSubmissions: {
              where: { status: "VERIFIED" },
              orderBy: { verifiedAt: "desc" },
              take: 1,
            },
          },
        },
      },
    }),
    getSellerInvoiceInfo(),
  ]);

  if (!invoice) notFound();

  const normalizedInvoice = normalizeInvoiceForView(invoice);

  return (
    <div className="space-y-6">
      <InvoiceView
        invoice={normalizedInvoice}
        seller={seller}
        orderHref={`/admin/orders/${invoice.orderId}`}
        backHref="/admin/invoices"
        backLabel="Back to Invoices"
      />

      {invoice.order.payments.length > 0 && (
        <div className="max-w-5xl mx-auto glass border border-[var(--border-color)] rounded-sm p-5 print:hidden no-print">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">
            Recorded Payment Transactions (Admin Reference)
          </h2>
          <div className="space-y-2">
            {invoice.order.payments.map((payment) => (
              <div key={payment.id} className="flex items-center justify-between text-sm gap-4">
                <div>
                  <span className="text-[var(--text-primary)] font-semibold tabular-nums">
                    {formatCurrency(payment.amount)}
                  </span>
                  <span className="text-[var(--text-muted)] text-xs ml-2">
                    {payment.paymentType} · {formatDate(payment.createdAt)}
                    {payment.razorpayPaymentId ? ` · ${payment.razorpayPaymentId}` : ""}
                  </span>
                </div>
                <span
                  className={`text-12 font-bold uppercase px-2 py-0.5 rounded-sm ${
                    paymentStatusColors[payment.status] ?? "bg-gray-900/20 text-[var(--text-muted)]"
                  }`}
                >
                  {payment.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
