import React, { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { api } from '../../lib/api';
import Stars from './Stars';
import ReportDialog from '../safety/ReportDialog';

const CATS = [['cleanliness', 'Cleanliness'], ['accuracy', 'Accuracy'], ['location', 'Location'], ['value', 'Value']];

export default function ReviewsSection({ propertyId, onSummary }) {
  const [data, setData] = useState(null);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    api.get(`/properties/${propertyId}/reviews`).then((r) => { setData(r.data); onSummary && onSummary(r.data); }).catch(() => setData({ count: 0, items: [] }));
  }, [propertyId]);

  if (!data) return null;
  if (!data.count) {
    return (
      <section id="reviews" className="py-8 border-b border-stone-200">
        <h2 className="text-xl font-semibold mb-2">Reviews</h2>
        <p className="text-stone-500">No reviews yet. Guests can review after their stay.</p>
      </section>
    );
  }
  const items = showAll ? data.items : data.items.slice(0, 6);
  return (
    <section id="reviews" className="py-8 border-b border-stone-200" data-testid="reviews-section">
      <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
        <Star className="h-5 w-5 fill-stone-900" /> {data.average?.toFixed(1)} · {data.count} review{data.count > 1 ? 's' : ''}
      </h2>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {CATS.filter(([k]) => data.categories?.[k]).map(([k, label]) => (
          <div key={k}><p className="text-sm text-stone-600">{label}</p><p className="font-semibold">{data.categories[k]}</p></div>
        ))}
      </div>
      <div className="grid md:grid-cols-2 gap-6">
        {items.map((r) => (
          <div key={r.id}>
            <div className="flex items-center gap-3 mb-2">
              <div className="h-10 w-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-semibold">
                {r.guest_name?.[0] || 'G'}
              </div>
              <div>
                <p className="font-medium">{r.guest_name}</p>
                <p className="text-xs text-stone-500">{new Date(r.created_at).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</p>
              </div>
            </div>
            <Stars value={r.rating} size={12} />
            <p className="text-stone-700 mt-1 whitespace-pre-line">{r.comment}</p>
            <ReportDialog targetType="review" targetId={r.id} className="mt-1" />
            {r.host_reply && (
              <div className="mt-2 ml-3 border-l-2 border-stone-200 pl-3 text-sm text-stone-600">
                <span className="font-medium">Response from host: </span>{r.host_reply}
              </div>
            )}
          </div>
        ))}
      </div>
      {data.items.length > 6 && !showAll && (
        <button onClick={() => setShowAll(true)} className="mt-6 border border-stone-900 rounded-lg px-5 py-2.5 font-medium hover:bg-stone-50">
          Show all {data.count} reviews
        </button>
      )}
    </section>
  );
}
