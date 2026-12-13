import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Star, X } from 'lucide-react';
import { formatINR } from '../../lib/api';

// Same free tiles as the host location picker (OSM, CARTO as fallback).
const TILES = [
    { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: '&copy; OpenStreetMap contributors', subdomains: 'abc' },
    { url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', attribution: '&copy; OpenStreetMap contributors &copy; CARTO', subdomains: 'abcd' },
];

const priceIcon = (p, active) => L.divIcon({
    className: 'gobnb-price-pin',
    html: `<div style="transform:translate(-50%,-100%);display:inline-block;white-space:nowrap;padding:5px 10px;border-radius:999px;font:700 13px/1 system-ui,sans-serif;
        box-shadow:0 2px 8px rgba(0,0,0,.25);border:1px solid ${active ? '#111' : 'rgba(0,0,0,.08)'};
        background:${active ? '#1c1917' : '#fff'};color:${active ? '#fff' : '#1c1917'}">${formatINR(p.price_per_night)}</div>`,
    iconSize: [0, 0],
});

/**
 * Airbnb / Agoda style map of search results: price pins, tap a pin for a mini card.
 * Uses map_lat/map_lng from /api/search (the listing's pin, or its city centre).
 */
export default function SearchMap({ properties = [], checkIn, checkOut, className = '' }) {
    const boxRef = useRef(null);
    const mapRef = useRef(null);
    const layerRef = useRef(null);
    const [active, setActive] = useState(null);
    const pins = useMemo(() => properties.filter((p) => Number.isFinite(p.map_lat) && Number.isFinite(p.map_lng)), [properties]);

    useEffect(() => {
        if (!boxRef.current || mapRef.current) return undefined;
        const map = L.map(boxRef.current, { zoomControl: true, attributionControl: true }).setView([22.5, 79], 4);
        let idx = 0;
        let errors = 0;
        let layer;
        const addTiles = () => {
            const t = TILES[idx];
            layer = L.tileLayer(t.url, { maxZoom: 19, attribution: t.attribution, subdomains: t.subdomains });
            layer.on('tileerror', () => {
                errors += 1;
                if (errors >= 3 && idx < TILES.length - 1) { map.removeLayer(layer); idx += 1; errors = 0; addTiles(); }
            });
            layer.addTo(map);
        };
        addTiles();
        layerRef.current = L.layerGroup().addTo(map);
        map.on('click', () => setActive(null));
        mapRef.current = map;
        setTimeout(() => map.invalidateSize(), 50);
        return () => { map.remove(); mapRef.current = null; };
    }, []);

    useEffect(() => {
        const map = mapRef.current;
        const group = layerRef.current;
        if (!map || !group) return;
        group.clearLayers();
        pins.forEach((p) => {
            const m = L.marker([p.map_lat, p.map_lng], { icon: priceIcon(p, active?.id === p.id), zIndexOffset: active?.id === p.id ? 1000 : 0 });
            m.on('click', (e) => { L.DomEvent.stopPropagation(e); setActive(p); });
            group.addLayer(m);
        });
    }, [pins, active]);

    // Fit the map to the results whenever the result set changes.
    const key = pins.map((p) => p.id).join(',');
    useEffect(() => {
        const map = mapRef.current;
        if (!map || !pins.length) return;
        if (pins.length === 1) map.setView([pins[0].map_lat, pins[0].map_lng], 12);
        else map.fitBounds(L.latLngBounds(pins.map((p) => [p.map_lat, p.map_lng])), { padding: [48, 48], maxZoom: 13 });
        setTimeout(() => map.invalidateSize(), 50);
    }, [key]); // eslint-disable-line

    const qs = checkIn && checkOut ? `?check_in=${checkIn}&check_out=${checkOut}` : '';
    return (
        <div className={`relative overflow-hidden ${className}`} data-testid="search-map">
            <div ref={boxRef} className="absolute inset-0 z-0" />
            {!pins.length && (
                <div className="absolute inset-x-0 top-4 z-[500] mx-auto w-fit rounded-full bg-white px-4 py-2 text-sm shadow">No stays to show on the map</div>
            )}
            {active && (
                <div className="absolute left-3 right-3 bottom-4 z-[500] mx-auto max-w-sm" data-testid="map-card">
                    <Link to={`/properties/${active.id}${qs}`} className="flex gap-3 rounded-2xl bg-white p-2 shadow-xl">
                        <img src={active.images?.[0] || '/icons/icon-512.png'} alt="" className="h-24 w-24 rounded-xl object-cover bg-stone-100"
                            onError={(e) => { e.target.src = '/icons/icon-512.png'; }} />
                        <div className="min-w-0 flex-1 py-1 pr-6">
                            <p className="font-semibold text-stone-900 truncate">{active.title}</p>
                            <p className="text-xs text-stone-500 truncate">{active.location}</p>
                            <p className="mt-1 flex items-center gap-1 text-xs"><Star className="h-3 w-3 fill-stone-900" />{active.rating_avg ? Number(active.rating_avg).toFixed(1) : 'New'}
                                {active.star_host && <span className="ml-1 rounded-full bg-amber-100 px-1.5 text-[10px] font-semibold text-amber-800">★ Star Host</span>}</p>
                            <p className="mt-1 text-sm"><span className="font-bold">{formatINR(active.price_per_night)}</span> <span className="text-stone-500">night</span></p>
                        </div>
                    </Link>
                    <button type="button" onClick={() => setActive(null)} aria-label="Close" className="absolute right-3 top-3 rounded-full bg-white/90 p-1 shadow !min-h-0"><X className="h-4 w-4" /></button>
                </div>
            )}
        </div>
    );
}
