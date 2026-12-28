"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Camera, CheckCircle2, LocateFixed } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Zone } from "@/types/game";

export default function CaptureAddressPage() {
  const [zone, setZone] = useState<Zone>("gulshan");
  const [subArea, setSubArea] = useState("");
  const [block, setBlock] = useState("");
  const [roadNo, setRoadNo] = useState("");
  const [houseNo, setHouseNo] = useState("");
  const [gateNote, setGateNote] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const grabGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => alert("Could not read GPS. Please enable location permissions."),
      { enableHighAccuracy: true }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coords) {
      alert("Tap 'Use Current GPS' at the building gate first.");
      return;
    }

    setSaving(true);
    setSavedMsg(null);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    let photoPath: string | null = null;
    if (photoFile && user) {
      const ext = photoFile.name.split(".").pop() || "jpg";
      const filePath = `${zone}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from("gate-photos")
        .upload(filePath, photoFile, { contentType: photoFile.type });
      if (!uploadErr) photoPath = filePath;
    }

    const { error } = await supabase.from("addresses").insert({
      zone,
      sub_area: subArea || null,
      block: block || null,
      road_no: roadNo.trim(),
      house_no: houseNo.trim(),
      lat: coords.lat,
      lng: coords.lng,
      gate_note: gateNote.trim() || null,
      photo_url: photoPath,
      source: "rider_pin",
      verified: false, // Admin verifies before it enters the exam pool
      created_by: user?.id ?? null,
    });

    setSaving(false);
    if (error) {
      alert(error.message);
    } else {
      setSavedMsg("Pin submitted for admin verification!");
      setRoadNo("");
      setHouseNo("");
      setGateNote("");
      setPhotoFile(null);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col gap-4 px-4 py-5">
      <header className="flex items-center gap-2">
        <Link href="/" className="text-slate-600">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <h1 className="text-lg font-bold text-slate-900">Pin &amp; Snap Address</h1>
      </header>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5 rounded-2xl bg-white p-4 shadow-sm">
        <label className="text-xs font-bold text-slate-600">
          Neighbourhood
          <select
            value={zone}
            onChange={(e) => setZone(e.target.value as Zone)}
            className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-sm font-medium"
          >
            <option value="gulshan">Gulshan</option>
            <option value="banani">Banani</option>
            <option value="baridhara">Baridhara</option>
          </select>
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs font-bold text-slate-600">
            Road No. *
            <input
              required
              placeholder="e.g. 104 or 11"
              value={roadNo}
              onChange={(e) => setRoadNo(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-sm"
            />
          </label>
          <label className="text-xs font-bold text-slate-600">
            House / Plot No. *
            <input
              required
              placeholder="e.g. 18 or CEN(B) 4"
              value={houseNo}
              onChange={(e) => setHouseNo(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-sm"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs font-bold text-slate-600">
            Sub-area (Optional)
            <input
              placeholder="Gulshan 2 / DOHS"
              value={subArea}
              onChange={(e) => setSubArea(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-sm"
            />
          </label>
          <label className="text-xs font-bold text-slate-600">
            Block (Optional)
            <input
              placeholder="Block E / J"
              value={block}
              onChange={(e) => setBlock(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-sm"
            />
          </label>
        </div>

        <label className="text-xs font-bold text-slate-600">
          Gate / Delivery Tip
          <input
            placeholder="e.g. Bikes enter via West Gate next to mosque"
            value={gateNote}
            onChange={(e) => setGateNote(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-sm"
          />
        </label>

        <button
          type="button"
          onClick={grabGps}
          className="flex items-center justify-center gap-2 rounded-xl border border-teal-600 py-2.5 text-sm font-bold text-teal-700"
        >
          <LocateFixed className="h-4 w-4" />
          {coords ? `GPS Locked (${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)})` : "Use Current GPS at Gate"}
        </button>

        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 py-3 text-xs font-semibold text-slate-600">
          <Camera className="h-4 w-4" />
          <span>{photoFile ? photoFile.name : "Snap Gate Photo (Optional for Street View)"}</span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
          />
        </label>

        <button
          type="submit"
          disabled={saving}
          className="mt-1 rounded-2xl bg-slate-900 py-3.5 text-sm font-bold text-white disabled:bg-slate-400"
        >
          {saving ? "Saving..." : "Submit Pin"}
        </button>

        {savedMsg && (
          <p className="flex items-center justify-center gap-1.5 text-xs font-bold text-emerald-600">
            <CheckCircle2 className="h-4 w-4" /> {savedMsg}
          </p>
        )}
      </form>
    </main>
  );
}
