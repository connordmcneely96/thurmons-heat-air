import { Env } from '../types';
import { sendEmail } from './email';
import { siteConfig } from '../../lib/site.config';
import { SERVICE_LABELS, esc, money, row, wrap } from './payments';

export interface InvoiceEmailData {
    invoiceId: number;
    referenceNumber: string | null;
    customerName: string;
    customerEmail: string;
    amount: number;
    amountPaid: number;
    description: string | null;
    serviceType: string | null;
    dueDate: string | null;
}

/** Direct pay link: opens the invoice straight into Square checkout. Needs the matching email, so the link alone is not a lookup. */
export function payLink(invoiceId: number, email: string): string {
    return `${siteConfig.url}/pay/?invoice=${invoiceId}&email=${encodeURIComponent(email)}`;
}

export function serviceLabel(serviceType: string | null): string {
    if (!serviceType) return 'HVAC Service';
    return SERVICE_LABELS[serviceType.trim().toLowerCase()] || serviceType;
}

/** Email the customer their invoice with a Pay Now button. */
export async function sendInvoiceEmail(env: Env, d: InvoiceEmailData): Promise<{ success: boolean; error?: string }> {
    const number = d.referenceNumber || String(d.invoiceId);
    const balance = Math.max(Math.round((d.amount - d.amountPaid) * 100) / 100, 0);
    const link = payLink(d.invoiceId, d.customerEmail);
    const due = d.dueDate
        ? new Date(`${d.dueDate}T12:00:00`).toLocaleDateString('en-US', { dateStyle: 'medium' })
        : '';

    const table = `<table style="border-collapse:collapse;width:100%;font-size:14px;margin:16px 0">
        ${row('Invoice #', number)}
        ${row('Service', serviceLabel(d.serviceType))}
        ${d.description ? row('Description', d.description) : ''}
        ${row('Invoice total', money(d.amount))}
        ${d.amountPaid > 0 ? row('Paid so far', money(d.amountPaid)) : ''}
        ${row('Amount due', money(balance))}
        ${due ? row('Due date', due) : ''}
    </table>`;

    const button = `<p style="text-align:center;margin:24px 0">
        <a href="${esc(link)}" style="display:inline-block;background:#1E50C8;color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:8px">Pay ${money(balance)} Now</a>
    </p>`;

    return sendEmail(env, {
        to: d.customerEmail,
        subject: `Invoice #${number} from Thurmon's Heat & Air - ${money(balance)} due`,
        html: wrap(
            `Invoice #${number}`,
            `<p style="margin-top:0">Hi ${esc(d.customerName)},</p>
             <p>Thank you for choosing Thurmon's Heat &amp; Air. Here is your invoice. You can pay securely online by card, no account needed.</p>
             ${table}${button}
             <p style="font-size:13px;color:#6b7280">Button not working? Copy this link into your browser:<br>${esc(link)}</p>
             <p>We also accept cash, check, and card by phone. Questions? Call us at ${esc(siteConfig.phone)} or reply to this email.</p>`
        ),
    });
}
