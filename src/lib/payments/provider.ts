// Phase 2: plug an Israeli processor (Cardcom / Tranzila / Grow) behind this interface.
// Phase 1 runs on credits only — nothing calls this yet.

export type CheckoutRequest = { userId: string; packageId: number; amountIls: number; description: string; returnUrl: string };
export type CheckoutSession = { id: string; redirectUrl: string };
export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";

export interface PaymentProvider {
  readonly name: string;
  createCheckout(req: CheckoutRequest): Promise<CheckoutSession>;
  verifyWebhook(headers: Headers, rawBody: string): Promise<{ paymentId: string; status: PaymentStatus } | null>;
  refund(paymentId: string, amountIls?: number): Promise<void>;
  issueInvoice?(paymentId: string): Promise<{ invoiceUrl: string }>;
}

export class NoopPaymentProvider implements PaymentProvider {
  readonly name = "noop";
  async createCheckout(): Promise<CheckoutSession> {
    throw new Error("Payments are not enabled in the pilot (phase 1).");
  }
  async verifyWebhook() {
    return null;
  }
  async refund(): Promise<void> {
    throw new Error("Payments are not enabled in the pilot (phase 1).");
  }
}

export function getPaymentProvider(): PaymentProvider {
  return new NoopPaymentProvider();
}
