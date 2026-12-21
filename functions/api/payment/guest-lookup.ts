import { Env } from '../../types';

type InvoiceRow = {
    id: number;
    project_id: number;
    amount: number;
    amount_paid: number | null;
    reference_number: string | null;
    invoice_type: string;
    status: string;
    paid_at: string | null;
    created_at: string;
    service_type: string | null;
    scheduled_date: string | null;
};

const STATUS_DISPLAY: Record<string, string> = {
    pending: 'Pending Payment',
    paid: 'Paid',
    cancelled: 'Cancelled',
    sent: 'Pending Payment',
    overdue: 'Overdue',
    refunded: 'Refunded',
};

const INVOICE_TYPE_DISPLAY: Record<string, string> = {
    deposit: 'Deposit (50%)',
    balance: 'Balance Due',
    full: 'Full Payment',
    additional: 'Additional Charge',
};

const SERVICE_NAME_DISPLAY: Record<string, string> = {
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

function toTitleCase(value: string): string {
    return value
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/\b\w/g, (char) => char.toUpperCase());
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
    const { request, env } = context;

    try {
        const body = await request.json<{ email?: string; invoiceNumber?: string | number }>();
        const email = body.email?.trim().toLowerCase();
        // Invoice # from their invoice: the QuickBooks number or the website invoice number.
        const invoiceNumber = String(body.invoiceNumber ?? '').trim().replace(/^#/, '').slice(0, 40);

        // Both are required so an email address alone never reveals someone's invoices.
        if (!email || !invoiceNumber) {
            return new Response(JSON.stringify({ success: false, error: 'Email and invoice number are required' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' },
            });
        }

        // Find customer by email
        const customer = await env.DB.prepare(
            'SELECT id, name, email FROM customers WHERE LOWER(email) = ?'
        ).bind(email).first<{ id: number; name: string; email: string }>();

        if (!customer) {
            // Return empty results rather than revealing whether the email exists
            return new Response(JSON.stringify({
                success: true,
                invoices: [],
                message: 'No unpaid invoice found for that email and invoice number.',
            }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            });
        }

        // Get pending invoices for this customer
        const invoiceResults = await env.DB.prepare(`
            SELECT
                i.id,
                i.project_id,
                i.amount,
                i.amount_paid,
                i.reference_number,
                i.invoice_type,
                i.status,
                i.paid_at,
                i.created_at,
                p.service_type,
                p.scheduled_date
            FROM invoices i
            JOIN projects p ON i.project_id = p.id
            WHERE i.customer_id = ?
              AND (i.reference_number = ? OR CAST(i.id AS TEXT) = ?)
              AND i.status IN ('pending', 'sent', 'overdue')
              AND i.amount - COALESCE(i.amount_paid, 0) > 0.005
            ORDER BY i.created_at DESC
        `).bind(customer.id, invoiceNumber, invoiceNumber).all<InvoiceRow>();

        const invoices = (invoiceResults.results || []).map((row) => ({
            id: row.id,
            referenceNumber: row.reference_number || null,
            amount: Math.round((Number(row.amount) - Number(row.amount_paid || 0)) * 100) / 100,
            invoiceTotal: Number(row.amount),
            amountPaid: Number(row.amount_paid || 0),
            invoiceType: row.invoice_type,
            invoiceTypeDisplay: INVOICE_TYPE_DISPLAY[row.invoice_type] || toTitleCase(row.invoice_type),
            status: row.status,
            statusDisplay: STATUS_DISPLAY[row.status] || toTitleCase(row.status),
            serviceName: row.service_type
                ? SERVICE_NAME_DISPLAY[row.service_type] || toTitleCase(row.service_type)
                : 'Service',
            createdAt: row.created_at,
        }));

        return new Response(JSON.stringify({
            success: true,
            // Only confirm the name when the email + invoice # actually matched.
            customerName: invoices.length ? customer.name : undefined,
            invoices,
        }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
        });
    } catch (error) {
        console.error('Guest lookup error:', error);
        return new Response(JSON.stringify({ success: false, error: 'Failed to look up invoices' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
        });
    }
};
