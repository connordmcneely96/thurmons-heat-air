'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchWithAuth } from '@/lib/auth'
import { formatDate } from '@/lib/utils'

interface Invoice {
    id: number
    referenceNumber: string | null
    amount: number
    amountPaid: number
    balance: number
    status: string
    description: string | null
    dueDate: string | null
    sentAt: string | null
    paidAt: string | null
    createdAt: string
    customerName: string | null
    customerEmail: string | null
    customerPhone: string | null
    serviceType: string | null
    payUrl: string | null
}

interface CustomerMatch {
    id: number
    name: string
    email: string
    phone: string | null
    address: string | null
    city: string | null
    state: string | null
    zip_code: string | null
}

const SERVICES: { value: string; label: string }[] = [
    { value: 'ac_repair', label: 'AC Repair & Service' },
    { value: 'heating', label: 'Heating & Furnace' },
    { value: 'maintenance', label: 'Maintenance & Tune-Up' },
    { value: 'installation', label: 'New System Installation' },
    { value: 'ductwork', label: 'Ductwork' },
    { value: 'ventilation', label: 'Ventilation' },
    { value: 'other', label: 'Other' },
]

const STATUS_STYLE: Record<string, { label: string; cls: string }> = {
    pending: { label: 'Not sent', cls: 'bg-gray-800 text-gray-300 border-gray-700' },
    sent: { label: 'Unpaid', cls: 'bg-yellow-900/40 text-yellow-400 border-yellow-700' },
    overdue: { label: 'Overdue', cls: 'bg-red-900/40 text-red-400 border-red-700' },
    paid: { label: 'Paid', cls: 'bg-green-900/40 text-green-400 border-green-700' },
    cancelled: { label: 'Cancelled', cls: 'bg-gray-800 text-gray-500 border-gray-700' },
    refunded: { label: 'Refunded', cls: 'bg-gray-800 text-gray-400 border-gray-700' },
}

const EMPTY_FORM = {
    name: '', email: '', phone: '', address: '', city: '', state: 'AR', zip: '',
    referenceNumber: '', amount: '', serviceType: 'ac_repair', description: '', dueDate: '',
}

const inputCls =
    'w-full px-3 py-2 border border-gray-700 bg-gray-800 text-white placeholder-gray-500 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ocean-blue'
const labelCls = 'block text-xs font-medium text-gray-400 mb-1'
const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export default function AdminInvoicesPage() {
    const [form, setForm] = useState(EMPTY_FORM)
    const [sendEmail, setSendEmail] = useState(true)
    const [submitting, setSubmitting] = useState(false)
    const [formError, setFormError] = useState<string | null>(null)
    const [duplicate, setDuplicate] = useState(false)
    const [created, setCreated] = useState<{ id: number; name: string; amount: number; emailed: boolean; emailError?: string; payUrl: string } | null>(null)
    const [showForm, setShowForm] = useState(true)

    const [matches, setMatches] = useState<CustomerMatch[]>([])
    const [matchedId, setMatchedId] = useState<number | null>(null)
    const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

    const [invoices, setInvoices] = useState<Invoice[]>([])
    const [filter, setFilter] = useState<'open' | 'paid' | 'all'>('open')
    const [loading, setLoading] = useState(true)
    const [listError, setListError] = useState<string | null>(null)
    const [busyId, setBusyId] = useState<number | null>(null)
    const [flash, setFlash] = useState<string | null>(null)
    const [copiedId, setCopiedId] = useState<number | null>(null)

    const loadInvoices = useCallback(async () => {
        setLoading(true)
        setListError(null)
        try {
            const res = await fetchWithAuth(`/api/admin/invoices${filter === 'all' ? '' : `?status=${filter}`}`)
            const data = (await res.json()) as { success: boolean; invoices?: Invoice[]; error?: string }
            if (data.success && data.invoices) setInvoices(data.invoices)
            else setListError(data.error || 'Failed to load invoices')
        } catch {
            setListError('Failed to load invoices')
        } finally {
            setLoading(false)
        }
    }, [filter])

    useEffect(() => {
        loadInvoices()
    }, [loadInvoices])

    function update(field: keyof typeof EMPTY_FORM, value: string) {
        setForm((f) => ({ ...f, [field]: value }))
        setFormError(null)
        setDuplicate(false)
        if (field === 'name' || field === 'email') {
            if (matchedId) setMatchedId(null)
            if (searchTimer.current) clearTimeout(searchTimer.current)
            const q = value.trim()
            if (q.length < 2) {
                setMatches([])
                return
            }
            searchTimer.current = setTimeout(async () => {
                try {
                    const res = await fetchWithAuth(`/api/admin/invoices?customer=${encodeURIComponent(q)}`)
                    const data = (await res.json()) as { success: boolean; customers?: CustomerMatch[] }
                    setMatches(data.success ? data.customers || [] : [])
                } catch {
                    setMatches([])
                }
            }, 300)
        }
    }

    function pickCustomer(c: CustomerMatch) {
        setForm((f) => ({
            ...f,
            name: c.name || f.name,
            email: c.email,
            phone: c.phone || '',
            address: c.address || '',
            city: c.city || '',
            state: c.state || 'AR',
            zip: c.zip_code || '',
        }))
        setMatchedId(c.id)
        setMatches([])
    }

    async function submit(e: React.FormEvent, allowDuplicate = false) {
        e.preventDefault()
        setSubmitting(true)
        setFormError(null)
        try {
            const res = await fetchWithAuth('/api/admin/invoices', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...form, amount: Number(form.amount), sendEmail, allowDuplicate }),
            })
            const data = (await res.json()) as {
                success: boolean; invoiceId?: number; emailed?: boolean; emailError?: string; payUrl?: string; error?: string; duplicate?: boolean
            }
            if (data.success && data.invoiceId) {
                setCreated({
                    id: data.invoiceId, name: form.name, amount: Number(form.amount),
                    emailed: !!data.emailed, emailError: data.emailError, payUrl: data.payUrl || '',
                })
                setForm(EMPTY_FORM)
                setMatchedId(null)
                setSendEmail(true)
                setFilter('open')
                loadInvoices()
            } else {
                setFormError(data.error || 'Failed to create invoice')
                setDuplicate(!!data.duplicate)
            }
        } catch {
            setFormError('Something went wrong. Please try again.')
        } finally {
            setSubmitting(false)
        }
    }

    async function action(inv: Invoice, act: 'resend' | 'cancel') {
        if (act === 'cancel' && !window.confirm(`Cancel invoice ${inv.referenceNumber ? `QB #${inv.referenceNumber}` : `#${inv.id}`} for ${inv.customerName}? The pay link will stop working.`)) return
        setBusyId(inv.id)
        setFlash(null)
        try {
            const res = await fetchWithAuth(`/api/admin/invoices/${inv.id}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: act }),
            })
            const data = (await res.json()) as { success: boolean; error?: string }
            if (data.success) {
                setFlash(act === 'resend' ? `Pay link emailed to ${inv.customerEmail}` : 'Invoice cancelled')
                loadInvoices()
            } else {
                setFlash(data.error || 'Action failed')
            }
        } finally {
            setBusyId(null)
        }
    }

    async function copyLink(inv: Invoice) {
        if (!inv.payUrl) return
        try {
            await navigator.clipboard.writeText(inv.payUrl)
            setCopiedId(inv.id)
            setTimeout(() => setCopiedId(null), 2000)
        } catch {
            window.prompt('Copy this pay link:', inv.payUrl)
        }
    }

    const openTotal = invoices.filter((i) => ['pending', 'sent', 'overdue'].includes(i.status)).reduce((s, i) => s + i.balance, 0)

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-white">Invoices</h1>
                    <p className="text-sm text-gray-500 mt-1">
                        Add a customer&apos;s invoice and email them a link to pay by card. No customer account needed.
                    </p>
                </div>
                {!showForm && (
                    <button
                        onClick={() => { setShowForm(true); setCreated(null) }}
                        className="px-4 py-2 bg-forest-green hover:bg-forest-green-700 text-white text-sm font-semibold rounded-lg"
                    >
                        + New Invoice
                    </button>
                )}
            </div>

            {created && (
                <div className="bg-green-900/20 border border-green-800 rounded-xl p-4 text-sm">
                    <p className="text-green-400 font-semibold">
                        Invoice created for {created.name}: {money(created.amount)}
                    </p>
                    <p className="text-gray-300 mt-1">
                        {created.emailed
                            ? 'The customer was emailed a pay link. You will get an email when they pay.'
                            : `Not emailed${created.emailError ? ` (${created.emailError})` : ''}. Use "Copy link" below to text it, or "Email link" to send it.`}
                    </p>
                </div>
            )}

            {showForm && (
                <form onSubmit={(e) => submit(e)} className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
                    <div className="px-5 py-3 bg-gray-800 border-b border-gray-700 flex items-center justify-between">
                        <h2 className="text-sm font-semibold text-white">New Invoice</h2>
                        <button type="button" onClick={() => setShowForm(false)} className="text-xs text-gray-400 hover:text-white">
                            Hide
                        </button>
                    </div>

                    <div className="p-5 space-y-6">
                        <fieldset>
                            <legend className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-3">Customer</legend>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="relative">
                                    <label className={labelCls} htmlFor="inv-name">Name *</label>
                                    <input id="inv-name" className={inputCls} value={form.name} required autoComplete="off"
                                        onChange={(e) => update('name', e.target.value)} placeholder="Jane Smith" />
                                </div>
                                <div className="relative">
                                    <label className={labelCls} htmlFor="inv-email">Email *</label>
                                    <input id="inv-email" type="email" className={inputCls} value={form.email} required autoComplete="off"
                                        onChange={(e) => update('email', e.target.value)} placeholder="jane@example.com" />
                                </div>
                                {matches.length > 0 && !matchedId && (
                                    <div className="md:col-span-2 -mt-2 bg-gray-800 border border-gray-700 rounded-lg overflow-hidden">
                                        <p className="px-3 py-2 text-xs text-gray-400 border-b border-gray-700">Existing customers. Click to fill in their info:</p>
                                        {matches.map((c) => (
                                            <button type="button" key={c.id} onClick={() => pickCustomer(c)}
                                                className="w-full text-left px-3 py-2 text-sm hover:bg-gray-700 flex flex-wrap gap-x-3">
                                                <span className="text-white font-medium">{c.name}</span>
                                                <span className="text-gray-400">{c.email}</span>
                                                {c.phone && <span className="text-gray-500">{c.phone}</span>}
                                            </button>
                                        ))}
                                    </div>
                                )}
                                {matchedId && (
                                    <p className="md:col-span-2 -mt-2 text-xs text-green-400">Existing customer selected. Their info on file is kept.</p>
                                )}
                                <div>
                                    <label className={labelCls} htmlFor="inv-phone">Phone</label>
                                    <input id="inv-phone" type="tel" className={inputCls} value={form.phone}
                                        onChange={(e) => update('phone', e.target.value)} placeholder="870-555-0123" />
                                </div>
                                <div>
                                    <label className={labelCls} htmlFor="inv-address">Street address</label>
                                    <input id="inv-address" className={inputCls} value={form.address}
                                        onChange={(e) => update('address', e.target.value)} placeholder="123 Main St" />
                                </div>
                                <div className="grid grid-cols-[1fr_70px_100px] gap-3 md:col-span-2">
                                    <div>
                                        <label className={labelCls} htmlFor="inv-city">City</label>
                                        <input id="inv-city" className={inputCls} value={form.city}
                                            onChange={(e) => update('city', e.target.value)} placeholder="El Dorado" />
                                    </div>
                                    <div>
                                        <label className={labelCls} htmlFor="inv-state">State</label>
                                        <input id="inv-state" className={inputCls} value={form.state} maxLength={2}
                                            onChange={(e) => update('state', e.target.value)} />
                                    </div>
                                    <div>
                                        <label className={labelCls} htmlFor="inv-zip">ZIP</label>
                                        <input id="inv-zip" className={inputCls} value={form.zip} inputMode="numeric"
                                            onChange={(e) => update('zip', e.target.value)} placeholder="71730" />
                                    </div>
                                </div>
                            </div>
                        </fieldset>

                        <fieldset>
                            <legend className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-3">Invoice</legend>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div>
                                    <label className={labelCls} htmlFor="inv-ref">QuickBooks invoice #</label>
                                    <input id="inv-ref" className={inputCls} value={form.referenceNumber}
                                        onChange={(e) => update('referenceNumber', e.target.value)} placeholder="1042" />
                                </div>
                                <div>
                                    <label className={labelCls} htmlFor="inv-amount">Amount due *</label>
                                    <div className="relative">
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">$</span>
                                        <input id="inv-amount" type="number" min="1" step="0.01" required className={`${inputCls} pl-7`}
                                            value={form.amount} onChange={(e) => update('amount', e.target.value)} placeholder="0.00" />
                                    </div>
                                </div>
                                <div>
                                    <label className={labelCls} htmlFor="inv-due">Due date</label>
                                    <input id="inv-due" type="date" className={inputCls} value={form.dueDate}
                                        onChange={(e) => update('dueDate', e.target.value)} />
                                </div>
                                <div>
                                    <label className={labelCls} htmlFor="inv-service">Service</label>
                                    <select id="inv-service" className={inputCls} value={form.serviceType}
                                        onChange={(e) => update('serviceType', e.target.value)}>
                                        {SERVICES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                                    </select>
                                </div>
                                <div className="md:col-span-2">
                                    <label className={labelCls} htmlFor="inv-desc">Description (customer sees this)</label>
                                    <input id="inv-desc" className={inputCls} value={form.description}
                                        onChange={(e) => update('description', e.target.value)} placeholder="Replaced capacitor and contactor on outdoor unit" />
                                </div>
                            </div>
                        </fieldset>

                        {formError && (
                            <div className="bg-red-900/20 border border-red-800 rounded-lg p-3 text-sm text-red-400 flex flex-wrap items-center gap-3">
                                <span>{formError}</span>
                                {duplicate && (
                                    <button type="button" onClick={(e) => submit(e as unknown as React.FormEvent, true)}
                                        className="px-3 py-1 border border-red-700 rounded-md text-xs text-red-300 hover:bg-red-900/40">
                                        Create it anyway
                                    </button>
                                )}
                            </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-gray-800">
                            <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
                                <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)}
                                    className="h-4 w-4 rounded border-gray-600 bg-gray-800" />
                                Email the customer a pay link now
                            </label>
                            <button type="submit" disabled={submitting}
                                className="px-5 py-2.5 bg-forest-green hover:bg-forest-green-700 text-white text-sm font-semibold rounded-lg disabled:opacity-50">
                                {submitting ? 'Creating...' : sendEmail ? 'Create & Send' : 'Create Invoice'}
                            </button>
                        </div>
                    </div>
                </form>
            )}

            <div className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
                <div className="px-5 py-3 bg-gray-800 border-b border-gray-700 flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-sm font-semibold text-white">
                        {filter === 'open' ? 'Unpaid invoices' : filter === 'paid' ? 'Paid invoices' : 'All invoices'}
                        {filter === 'open' && invoices.length > 0 && <span className="text-gray-400 font-normal"> &middot; {money(openTotal)} outstanding</span>}
                    </h2>
                    <div className="flex gap-1 text-xs">
                        {(['open', 'paid', 'all'] as const).map((f) => (
                            <button key={f} onClick={() => setFilter(f)}
                                className={`px-3 py-1 rounded-md border ${filter === f ? 'bg-gray-700 border-gray-600 text-white' : 'border-transparent text-gray-400 hover:text-white'}`}>
                                {f === 'open' ? 'Unpaid' : f === 'paid' ? 'Paid' : 'All'}
                            </button>
                        ))}
                    </div>
                </div>

                {flash && <div className="px-5 py-2 text-sm text-ocean-blue bg-gray-800/50 border-b border-gray-800">{flash}</div>}

                {loading ? (
                    <div className="p-8 text-center text-gray-400 text-sm">Loading invoices...</div>
                ) : listError ? (
                    <div className="p-4 text-red-400 text-sm">{listError}</div>
                ) : invoices.length === 0 ? (
                    <div className="p-8 text-center text-gray-400 text-sm">
                        {filter === 'open' ? 'No unpaid invoices.' : 'No invoices yet.'}
                    </div>
                ) : (
                    <div className="divide-y divide-gray-800">
                        {invoices.map((inv) => {
                            const st = STATUS_STYLE[inv.status] || { label: inv.status, cls: 'bg-gray-800 text-gray-300 border-gray-700' }
                            const open = ['pending', 'sent', 'overdue'].includes(inv.status)
                            const partial = open && inv.amountPaid > 0
                            return (
                                <div key={inv.id} className="px-5 py-4 flex flex-wrap items-center gap-4">
                                    <div className="flex-1 min-w-[200px]">
                                        <div className="text-white font-medium">
                                            {inv.customerName || 'Unknown customer'}
                                            <span className="text-gray-500 font-normal text-sm">
                                                {' '}&middot; {inv.referenceNumber ? `QB #${inv.referenceNumber}` : `Web #${inv.id}`}
                                            </span>
                                        </div>
                                        <div className="text-xs text-gray-500 mt-0.5">
                                            {inv.customerEmail}{inv.customerPhone ? ` · ${inv.customerPhone}` : ''}
                                        </div>
                                        {inv.description && <div className="text-xs text-gray-400 mt-1 line-clamp-1">{inv.description}</div>}
                                    </div>
                                    <div className="text-right min-w-[110px]">
                                        <div className="text-white font-semibold">{money(open ? inv.balance : inv.amount)}</div>
                                        <div className="text-xs text-gray-500">
                                            {partial ? `of ${money(inv.amount)}` : inv.status === 'paid' && inv.paidAt ? `paid ${formatDate(inv.paidAt)}` : `added ${formatDate(inv.createdAt)}`}
                                        </div>
                                    </div>
                                    <span className={`px-2 py-0.5 text-xs font-medium rounded-full border ${st.cls}`}>
                                        {partial ? 'Partly paid' : st.label}
                                    </span>
                                    {open && (
                                        <div className="flex gap-2 text-xs">
                                            <button onClick={() => copyLink(inv)} disabled={!inv.payUrl}
                                                className="px-3 py-1.5 border border-gray-700 rounded-md text-gray-300 hover:bg-gray-800">
                                                {copiedId === inv.id ? 'Copied!' : 'Copy link'}
                                            </button>
                                            <button onClick={() => action(inv, 'resend')} disabled={busyId === inv.id}
                                                className="px-3 py-1.5 border border-gray-700 rounded-md text-gray-300 hover:bg-gray-800 disabled:opacity-50">
                                                Email link
                                            </button>
                                            <button onClick={() => action(inv, 'cancel')} disabled={busyId === inv.id || inv.amountPaid > 0}
                                                title={inv.amountPaid > 0 ? 'Has a payment on it' : 'Cancel invoice'}
                                                className="px-3 py-1.5 border border-gray-700 rounded-md text-gray-500 hover:text-red-400 hover:border-red-800 disabled:opacity-40">
                                                Cancel
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )
                        })}
                    </div>
                )}
            </div>
        </div>
    )
}
