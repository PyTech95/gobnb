import React, { useEffect, useState } from 'react';
import { Clock, Home, MessageCircle, ShieldCheck, Zap } from 'lucide-react';
import { ChatAvatar } from '../ChatWindow';
import { api } from '../../lib/api';

/** "Meet your host" card on the listing page: who they are, how fast they reply, one big chat button. */
export default function HostContactCard({ propertyId, fallbackHost = {}, onMessage }) {
    const [h, setH] = useState(null);
    useEffect(() => {
        if (!propertyId) return;
        api.get(`/properties/${propertyId}/host-contact`).then((r) => setH(r.data)).catch(() => setH(null));
    }, [propertyId]);

    const name = h?.name || fallbackHost.name || 'your host';
    const avatar = h?.avatar || fallbackHost.avatar_url;
    const joined = h?.joined_year || fallbackHost.joined_year;
    const listings = h?.listings || fallbackHost.listings;
    const facts = [
        h?.response_time && { icon: Clock, text: `Replies ${h.response_time}` },
        h?.response_rate != null && { icon: Zap, text: `${h.response_rate}% response rate` },
        listings > 1 && { icon: Home, text: `${listings} stays on GoBnB` },
        (h?.verified || !h) && { icon: ShieldCheck, text: 'Verified host' },
    ].filter(Boolean);

    return (
        <div className="py-6 border-b border-stone-200" data-testid="host-card">
            <div className="rounded-3xl border border-orange-100 bg-gradient-to-br from-orange-50 via-white to-rose-50 p-5 shadow-sm">
                <div className="flex items-center gap-4">
                    <ChatAvatar name={name} src={avatar} online={h?.online} size="h-16 w-16" />
                    <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">Meet your host</p>
                        <p className="text-lg font-bold text-stone-900 truncate flex items-center gap-2">{name}
                            {h?.star_host && <span className="shrink-0 rounded-full bg-gradient-to-r from-amber-300 to-amber-400 px-2 py-0.5 text-[11px] font-bold text-amber-950" data-testid="host-star-badge">★ Star Host</span>}
                        </p>
                        <p className="text-sm text-stone-500">
                            {h?.online ? <span className="text-emerald-600 font-medium">● Online now</span> : joined ? `Hosting since ${joined}` : 'GoBnB host'}
                        </p>
                    </div>
                </div>
                {facts.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-2">
                        {facts.map(({ icon: Icon, text }) => (
                            <span key={text} className="inline-flex items-center gap-1.5 rounded-full bg-white border border-stone-200 px-3 py-1 text-xs font-medium text-stone-700">
                                <Icon className="h-3.5 w-3.5 text-orange-500" />{text}
                            </span>
                        ))}
                    </div>
                )}
                <button type="button" onClick={onMessage} data-testid="message-host"
                    className="mt-4 w-full flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 to-rose-500 text-white font-semibold py-3 shadow-md shadow-orange-500/25 hover:brightness-105 transition">
                    <MessageCircle className="h-5 w-5" />Chat with {name.split(' ')[0]}
                </button>
                {h?.star_host && <p className="mt-3 text-xs text-stone-600">⭐ Star Hosts are top-rated and reply fast to guests.</p>}
                <p className="mt-2 text-center text-xs text-stone-500">Ask about dates, food, parking or early check-in. Free, no booking needed.</p>
            </div>
        </div>
    );
}
