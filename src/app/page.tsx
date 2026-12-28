"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  CheckCircle2,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Play,
  PlusCircle,
  ShieldCheck,
  Trophy,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { RiderCertStatus } from "@/types/game";
import { CERT_BONUS_BDT, REQUIRED_QUALIFIER_STAMPS } from "@/lib/geo";

export default function RiderDashboard() {
  const router = useRouter();
  const [signedIn, setSignedIn] = useState(false);
  const [status, setStatus] = useState<RiderCertStatus | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        setSignedIn(true);
        const [{ data: certData }, { data: profile }] = await Promise.all([
          supabase
            .from("rider_cert_status")
            .select("*")
            .eq("rider_id", user.id)
            .single(),
          supabase.from("profiles").select("role").eq("id", user.id).single(),
        ]);

        if (certData) setStatus(certData as RiderCertStatus);
        if (profile?.role === "admin") setIsAdmin(true);
      }
      setLoading(false);
    }
    load();
  }, []);

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    setSignedIn(false);
    setStatus(null);
    setIsAdmin(false);
    router.push("/login");
  };

  const stamps = status?.qualifier_stamps ?? 0;
  const lifetimePoints = status?.lifetime_points ?? 0;
  const finalUnlocked = status?.final_exam_unlocked ?? false;
  const finalPassed = status?.final_exam_passed ?? false;
  const totalTop50 = status?.total_top_50 ?? 0;
  const top50Mastered = status?.top_50_mastered ?? 0;

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col gap-5 px-4 py-6">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            Gulshan · Banani · Baridhara
          </p>
          <h1 className="text-2xl font-bold text-slate-900">Rider Geo Trainer</h1>
        </div>
        <div className="flex items-center gap-2">
          {isAdmin && (
            <Link
              href="/admin"
              className="flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-bold text-white"
            >
              <ShieldCheck className="h-3.5 w-3.5" /> Admin
            </Link>
          )}
          {signedIn ? (
            <>
              <div className="flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1.5 text-sm font-bold text-amber-800">
                <Trophy className="h-4 w-4" />
                <span>{lifetimePoints.toLocaleString()}</span>
              </div>
              <button
                onClick={handleSignOut}
                title="Sign out"
                className="rounded-full border border-slate-200 bg-white p-2 text-slate-600"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="flex items-center gap-1 rounded-full bg-teal-700 px-3.5 py-1.5 text-xs font-bold text-white"
            >
              <LogIn className="h-3.5 w-3.5" /> Sign In
            </Link>
          )}
        </div>
      </header>

      {/* Certification Progress Card */}
      <section className="rounded-2xl bg-slate-900 p-5 text-white shadow-lg">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wide text-teal-300">
              BDT {CERT_BONUS_BDT.toLocaleString()} Bonus Track
            </p>
            <h2 className="mt-1 text-lg font-bold">
              {finalPassed
                ? "Certified Tri-Zone Rider"
                : `${stamps} / ${REQUIRED_QUALIFIER_STAMPS} Qualifier Stamps`}
            </h2>
          </div>
          <Award className="h-8 w-8 text-teal-400" />
        </div>

        {/* 5 Stamp Progress Indicators */}
        <div className="mt-4 grid grid-cols-5 gap-2">
          {Array.from({ length: REQUIRED_QUALIFIER_STAMPS }).map((_, idx) => {
            const earned = idx < stamps;
            return (
              <div
                key={idx}
                className={`flex h-12 flex-col items-center justify-center rounded-xl border text-xs font-bold ${
                  earned
                    ? "border-teal-400 bg-teal-500/20 text-teal-300"
                    : "border-slate-700 bg-slate-800 text-slate-500"
                }`}
              >
                {earned ? <CheckCircle2 className="h-5 w-5" /> : `#${idx + 1}`}
              </div>
            );
          })}
        </div>

        <p className="mt-3 text-xs text-slate-300">
          Score 95%+ (19/20) on 5 unique 20-address sets (8 Gulshan, 8 Banani, 4 Baridhara) with
          0-hour cooldown to unlock the Final Hub Exam.
        </p>

        {totalTop50 > 0 && (
          <div className="mt-3 rounded-xl bg-slate-800 px-3 py-2 text-xs text-slate-200">
            Top 50 Customers Mastered:{" "}
            <span className="font-bold text-teal-300">
              {top50Mastered} / {totalTop50}
            </span>
          </div>
        )}
      </section>

      {/* Primary Game Actions */}
      <section className="flex flex-col gap-3">
        <Link
          href={signedIn ? "/play?mode=qualifier" : "/login"}
          className="flex items-center justify-between rounded-2xl bg-teal-700 px-5 py-4 text-white shadow-sm active:scale-[0.99]"
        >
          <div>
            <p className="text-base font-bold">
              {signedIn ? "Start Qualifier Set (20 Addresses)" : "Sign In to Start Training"}
            </p>
            <p className="text-xs text-teal-100">
              8 Gulshan · 8 Banani · 4 Baridhara · 30s/pin · Instant retry
            </p>
          </div>
          <Play className="h-6 w-6 fill-current" />
        </Link>

        {finalUnlocked ? (
          <Link
            href="/play?mode=final_exam"
            className="flex items-center justify-between rounded-2xl bg-amber-500 px-5 py-4 text-slate-950 shadow-sm active:scale-[0.99]"
          >
            <div>
              <p className="text-base font-bold">Take Final Exam (BDT 1,000)</p>
              <p className="text-xs text-amber-950">
                Supervised at hub · 20 fresh addresses · 95% to pass
              </p>
            </div>
            <Award className="h-6 w-6" />
          </Link>
        ) : (
          <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-100 px-5 py-4 text-slate-500">
            <div>
              <p className="text-base font-semibold">Final Exam Locked</p>
              <p className="text-xs">
                Earn {Math.max(0, REQUIRED_QUALIFIER_STAMPS - stamps)} more 95%+ stamp(s) to unlock
              </p>
            </div>
            <Lock className="h-5 w-5" />
          </div>
        )}

        <Link
          href={signedIn ? "/capture" : "/login"}
          className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-5 py-4 text-slate-800 shadow-sm active:scale-[0.99]"
        >
          <div className="flex items-center gap-3">
            <MapPin className="h-5 w-5 text-teal-700" />
            <div>
              <p className="text-sm font-bold">Pin &amp; Snap New Address</p>
              <p className="text-xs text-slate-500">
                Log tricky gates &amp; Baridhara lanes after a drop
              </p>
            </div>
          </div>
          <PlusCircle className="h-5 w-5 text-slate-400" />
        </Link>
      </section>

      {loading && <p className="text-center text-xs text-slate-400">Syncing rider progress...</p>}
    </main>
  );
}
