/**
 * DisasterMap.jsx — Leaflet map showing geo-tagged proof locations.
 *
 * Renders a dark-themed OpenStreetMap with a pin for every anchored
 * proof that has GPS coordinates extracted from its JPEG EXIF data.
 * GPS is populated server-side the first time a proof is verified.
 */

import { useEffect } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Fix Leaflet's broken default icon paths when bundled with Vite
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

const proofIcon = new L.Icon({
  iconUrl:
    "https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-orange.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

/**
 * Auto-fits the map bounds around all markers when locations change.
 */
function BoundsFitter({ locations }) {
  const map = useMap();
  useEffect(() => {
    if (locations.length === 0) return;
    const bounds = L.latLngBounds(locations.map((l) => [l.lat, l.lng]));
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 8 });
  }, [locations, map]);
  return null;
}

function shortId(id) {
  const s = String(id);
  return s.length > 12 ? `${s.slice(0, 6)}…${s.slice(-4)}` : s;
}

/**
 * @param {{ locations: Array<{ proposalId: string, lat: number, lng: number, campaignId: string|null, anchoredAt: string|null }> }} props
 */
export default function DisasterMap({ locations = [] }) {
  const defaultCenter = [20, 0];
  const defaultZoom = 2;
  const isDark = document.documentElement.classList.contains("dark");
  const tileUrl = isDark
    ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
    : "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";

  return (
    <div
      className="rounded-xl overflow-hidden border border-border"
      style={{ height: 420 }}
    >
      <MapContainer
        center={defaultCenter}
        zoom={defaultZoom}
        style={{
          height: "100%",
          width: "100%",
          background: "rgb(var(--color-raised))",
        }}
        scrollWheelZoom={false}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
          url={tileUrl}
        />

        {locations.map((loc) => (
          <Marker
            key={loc.proposalId}
            position={[loc.lat, loc.lng]}
            icon={proofIcon}
          >
            <Popup>
              <div
                style={{
                  fontFamily: "monospace",
                  fontSize: 12,
                  lineHeight: 1.6,
                }}
              >
                <strong style={{ color: "#f59e0b" }}>Proof Anchored</strong>
                <br />
                Proposal: {shortId(loc.proposalId)}
                {loc.campaignId && (
                  <>
                    <br />
                    Campaign: #{loc.campaignId}
                  </>
                )}
                <br />
                {loc.lat.toFixed(5)}°, {loc.lng.toFixed(5)}°
              </div>
            </Popup>
          </Marker>
        ))}

        {locations.length > 0 && <BoundsFitter locations={locations} />}
      </MapContainer>
    </div>
  );
}
