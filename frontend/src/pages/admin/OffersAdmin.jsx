import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Plus, Trash2, TicketPercent, Coins } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { api, errorMessage, formatINR } from '../../lib/api';

const EMPTY = { code: '', title: '', description: '', kind: 'percent', value: 10, max_discount: 1000, min_amount: 0, min_nights: 1, first_booking_only: false, weekend_only: false, min_tier: '', valid_until: '', usage_limit: '', theme: 'orange', active: true };
const field = 'h-10 rounded-lg border border-stone-300 px-3 text-sm w-full';

/** Admin > Offers & rewards: coupon codes (create / switch off / delete, usage) and GoCoins settings. */
export default function OffersAdmin() {
  const [data, setData] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [rw, setRw] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => api.get('/admin/coupons').then((r) => { setData(r.data); setRw(r.data.rewards); }).catch((e) => toast.error(errorMessage(e)));
  useEffect(() => { load(); }, []);

  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const body = { ...form, value: Number(form.value), max_discount: form.max_discount ? Number(form.max_discount) : null,
        min_amount: Number(form.min_amount) || 0, min_nights: Number(form.min_nights) || 1, min_tier: form.min_tier || null,
        valid_until: form.valid_until ? new Date(`${form.valid_until}T23:59:59`).toISOString() : null,
        usage_limit: form.usage_limit ? Number(form.usage_limit) : null };
      await api.post('/admin/coupons', body);
      toast.success(`Offer ${form.code.toUpperCase()} saved`);
      setForm(EMPTY); load();
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  const toggle = (c) => api.post(`/admin/coupons/${c.code}/toggle`).then(load).catch((e) => toast.error(errorMessage(e)));
  const del = (c) => { if (window.confirm(`Delete ${c.code}?`)) api.delete(`/admin/coupons/${c.code}`).then(load).catch((e) => toast.error(errorMessage(e))); };
  const saveRw = () => api.post('/admin/rewards/settings', rw).then(() => toast.success('Rewards settings saved')).catch((e) => toast.error(errorMessage(e)));
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  if (!data) return <div className="p-8"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  return (
    <div className="p-6 lg:p-8 space-y-8 max-w-6xl">
      <div>
        <h1 className="text-2xl font-bold text-stone-900 flex items-center gap-2"><TicketPercent className="h-6 w-6 text-primary" />Offers &amp; rewards</h1>
        <p className="text-stone-500 text-sm">Coupon codes guests apply at checkout. Discounts and GoCoins are paid by GoBnB: the host payout never changes.</p>
      </div>

      <div className="bg-white rounded-2xl border border-stone-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-stone-500 text-left">
            <tr><th className="p-3">Code</th><th className="p-3">Offer</th><th className="p-3">Rules</th><th className="p-3">Used</th><th className="p-3">Given away</th><th className="p-3">Live</th><th className="p-3" /></tr>
          </thead>
          <tbody>
            {data.coupons.map((c) => (
              <tr key={c.code} className="border-t border-stone-100" data-testid={`admin-coupon-${c.code}`}>
                <td className="p-3 font-bold text-primary">{c.code}</td>
                <td className="p-3"><p className="font-medium">{c.title}</p><p className="text-xs text-stone-500">{c.kind === 'flat' ? formatINR(c.value) : `${c.value}%`}{c.max_discount ? ` · max ${formatINR(c.max_discount)}` : ''}</p></td>
                <td className="p-3 text-xs text-stone-600">
                  {[c.first_booking_only && 'First booking', c.min_nights > 1 && `${c.min_nights}+ nights`, c.min_amount > 0 && `Min ${formatINR(c.min_amount)}`, c.weekend_only && 'Weekend', c.min_tier && `${c.min_tier}+ tier`, c.usage_limit && `Limit ${c.usage_limit}`, c.valid_until && `Till ${new Date(c.valid_until).toLocaleDateString('en-IN')}`].filter(Boolean).join(' · ') || 'Anyone'}
                </td>
                <td className="p-3">{c.used}</td>
                <td className="p-3">{formatINR(c.total_discount)}</td>
                <td className="p-3"><Switch checked={!!c.active} onCheckedChange={() => toggle(c)} aria-label={`Switch ${c.code}`} /></td>
                <td className="p-3"><button type="button" onClick={() => del(c)} aria-label="Delete" className="text-stone-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form onSubmit={save} className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
        <h2 className="font-bold text-stone-900 flex items-center gap-2"><Plus className="h-5 w-5" />Add or update an offer</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="text-xs text-stone-600">Code<input required className={field} value={form.code} onChange={set('code')} placeholder="DIWALI20" /></label>
          <label className="text-xs text-stone-600 lg:col-span-2">Title<input required className={field} value={form.title} onChange={set('title')} placeholder="Diwali: 20% off" /></label>
          <label className="text-xs text-stone-600">Type<select className={field} value={form.kind} onChange={set('kind')}><option value="percent">% off</option><option value="flat">₹ off</option></select></label>
          <label className="text-xs text-stone-600 sm:col-span-2 lg:col-span-4">Description<input className={field} value={form.description} onChange={set('description')} /></label>
          <label className="text-xs text-stone-600">Value<input type="number" required className={field} value={form.value} onChange={set('value')} /></label>
          <label className="text-xs text-stone-600">Max discount ₹<input type="number" className={field} value={form.max_discount} onChange={set('max_discount')} /></label>
          <label className="text-xs text-stone-600">Min stay price ₹<input type="number" className={field} value={form.min_amount} onChange={set('min_amount')} /></label>
          <label className="text-xs text-stone-600">Min nights<input type="number" className={field} value={form.min_nights} onChange={set('min_nights')} /></label>
          <label className="text-xs text-stone-600">Valid until<input type="date" className={field} value={form.valid_until} onChange={set('valid_until')} /></label>
          <label className="text-xs text-stone-600">Total uses (blank = no limit)<input type="number" className={field} value={form.usage_limit} onChange={set('usage_limit')} /></label>
          <label className="text-xs text-stone-600">Rewards tier<select className={field} value={form.min_tier} onChange={set('min_tier')}><option value="">Everyone</option><option value="silver">Silver+</option><option value="gold">Gold+</option><option value="platinum">Platinum</option></select></label>
          <label className="text-xs text-stone-600">Colour<select className={field} value={form.theme} onChange={set('theme')}>{['orange', 'rose', 'emerald', 'sky', 'amber', 'violet'].map((x) => <option key={x}>{x}</option>)}</select></label>
        </div>
        <div className="flex flex-wrap gap-5 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.first_booking_only} onChange={set('first_booking_only')} />First booking only</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.weekend_only} onChange={set('weekend_only')} />Only stays with a Fri/Sat night</label>
        </div>
        <Button type="submit" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save offer'}</Button>
      </form>

      {rw && (
        <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
          <h2 className="font-bold text-stone-900 flex items-center gap-2"><Coins className="h-5 w-5 text-amber-500" />GoBnB Rewards (GoCoins)</h2>
          <p className="text-sm text-stone-500">Tiers: Explorer 2% · Silver (2 stays) 3% · Gold (5 stays) 4% · Platinum (10 stays) 5% back as GoCoins. 1 GoCoin = ₹1.</p>
          <div className="grid sm:grid-cols-4 gap-3 items-end">
            <label className="text-sm flex items-center gap-2"><Switch checked={rw.enabled} onCheckedChange={(v) => setRw({ ...rw, enabled: v })} />Rewards on</label>
            <label className="text-xs text-stone-600">Welcome bonus coins<input type="number" className={field} value={rw.welcome_coins} onChange={(e) => setRw({ ...rw, welcome_coins: Number(e.target.value) })} /></label>
            <label className="text-xs text-stone-600">Max coins per booking<input type="number" className={field} value={rw.max_redeem} onChange={(e) => setRw({ ...rw, max_redeem: Number(e.target.value) })} /></label>
            <label className="text-xs text-stone-600">Max % of booking total<input type="number" className={field} value={rw.max_redeem_percent} onChange={(e) => setRw({ ...rw, max_redeem_percent: Number(e.target.value) })} /></label>
          </div>
          <Button type="button" variant="outline" onClick={saveRw}>Save rewards settings</Button>
        </div>
      )}
    </div>
  );
}
