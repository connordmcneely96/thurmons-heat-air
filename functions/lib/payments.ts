import { Env } from '../types';
import { sendEmail } from './email';
import { siteConfig } from '../../lib/site.config';

/**
 * Record a completed payment: recompute the invoice's running total, mark it 'paid'
 * when fully paid (partly paid invoices stay 'sent' and remain payable), update project
 * flags, and only THEN mark the ledger row completed.
 *
 * Crash-safe and idempotent: the ledger row is marked completed last, so if any step
 * fails, Square's webhook retry redoes the whole thing; once completed, repeats are no-ops.
 * Shared by the Square webhook (real payments) and PAYMENTS_TEST_MODE (simulated).
 */
export async function completeLedgerPayment(
    env: Env,
    ledgerId: number,
    paymentId: string | null
): Promise<void> {
    const ledger = await env.DB.prepare(
        `SELECT id, invoice_id, amount, status FROM invoice_payments WHERE id = ?`
    ).bind(ledgerId).first<{ id: number; invoice_id: number; amount: number; status: string }>();

    if (!ledger || ledger.status === 'completed') return;

    const invoice = await env.DB.prepare(
        `SELECT amount, invoice_type, project_id FROM invoices WHERE id = ?`
    ).bind(ledger.invoice_id).first<{ amount: number; invoice_type: string; project_id: number }>();

    if (!invoice) return;

    // Total = other completed payments + this one (not yet marked completed).
    const sumRow = await env.DB.prepare(
        `SELECT COALESCE(SUM(amount), 0) AS paid FROM invoice_payments
         WHERE invoice_id = ? AND status = 'completed' AND id != ?`
    ).bind(ledger.invoice_id, ledgerId).first<{ paid: number }>();

    const paidTotal = Math.round(((Number(sumRow?.paid) || 0) + (Number(ledger.amount) || 0)) * 100) / 100;
    const fullyPaid = paidTotal + 0.005 >= invoice.amount;

    // invoices.status only allows pending|sent|paid|overdue|cancelled|refunded:
    // a partly paid invoice stays 'sent' (still payable); amount_paid tracks progress.
    await env.DB.prepare(
        `UPDATE invoices SET amount_paid = ?,
                status = CASE WHEN ? = 1 THEN 'paid' WHEN status IN ('pending', 'overdue') THEN 'sent' ELSE status END,
                paid_at = CASE WHEN ? = 1 THEN datetime('now') ELSE paid_at END
         WHERE id = ?`
    ).bind(paidTotal, fullyPaid ? 1 : 0, fullyPaid ? 1 : 0, ledger.invoice_id).run();

    if (fullyPaid) {
        if (invoice.invoice_type === 'deposit') {
            await env.DB.prepare(`UPDATE projects SET deposit_paid = 1 WHERE id = ?`).bind(invoice.project_id).run();
        } else if (invoice.invoice_type === 'balance' || invoice.invoice_type === 'full') {
            await env.DB.prepare(`UPDATE projects SET balance_paid = 1 WHERE id = ?`).bind(invoice.project_id).run();
        }
    }

    // Mark completed last. The status guard makes concurrent deliveries record it once.
    const done = await env.DB.prepare(
        `UPDATE invoice_payments SET status = 'completed', square_payment_id = ?, paid_at = datetime('now')
         WHERE id = ? AND status != 'completed'`
    ).bind(paymentId ?? null, ledgerId).run();
    if ((done.meta?.changes ?? 0) === 0) return; // another delivery already finished it

    // Notify the office (for posting to QuickBooks) and send the customer a receipt.
    // Runs once per payment: the early return above stops repeat webhooks. Never throws.
    try {
        await sendPaymentEmails(env, ledgerId, ledger.invoice_id, paymentId, paidTotal, fullyPaid);
    } catch (e) {
        console.error('[Payment] Notification emails failed:', e instanceof Error ? e.message : String(e));
    }
}

const INVOICE_TYPE_LABELS: Record<string, string> = {
    deposit: 'Deposit',
    balance: 'Balance',
    full: 'Full payment',
    additional: 'Additional charge',
};

export const SERVICE_LABELS: Record<string, string> = {
    ac_repair: 'AC Repair & Service',
    'ac-repair': 'AC Repair & Service',
    heating: 'Heating & Furnace',
    installation: 'New System Installation',
    maintenance: 'Maintenance & Tune-Up',
    ductwork: 'Ductwork',
    ventilation: 'Ventilation',
    multiple: 'Multiple Services',
    other: 'Other Services',
};

export const money = (n: number) => `$${(Math.round(n * 100) / 100).toFixed(2)}`;
export const esc = (v: unknown) =>
    String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function row(label: string, value: string) {
    return `<tr><td style="padding:8px 12px;border:1px solid #e5e7eb;background:#f9fafb;font-weight:600;width:40%">${esc(label)}</td><td style="padding:8px 12px;border:1px solid #e5e7eb">${value ? esc(value) : '-'}</td></tr>`;
}

export function wrap(heading: string, inner: string) {
    return `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#111827">
        <div style="max-width:620px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden">
            <div style="background:#1E50C8;color:#ffffff;padding:20px 24px"><h1 style="margin:0;font-size:20px">Thurmon's Heat &amp; Air</h1><p style="margin:4px 0 0;opacity:.85">${esc(heading)}</p></div>
            <div style="padding:24px">${inner}</div>
            <div style="padding:16px 24px;background:#f9fafb;font-size:12px;color:#6b7280">${esc(siteConfig.address.full)} &bull; ${esc(siteConfig.phone)}</div>
        </div></body></html>`;
}

async function sendPaymentEmails(
    env: Env,
    ledgerId: number,
    invoiceId: number,
    paymentId: string | null,
    paidTotal: number,
    fullyPaid: boolean
): Promise<void> {
    const d = await env.DB.prepare(
        `SELECT ip.amount AS payment_amount,
                i.amount AS invoice_amount, i.invoice_type, i.project_id, i.reference_number,
                c.name AS customer_name, c.email AS customer_email, c.phone AS customer_phone,
                c.address, c.city, c.state, c.zip_code,
                p.service_type
         FROM invoice_payments ip
         JOIN invoices i ON i.id = ip.invoice_id
         LEFT JOIN customers c ON c.id = i.customer_id
         LEFT JOIN projects p ON p.id = i.project_id
         WHERE ip.id = ?`
    ).bind(ledgerId).first<{
        payment_amount: number; invoice_amount: number; invoice_type: string; project_id: number; reference_number: string | null;
        customer_name: string | null; customer_email: string | null; customer_phone: string | null;
        address: string | null; city: string | null; state: string | null; zip_code: string | null;
        service_type: string | null;
    }>();
    if (!d) return;

    const isTest = !!paymentId && paymentId.startsWith('TEST-');
    const amount = Number(d.payment_amount) || 0;
    const invoiceTotal = Number(d.invoice_amount) || 0;
    const remaining = Math.max(invoiceTotal - paidTotal, 0);
    const service = d.service_type ? SERVICE_LABELS[d.service_type.trim().toLowerCase()] || d.service_type : 'HVAC Service';
    const typeLabel = INVOICE_TYPE_LABELS[d.invoice_type] || d.invoice_type;
    const status = fullyPaid ? 'Paid in full' : 'Partial payment';
    const customer = d.customer_name || 'Customer';
    const address = [d.address, [d.city, d.state].filter(Boolean).join(', '), d.zip_code].filter(Boolean).join(' ');
    const paidAt = new Date().toLocaleString('en-US', { timeZone: 'America/Chicago', dateStyle: 'medium', timeStyle: 'short' });

    const officeTable = `<table style="border-collapse:collapse;width:100%;font-size:14px;margin:16px 0">
        ${row('Customer', customer)}
        ${row('Email', d.customer_email || '')}
        ${row('Phone', d.customer_phone || '')}
        ${row('Address', address)}
        ${row('QuickBooks invoice #', d.reference_number || '')}
        ${row('Website invoice #', String(invoiceId))}
        ${row('Project #', String(d.project_id))}
        ${row('Service', `${service} (${typeLabel})`)}
        ${row('Amount paid now', money(amount))}
        ${row('Invoice total', money(invoiceTotal))}
        ${row('Total paid to date', money(paidTotal))}
        ${row('Remaining balance', money(remaining))}
        ${row('Status', status)}
        ${row('Paid at', `${paidAt} (Central)`)}
        ${row('Method', 'Card, online via Square')}
        ${row('Square payment ID', paymentId || '')}
    </table>`;

    const testNote = isTest ? '<p style="color:#b91c1c;font-weight:bold">TEST MODE: no card was charged. Do not post this to QuickBooks.</p>' : '';
    const ownerTo = env.NOTIFICATION_EMAIL || siteConfig.email;

    const owner = await sendEmail(env, {
        to: ownerTo,
        subject: `${isTest ? '[TEST] ' : ''}Online payment received: ${money(amount)} from ${customer} (${d.reference_number ? `QB #${d.reference_number}` : `Invoice #${invoiceId}`})`,
        replyTo: d.customer_email || undefined,
        html: wrap('Online payment received', `${testNote}<p style="margin-top:0">A customer paid online. Details for posting the payment to their account:</p>${officeTable}<p style="font-size:13px;color:#6b7280">The same payment appears in Square Dashboard &rarr; Transactions under &quot;Invoice #${invoiceId}&quot;. Square deposits it to the bank with your normal transfers.</p>`),
    });
    if (!owner.success) console.error('[Payment] Office email failed:', owner.error);

    if (d.customer_email && !isTest) {
        const receiptTable = `<table style="border-collapse:collapse;width:100%;font-size:14px;margin:16px 0">
            ${row('Invoice #', d.reference_number || String(invoiceId))}
            ${row('Service', service)}
            ${row('Amount paid', money(amount))}
            ${row('Remaining balance', money(remaining))}
            ${row('Paid on', paidAt)}
        </table>`;
        const receipt = await sendEmail(env, {
            to: d.customer_email,
            subject: `Payment receipt - Invoice #${invoiceId} - Thurmon's Heat & Air`,
            html: wrap('Payment receipt', `<p style="margin-top:0">Hi ${esc(customer)},</p><p>Thank you! We received your payment of <strong>${money(amount)}</strong>.</p>${receiptTable}<p>${fullyPaid ? 'This invoice is now paid in full.' : `You can pay the remaining ${money(remaining)} any time from your customer portal or at ${esc(siteConfig.url)}/pay.`}</p><p>Questions? Call us at ${esc(siteConfig.phone)} or reply to this email.</p>`),
        });
        if (!receipt.success) console.error('[Payment] Customer receipt failed:', receipt.error);
    }
}
