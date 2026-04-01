"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";

interface AircraftPosition {
  hex: string;
  lat: number;
  lon: number;
  alt_baro: number;
  gs: number;
  flight: string;
  emergency: string;
}

interface AircraftMapProps {
  positions: AircraftPosition[];
}

export function AircraftMap({ positions }: AircraftMapProps) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);

  useEffect(() => {
    if (!mapContainer.current || map.current) return;

    map.current = new maplibregl.Map({
      container: mapContainer.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            attribution: "&copy; OpenStreetMap contributors",
          },
        },
        layers: [
          {
            id: "osm",
            type: "raster",
            source: "osm",
          },
        ],
      },
      center: [0, 30],
      zoom: 1.5,
    });

    map.current.addControl(new maplibregl.NavigationControl(), "top-right");

    return () => {
      map.current?.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    if (!map.current || positions.length === 0) return;

    const existingMarkers = document.querySelectorAll(".aircraft-marker");
    existingMarkers.forEach((m) => m.remove());

    for (const ac of positions) {
      const isEmergency = ac.emergency !== "none" && ac.emergency !== "";

      const el = document.createElement("div");
      el.className = "aircraft-marker";
      el.style.width = "8px";
      el.style.height = "8px";
      el.style.borderRadius = "50%";
      el.style.backgroundColor = isEmergency ? "#ef4444" : "#3b82f6";
      el.style.border = "1px solid white";
      el.style.cursor = "pointer";

      const popup = new maplibregl.Popup({ offset: 10 }).setHTML(
        `<div style="font-size:12px;line-height:1.4;color:#1a1a1a">
          <strong>${ac.flight || ac.hex}</strong><br/>
          Alt: ${ac.alt_baro ? Math.round(ac.alt_baro).toLocaleString() + " ft" : "ground"}<br/>
          Speed: ${ac.gs ? Math.round(ac.gs) + " kts" : "N/A"}<br/>
          ${isEmergency ? `<span style="color:#ef4444;font-weight:bold">Emergency: ${ac.emergency}</span>` : ""}
        </div>`,
      );

      new maplibregl.Marker({ element: el })
        .setLngLat([ac.lon, ac.lat])
        .setPopup(popup)
        .addTo(map.current!);
    }
  }, [positions]);

  return (
    <div className="rounded-3xl border bg-card/85 shadow-sm overflow-hidden">
      <div className="p-6 pb-2">
        <h2 className="text-xl font-semibold">Live Aircraft Positions</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {positions.length} aircraft with position data from latest poll
        </p>
      </div>
      <div ref={mapContainer} className="h-96 w-full" />
    </div>
  );
}
