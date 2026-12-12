import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { api } from '../../lib/api';

/** Profile card: people you blocked, with Unblock. */
export default function BlockedUsers() {
  const [items, setItems] = useState(null);
  const load = () => api.get('/blocks').then((r) => setItems(r.data)).catch(() => setItems([]));
  useEffect(() => { load(); }, []);
  const unblock = async (id) => {
    try { await api.delete(`/blocks/${id}`); toast.success('Unblocked'); load(); }
    catch { toast.error('Could not unblock'); }
  };
  return (
    <Card data-testid="blocked-users">
      <CardHeader>
        <CardTitle>Blocked people</CardTitle>
        <CardDescription>Blocked people can't message you, and their reviews are hidden for you. Block someone from the ⋮ menu in a chat.</CardDescription>
      </CardHeader>
      <CardContent>
        {items === null ? <p className="text-sm text-stone-500">Loading…</p> : !items.length ? (
          <p className="text-sm text-stone-500">You haven't blocked anyone.</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {items.map((b) => (
              <li key={b.blocked_id} className="flex items-center justify-between py-2.5">
                <span className="text-sm font-medium">{b.blocked_name || 'User'}</span>
                <Button size="sm" variant="outline" onClick={() => unblock(b.blocked_id)}>Unblock</Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
