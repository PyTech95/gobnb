import React, { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Star } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '../../lib/api';
import Stars from '../../components/features/Stars';

const HostReviews = () => {
    const [d, setD] = useState(null);
    const [replying, setReplying] = useState(null);
    const [text, setText] = useState('');
    const load = () => api.get('/host/reviews').then(r => setD(r.data)).catch(() => setD({ count: 0, items: [] }));
    useEffect(() => { load(); }, []);

    const sendReply = async (id) => {
        try { await api.post(`/reviews/${id}/reply`, { reply: text }); toast.success('Reply posted'); setReplying(null); setText(''); load(); }
        catch (e) { toast.error(errorMessage(e)); }
    };

    if (!d) return <div className="p-8"><div className="h-40 bg-stone-100 rounded-xl animate-pulse" /></div>;
    return (
        <div className="p-4 sm:p-8 space-y-6" data-testid="host-reviews">
            <div>
                <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900">Reviews</h1>
                <p className="text-stone-500 mt-1">What guests say about your stays. A polite reply builds trust.</p>
            </div>
            <Card><CardContent className="p-5 flex flex-wrap items-center gap-6">
                <div className="flex items-center gap-2"><Star className="h-8 w-8 fill-amber-400 text-amber-400" /><span className="text-3xl font-bold">{d.average ? d.average.toFixed(1) : '–'}</span></div>
                <p className="text-stone-600">{d.count} review{d.count === 1 ? '' : 's'}</p>
                {d.distribution && (
                    <div className="flex-1 min-w-[200px] space-y-1">
                        {Object.entries(d.distribution).map(([s, n]) => (
                            <div key={s} className="flex items-center gap-2 text-xs">
                                <span className="w-3">{s}</span>
                                <div className="flex-1 h-2 bg-stone-100 rounded"><div className="h-2 bg-amber-400 rounded" style={{ width: `${d.count ? (n / d.count) * 100 : 0}%` }} /></div>
                                <span className="w-6 text-right text-stone-500">{n}</span>
                            </div>
                        ))}
                    </div>
                )}
            </CardContent></Card>
            {d.items.length === 0 && <p className="text-center text-stone-500 py-10">No reviews yet. Guests can review after their stay.</p>}
            {d.items.map(r => (
                <Card key={r.id}><CardContent className="p-5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                        <div><p className="font-semibold">{r.guest_name}</p><p className="text-xs text-stone-500">{r.property_name} · {new Date(r.created_at).toLocaleDateString('en-IN')}</p></div>
                        <Stars value={r.rating} size={14} />
                    </div>
                    <p className="text-stone-700 whitespace-pre-line">{r.comment}</p>
                    {r.host_reply ? (
                        <p className="text-sm text-stone-600 border-l-2 pl-3"><b>Your reply:</b> {r.host_reply}</p>
                    ) : replying === r.id ? (
                        <div className="space-y-2">
                            <Textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Thank the guest, respond to any feedback…" />
                            <div className="flex gap-2"><Button size="sm" onClick={() => sendReply(r.id)} disabled={!text.trim()}>Post reply</Button><Button size="sm" variant="ghost" onClick={() => setReplying(null)}>Cancel</Button></div>
                        </div>
                    ) : <Button size="sm" variant="outline" onClick={() => { setReplying(r.id); setText(''); }}>Reply</Button>}
                </CardContent></Card>
            ))}
        </div>
    );
};

export default HostReviews;
