import { prisma } from "@/lib/prisma";
import { classifyCarrierTier } from "@/lib/delhivery/carrier-cancellation";
import { B2B_CARRIER_ACTION_UNSUPPORTED_MESSAGE } from "@/lib/delhivery/errors";
import {
  evaluateCancellation,
  calculateCancellation,
  evaluateDealerGateLocal,
  resolveDealerGateFromCarrier,
  defaultAdminStageFromCarrier,
  DEALER_POST_SHIP_BLOCK_MESSAGE,
  type CancellationStage,
  type OrderStatusForCancellation,
  type PaymentTypeForCancellation,
  type ShipmentStatusValue,
} from "./cancellation";
import { getCancellationPolicy, getCarrierStaleDays } from "./cancellation-policy";
import { computeFullCancelWithRefund } from "@/lib/schemes/adjustment";

export interface GateOrder {
  id: string;
  status: string;
  /** Order.channel. B2B shipments are not on the B2C carrier API, so carrier checks are refused for them. */
  channel?: string;
  paymentType: string;
  grandTotal: number;
  amountPaid: number;
  shipment: { waybill: string; status: string; createdAt: Date } | null;
  schemeRedemption: { itemsValue: number } | null;
}

export const ORDER_INCLUDE_FOR_GATE = {
  shipment: { select: { waybill: true, status: true, createdAt: true } },
  schemeRedemption: { select: { itemsValue: true } },
} as const;

function shipmentFacts(order: GateOrder, now: Date) {
  if (!order.shipment) return null;
  return {
    status: order.shipment.status as ShipmentStatusValue,
    ageDays: (now.getTime() - order.shipment.createdAt.getTime()) / (24 * 60 * 60 * 1000),
  };
}

/**
 * Dealer cancellation gate (F-02 / F-04). Local decision first; one live
 * carrier fetch only if that's inconclusive. Returns null → dealer may
 * proceed; `{ reason }` → blocked, route to an admin. Fails closed throughout.
 */
export async function resolveDealerGate(order: GateOrder): Promise<{ reason: string } | null> {
  const now = new Date();
  const carrierStaleDays = await getCarrierStaleDays();
  const local = evaluateDealerGateLocal({
    orderStatus: order.status as OrderStatusForCancellation,
    shipment: shipmentFacts(order, now),
    carrierStaleDays,
  });

  if (local === "ALLOW") return null;
  if (local === "BLOCK") return { reason: DEALER_POST_SHIP_BLOCK_MESSAGE };

  // The carrier check is a B2C-token call; never make it for a B2B order. Fail
  // closed with a clear reason (routes the dealer to an admin).
  if (order.channel === "B2B") return { reason: B2B_CARRIER_ACTION_UNSUPPORTED_MESSAGE };

  const classification = await classifyCarrierTier(order.shipment!.waybill);
  return resolveDealerGateFromCarrier(classification.tier) === "ALLOW"
    ? null
    : { reason: DEALER_POST_SHIP_BLOCK_MESSAGE };
}

export type CancellationQuotePayload =
  | {
      allowed: true;
      stage: CancellationStage;
      chargePercent: number;
      chargeAmount: number;
      schemeAdjustmentAmount: number;
      grandTotal: number;
      amountPaid: number;
      refundAmount: number;
      waived: boolean;
      carrierStatus?: string;
    }
  | { allowed: false; grandTotal: number; amountPaid: number; reason: string };

/**
 * The single quote the UI shows before a dealer or admin confirms. The cancel
 * endpoint recomputes everything independently at execution time — nothing from
 * this response is trusted back.
 */
export async function buildCancellationQuote(
  order: GateOrder,
  isDealerActor: boolean
): Promise<CancellationQuotePayload> {
  if (isDealerActor) {
    const blocked = await resolveDealerGate(order);
    if (blocked) {
      return { allowed: false, grandTotal: order.grandTotal, amountPaid: order.amountPaid, reason: blocked.reason };
    }
  }

  const policy = await getCancellationPolicy();
  const eligibility = evaluateCancellation({
    status: order.status as OrderStatusForCancellation,
    paymentType: order.paymentType as PaymentTypeForCancellation,
    policy,
  });
  if (!eligibility.ok) {
    return { allowed: false, grandTotal: order.grandTotal, amountPaid: order.amountPaid, reason: eligibility.message };
  }

  let stage: CancellationStage = eligibility.stage;
  let carrierStatus: string | undefined;
  if (!isDealerActor && order.shipment) {
    if (order.channel === "B2B") {
      return { allowed: false, grandTotal: order.grandTotal, amountPaid: order.amountPaid, reason: B2B_CARRIER_ACTION_UNSUPPORTED_MESSAGE };
    }
    const classification = await classifyCarrierTier(order.shipment.waybill);
    stage = defaultAdminStageFromCarrier({
      hasShipment: true,
      carrierTier: classification.tier,
      orderStatusStage: eligibility.stage,
    });
    carrierStatus = classification.rawStatusText || `(${classification.tier})`;
  }

  const feePercent = stage === "PRE_SHIP" ? policy.preShipChargePercent : policy.postShipChargePercent;
  const quote = calculateCancellation({ feePercent, amountPaid: order.amountPaid });

  // Same scheme-adjustment calculation POST .../cancel will actually apply —
  // shown here too so the dealer's confirmation dialog and the refund they
  // receive can never quietly disagree (see computeFullCancelWithRefund doc
  // comment).
  let schemeAdjustmentAmount = 0;
  let refundAmount = quote.refundAmount;
  if (order.schemeRedemption) {
    const result = computeFullCancelWithRefund({
      itemsValue: order.schemeRedemption.itemsValue,
      dispatched: stage === "POST_SHIP",
      refundBeforeAdjustment: quote.refundAmount,
    });
    schemeAdjustmentAmount = result.adjustmentApplied;
    refundAmount = result.refundAfterAdjustment;
  }

  return {
    allowed: true,
    stage,
    chargePercent: quote.feePercent,
    chargeAmount: quote.feeAmount,
    schemeAdjustmentAmount,
    grandTotal: order.grandTotal,
    amountPaid: order.amountPaid,
    refundAmount,
    waived: quote.waived,
    ...(carrierStatus ? { carrierStatus } : {}),
  };
}

/** Loads the order with exactly the fields the gate/quote need. */
export async function loadGateOrder(orderId: string): Promise<GateOrder | null> {
  return prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      status: true,
      channel: true,
      paymentType: true,
      grandTotal: true,
      amountPaid: true,
      shipment: { select: { waybill: true, status: true, createdAt: true } },
      schemeRedemption: { select: { itemsValue: true } },
    },
  });
}
