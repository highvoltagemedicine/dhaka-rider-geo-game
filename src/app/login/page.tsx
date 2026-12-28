"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogIn, UserPlus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [isSignUp, setIsSignUp] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    const supabase = createClient();

    if (isSignUp) {
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim() || "Rider",
            phone: phone.trim() || null,
          },
        },
      });
      if (error) {
        setErrorMsg(error.message);
        setLoading(false);
        return;
      }
      router.push("/");
      router.refresh();
    } else {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setErrorMsg(error.message);
        setLoading(false);
        return;
      }
      router.push("/");
      router.refresh();
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-8">
      <div className="rounded-3xl bg-white p-6 shadow-md">
        <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
          Gulshan · Banani · Baridhara
        </p>
        <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
          {isSignUp ? "Create Rider Account" : "Rider Sign In"}
        </h1>
        <p className="mt-1 text-xs text-slate-500">
          Track your 5 Qualifier Stamps, points tally, and BDT 1,000 bonus progress.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-3.5">
          {isSignUp && (
            <>
              <label className="text-xs font-bold text-slate-600">
                Full Name *
                <input
                  required
                  placeholder="e.g. Rahim Uddin"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-sm"
                />
              </label>
              <label className="text-xs font-bold text-slate-600">
                bKash / Mobile Number
                <input
                  placeholder="01XXXXXXXXX"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-sm"
                />
              </label>
            </>
          )}

          <label className="text-xs font-bold text-slate-600">
            Email *
            <input
              type="email"
              required
              placeholder="rider@yourfleet.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-sm"
            />
          </label>

          <label className="text-xs font-bold text-slate-600">
            Password *
            <input
              type="password"
              required
              minLength={6}
              placeholder="Minimum 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-sm"
            />
          </label>

          {errorMsg && <p className="text-xs font-semibold text-rose-600">{errorMsg}</p>}

          <button
            type="submit"
            disabled={loading}
            className="mt-1 flex items-center justify-center gap-2 rounded-2xl bg-teal-700 py-3.5 text-sm font-bold text-white disabled:opacity-50"
          >
            {isSignUp ? <UserPlus className="h-4 w-4" /> : <LogIn className="h-4 w-4" />}
            {loading ? "Please wait..." : isSignUp ? "Create Account" : "Sign In"}
          </button>
        </form>

        <button
          type="button"
          onClick={() => {
            setIsSignUp((prev) => !prev);
            setErrorMsg(null);
          }}
          className="mt-4 w-full text-center text-xs font-semibold text-teal-700"
        >
          {isSignUp ? "Already have an account? Sign in" : "New rider? Create an account"}
        </button>
      </div>
    </main>
  );
}
