import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import { InvoiceView } from "@/components/invoice/invoice-view";
import { normalizeInvoiceForView } from "@/lib/invoicing/normalize-invoice";
import { getSellerInvoiceInfo } from "@/lib/tax/seller-state";

export default async function InvoiceDetailPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await getServerSession(authOptions);
  const dealer = await prisma.dealer.findUnique({ where: { userId: session!.user.id } });

  // A DEALER login with no Dealer row is a broken account; show 404 rather than a blank page.
  if (!dealer) notFound();

  const [invoice, seller] = await Promise.all([
    prisma.invoice.findUnique({
      where: { id: params.id },
      include: {
        order: {
          include: {
            items: { include: { product: { include: { category: true } } } },
            payments: { orderBy: { createdAt: "desc" } },
            paymentSubmissions: {
              where: { status: "VERIFIED" },
              orderBy: { verifiedAt: "desc" },
              take: 1,
            },
          },
        },
        dealer: { include: { user: true } },
      },
    }),
    getSellerInvoiceInfo(),
  ]);

  if (!invoice || invoice.dealerId !== dealer.id) notFound();

  const normalizedInvoice = normalizeInvoiceForView(invoice);

  return (
    <InvoiceView
      invoice={normalizedInvoice}
      seller={seller}
      orderHref={`/dealer/orders/${invoice.orderId}`}
      backHref="/dealer/invoices"
      backLabel="Back to Invoices"
    />
  );
}
