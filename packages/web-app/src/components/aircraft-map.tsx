"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";

interface AircraftPosition {
  hex: string;
  lat: number;
  lon: number;
  alt_baro: number | null;
  gs: number | null;
  flight: string;
  emergency: string;
}

interface AircraftTrack {
  hex: string;
  positions: Array<[number, number]>;
}

interface AircraftMapProps {
  positions: AircraftPosition[];
  tracks?: AircraftTrack[];
}

export function AircraftMap({ positions, tracks = [] }: AircraftMapProps) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);

  useEffect(() => {
    if (!mapContainer.current || map.current) return;

    map.current = new maplibregl.Map({
      container: mapContainer.current,
      style: {
        version: 8,
        sources: {
          "carto-dark": {
            type: "raster",
            tiles: [
              "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
              "https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
              "https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
            ],
            tileSize: 256,
            attribution:
              '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>',
          },
        },
        layers: [
          {
            id: "carto-dark",
            type: "raster",
            source: "carto-dark",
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
    if (!map.current) return;

    // Clean up old markers and sources
    const existingMarkers = document.querySelectorAll(".aircraft-marker");
    existingMarkers.forEach((m) => m.remove());

    // Remove old track layers/sources
    const mapInstance = map.current;
    const style = mapInstance.getStyle();
    if (style?.layers) {
      for (const layer of style.layers) {
        if (layer.id.startsWith("track-")) {
          mapInstance.removeLayer(layer.id);
        }
      }
    }
    if (style?.sources) {
      for (const sourceId of Object.keys(style.sources)) {
        if (sourceId.startsWith("track-")) {
          mapInstance.removeSource(sourceId);
        }
      }
    }

    // Draw track lines
    for (const track of tracks) {
      if (track.positions.length < 2) continue;

      const sourceId = `track-${track.hex}`;
      mapInstance.addSource(sourceId, {
        type: "geojson",
        data: {
          type: "Feature",
          properties: {},
          geometry: {
            type: "LineString",
            coordinates: track.positions,
          },
        },
      });

      mapInstance.addLayer({
        id: sourceId,
        type: "line",
        source: sourceId,
        layout: {
          "line-join": "round",
          "line-cap": "round",
        },
        paint: {
          "line-color": "#3b82f6",
          "line-width": 1.5,
          "line-opacity": 0.4,
        },
      });
    }

    // Draw aircraft markers
    for (const ac of positions) {
      const isEmergency = ac.emergency !== "none" && ac.emergency !== "";

      const el = document.createElement("div");
      el.className = "aircraft-marker";
      el.style.width = isEmergency ? "10px" : "7px";
      el.style.height = isEmergency ? "10px" : "7px";
      el.style.borderRadius = "50%";
      el.style.backgroundColor = isEmergency ? "#ef4444" : "#60a5fa";
      el.style.border = isEmergency ? "2px solid #fca5a5" : "1px solid rgba(255,255,255,0.6)";
      el.style.cursor = "pointer";
      el.style.boxShadow = isEmergency
        ? "0 0 8px rgba(239,68,68,0.6)"
        : "0 0 4px rgba(96,165,250,0.4)";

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
        .addTo(mapInstance);
    }
  }, [positions, tracks]);

  return (
    <div className="rounded-3xl border bg-card/85 shadow-sm overflow-hidden">
      <div className="p-6 pb-2">
        <h2 className="text-xl font-semibold">Live Aircraft Positions</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {positions.length} aircraft with position data &middot; trails show last 10 minutes
        </p>
      </div>
      <div ref={mapContainer} className="h-96 w-full" />
    </div>
  );
}
