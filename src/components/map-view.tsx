"use client";

import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";
import { useEffect, useRef, useState } from "react";
import { fmtKey, fmtTime } from "@/lib/time";

export interface MapPoint {
  id: string;
  name: string;
  kind: "in" | "out";
  at: string;
  date: string;
  lat: number;
  lng: number;
}

const initials = (name: string) =>
  name
    .split(" ")
    .filter((p) => /^\p{L}/u.test(p) && !p.endsWith("."))
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

const label = (p: MapPoint) => `${p.kind === "in" ? "Checked in" : "Checked out"} ${fmtTime(p.at)}, ${fmtKey(p.date, "d MMM")}`;

/** Text only, never HTML: names are typed in by people. */
function popup(points: MapPoint[]) {
  const box = document.createElement("div");
  box.style.maxHeight = "200px";
  box.style.overflowY = "auto";
  for (const p of points) {
    const row = document.createElement("p");
    row.style.margin = "0 0 8px";
    const name = document.createElement("b");
    name.textContent = p.name;
    row.append(name, document.createElement("br"), label(p));
    box.append(row);
  }
  return box;
}

/** OpenStreetMap streets with one pin per check-in or check-out. Pins that would overlap share one. */
export function MapView({
  points,
  office,
  focus,
}: {
  points: MapPoint[];
  office: { lat: number; lng: number; radius: number };
  focus: { id: string; n: number } | null;
}) {
  const el = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState<{ L: typeof Leaflet; map: Leaflet.Map } | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let dead = false;
    let map: Leaflet.Map | undefined;
    import("leaflet").then((L) => {
      if (dead || !el.current) return;
      map = L.map(el.current, { scrollWheelZoom: false }).setView([office.lat, office.lng], 15);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      })
        .on("tileerror", () => setOffline(true))
        .on("tileload", () => setOffline(false))
        .addTo(map);
      setReady({ L, map });
    });
    return () => {
      dead = true;
      map?.remove();
      setReady(null);
    };
  }, [office.lat, office.lng]);

  // The office circle.
  useEffect(() => {
    if (!ready) return;
    const c = ready.L.circle([office.lat, office.lng], {
      radius: office.radius,
      color: "#520f30",
      weight: 1.5,
      fillColor: "#d594b4",
      fillOpacity: 0.3,
    })
      .bindTooltip("Office")
      .addTo(ready.map);
    return () => void c.remove();
  }, [ready, office.lat, office.lng, office.radius]);

  // Pins, grouped again at every zoom level.
  useEffect(() => {
    if (!ready) return;
    const { L, map } = ready;
    const layer = L.layerGroup().addTo(map);
    const draw = () => {
      layer.clearLayers();
      const groups: { x: number; y: number; items: MapPoint[] }[] = [];
      for (const p of points) {
        const at = map.project([p.lat, p.lng]);
        const g = groups.find((q) => Math.hypot(q.x - at.x, q.y - at.y) < 34);
        if (g) g.items.push(p);
        else groups.push({ x: at.x, y: at.y, items: [p] });
      }
      for (const g of groups) {
        const one = g.items.length === 1 ? g.items[0] : null;
        const pin = document.createElement("div");
        pin.className = `map-pin map-pin-${one ? one.kind : "many"}`;
        pin.textContent = one ? initials(one.name) : String(g.items.length);
        const text = one ? `${one.name}. ${label(one)}` : `${g.items.length} entries here`;
        L.marker([g.items[0].lat, g.items[0].lng], {
          icon: L.divIcon({ html: pin, className: "", iconSize: [36, 36] }),
          title: text,
          alt: text,
        })
          .bindPopup(popup(g.items), { closeButton: false })
          .addTo(layer);
      }
    };
    draw();
    map.on("zoomend", draw);
    return () => {
      map.off("zoomend", draw);
      layer.remove();
    };
  }, [ready, points]);

  // Show every pin and the office whenever the list changes.
  const key = points.map((p) => p.id).join();
  useEffect(() => {
    if (!ready) return;
    ready.map.closePopup();
    const b = ready.L.latLngBounds([[office.lat, office.lng]]);
    points.forEach((p) => b.extend([p.lat, p.lng]));
    ready.map.fitBounds(b, { padding: [48, 48], maxZoom: 16 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, key, office.lat, office.lng]);

  // A row in the list was pressed.
  useEffect(() => {
    const p = focus && points.find((x) => x.id === focus.id);
    if (!ready || !p) return;
    ready.map.setView([p.lat, p.lng], 17, { animate: false });
    ready.L.popup({ closeButton: false, offset: [0, -12] }).setLatLng([p.lat, p.lng]).setContent(popup([p])).openOn(ready.map);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, focus]);

  return (
    <div>
      <div ref={el} role="region" aria-label="Map of check-ins and check-outs" className="map isolate h-[340px] w-full overflow-hidden rounded-2xl lg:h-[560px]" />
      {offline && <p className="mt-2 text-[13px] text-muted">Some map tiles did not load. Check your internet connection. The list still works.</p>}
    </div>
  );
}
