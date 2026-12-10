import React, { useEffect, useState } from 'react';
import { KeyRound, Wifi, Car, BookOpen, Clock, Phone } from 'lucide-react';
import { api } from '../../lib/api';

const Row = ({ icon: Icon, title, children }) => (
  <div className="flex gap-3">
    <Icon className="h-5 w-5 text-stone-500 shrink-0 mt-0.5" />
    <div className="min-w-0"><p className="text-sm font-medium">{title}</p><div className="text-sm text-stone-600 whitespace-pre-line break-words">{children}</div></div>
  </div>
);

/** Shown to a guest once the booking is confirmed. */
export default function ArrivalGuide({ bookingId }) {
  const [g, setG] = useState(null);
  useEffect(() => { api.get(`/bookings/${bookingId}/arrival-guide`).then((r) => setG(r.data)).catch(() => setG(false)); }, [bookingId]);
  if (!g) return null;
  return (
    <div className="rounded-xl border border-stone-200 p-4 space-y-3" data-testid="arrival-guide">
      <p className="font-semibold">Arrival guide</p>
      <Row icon={Clock} title="Check-in / check-out">After {g.check_in_time || '14:00'} · before {g.check_out_time || '11:00'}</Row>
      {g.arrival_instructions && <Row icon={KeyRound} title="How to get in">{g.arrival_instructions}</Row>}
      {(g.wifi_name || g.wifi_password) && <Row icon={Wifi} title="WiFi">{g.wifi_name}{g.wifi_password ? ` · password: ${g.wifi_password}` : ''}</Row>}
      {g.parking_instructions && <Row icon={Car} title="Parking">{g.parking_instructions}</Row>}
      {g.house_manual && <Row icon={BookOpen} title="House manual">{g.house_manual}</Row>}
      {g.host_phone && <Row icon={Phone} title={`Host: ${g.host_name}`}><a className="text-primary" href={`tel:${g.host_phone}`}>{g.host_phone}</a></Row>}
    </div>
  );
}
