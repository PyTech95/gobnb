import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Printer, ArrowLeft } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import SimpleHeader from '../../components/growth/SimpleHeader';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Printable booking invoice / receipt: /invoice/<bookingId>. "Download PDF" = the browser's Save as PDF.
export default function InvoicePage() {
    const { bookingId } = useParams();
    const [inv, setInv] = useState(null);
    const [error, setError] = useState('');

    useEffect(() => {
        api.get(`/bookings/${bookingId}/invoice`).then((r) => setInv(r.data)).catch((e) => setError(errorMessage(e, 'Could not load the invoice.')));
    }, [bookingId]);

    useEffect(() => {
        if (inv) document.title = `Invoice ${inv.invoice_number} | GoBnB`;
    }, [inv]);

    if (error) return (
        <div className="min-h-screen bg-stone-50"><SimpleHeader />
            <div className="max-w-xl mx-auto mt-16 bg-white border border-stone-200 rounded-xl p-8 text-center">
                <p className="text-stone-700">{error}</p>
                <Link to="/dashboard" className="inline-block mt-4 underline">Back to my trips</Link>
            </div>
        </div>
    );
    if (!inv) return <div className="min-h-screen bg-stone-50"><SimpleHeader /><div className="max-w-3xl mx-auto mt-10 h-96 bg-stone-200 rounded-xl animate-pulse" /></div>;

    const is = inv.issuer || {};
    return (
        <div className="min-h-screen bg-stone-100 print:bg-white">
            <SimpleHeader />
            <div className="max-w-3xl mx-auto px-4 py-6 print:p-0">
                <div className="flex items-center justify-between mb-4 print:hidden">
                    <Link to="/dashboard" className="flex items-center gap-1 text-sm text-stone-600 hover:text-stone-900"><ArrowLeft className="h-4 w-4" />My trips</Link>
                    <button onClick={() => window.print()} className="flex items-center gap-2 px-4 py-2 rounded-full bg-stone-900 text-white text-sm" data-testid="print-invoice">
                        <Printer className="h-4 w-4" />Print / Save as PDF
                    </button>
                </div>

                <article className="bg-white rounded-xl border border-stone-200 p-6 sm:p-10 print:border-0 print:rounded-none" data-testid="invoice">
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-4 border-b border-stone-200 pb-6">
                        <div>
                            <div className="text-2xl font-bold text-orange-600">{is.company_name || 'GoBnB'}</div>
                            {is.address && <div className="text-sm text-stone-600 whitespace-pre-line mt-1">{is.address}{is.state ? `, ${is.state}` : ''}</div>}
                            {is.gstin && <div className="text-sm text-stone-600">GSTIN: {is.gstin}</div>}
                            {is.email && <div className="text-sm text-stone-600">{is.email}</div>}
                        </div>
                        <div className="sm:text-right">
                            <div className="text-lg font-semibold text-stone-900">{is.gstin ? 'Tax invoice' : 'Booking receipt'}</div>
                            <div className="text-sm text-stone-600">No. <span className="font-mono">{inv.invoice_number}</span></div>
                            <div className="text-sm text-stone-600">Date: {inv.invoice_date}</div>
                            <div className="text-sm text-stone-600">Booking: <span className="font-mono">{inv.booking_id.slice(-8).toUpperCase()}</span></div>
                        </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-6 py-6 border-b border-stone-200 text-sm">
                        <div>
                            <div className="text-xs uppercase tracking-wide text-stone-500 mb-1">Billed to</div>
                            <div className="font-medium text-stone-900">{inv.guest?.name}</div>
                            {inv.guest?.email && <div className="text-stone-600">{inv.guest.email}</div>}
                            {inv.guest?.phone && <div className="text-stone-600">{inv.guest.phone}</div>}
                        </div>
                        <div>
                            <div className="text-xs uppercase tracking-wide text-stone-500 mb-1">Stay</div>
                            <div className="font-medium text-stone-900">{inv.property?.title}</div>
                            <div className="text-stone-600">{inv.property?.location}</div>
                            <div className="text-stone-600">{inv.check_in} to {inv.check_out} · {inv.nights} night{inv.nights !== 1 ? 's' : ''} · {inv.guests} guest{inv.guests !== 1 ? 's' : ''}</div>
                            {inv.host?.name && <div className="text-stone-600">Host: {inv.host.name}</div>}
                        </div>
                    </div>

                    <table className="w-full text-sm mt-6">
                        <thead><tr className="text-left text-stone-500 border-b border-stone-200"><th className="py-2 font-medium">Description</th><th className="py-2 font-medium text-right">Amount</th></tr></thead>
                        <tbody>
                            {inv.lines.map((l) => (
                                <tr key={l.label} className="border-b border-stone-100">
                                    <td className={`py-2 ${l.kind === 'tax' ? 'pl-4 text-stone-500' : l.kind === 'discount' ? 'text-emerald-700' : 'text-stone-800'}`}>{l.label}{l.kind === 'fee' && <span className="text-stone-400"> (SAC {inv.sac_code})</span>}</td>
                                    <td className={`py-2 text-right tabular-nums ${l.kind === 'discount' ? 'text-emerald-700' : ''}`}>{l.amount < 0 ? `− ${inr(-l.amount)}` : inr(l.amount)}</td>
                                </tr>
                            ))}
                            <tr className="font-semibold text-stone-900"><td className="py-3">Total paid</td><td className="py-3 text-right tabular-nums">{inr(inv.total)}</td></tr>
                            {inv.refund_amount > 0 && <>
                                <tr className="text-stone-600"><td className="py-1">Refunded</td><td className="py-1 text-right tabular-nums">− {inr(inv.refund_amount)}</td></tr>
                                <tr className="font-semibold text-stone-900"><td className="py-1">Net amount</td><td className="py-1 text-right tabular-nums">{inr(inv.net_paid)}</td></tr>
                            </>}
                        </tbody>
                    </table>

                    <div className="mt-6 text-xs text-stone-500 space-y-1">
                        <p>Payment: {inv.payment_status?.replace('_', ' ')}{inv.payment_method ? ` via ${inv.payment_method}` : ''}{inv.payment_id ? ` · Ref ${inv.payment_id}` : ''}</p>
                        <p>The stay amount is collected by GoBnB on behalf of the host. GoBnB charges hosts 0% commission.</p>
                        {is.footer_note && <p>{is.footer_note}</p>}
                        <p>This is a computer-generated document and needs no signature.</p>
                    </div>
                </article>
            </div>
        </div>
    );
}
