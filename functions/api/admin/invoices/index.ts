import { requireAdmin } from '../../../lib/session';
import { sendInvoiceEmail, payLink } from '../../../lib/invoice-email';
import { Env } from '../../../types';

const jsonHeaders = { 'Content-Type': 'application/json' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: jsonHeaders });
const round2 = (n: number) => Math.round(n * 100) / 100;
const clean = (v: unknown, max = 200): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

const SERVICE_TYPES = ['ac_repair', 'heating', 'installation', 'maintenance', 'ductwork', 'ventilation', 'other'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

interface InvoiceListRow {
    id: number;
    reference_number: string | null;
    amount: number;
    amount_paid: number | null;
    status: string;
    description: string | null;
    due_date: string | null;
    sent_at: string | null;
    paid_at: string | null;
    created_at: string;
    customer_name: string | null;
    customer_email: string | null;
    customer_phone: string | null;
    service_type: string | null;
}

/**
 * GET /api/admin/invoices            -> recent invoices (newest first)
 * GET /api/admin/invoices?customer=q -> customer matches for the form's autofill
 * Admin only.
 */
export const onRequestGet: PagesFunction<Env> = async (context) => {
    const { request, env } = context;
    const auth = await requireAdmin(request, env);
    if (auth instanceof Response) return auth;

    const url = new URL(request.url);
    const customerQuery = clean(url.searchParams.get('customer'), 100).toLowerCase();

    try {
        if (customerQuery) {
            if (customerQuery.length < 2) return json({ success: true, customers: [] });
            const like = `%${customerQuery}%`;
            const rows = await env.DB.prepare(
                `SELECT id, name, email, phone, address, city, state, zip_code
                 FROM customers
                 WHERE (LOWER(email) LIKE ? OR LOWER(name) LIKE ? OR phone LIKE ?)
                   AND COALESCE(password_hash, '') != 'disabled'
                 ORDER BY updated_at DESC LIMIT 8`
            ).bind(like, like, like).all();
            return json({ success: true, customers: rows.results || [] });
        }

        const filter = clean(url.searchParams.get('status'), 20);
        const statusClause =
            filter === 'open' ? `AND i.status IN ('pending','sent','overdue')`
                : filter === 'paid' ? `AND i.status = 'paid'`
                    : '';

        const rows = await env.DB.prepare(
            `SELECT i.id, i.reference_number, i.amount, i.amount_paid, i.status, i.description,
                    i.due_date, i.sent_at, i.paid_at, i.created_at,
                    c.name AS customer_name, c.email AS customer_email, c.phone AS customer_phone,
                    p.service_type
             FROM invoices i
             LEFT JOIN customers c ON c.id = i.customer_id
             LEFT JOIN projects p ON p.id = i.project_id
             WHERE 1 = 1 ${statusClause}
             ORDER BY i.created_at DESC, i.id DESC
             LIMIT 100`
        ).all<InvoiceListRow>();

        const invoices = (rows.results || []).map((r) => {
            const paid = Number(r.amount_paid || 0);
            return {
                id: r.id,
                referenceNumber: r.reference_number,
                amount: Number(r.amount),
                amountPaid: paid,
                balance: Math.max(round2(Number(r.amount) - paid), 0),
                status: r.status,
                description: r.description,
                dueDate: r.due_date,
                sentAt: r.sent_at,
                paidAt: r.paid_at,
                createdAt: r.created_at,
                customerName: r.customer_name,
                customerEmail: r.customer_email,
                customerPhone: r.customer_phone,
                serviceType: r.service_type,
                payUrl: r.customer_email ? payLink(r.id, r.customer_email) : null,
            };
        });

        return json({ success: true, invoices });
    } catch (error) {
        console.error('[Admin invoices] list error:', error instanceof Error ? error.message : String(error));
        return json({ success: false, error: 'Failed to load invoices' }, 500);
    }
};

/**
 * POST /api/admin/invoices — create a customer (or reuse by email), a job record, and an
 * invoice the customer can pay online; optionally email them the pay link. Admin only.
 */
export const onRequestPost: PagesFunction<Env> = async (context) => {
    const { request, env } = context;
    const auth = await requireAdmin(request, env);
    if (auth instanceof Response) return auth;

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

    const name = clean(body.name, 120);
    const email = clean(body.email, 200).toLowerCase();
    const phone = clean(body.phone, 40);
    const address = clean(body.address, 200);
    const city = clean(body.city, 80);
    const state = clean(body.state, 2).toUpperCase() || 'AR';
    const zip = clean(body.zip, 10);
    const referenceNumber = clean(body.referenceNumber, 40) || null;
    const description = clean(body.description, 1000) || null;
    const serviceType = SERVICE_TYPES.includes(clean(body.serviceType, 30)) ? clean(body.serviceType, 30) : 'other';
    const dueDate = DATE_RE.test(clean(body.dueDate, 10)) ? clean(body.dueDate, 10) : null;
    const amount = round2(Number(body.amount));
    const sendEmailNow = body.sendEmail !== false;

    const errors: string[] = [];
    if (!name) errors.push('Customer name is required');
    if (!EMAIL_RE.test(email)) errors.push('A valid customer email is required');
    if (!Number.isFinite(amount) || amount < 1) errors.push('Amount must be at least $1.00');
    if (amount > 100000) errors.push('Amount looks too large. Check the number.');
    if (errors.length) return json({ success: false, error: errors.join('. ') }, 400);

    try {
        if (referenceNumber) {
            const dup = await env.DB.prepare(
                `SELECT id FROM invoices WHERE reference_number = ? AND status NOT IN ('cancelled') LIMIT 1`
            ).bind(referenceNumber).first<{ id: number }>();
            if (dup && body.allowDuplicate !== true) {
                return json({
                    success: false,
                    duplicate: true,
                    error: `QuickBooks invoice #${referenceNumber} is already on the website (website invoice #${dup.id}).`,
                }, 409);
            }
        }

        // Customer: reuse by email (fill in blanks only, never overwrite what's on file), else create.
        let customer = await env.DB.prepare(
            `SELECT id, name FROM customers WHERE LOWER(email) = ?`
        ).bind(email).first<{ id: number; name: string }>();

        let customerCreated = false;
        if (customer) {
            await env.DB.prepare(
                `UPDATE customers SET
                    phone = COALESCE(NULLIF(phone, ''), ?),
                    address = COALESCE(NULLIF(address, ''), ?),
                    city = COALESCE(NULLIF(city, ''), ?),
                    state = COALESCE(NULLIF(state, ''), ?),
                    zip_code = COALESCE(NULLIF(zip_code, ''), ?),
                    updated_at = datetime('now')
                 WHERE id = ?`
            ).bind(phone || null, address || null, city || null, state || null, zip || null, customer.id).run();
        } else {
            const ins = await env.DB.prepare(
                `INSERT INTO customers (email, name, phone, address, city, state, zip_code, role, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, 'customer', datetime('now'), datetime('now'))`
            ).bind(email, name, phone || null, address || null, city || null, state || null, zip || null).run();
            customer = { id: Number(ins.meta?.last_row_id), name };
            customerCreated = true;
        }

        // Job record (invoices require one). Marked completed: this is billing for work done.
        const proj = await env.DB.prepare(
            `INSERT INTO projects (customer_id, service_type, description, total_amount, status, created_at, completed_at)
             VALUES (?, ?, ?, ?, 'completed', datetime('now'), datetime('now'))`
        ).bind(customer.id, serviceType, description, amount).run();
        const projectId = Number(proj.meta?.last_row_id);

        const inv = await env.DB.prepare(
            `INSERT INTO invoices (project_id, customer_id, amount, invoice_type, description, status, due_date, reference_number, created_at)
             VALUES (?, ?, ?, 'full', ?, 'pending', ?, ?, datetime('now'))`
        ).bind(projectId, customer.id, amount, description, dueDate, referenceNumber).run();
        const invoiceId = Number(inv.meta?.last_row_id);

        let emailed = false;
        let emailError: string | undefined;
        if (sendEmailNow) {
            const r = await sendInvoiceEmail(env, {
                invoiceId,
                referenceNumber,
                customerName: name,
                customerEmail: email,
                amount,
                amountPaid: 0,
                description,
                serviceType,
                dueDate,
            });
            emailed = r.success;
            emailError = r.error;
            if (r.success) {
                await env.DB.prepare(`UPDATE invoices SET status = 'sent', sent_at = datetime('now') WHERE id = ?`)
                    .bind(invoiceId).run();
            } else {
                console.error('[Admin invoices] email failed:', r.error);
            }
        }

        return json({
            success: true,
            invoiceId,
            customerId: customer.id,
            customerCreated,
            emailed,
            emailError,
            payUrl: payLink(invoiceId, email),
        });
    } catch (error) {
        console.error('[Admin invoices] create error:', error instanceof Error ? error.message : String(error));
        return json({ success: false, error: 'Failed to create invoice. Please try again.' }, 500);
    }
};
