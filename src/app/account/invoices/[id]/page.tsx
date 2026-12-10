import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import { InvoiceView } from "@/components/invoice/invoice-view";
import { normalizeInvoiceForView } from "@/lib/invoicing/normalize-invoice";
import { getSellerInvoiceInfo } from "@/lib/tax/seller-state";

export default async function AccountInvoiceDetailPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await getServerSession(authOptions);
  const customer = await prisma.customer.findUnique({ where: { userId: session!.user.id } });

  if (!customer) notFound();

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
        customer: { include: { user: true } },
      },
    }),
    getSellerInvoiceInfo(),
  ]);

  if (!invoice || invoice.customerId !== customer.id) notFound();

  const normalizedInvoice = normalizeInvoiceForView(invoice);

  return (
    <InvoiceView
      invoice={normalizedInvoice}
      seller={seller}
      orderHref={`/account/orders/${invoice.orderId}`}
      backHref={`/account/orders/${invoice.orderId}`}
      backLabel="Back to Order"
    />
  );
}
