import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { api } from '../../lib/api';

const timeAgo = (iso) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};

/** Bell with unread count; refreshes every 30s and when the app comes back to the foreground. */
export default function NotificationBell({ className = '' }) {
  const [data, setData] = useState({ items: [], unread: 0 });
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  const load = useCallback(() => {
    if (!localStorage.getItem('token')) return;
    api.get('/notifications').then((r) => setData(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    const onVis = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVis); };
  }, [load]);

  const openItem = async (n) => {
    setOpen(false);
    if (!n.is_read) api.post(`/notifications/${n.id}/read`).then(load);
    if (n.link && n.link !== window.location.pathname) navigate(n.link);
  };

  const readAll = async () => { await api.post('/notifications/read-all'); load(); };

  return (
    <Popover open={open} onOpenChange={(v) => { setOpen(v); if (v) load(); }}>
      <PopoverTrigger asChild>
        <button className={`relative p-2 rounded-full hover:bg-stone-100 ${className}`} aria-label={`Notifications (${data.unread} unread)`} data-testid="notification-bell">
          <Bell className="h-5 w-5 text-stone-700" />
          {data.unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
              {data.unread > 9 ? '9+' : data.unread}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[340px] max-w-[calc(100vw-24px)] p-0">
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <p className="font-semibold">Notifications</p>
          {data.unread > 0 && (
            <button onClick={readAll} className="text-xs text-primary flex items-center gap-1"><CheckCheck className="h-3.5 w-3.5" />Mark all read</button>
          )}
        </div>
        <div className="max-h-[60vh] overflow-y-auto">
          {data.items.length === 0 && <p className="p-6 text-center text-sm text-stone-500">You're all caught up</p>}
          {data.items.map((n) => (
            <button key={n.id} onClick={() => openItem(n)} className={`w-full text-left px-4 py-3 border-b last:border-0 hover:bg-stone-50 ${n.is_read ? '' : 'bg-primary/5'}`}>
              <div className="flex justify-between gap-2">
                <p className={`text-sm ${n.is_read ? 'text-stone-700' : 'font-semibold text-stone-900'}`}>{n.title}</p>
                <span className="text-[11px] text-stone-400 shrink-0">{timeAgo(n.created_at)}</span>
              </div>
              {n.body && <p className="text-xs text-stone-500 mt-0.5 line-clamp-2">{n.body}</p>}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
