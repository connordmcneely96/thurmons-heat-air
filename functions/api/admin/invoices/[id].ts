import { requireAdmin } from '../../../lib/session';
import { sendInvoiceEmail } from '../../../lib/invoice-email';
import { Env } from '../../../types';

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/**
 * POST /api/admin/invoices/:id  { action: 'resend' | 'cancel' }   Admin only.
 * resend: email the customer the pay link again. cancel: void an unpaid invoice.
 */
export const onRequestPost: PagesFunction<Env> = async (context) => {
    const { request, env, params } = context;
    const auth = await requireAdmin(request, env);
    if (auth instanceof Response) return auth;

    const id = Number(params.id);
    if (!Number.isInteger(id) || id <= 0) return json({ success: false, error: 'Invalid invoice' }, 400);

    const body = (await request.json().catch(() => ({}))) as { action?: string };

    const inv = await env.DB.prepare(
        `SELECT i.id, i.amount, i.amount_paid, i.status, i.description, i.due_date, i.reference_number,
                c.name AS customer_name, c.email AS customer_email, p.service_type
         FROM invoices i
         LEFT JOIN customers c ON c.id = i.customer_id
         LEFT JOIN projects p ON p.id = i.project_id
         WHERE i.id = ?`
    ).bind(id).first<{
        id: number; amount: number; amount_paid: number | null; status: string; description: string | null;
        due_date: string | null; reference_number: string | null;
        customer_name: string | null; customer_email: string | null; service_type: string | null;
    }>();
    if (!inv) return json({ success: false, error: 'Invoice not found' }, 404);

    const open = ['pending', 'sent', 'overdue'].includes(inv.status);

    try {
        if (body.action === 'resend') {
            if (!open) return json({ success: false, error: `This invoice is ${inv.status}, so there is nothing to pay.` }, 400);
            if (!inv.customer_email) return json({ success: false, error: 'No email on file for this customer' }, 400);
            const r = await sendInvoiceEmail(env, {
                invoiceId: inv.id,
                referenceNumber: inv.reference_number,
                customerName: inv.customer_name || 'there',
                customerEmail: inv.customer_email,
                amount: Number(inv.amount),
                amountPaid: Number(inv.amount_paid || 0),
                description: inv.description,
                serviceType: inv.service_type,
                dueDate: inv.due_date,
            });
            if (!r.success) return json({ success: false, error: r.error || 'Email failed to send' }, 502);
            await env.DB.prepare(
                `UPDATE invoices SET sent_at = datetime('now'), status = CASE WHEN status = 'pending' THEN 'sent' ELSE status END WHERE id = ?`
            ).bind(id).run();
            return json({ success: true });
        }

        if (body.action === 'cancel') {
            if (!open) return json({ success: false, error: `This invoice is ${inv.status} and can't be cancelled here.` }, 400);
            if (Number(inv.amount_paid || 0) > 0) {
                return json({ success: false, error: 'This invoice has a payment on it. Refund it in Square first.' }, 400);
            }
            await env.DB.prepare(`UPDATE invoices SET status = 'cancelled' WHERE id = ?`).bind(id).run();
            return json({ success: true });
        }

        return json({ success: false, error: 'Unknown action' }, 400);
    } catch (error) {
        console.error('[Admin invoices] action error:', error instanceof Error ? error.message : String(error));
        return json({ success: false, error: 'Something went wrong' }, 500);
    }
};
