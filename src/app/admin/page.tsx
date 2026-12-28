"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Coins,
  Download,
  MapPin,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { RiderCertStatus, Zone } from "@/types/game";

interface PendingAddress {
  id: string;
  zone: string;
  sub_area: string | null;
  block: string | null;
  road_no: string;
  house_no: string;
  lat: number;
  lng: number;
  gate_note: string | null;
  photo_url: string | null;
  created_by: string | null;
  created_at: string;
}

interface RewardRow {
  id: string;
  rider_id: string;
  reward_type: string;
  amount_bdt: number;
  note: string | null;
  paid: boolean;
  paid_at: string | null;
  created_at: string;
  profiles?: { full_name: string; phone: string | null } | null;
}

interface CsvAddressRow {
  zone: Zone;
  sub_area: string | null;
  block: string | null;
  road_no: string;
  house_no: string;
  lat: number;
  lng: number;
  gate_note: string | null;
  sv_heading: number | null;
  is_top_50: boolean;
  customer_ref_id: string | null;
  source: "seed" | "customer_db";
  verified: boolean;
}

type AdminTab = "pins" | "payouts" | "riders" | "import";

const VALID_ZONES = new Set(["gulshan", "banani", "baridhara"]);

const CSV_TEMPLATE = [
  "zone,sub_area,block,road_no,house_no,lat,lng,gate_note,sv_heading,is_top_50,customer_ref_id",
  "gulshan,Gulshan 2,,104,18,23.7949,90.4143,Main gate on west side,90,true,CUST-001",
  "banani,,E,11,42,23.7937,90.4066,Use rear delivery ramp,180,true,CUST-002",
  "baridhara,DOHS,,4,12,23.8122,90.4128,Bikes enter via West Gate,,false,",
].join("\n");

function parseCsvLine(line: string): string[] {
  const cols: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      cols.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cols.push(current.trim());
  return cols;
}

export default function AdminDashboard() {
  const [tab, setTab] = useState<AdminTab>("pins");
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [pendingPins, setPendingPins] = useState<PendingAddress[]>([]);
  const [rewards, setRewards] = useState<RewardRow[]>([]);
  const [riders, setRiders] = useState<RiderCertStatus[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  // CSV Import state
  const [parsedRows, setParsedRows] = useState<CsvAddressRow[]>([]);
  const [csvErrors, setCsvErrors] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setIsAdmin(false);
      return;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profile?.role !== "admin") {
      setIsAdmin(false);
      return;
    }

    setIsAdmin(true);

    const [pinsRes, rewardsRes, ridersRes] = await Promise.all([
      supabase
        .from("addresses")
        .select(
          "id, zone, sub_area, block, road_no, house_no, lat, lng, gate_note, photo_url, created_by, created_at"
        )
        .eq("verified", false)
        .order("created_at", { ascending: false }),
      supabase
        .from("rewards_ledger")
        .select(
          "id, rider_id, reward_type, amount_bdt, note, paid, paid_at, created_at, profiles(full_name, phone)"
        )
        .order("paid", { ascending: true })
        .order("created_at", { ascending: false }),
      supabase
        .from("rider_cert_status")
        .select("*")
        .order("qualifier_stamps", { ascending: false }),
    ]);

    if (pinsRes.data) setPendingPins(pinsRes.data as PendingAddress[]);
    if (rewardsRes.data) setRewards(rewardsRes.data as unknown as RewardRow[]);
    if (ridersRes.data) setRiders(ridersRes.data as RiderCertStatus[]);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const verifyPin = async (pin: PendingAddress, withBounty: boolean) => {
    setBusyId(pin.id);
    const supabase = createClient();
    const { error } = await supabase
      .from("addresses")
      .update({ verified: true })
      .eq("id", pin.id);

    if (!error && withBounty && pin.created_by) {
      await supabase.from("rewards_ledger").insert({
        rider_id: pin.created_by,
        reward_type: "pin_bounty",
        amount_bdt: 20,
        note: `Verified pin: House ${pin.house_no}, Road ${pin.road_no} (${pin.zone})`,
      });
    }

    setBusyId(null);
    await loadAll();
  };

  const rejectPin = async (pinId: string) => {
    setBusyId(pinId);
    const supabase = createClient();
    await supabase.from("addresses").delete().eq("id", pinId);
    setBusyId(null);
    await loadAll();
  };

  const markRewardPaid = async (rewardId: string) => {
    setBusyId(rewardId);
    const supabase = createClient();
    await supabase
      .from("rewards_ledger")
      .update({ paid: true, paid_at: new Date().toISOString() })
      .eq("id", rewardId);
    setBusyId(null);
    await loadAll();
  };

  const downloadTemplate = () => {
    const blob = new Blob([CSV_TEMPLATE], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "dhaka-addresses-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportResult(null);
    const text = await file.text();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length < 2) {
      setCsvErrors(["CSV must include a header row and at least one address row."]);
      setParsedRows([]);
      return;
    }

    const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
    const idx = (name: string) => headers.indexOf(name);

    const rows: CsvAddressRow[] = [];
    const errors: string[] = [];

    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      const zone = (cols[idx("zone")] || "").toLowerCase();
      const roadNo = cols[idx("road_no")] || "";
      const houseNo = cols[idx("house_no")] || "";
      const lat = Number(cols[idx("lat")]);
      const lng = Number(cols[idx("lng")]);

      if (!VALID_ZONES.has(zone)) {
        errors.push(`Row ${i + 1}: Invalid zone "${zone}" (use gulshan, banani, or baridhara).`);
        continue;
      }
      if (!roadNo || !houseNo || Number.isNaN(lat) || Number.isNaN(lng)) {
        errors.push(`Row ${i + 1}: Missing road_no, house_no, or valid lat/lng.`);
        continue;
      }

      const svRaw = idx("sv_heading") >= 0 ? cols[idx("sv_heading")] : "";
      const svHeading = svRaw !== "" && !Number.isNaN(Number(svRaw)) ? Number(svRaw) : null;
      const top50Raw = idx("is_top_50") >= 0 ? (cols[idx("is_top_50")] || "").toLowerCase() : "";
      const isTop50 = top50Raw === "true" || top50Raw === "1" || top50Raw === "yes";
      const customerRef = idx("customer_ref_id") >= 0 ? cols[idx("customer_ref_id")] || null : null;

      rows.push({
        zone: zone as Zone,
        sub_area: idx("sub_area") >= 0 ? cols[idx("sub_area")] || null : null,
        block: idx("block") >= 0 ? cols[idx("block")] || null : null,
        road_no: roadNo,
        house_no: houseNo,
        lat,
        lng,
        gate_note: idx("gate_note") >= 0 ? cols[idx("gate_note")] || null : null,
        sv_heading: svHeading,
        is_top_50: isTop50,
        customer_ref_id: customerRef,
        source: isTop50 || customerRef ? "customer_db" : "seed",
        verified: true,
      });
    }

    setParsedRows(rows);
    setCsvErrors(errors);
  };

  const runCsvImport = async () => {
    if (parsedRows.length === 0) return;
    setImporting(true);
    setImportResult(null);

    const supabase = createClient();
    const { error } = await supabase
      .from("addresses")
      .upsert(parsedRows, { onConflict: "zone,road_no,house_no" });

    setImporting(false);
    if (error) {
      setCsvErrors([error.message]);
    } else {
      const top50Count = parsedRows.filter((r) => r.is_top_50).length;
      setImportResult(
        `Imported ${parsedRows.length} verified addresses (${top50Count} tagged Top 50).`
      );
      setParsedRows([]);
      await loadAll();
    }
  };

  if (isAdmin === null) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6 text-sm text-slate-500">
        Checking admin access...
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
        <ShieldCheck className="h-10 w-10 text-slate-400" />
        <p className="text-sm font-semibold text-slate-700">
          Admin access required. Set your profile role to &quot;admin&quot; in Supabase.
        </p>
        <Link href="/" className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white">
          Back to Rider Dashboard
        </Link>
      </main>
    );
  }

  const unpaidTotal = rewards
    .filter((r) => !r.paid)
    .reduce((sum, r) => sum + r.amount_bdt, 0);

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-5 px-4 py-6">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Link href="/" className="text-slate-600">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
              Fleet Operations
            </p>
            <h1 className="text-xl font-bold text-slate-900">Admin Console</h1>
          </div>
        </div>
        <div className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
          Unpaid: BDT {unpaidTotal.toLocaleString()}
        </div>
      </header>

      {/* Tabs */}
      <nav className="grid grid-cols-4 gap-1.5 rounded-2xl bg-slate-200/70 p-1 text-xs font-bold">
        <button
          onClick={() => setTab("pins")}
          className={`flex items-center justify-center gap-1 rounded-xl py-2.5 ${
            tab === "pins" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
          }`}
        >
          <MapPin className="h-3.5 w-3.5" />
          Pins ({pendingPins.length})
        </button>
        <button
          onClick={() => setTab("payouts")}
          className={`flex items-center justify-center gap-1 rounded-xl py-2.5 ${
            tab === "payouts" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
          }`}
        >
          <Coins className="h-3.5 w-3.5" />
          Payouts ({rewards.filter((r) => !r.paid).length})
        </button>
        <button
          onClick={() => setTab("riders")}
          className={`flex items-center justify-center gap-1 rounded-xl py-2.5 ${
            tab === "riders" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          Riders ({riders.length})
        </button>
        <button
          onClick={() => setTab("import")}
          className={`flex items-center justify-center gap-1 rounded-xl py-2.5 ${
            tab === "import" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
          }`}
        >
          <Upload className="h-3.5 w-3.5" />
          CSV
        </button>
      </nav>

      {/* Pending Pins Tab */}
      {tab === "pins" && (
        <section className="flex flex-col gap-3">
          {pendingPins.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
              No pending rider pins to verify.
            </div>
          ) : (
            pendingPins.map((pin) => (
              <article
                key={pin.id}
                className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase text-teal-700">
                      {pin.zone} {pin.sub_area ? `· ${pin.sub_area}` : ""}
                    </p>
                    <h2 className="text-base font-extrabold text-slate-900">
                      House {pin.house_no}, Road {pin.road_no}
                      {pin.block ? `, Block ${pin.block}` : ""}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      GPS: {pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}
                    </p>
                    {pin.gate_note && (
                      <p className="mt-1 text-xs font-medium text-slate-700">
                        Note: {pin.gate_note}
                      </p>
                    )}
                  </div>
                  <a
                    href={`https://www.google.com/maps?q=${pin.lat},${pin.lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-teal-700"
                  >
                    View Map
                  </a>
                </div>

                {pin.photo_url && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={`/api/streetview/${pin.id}`}
                    alt="Rider gate photo"
                    className="h-40 w-full rounded-xl object-cover"
                  />
                )}

                <div className="grid grid-cols-3 gap-2">
                  <button
                    disabled={busyId === pin.id}
                    onClick={() => verifyPin(pin, false)}
                    className="flex items-center justify-center gap-1 rounded-xl bg-teal-700 py-2.5 text-xs font-bold text-white disabled:opacity-50"
                  >
                    <Check className="h-4 w-4" /> Verify
                  </button>
                  <button
                    disabled={busyId === pin.id}
                    onClick={() => verifyPin(pin, true)}
                    className="flex items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white disabled:opacity-50"
                  >
                    <Coins className="h-4 w-4" /> +BDT 20
                  </button>
                  <button
                    disabled={busyId === pin.id}
                    onClick={() => rejectPin(pin.id)}
                    className="flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 py-2.5 text-xs font-bold text-rose-700 disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" /> Reject
                  </button>
                </div>
              </article>
            ))
          )}
        </section>
      )}

      {/* Payouts Tab */}
      {tab === "payouts" && (
        <section className="flex flex-col gap-3">
          {rewards.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
              No rewards logged yet.
            </div>
          ) : (
            rewards.map((r) => (
              <article
                key={r.id}
                className="flex items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm"
              >
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {r.profiles?.full_name || "Rider"}{" "}
                    <span className="ml-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold uppercase text-slate-600">
                      {r.reward_type.replace("_", " ")}
                    </span>
                  </p>
                  {r.note && <p className="mt-0.5 text-xs text-slate-500">{r.note}</p>}
                  {r.profiles?.phone && (
                    <p className="mt-0.5 text-xs text-slate-400">bKash/Phone: {r.profiles.phone}</p>
                  )}
                </div>

                <div className="flex flex-col items-end gap-1.5">
                  <span className="text-sm font-extrabold text-slate-900">
                    BDT {r.amount_bdt.toLocaleString()}
                  </span>
                  {r.paid ? (
                    <span className="flex items-center gap-1 text-xs font-bold text-emerald-600">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Paid
                    </span>
                  ) : (
                    <button
                      disabled={busyId === r.id}
                      onClick={() => markRewardPaid(r.id)}
                      className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                    >
                      Mark Paid
                    </button>
                  )}
                </div>
              </article>
            ))
          )}
        </section>
      )}

      {/* Riders Tab */}
      {tab === "riders" && (
        <section className="flex flex-col gap-3">
          {riders.map((rider) => (
            <article
              key={rider.rider_id}
              className="flex items-center justify-between rounded-2xl bg-white p-4 shadow-sm"
            >
              <div>
                <p className="text-sm font-bold text-slate-900">{rider.full_name}</p>
                <p className="text-xs text-slate-500">
                  Stamps: {rider.qualifier_stamps}/{rider.required_stamps} · Points:{" "}
                  {rider.lifetime_points.toLocaleString()}
                  {rider.total_top_50 > 0
                    ? ` · Top 50: ${rider.top_50_mastered}/${rider.total_top_50}`
                    : ""}
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                  rider.final_exam_passed
                    ? "bg-emerald-100 text-emerald-800"
                    : rider.final_exam_unlocked
                    ? "bg-amber-100 text-amber-800"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {rider.final_exam_passed
                  ? "Certified"
                  : rider.final_exam_unlocked
                  ? "Ready for Final"
                  : "In Training"}
              </span>
            </article>
          ))}
        </section>
      )}

      {/* CSV Bulk Import Tab (Seed Addresses + Top 50 Customers) */}
      {tab === "import" && (
        <section className="flex flex-col gap-4 rounded-2xl bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Bulk Import Addresses &amp; Top 50 Customers
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Upload a CSV to seed Gulshan, Banani, and Baridhara addresses. Set{" "}
                <code>is_top_50</code> to <code>true</code> when your Top 50 customer list is ready;
                re-uploads safely update existing house/road entries.
              </p>
            </div>
            <button
              type="button"
              onClick={downloadTemplate}
              className="flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-teal-700"
            >
              <Download className="h-4 w-4" /> Template
            </button>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 py-8 text-xs font-semibold text-slate-600">
            <Upload className="h-6 w-6 text-teal-700" />
            <span>Select CSV file (.csv)</span>
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleCsvFile} />
          </label>

          {csvErrors.length > 0 && (
            <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">
              {csvErrors.slice(0, 5).map((err, i) => (
                <p key={i}>{err}</p>
              ))}
            </div>
          )}

          {parsedRows.length > 0 && (
            <div className="flex flex-col gap-3 rounded-xl bg-teal-50 p-4">
              <p className="text-xs font-bold text-teal-900">
                Ready to import {parsedRows.length} rows:{" "}
                {parsedRows.filter((r) => r.zone === "gulshan").length} Gulshan ·{" "}
                {parsedRows.filter((r) => r.zone === "banani").length} Banani ·{" "}
                {parsedRows.filter((r) => r.zone === "baridhara").length} Baridhara (
                {parsedRows.filter((r) => r.is_top_50).length} Top 50)
              </p>
              <button
                type="button"
                disabled={importing}
                onClick={runCsvImport}
                className="rounded-xl bg-teal-700 py-3 text-xs font-bold text-white disabled:opacity-50"
              >
                {importing ? "Importing..." : `Import ${parsedRows.length} Verified Addresses`}
              </button>
            </div>
          )}

          {importResult && (
            <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-600">
              <CheckCircle2 className="h-4 w-4" /> {importResult}
            </p>
          )}
        </section>
      )}
    </main>
  );
}
