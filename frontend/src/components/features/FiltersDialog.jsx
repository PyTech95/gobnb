import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { EMPTY_FILTERS, TOGGLE_FILTERS } from '../../hooks/usePropertySearch';

const AMENITIES = ['WiFi', 'AC', 'Kitchen', 'Parking', 'Pool', 'TV', 'Hot Water', 'Garden'];
const SORTS = [['', 'Recommended'], ['price_asc', 'Price: low to high'], ['price_desc', 'Price: high to low'], ['rating', 'Top rated'], ['newest', 'Newest']];

export default function FiltersDialog({ open, onOpenChange, value, onApply }) {
  const [f, setF] = useState(value || EMPTY_FILTERS);
  useEffect(() => { if (open) setF(value || EMPTY_FILTERS); }, [open, value]);
  const toggleAmenity = (a) => setF({ ...f, amenities: f.amenities.includes(a) ? f.amenities.filter((x) => x !== a) : [...f.amenities, a] });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto" data-testid="filters-dialog">
        <DialogHeader><DialogTitle>Filters</DialogTitle></DialogHeader>
        <div className="space-y-6">
          <section>
            <h3 className="font-semibold mb-3">Price per night (₹)</h3>
            <div className="grid grid-cols-2 gap-3">
              <div><Label htmlFor="f-min">Minimum</Label><Input id="f-min" type="number" inputMode="numeric" min="0" placeholder="0" value={f.min_price} onChange={(e) => setF({ ...f, min_price: e.target.value })} /></div>
              <div><Label htmlFor="f-max">Maximum</Label><Input id="f-max" type="number" inputMode="numeric" min="0" placeholder="Any" value={f.max_price} onChange={(e) => setF({ ...f, max_price: e.target.value })} /></div>
            </div>
          </section>
          <section>
            <label className="flex items-start gap-3 cursor-pointer">
              <input type="checkbox" className="h-5 w-5 mt-0.5 accent-[#e07b39]" checked={!!f.instant_book}
                onChange={(e) => setF({ ...f, instant_book: e.target.checked })} data-testid="filter-instant-book" />
              <span><span className="font-semibold block">⚡ Instant Book</span>
                <span className="text-sm text-stone-500">Stays confirmed as soon as you pay, no waiting for the host</span></span>
            </label>
          </section>
          <section>
            <h3 className="font-semibold mb-3">Stay preferences</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {TOGGLE_FILTERS.map(({ key, label, emoji, hint }) => (
                <label key={key} className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition ${f[key] ? 'border-stone-900 bg-stone-50' : 'border-stone-200'}`}>
                  <input type="checkbox" className="h-4 w-4 mt-1 accent-[#e07b39]" checked={!!f[key]} onChange={(e) => setF({ ...f, [key]: e.target.checked })} data-testid={`filter-${key}`} />
                  <span><span className="font-medium text-sm block">{emoji} {label}</span><span className="text-xs text-stone-500">{hint}</span></span>
                </label>
              ))}
            </div>
          </section>
          <section>
            <h3 className="font-semibold mb-3">Bedrooms</h3>
            <div className="flex flex-wrap gap-2">
              {['', '1', '2', '3', '4'].map((b) => (
                <button key={b} type="button" onClick={() => setF({ ...f, bedrooms: b })}
                  className={`px-4 py-2 rounded-full border text-sm ${f.bedrooms === b ? 'bg-stone-900 text-white border-stone-900' : 'border-stone-300'}`}>
                  {b ? `${b}+` : 'Any'}
                </button>
              ))}
            </div>
          </section>
          <section>
            <h3 className="font-semibold mb-3">Amenities</h3>
            <div className="grid grid-cols-2 gap-2">
              {AMENITIES.map((a) => (
                <label key={a} className="flex items-center gap-2 text-sm py-1">
                  <input type="checkbox" className="h-4 w-4 accent-[#e07b39]" checked={f.amenities.includes(a)} onChange={() => toggleAmenity(a)} />{a}
                </label>
              ))}
            </div>
          </section>
          <section>
            <h3 className="font-semibold mb-3">Sort by</h3>
            <select className="w-full border rounded-lg h-10 px-3 text-sm" value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value })}>
              {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </section>
        </div>
        <div className="flex items-center justify-between pt-4 border-t">
          <button type="button" className="underline text-sm font-medium" onClick={() => setF(EMPTY_FILTERS)}>Clear all</button>
          <Button onClick={() => { onApply(f); onOpenChange(false); }} data-testid="apply-filters">Show stays</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
