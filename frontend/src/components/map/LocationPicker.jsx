import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, Loader2, MapPin, Search } from 'lucide-react';
import { api } from '../../lib/api';

// Free OpenStreetMap tiles, no API key. If they fail to load (OSM can refuse some
// app webviews), switch once to CARTO's free OSM-based tiles.
const TILES = [
    { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: '&copy; OpenStreetMap contributors', subdomains: 'abc' },
    { url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', attribution: '&copy; OpenStreetMap contributors &copy; CARTO', subdomains: 'abcd' },
];
const INDIA = { lat: 22.5, lng: 79.0, zoom: 4 };

const pinIcon = L.divIcon({
    className: 'gobnb-pin',
    html: '<div style="position:relative;width:36px;height:44px"><svg width="36" height="44" viewBox="0 0 36 44" xmlns="http://www.w3.org/2000/svg"><path d="M18 43C18 43 34 27.5 34 17A16 16 0 0 0 2 17C2 27.5 18 43 18 43Z" fill="#E11D48" stroke="#fff" stroke-width="2.5"/><circle cx="18" cy="17" r="6" fill="#fff"/></svg></div>',
    iconSize: [36, 44],
    iconAnchor: [18, 43],
});

const num = (v) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : null;
};
const round6 = (n) => Math.round(n * 1e6) / 1e6;

/**
 * Map with a draggable pin. `lat`/`lng` are the saved values; `onChange(lat, lng)`
 * is called when the host drags the pin, taps the map or picks a search result.
 * `autoQuery` (city + pincode...) centres the map automatically until the host
 * places the pin by hand.
 */
const LocationPicker = ({ lat, lng, onChange, autoQuery = '' }) => {
    const boxRef = useRef(null);
    const mapRef = useRef(null);
    const markerRef = useRef(null);
    const onChangeRef = useRef(onChange);
    const manualRef = useRef(num(lat) !== null && num(lng) !== null);
    const [query, setQuery] = useState('');
    const [results, setResults] = useState([]);
    const [searching, setSearching] = useState(false);
    const [error, setError] = useState('');
    onChangeRef.current = onChange;

    const placePin = (p, zoom) => {
        const map = mapRef.current;
        if (!map) return;
        if (!markerRef.current) {
            markerRef.current = L.marker(p, { icon: pinIcon, draggable: true, autoPan: true }).addTo(map);
            markerRef.current.on('dragend', (e) => {
                const ll = e.target.getLatLng();
                manualRef.current = true;
                onChangeRef.current(round6(ll.lat), round6(ll.lng));
            });
        } else {
            markerRef.current.setLatLng(p);
        }
        if (zoom) map.setView(p, zoom); else map.panTo(p);
    };

    // Create the map once.
    useEffect(() => {
        const la = num(lat), ln = num(lng);
        const has = la !== null && ln !== null;
        const map = L.map(boxRef.current, {
            center: has ? [la, ln] : [INDIA.lat, INDIA.lng],
            zoom: has ? 16 : INDIA.zoom,
            scrollWheelZoom: false,
            attributionControl: true,
        });
        mapRef.current = map;
        let tileIdx = 0, errors = 0, layer;
        const addTiles = () => {
            const t = TILES[tileIdx];
            layer = L.tileLayer(t.url, { maxZoom: 19, attribution: t.attribution, subdomains: t.subdomains });
            layer.on('tileerror', () => {
                errors += 1;
                if (errors >= 3 && tileIdx < TILES.length - 1) {
                    map.removeLayer(layer);
                    tileIdx += 1; errors = 0;
                    addTiles();
                }
            });
            layer.addTo(map);
        };
        addTiles();
        if (has) placePin([la, ln]);
        map.on('click', (e) => {
            manualRef.current = true;
            placePin(e.latlng);
            onChangeRef.current(round6(e.latlng.lat), round6(e.latlng.lng));
        });
        // The wizard animates in, so measure again once it is on screen.
        const t1 = setTimeout(() => map.invalidateSize(), 200);
        const t2 = setTimeout(() => map.invalidateSize(), 800);
        return () => { clearTimeout(t1); clearTimeout(t2); map.remove(); mapRef.current = null; markerRef.current = null; };
    }, []);

    // Lat/long typed into the boxes below the map.
    useEffect(() => {
        const la = num(lat), ln = num(lng);
        if (la === null || ln === null || !mapRef.current) return;
        const cur = markerRef.current?.getLatLng();
        if (cur && Math.abs(cur.lat - la) < 1e-6 && Math.abs(cur.lng - ln) < 1e-6) return;
        placePin([la, ln], Math.max(mapRef.current.getZoom(), 14));
    }, [lat, lng]);

    // Centre on the typed city / pincode until the host sets the pin by hand.
    useEffect(() => {
        const q = autoQuery.trim();
        if (manualRef.current || q.length < 3) return undefined;
        let alive = true;
        const t = setTimeout(async () => {
            try {
                const { data } = await api.get('/geo/search', { params: { q } });
                const r = data?.results?.[0];
                if (!alive || !r || manualRef.current) return;
                placePin([r.lat, r.lng], 14);
                onChangeRef.current(r.lat, r.lng);
            } catch { /* map still works by hand */ }
        }, 900);
        return () => { alive = false; clearTimeout(t); };
    }, [autoQuery]);

    const runSearch = async () => {
        const q = [query.trim(), autoQuery.trim()].filter(Boolean).join(', ');
        if (query.trim().length < 2) return;
        setSearching(true); setError(''); setResults([]);
        try {
            let { data } = await api.get('/geo/search', { params: { q } });
            let rows = data?.results || [];
            if (!rows.length && q !== query.trim()) {
                ({ data } = await api.get('/geo/search', { params: { q: query.trim() } }));
                rows = data?.results || [];
            }
            if (!rows.length) setError('No place found. Try a landmark or area name, or tap on the map.');
            setResults(rows);
        } catch {
            setError('Search is not working right now. Move the map and tap your exact spot instead.');
        } finally {
            setSearching(false);
        }
    };

    const pick = (r) => {
        manualRef.current = true;
        placePin([r.lat, r.lng], 17);
        onChangeRef.current(r.lat, r.lng);
        setResults([]);
    };

    const recentre = () => {
        const la = num(lat), ln = num(lng);
        if (la !== null && ln !== null) mapRef.current?.setView([la, ln], 17);
    };

    return (
        <div className="space-y-2" data-testid="location-picker">
            <div className="relative flex gap-2">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
                    <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); runSearch(); } }}
                        placeholder="Search area, landmark or building"
                        className="w-full h-11 rounded-lg border border-stone-300 bg-white pl-9 pr-3 text-base md:text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                        data-testid="map-search-input"
                    />
                </div>
                <button type="button" onClick={runSearch} disabled={searching}
                    className="h-11 px-4 rounded-lg bg-stone-900 text-white text-sm font-medium inline-flex items-center gap-1 disabled:opacity-60"
                    data-testid="map-search-btn">
                    {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Search'}
                </button>
                {results.length > 0 && (
                    <ul className="absolute left-0 right-0 top-12 z-30 max-h-60 overflow-y-auto rounded-xl border border-stone-200 bg-white shadow-xl py-1" data-testid="map-search-results">
                        {results.map((r) => (
                            <li key={`${r.lat},${r.lng}`}>
                                <button type="button" onClick={() => pick(r)}
                                    className="w-full flex items-start gap-2 px-3 py-2 text-left text-sm hover:bg-stone-50">
                                    <MapPin className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                                    <span className="line-clamp-2">{r.label}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
            {error && <p className="text-xs text-amber-700">{error}</p>}
            <div className="relative isolate z-0 rounded-xl overflow-hidden border border-stone-300">
                <div ref={boxRef} className="h-[280px] md:h-[340px] w-full bg-stone-100" data-testid="location-map" />
                {num(lat) !== null && (
                    <button type="button" onClick={recentre} title="Go to pin"
                        className="absolute right-2 bottom-6 z-[500] h-9 w-9 rounded-full bg-white shadow border border-stone-200 flex items-center justify-center">
                        <Crosshair className="h-4 w-4" />
                    </button>
                )}
            </div>
            <p className="text-xs text-stone-500">Drag the red pin (or tap the map) to the exact entrance of your property. Zoom in for accuracy.</p>
        </div>
    );
};

export default LocationPicker;
