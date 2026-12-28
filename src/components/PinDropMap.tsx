"use client";

import { APIProvider, Map, Marker } from "@vis.gl/react-google-maps";
import { DHAKA_CENTER, LABEL_FREE_MAP_STYLES } from "@/lib/geo";

interface PinDropMapProps {
  droppedPin: { lat: number; lng: number } | null;
  targetPin: { lat: number; lng: number } | null;
  revealed: boolean;
  onDropPin: (coords: { lat: number; lng: number }) => void;
}

export default function PinDropMap({
  droppedPin,
  targetPin,
  revealed,
  onDropPin,
}: PinDropMapProps) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";
  const mapId = process.env.NEXT_PUBLIC_GOOGLE_MAP_ID || undefined;

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
      <APIProvider apiKey={apiKey}>
        <Map
          defaultCenter={DHAKA_CENTER}
          defaultZoom={14}
          mapId={mapId}
          styles={mapId ? undefined : LABEL_FREE_MAP_STYLES}
          disableDefaultUI={true}
          zoomControl={true}
          clickableIcons={false}
          gestureHandling="greedy"
          onClick={(ev) => {
            if (revealed) return;
            const latLng = ev.detail.latLng;
            if (latLng) {
              onDropPin({ lat: latLng.lat, lng: latLng.lng });
            }
          }}
        >
          {droppedPin && <Marker position={droppedPin} title="Your Pin" />}
          {revealed && targetPin && (
            <Marker
              position={targetPin}
              title="Actual Location"
              icon={{
                url: "https://maps.google.com/mapfiles/ms/icons/green-dot.png",
              }}
            />
          )}
        </Map>
      </APIProvider>
    </div>
  );
}
