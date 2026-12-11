import React, { useEffect, useState } from 'react';
import { FileText, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, errorMessage } from '../../lib/api';

const FIELDS = [
    ['company_name', 'Company / brand name', 'GoBnB'],
    ['gstin', 'GSTIN (leave empty if not registered yet)', '22AAAAA0000A1Z5'],
    ['address', 'Registered address', 'Office address, city, PIN'],
    ['state', 'State', 'Uttar Pradesh'],
    ['email', 'Billing / support email', 'support@gobnb.co.in'],
    ['footer_note', 'Note at the bottom of every invoice', 'Thank you for booking with GoBnB'],
];

// Admin > System Settings: details printed on guest invoices.
export default function InvoiceSettingsCard() {
    const [s, setS] = useState(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => { api.get('/admin/settings/invoice').then((r) => setS(r.data)).catch(() => setS({})); }, []);

    const save = async () => {
        setSaving(true);
        try {
            const { data } = await api.put('/admin/settings/invoice', { ...s, fee_gst_percent: Number(s.fee_gst_percent ?? 18) });
            setS(data);
            toast.success('Invoice details saved');
        } catch (e) { toast.error(errorMessage(e)); } finally { setSaving(false); }
    };

    if (!s) return <Card><CardContent className="py-10 text-center text-stone-500">Loading…</CardContent></Card>;
    return (
        <Card data-testid="invoice-settings">
            <CardHeader>
                <CardTitle className="flex items-center gap-2"><FileText className="h-5 w-5" />Guest invoices (GST)</CardTitle>
                <CardDescription>Shown on the invoice guests download from My trips. With a GSTIN it is titled "Tax invoice", without it "Booking receipt". Check GST rules with your CA.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                {FIELDS.map(([k, label, ph]) => (
                    <div key={k}>
                        <Label htmlFor={`inv-${k}`}>{label}</Label>
                        <Input id={`inv-${k}`} value={s[k] || ''} placeholder={ph} onChange={(e) => setS({ ...s, [k]: e.target.value })} />
                    </div>
                ))}
                <div>
                    <Label htmlFor="inv-gst">GST % included in the guest service fee</Label>
                    <Input id="inv-gst" type="number" min="0" max="28" value={s.fee_gst_percent ?? 18} onChange={(e) => setS({ ...s, fee_gst_percent: e.target.value })} className="w-32" />
                </div>
                <Button onClick={save} disabled={saving}>{saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save invoice details</Button>
            </CardContent>
        </Card>
    );
}
