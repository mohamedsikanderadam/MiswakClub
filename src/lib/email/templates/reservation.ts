import type { EmailMessage } from "@/lib/email";
import { siteConfig } from "@/config/site";

const FOREST = "#183d2b";
const CREAM = "#f7f3ea";
const CHARCOAL = "#252a26";
const SAND = "#c59a5b";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function shell(title: string, preheader: string, bodyRows: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:${CREAM};">
  <div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${CREAM};padding:32px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;">
        <tr><td style="background:${FOREST};padding:28px 32px;">
          <span style="font:400 20px/1 Georgia,serif;letter-spacing:0.14em;color:${CREAM};text-transform:uppercase;">Miswak</span>
          <span style="font:600 10px/1 Helvetica,Arial,sans-serif;letter-spacing:0.4em;color:${SAND};text-transform:uppercase;margin-left:6px;">Club</span>
        </td></tr>
        ${bodyRows}
        <tr><td style="padding:0 32px 36px;font:400 13px/1.6 Helvetica,Arial,sans-serif;color:#6b716c;">
          ${siteConfig.name} · ${siteConfig.url}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

export function cardSavedEmail(params: {
  to: string;
  firstName: string;
  planName: string;
  frequencyLabel: string;
  cardSummary: string;
}): EmailMessage {
  const subject = "Your Miswak Club spot is reserved (0 charged today)";
  const html = shell(
    subject,
    "Your card is saved safely — nothing has been charged today.",
    `<tr><td style="padding:36px 32px 8px;font:400 28px/1.2 Georgia,serif;color:${FOREST};">Your box is reserved.</td></tr>
     <tr><td style="padding:8px 32px 18px;font:400 16px/1.7 Helvetica,Arial,sans-serif;color:${CHARCOAL};">
       ${escapeHtml(params.firstName)}, your ${escapeHtml(params.planName)} (${escapeHtml(params.frequencyLabel)}) reservation is confirmed with ${escapeHtml(params.cardSummary)}.
     </td></tr>
     <tr><td style="padding:0 32px 24px;font:400 15px/1.7 Helvetica,Arial,sans-serif;color:${CHARCOAL};">
       <strong>Charged today: 0.</strong> Your payment method will only be charged once we confirm your shipment batch. You can cancel anytime before dispatch.
     </td></tr>`,
  );

  const text = [
    "Your box is reserved.",
    "",
    `${params.firstName}, your ${params.planName} (${params.frequencyLabel}) reservation is confirmed with ${params.cardSummary}.`,
    "Charged today: 0. Your card will only be charged once we confirm your shipment batch.",
  ].join("\n");

  return { to: params.to, subject, html, text };
}

export function shipmentConfirmedEmail(params: {
  to: string;
  firstName: string;
  planName: string;
  frequencyLabel: string;
  shipmentBatch?: string | null;
}): EmailMessage {
  const subject = "Your Miswak Club shipment is confirmed";
  const batchLine = params.shipmentBatch
    ? `<p style="margin:12px 0 0;font:600 14px/1.5 Helvetica,Arial,sans-serif;color:${FOREST};">Batch: ${escapeHtml(params.shipmentBatch)}</p>`
    : "";

  const html = shell(
    subject,
    "We've confirmed your Miswak Club shipment and activated your subscription.",
    `<tr><td style="padding:36px 32px 8px;font:400 28px/1.2 Georgia,serif;color:${FOREST};">Shipment confirmed.</td></tr>
     <tr><td style="padding:8px 32px 24px;font:400 16px/1.7 Helvetica,Arial,sans-serif;color:${CHARCOAL};">
       ${escapeHtml(params.firstName)}, your ${escapeHtml(params.planName)} (${escapeHtml(params.frequencyLabel)}) box has been selected for dispatch. Your saved card has been charged and your subscription is now active.
       ${batchLine}
     </td></tr>`,
  );

  const text = [
    "Shipment confirmed.",
    "",
    `${params.firstName}, your ${params.planName} (${params.frequencyLabel}) box has been selected for dispatch. Your saved card has been charged and your subscription is now active.`,
    params.shipmentBatch ? `Batch: ${params.shipmentBatch}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return { to: params.to, subject, html, text };
}

export function paymentActionRequiredEmail(params: {
  to: string;
  firstName: string;
  planName: string;
  hostedInvoiceUrl: string;
}): EmailMessage {
  const subject = "Quick confirmation needed to ship your Miswak Club box";
  const html = shell(
    subject,
    "Your bank requires one-click verification before we dispatch your box.",
    `<tr><td style="padding:36px 32px 8px;font:400 28px/1.2 Georgia,serif;color:${FOREST};">One quick step before dispatch.</td></tr>
     <tr><td style="padding:8px 32px 20px;font:400 16px/1.7 Helvetica,Arial,sans-serif;color:${CHARCOAL};">
       ${escapeHtml(params.firstName)}, your ${escapeHtml(params.planName)} box is ready to ship, and your bank asked for quick verification on your saved card.
     </td></tr>
     <tr><td style="padding:0 32px 28px;">
       <a href="${escapeHtml(params.hostedInvoiceUrl)}" style="display:inline-block;background:${FOREST};color:${CREAM};text-decoration:none;padding:12px 24px;border-radius:999px;font:600 14px/1 Helvetica,Arial,sans-serif;">Confirm payment &amp; ship</a>
     </td></tr>`,
  );

  const text = [
    "One quick step before dispatch.",
    "",
    `${params.firstName}, your ${params.planName} box is ready to ship, and your bank asked for verification on your saved card.`,
    `Confirm here: ${params.hostedInvoiceUrl}`,
  ].join("\n");

  return { to: params.to, subject, html, text };
}
