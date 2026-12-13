import React, { useCallback, useEffect, useState } from 'react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import {
    Users, Eye, Activity, UserPlus, CalendarCheck, Radio, Search, X, Globe, Smartphone,
    MapPin, MousePointerClick, ShieldCheck, RefreshCw, Route,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '../../lib/api';

const fmtDay = (d) => { try { return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }); } catch { return d; } };
const when = (iso) => { try { return new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); } catch { return ''; } };

const EVENT_LABEL = {
    page_view: 'Opened page', search: 'Searched', property_view: 'Viewed stay', booking_start: 'Started booking',
    booking_paid: 'Paid for booking', login: 'Logged in', signup: 'Signed up', wishlist: 'Saved to wishlist',
    listing_import: 'Imported listing', listing_submit: 'Submitted listing', support_open: 'Opened help chat',
};

function Stat({ icon: Icon, label, value, hint }) {
    return (
        <div className="rounded-2xl border border-stone-200 bg-white p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-stone-500"><Icon className="h-4 w-4" />{label}</div>
            <div className="mt-2 text-2xl font-semibold text-stone-900 tabular-nums">{value ?? 0}</div>
            {hint && <div className="mt-1 text-xs text-stone-500">{hint}</div>}
        </div>
    );
}

function TopList({ title, icon: Icon, rows, empty = 'No data yet' }) {
    const max = Math.max(1, ...(rows || []).map((r) => r.count));
    return (
        <div className="rounded-2xl border border-stone-200 bg-white p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-stone-800"><Icon className="h-4 w-4 text-stone-500" />{title}</div>
            {!rows?.length ? <p className="text-sm text-stone-400">{empty}</p> : (
                <ul className="space-y-2">
                    {rows.map((r) => (
                        <li key={r.name} className="text-sm">
                            <div className="flex justify-between gap-3"><span className="truncate text-stone-700">{r.name}</span><span className="tabular-nums text-stone-500">{r.count}</span></div>
                            <div className="mt-1 h-1.5 rounded-full bg-stone-100"><div className="h-1.5 rounded-full bg-rose-500" style={{ width: `${(r.count / max) * 100}%` }} /></div>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

/** Side drawer with one visitor's or user's full journey. Also used from Guest management. */
export function JourneyDrawer({ vid, userId, onClose }) {
    const [data, setData] = useState(null);
    useEffect(() => {
        if (!vid && !userId) return;
        setData(null);
        api.get('/admin/analytics/journey', { params: vid ? { vid } : { user_id: userId } })
            .then((r) => setData(r.data)).catch((e) => { toast.error(errorMessage(e)); onClose(); });
    }, [vid, userId]);
    if (!vid && !userId) return null;
    const v = data?.visitor; const u = data?.user;
    return (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={onClose}>
            <div className="h-full w-full max-w-lg overflow-y-auto bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()} data-testid="journey-drawer">
                <div className="mb-4 flex items-start justify-between">
                    <div>
                        <h3 className="text-lg font-semibold">{u?.name || v?.user_name || 'Anonymous visitor'}</h3>
                        <p className="text-xs text-stone-500">{u?.email || v?.user_email || (vid ? `Visitor ${vid.slice(0, 8)}…` : '')}</p>
                    </div>
                    <button onClick={onClose} className="rounded-full p-2 hover:bg-stone-100" aria-label="Close"><X className="h-5 w-5" /></button>
                </div>
                {!data ? <p className="text-sm text-stone-500">Loading journey…</p> : (
                    <div className="space-y-5 text-sm">
                        <div className="grid grid-cols-2 gap-2 text-xs">
                            {v && <><Info k="Device" val={`${v.device || ''} · ${v.os || ''} · ${v.browser || ''}`} /><Info k="First seen" val={when(v.first_seen)} />
                                <Info k="Came from" val={v.first_referrer || 'Direct'} /><Info k="Last seen" val={when(v.last_seen)} /></>}
                            {u && <><Info k="Phone" val={u.phone || '—'} /><Info k="Role" val={u.role} /></>}
                            <Info k="Pages/events" val={data.summary?.events} /><Info k="Completed stays" val={data.summary?.stays} />
                        </div>
                        {data.searched_places?.length > 0 && <Section title="Searched for">
                            <div className="flex flex-wrap gap-1.5">{data.searched_places.map((p) => <span key={p} className="rounded-full bg-stone-100 px-2.5 py-1 text-xs">{p}</span>)}</div>
                        </Section>}
                        {data.stays?.length > 0 && <Section title="Bookings & stays">
                            {data.stays.map((s) => (
                                <div key={s.booking_id} className="rounded-xl border border-stone-200 p-3">
                                    <div className="font-medium">{s.property || 'Listing'}</div>
                                    <div className="text-xs text-stone-500">{s.location} · {s.check_in} → {s.check_out}</div>
                                    <div className="mt-1 text-xs"><span className="rounded bg-stone-100 px-1.5 py-0.5">{s.status}</span> <span className="text-stone-500">{s.payment_status}</span>{s.total ? ` · ₹${Math.round(s.total).toLocaleString('en-IN')}` : ''}</div>
                                </div>
                            ))}
                        </Section>}
                        {data.reviews?.length > 0 && <Section title="Reviews written">
                            {data.reviews.map((r, i) => <div key={i} className="text-xs"><b>{'★'.repeat(Math.round(r.rating || 0))}</b> {r.comment}</div>)}
                        </Section>}
                        {data.support?.length > 0 && <Section title="Help chats">
                            {data.support.map((c) => <div key={c.id} className="text-xs">{c.subject} · <span className="text-stone-500">{c.status}</span></div>)}
                        </Section>}
                        <Section title="Timeline (latest first)">
                            {!data.events?.length ? <p className="text-xs text-stone-400">No tracked activity. Tracking only happens for visitors who accept analytics cookies.</p> : (
                                <ol className="relative space-y-2 border-l border-stone-200 pl-4">
                                    {data.events.slice(0, 200).map((e, i) => (
                                        <li key={i} className="text-xs">
                                            <span className="absolute -left-1 mt-1 h-2 w-2 rounded-full bg-rose-400" />
                                            <span className="font-medium text-stone-800">{EVENT_LABEL[e.type] || e.type}</span>
                                            {e.type === 'search' && e.props?.location ? ` · ${e.props.location}` : ''}
                                            {e.path ? <span className="text-stone-500"> · {e.path}</span> : ''}
                                            <div className="text-[11px] text-stone-400">{when(e.ts)}</div>
                                        </li>
                                    ))}
                                </ol>
                            )}
                        </Section>
                    </div>
                )}
            </div>
        </div>
    );
}
const Info = ({ k, val }) => <div className="rounded-lg bg-stone-50 p-2"><div className="text-stone-500">{k}</div><div className="truncate font-medium text-stone-800">{val ?? '—'}</div></div>;
const Section = ({ title, children }) => <div><h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">{title}</h4><div className="space-y-2">{children}</div></div>;

/** Admin: who visits the site and app, where they come from and what they do. */
export default function VisitorAnalytics() {
    const [days, setDays] = useState(7);
    const [data, setData] = useState(null);
    const [visitors, setVisitors] = useState([]);
    const [q, setQ] = useState('');
    const [signedIn, setSignedIn] = useState(false);
    const [openVid, setOpenVid] = useState(null);

    const load = useCallback(async () => {
        try {
            const [o, v] = await Promise.all([
                api.get('/admin/analytics/overview', { params: { days } }),
                api.get('/admin/analytics/visitors', { params: { q, signed_in: signedIn, limit: 100 } }),
            ]);
            setData(o.data); setVisitors(v.data.items || []);
        } catch (e) { toast.error(errorMessage(e)); }
    }, [days, q, signedIn]);
    useEffect(() => { const t = setTimeout(load, q ? 350 : 0); return () => clearTimeout(t); }, [load, q]);
    const closeDrawer = useCallback(() => setOpenVid(null), []);

    const funnelMax = Math.max(1, ...(data?.funnel || []).map((f) => f.visitors));
    return (
        <div className="p-4 sm:p-8 space-y-6" data-testid="visitor-analytics">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-2xl font-semibold text-stone-900">Visitor analytics</h2>
                    <p className="text-sm text-stone-500">Website and app visitors. Detailed journeys only for people who accepted analytics cookies.</p>
                </div>
                <div className="flex items-center gap-2">
                    {[1, 7, 30, 90].map((d) => (
                        <button key={d} onClick={() => setDays(d)} className={`rounded-full px-3 py-1.5 text-sm ${days === d ? 'bg-stone-900 text-white' : 'bg-white border border-stone-200 text-stone-700'}`}>{d === 1 ? 'Today' : `${d} days`}</button>
                    ))}
                    <button onClick={load} className="rounded-full border border-stone-200 bg-white p-2" aria-label="Refresh"><RefreshCw className="h-4 w-4" /></button>
                </div>
            </div>

            {!data ? <p className="text-sm text-stone-500">Loading…</p> : <>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                    <Stat icon={Radio} label="Live now" value={data.live_now} hint="last 5 minutes" />
                    <Stat icon={Users} label="Visitors" value={data.visitors} hint={`${data.new_visitors} new`} />
                    <Stat icon={Activity} label="Sessions" value={data.sessions} />
                    <Stat icon={Eye} label="Page views" value={data.pageviews_total} hint={`${data.pageviews_tracked} with consent`} />
                    <Stat icon={UserPlus} label="Sign-ups" value={data.signups} />
                    <Stat icon={CalendarCheck} label="Bookings" value={data.bookings} />
                </div>

                <div className="grid gap-4 lg:grid-cols-3">
                    <div className="rounded-2xl border border-stone-200 bg-white p-4 lg:col-span-2">
                        <div className="mb-2 text-sm font-semibold text-stone-800">Traffic</div>
                        <div className="h-64">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={data.series} margin={{ left: -20, right: 8, top: 8 }}>
                                    <defs>
                                        <linearGradient id="pv" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f43f5e" stopOpacity={0.25} /><stop offset="100%" stopColor="#f43f5e" stopOpacity={0} /></linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f1f1" />
                                    <XAxis dataKey="day" tickFormatter={fmtDay} tick={{ fontSize: 11 }} />
                                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                                    <Tooltip labelFormatter={fmtDay} />
                                    <Area type="monotone" dataKey="pageviews" name="Page views" stroke="#f43f5e" fill="url(#pv)" strokeWidth={2} />
                                    <Area type="monotone" dataKey="visitors" name="Visitors (consented)" stroke="#57534e" fill="transparent" strokeWidth={2} />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                    <div className="rounded-2xl border border-stone-200 bg-white p-4">
                        <div className="mb-3 text-sm font-semibold text-stone-800">Booking funnel</div>
                        <div className="space-y-3">
                            {data.funnel.map((f, i) => (
                                <div key={f.step}>
                                    <div className="flex justify-between text-sm"><span>{f.step}</span><span className="tabular-nums text-stone-500">{f.visitors}{i > 0 && data.funnel[0].visitors ? ` · ${Math.round((f.visitors / data.funnel[0].visitors) * 100)}%` : ''}</span></div>
                                    <div className="mt-1 h-2.5 rounded-full bg-stone-100"><div className="h-2.5 rounded-full bg-gradient-to-r from-rose-500 to-orange-400" style={{ width: `${(f.visitors / funnelMax) * 100}%` }} /></div>
                                </div>
                            ))}
                        </div>
                        <div className="mt-4 flex items-center gap-2 rounded-xl bg-stone-50 p-3 text-xs text-stone-600"><ShieldCheck className="h-4 w-4 shrink-0" />{data.consent_declined} visits chose "only necessary" cookies, so they are counted but not tracked.</div>
                    </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                    <TopList title="Top pages" icon={MousePointerClick} rows={data.top_pages} />
                    <TopList title="Came from" icon={Globe} rows={data.referrers} />
                    <TopList title="Campaigns (utm_source)" icon={Route} rows={data.utm_sources} empty="Add ?utm_source=instagram to your links to see campaigns" />
                    <TopList title="Devices" icon={Smartphone} rows={data.devices} />
                    <TopList title="Browsers" icon={Globe} rows={data.browsers} />
                    <TopList title="Places searched" icon={MapPin} rows={data.top_searches} />
                    <div className="md:col-span-2"><TopList title="Most viewed stays" icon={Eye} rows={data.top_properties} /></div>
                </div>
            </>}

            <div className="rounded-2xl border border-stone-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 p-4">
                    <div className="text-sm font-semibold text-stone-800">Visitors</div>
                    <div className="flex items-center gap-3">
                        <label className="flex items-center gap-2 text-sm text-stone-600"><input type="checkbox" checked={signedIn} onChange={(e) => setSignedIn(e.target.checked)} />Signed-in only</label>
                        <div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-stone-400" />
                            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, email or IP" className="w-56 rounded-full border border-stone-200 py-2 pl-8 pr-3 text-sm" /></div>
                    </div>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-stone-50 text-left text-xs text-stone-500"><tr>
                            <th className="p-3">Visitor</th><th className="p-3">Device</th><th className="p-3">Came from</th><th className="p-3">Pages</th><th className="p-3">Last seen</th><th className="p-3" />
                        </tr></thead>
                        <tbody>
                            {!visitors.length && <tr><td colSpan={6} className="p-6 text-center text-stone-400">No visitors tracked yet.</td></tr>}
                            {visitors.map((v) => (
                                <tr key={v.vid} className="border-t border-stone-100 hover:bg-stone-50">
                                    <td className="p-3"><div className="font-medium text-stone-800">{v.user_name || 'Anonymous'}</div><div className="text-xs text-stone-500">{v.user_email || v.ip || v.vid.slice(0, 8)}</div></td>
                                    <td className="p-3 text-stone-600">{v.app === 'android' || v.app === 'ios' ? `${v.app} app` : v.device} · {v.browser}</td>
                                    <td className="p-3 text-stone-600">{v.first_referrer || (v.first_utm?.utm_source ? `utm: ${v.first_utm.utm_source}` : 'Direct')}</td>
                                    <td className="p-3 tabular-nums">{v.pageviews || 0}</td>
                                    <td className="p-3 text-stone-600">{when(v.last_seen)}</td>
                                    <td className="p-3 text-right"><button onClick={() => setOpenVid(v.vid)} className="rounded-full border border-stone-200 px-3 py-1 text-xs font-medium hover:bg-white">Journey</button></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
            <JourneyDrawer vid={openVid} onClose={closeDrawer} />
        </div>
    );
}
