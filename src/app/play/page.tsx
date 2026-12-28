"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Clock, Flame, MapPin, RotateCcw, Trophy } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import PinDropMap from "@/components/PinDropMap";
import {
  CERT_BONUS_BDT,
  haversineMeters,
  PASS_ACCURACY_PCT,
  QUESTION_TIME_LIMIT_SEC,
  scoreAnswer,
} from "@/lib/geo";
import type { AnswerRecord, ExamQuestion, GameMode } from "@/types/game";

function PlayGameInner() {
  const searchParams = useSearchParams();
  const mode = (searchParams.get("mode") as GameMode) || "qualifier";

  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [droppedPin, setDroppedPin] = useState<{ lat: number; lng: number } | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [feedback, setFeedback] = useState<string>("");
  const [secondsLeft, setSecondsLeft] = useState(QUESTION_TIME_LIMIT_SEC);
  const [points, setPoints] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [answers, setAnswers] = useState<AnswerRecord[]>([]);
  const [tabSwitches, setTabSwitches] = useState(0);
  const [finished, setFinished] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const startedAtRef = useRef<number>(Date.now());
  const currentQ = questions[currentIdx];

  const loadNewSet = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    setFinished(false);
    setCurrentIdx(0);
    setAnswers([]);
    setPoints(0);
    setStreak(0);
    setMaxStreak(0);
    setDroppedPin(null);
    setRevealed(false);
    setSecondsLeft(QUESTION_TIME_LIMIT_SEC);
    startedAtRef.current = Date.now();

    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setErrorMsg("Please sign in as a rider to start a 20-address set.");
      setLoading(false);
      return;
    }

    const { data, error } = await supabase.rpc("draw_exam_set", {
      p_rider_id: user.id,
    });

    if (error || !data) {
      setErrorMsg(error?.message || "Could not draw 20 unique addresses.");
      setLoading(false);
      return;
    }

    setQuestions(data as ExamQuestion[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadNewSet();
  }, [loadNewSet]);

  // Flag tab switches during an active exam
  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden && !finished && questions.length > 0) {
        setTabSwitches((prev) => prev + 1);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [finished, questions.length]);

  const lockAnswer = useCallback(
    (timedOut = false) => {
      if (!currentQ || revealed) return;

      const dist =
        !timedOut && droppedPin
          ? haversineMeters(droppedPin.lat, droppedPin.lng, currentQ.lat, currentQ.lng)
          : null;

      const tentativeStreak = dist !== null ? streak + 1 : 0;
      const result = scoreAnswer({
        distanceMeters: dist,
        questionType: currentQ.question_type,
        secondsLeft: timedOut ? 0 : secondsLeft,
        newStreak: tentativeStreak,
      });

      const nextStreak = result.isCorrect ? streak + 1 : 0;
      setStreak(nextStreak);
      setMaxStreak((prev) => Math.max(prev, nextStreak));
      setPoints((prev) => prev + result.points);
      setFeedback(`${result.label}${result.points > 0 ? ` · +${result.points} pts` : ""}`);
      setRevealed(true);

      setAnswers((prev) => [
        ...prev,
        {
          address_id: currentQ.address_id,
          question_type: currentQ.question_type,
          dropped_lat: droppedPin?.lat ?? null,
          dropped_lng: droppedPin?.lng ?? null,
          distance_m: dist,
          seconds_left: timedOut ? 0 : secondsLeft,
          is_correct: result.isCorrect,
          points_awarded: result.points,
        },
      ]);
    },
    [currentQ, droppedPin, revealed, secondsLeft, streak]
  );

  // Per-question 30-second countdown
  useEffect(() => {
    if (loading || finished || revealed || !currentQ) return;
    if (secondsLeft <= 0) {
      lockAnswer(true);
      return;
    }
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft, loading, finished, revealed, currentQ, lockAnswer]);

  const finishAndSave = async (finalAnswers: AnswerRecord[], totalPts: number) => {
    const correctCount = finalAnswers.filter((a) => a.is_correct).length;
    const accuracyPct = Number(((correctCount / finalAnswers.length) * 100).toFixed(2));
    const passed = accuracyPct >= PASS_ACCURACY_PCT;
    const finalPoints = passed ? totalPts + 500 : totalPts;
    const durationSec = Math.round((Date.now() - startedAtRef.current) / 1000);

    setPoints(finalPoints);
    setFinished(true);

    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data: sessionRow } = await supabase
      .from("game_sessions")
      .insert({
        rider_id: user.id,
        mode,
        total_questions: finalAnswers.length,
        correct_count: correctCount,
        accuracy_pct: accuracyPct,
        total_points: finalPoints,
        max_streak: maxStreak,
        duration_sec: durationSec,
        passed,
        tab_switch_count: tabSwitches,
      })
      .select("id")
      .single();

    if (sessionRow) {
      await supabase.from("session_answers").insert(
        finalAnswers.map((a) => ({
          ...a,
          session_id: sessionRow.id,
          rider_id: user.id,
        }))
      );

      // Update spaced repetition & Top-50 mastery per address
      for (const a of finalAnswers) {
        const nextDays = a.is_correct ? (a.distance_m && a.distance_m <= 50 ? 7 : 2) : 1;
        const nextReview = new Date(Date.now() + nextDays * 86400000).toISOString();
        await supabase.from("rider_progress").upsert({
          rider_id: user.id,
          address_id: a.address_id,
          last_distance_m: a.distance_m,
          mastered: a.is_correct,
          next_review_at: nextReview,
          updated_at: new Date().toISOString(),
        });
      }

      // Auto-log BDT 1,000 bonus upon passing the Final Exam
      if (mode === "final_exam" && passed) {
        await supabase.from("rewards_ledger").insert({
          rider_id: user.id,
          reward_type: "cert_1000",
          amount_bdt: CERT_BONUS_BDT,
          note: "Passed 20-address Final Exam (95%+)",
        });
      }
    }
  };

  const handleNext = () => {
    if (currentIdx + 1 >= questions.length) {
      finishAndSave(answers, points);
    } else {
      setCurrentIdx((i) => i + 1);
      setDroppedPin(null);
      setRevealed(false);
      setFeedback("");
      setSecondsLeft(QUESTION_TIME_LIMIT_SEC);
    }
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6 text-sm text-slate-500">
        Drawing 20 unique addresses (8 Gulshan, 8 Banani, 4 Baridhara)...
      </main>
    );
  }

  if (errorMsg) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-sm font-medium text-rose-600">{errorMsg}</p>
        <Link href="/" className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white">
          Back to Dashboard
        </Link>
      </main>
    );
  }

  if (finished) {
    const correctCount = answers.filter((a) => a.is_correct).length;
    const accuracy = Math.round((correctCount / answers.length) * 100);
    const passed = accuracy >= PASS_ACCURACY_PCT;

    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-5 px-4 py-8">
        <div className="rounded-3xl bg-white p-6 text-center shadow-md">
          <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
            {mode === "final_exam" ? "Final Exam Result" : "Qualifier Set Complete"}
          </p>
          <h1 className="mt-2 text-4xl font-extrabold text-slate-900">
            {correctCount} / {answers.length} ({accuracy}%)
          </h1>
          <p className={`mt-2 text-sm font-bold ${passed ? "text-emerald-600" : "text-amber-600"}`}>
            {passed
              ? mode === "final_exam"
                ? `CERTIFIED! BDT ${CERT_BONUS_BDT} bonus logged.`
                : "STAMP EARNED! (+500 bonus pts)"
              : "Need 19/20 (95%) for a stamp. Retry immediately!"}
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3 text-left">
            <div className="rounded-2xl bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Total Points</p>
              <p className="text-lg font-bold text-slate-900">{points.toLocaleString()} pts</p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Best Streak</p>
              <p className="text-lg font-bold text-slate-900">{maxStreak} in a row</p>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2.5">
            <button
              onClick={loadNewSet}
              className="flex items-center justify-center gap-2 rounded-2xl bg-teal-700 py-3.5 text-sm font-bold text-white"
            >
              <RotateCcw className="h-4 w-4" />
              Play Next Unique Set (0h Cooldown)
            </button>
            <Link
              href="/"
              className="rounded-2xl border border-slate-200 py-3 text-sm font-semibold text-slate-700"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex h-screen max-w-md flex-col gap-3 px-3 py-3">
      {/* Top HUD */}
      <header className="flex items-center justify-between text-xs font-bold">
        <Link href="/" className="flex items-center gap-1 text-slate-600">
          <ArrowLeft className="h-4 w-4" />
          <span>
            {currentIdx + 1}/{questions.length}
          </span>
        </Link>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1 text-orange-600">
            <Flame className="h-4 w-4" /> {streak}
          </span>
          <span className="flex items-center gap-1 text-amber-700">
            <Trophy className="h-4 w-4" /> {points}
          </span>
          <span
            className={`flex items-center gap-1 rounded-full px-2.5 py-1 ${
              secondsLeft <= 8 ? "bg-rose-100 text-rose-700" : "bg-slate-200 text-slate-800"
            }`}
          >
            <Clock className="h-3.5 w-3.5" /> {secondsLeft}s
          </span>
        </div>
      </header>

      {/* Prompt Card (Text Address OR Street View Photo) */}
      <section className="rounded-2xl bg-white p-3.5 shadow-sm">
        <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-teal-700">
          <span>
            {currentQ.zone} {currentQ.sub_area ? `· ${currentQ.sub_area}` : ""}
          </span>
          <span>
            {currentQ.question_type === "street_view" ? "Street View Round" : "Pin Drop Round"}
          </span>
        </div>

        {currentQ.question_type === "street_view" ? (
          <div className="mt-2 overflow-hidden rounded-xl bg-slate-900">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/streetview/${currentQ.address_id}`}
              alt="Street View location"
              className="h-40 w-full object-cover"
            />
            {revealed && (
              <p className="bg-slate-900 px-3 py-1.5 text-xs font-semibold text-teal-300">
                House {currentQ.house_no}, Road {currentQ.road_no}
                {currentQ.block ? `, Block ${currentQ.block}` : ""}
              </p>
            )}
          </div>
        ) : (
          <div className="mt-1.5">
            <p className="text-lg font-extrabold text-slate-900">
              House {currentQ.house_no}, Road {currentQ.road_no}
              {currentQ.block ? `, Block ${currentQ.block}` : ""}
            </p>
            {currentQ.gate_note && revealed && (
              <p className="mt-1 text-xs text-slate-500">Gate tip: {currentQ.gate_note}</p>
            )}
          </div>
        )}
      </section>

      {/* Label-Free Map */}
      <div className="min-h-0 flex-1">
        <PinDropMap
          droppedPin={droppedPin}
          targetPin={{ lat: currentQ.lat, lng: currentQ.lng }}
          revealed={revealed}
          onDropPin={setDroppedPin}
        />
      </div>

      {/* Bottom Action Bar */}
      <footer className="pb-2">
        {!revealed ? (
          <button
            disabled={!droppedPin}
            onClick={() => lockAnswer(false)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-teal-700 py-3.5 text-sm font-bold text-white disabled:bg-slate-300"
          >
            <MapPin className="h-4 w-4" />
            {droppedPin ? "Lock In Pin" : "Tap Map to Drop Pin"}
          </button>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-center text-sm font-bold text-slate-800">{feedback}</p>
            <button
              onClick={handleNext}
              className="w-full rounded-2xl bg-slate-900 py-3.5 text-sm font-bold text-white"
            >
              {currentIdx + 1 >= questions.length ? "Finish & View Score" : "Next Address"}
            </button>
          </div>
        )}
      </footer>
    </main>
  );
}

export default function PlayPage() {
  return (
    <Suspense fallback={<div className="p-6 text-center text-sm">Loading game...</div>}>
      <PlayGameInner />
    </Suspense>
  );
}
