import type { QuestionType } from "@/types/game";

export const DHAKA_CENTER = { lat: 23.7937, lng: 90.4125 };

export const QUESTION_TIME_LIMIT_SEC = 30;
export const PASS_ACCURACY_PCT = 95;
export const REQUIRED_QUALIFIER_STAMPS = 5;
export const CERT_BONUS_BDT = 1000;

export const PASS_RADIUS_METERS: Record<QuestionType, number> = {
  text_pin: 75,
  street_view: 100,
};

/**
 * Haversine distance between two coordinates in meters.
 */
export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/**
 * Calculates points for a single question based on distance, speed, and active streak.
 */
export function scoreAnswer(params: {
  distanceMeters: number | null;
  questionType: QuestionType;
  secondsLeft: number;
  newStreak: number;
}): { isCorrect: boolean; points: number; label: string } {
  const { distanceMeters, questionType, secondsLeft, newStreak } = params;

  if (distanceMeters === null) {
    return { isCorrect: false, points: 0, label: "Time up" };
  }

  const maxRadius = PASS_RADIUS_METERS[questionType];
  if (distanceMeters > maxRadius) {
    return { isCorrect: false, points: 0, label: `Miss (${distanceMeters}m away)` };
  }

  const basePoints = distanceMeters <= 50 ? 100 : 75;
  const speedBonus = Math.max(0, secondsLeft) * 2;
  const streakBonus = newStreak > 0 && newStreak % 5 === 0 ? 25 : 0;

  return {
    isCorrect: true,
    points: basePoints + speedBonus + streakBonus,
    label: distanceMeters <= 50 ? `Bullseye (${distanceMeters}m)` : `Pass (${distanceMeters}m)`,
  };
}

/**
 * Google Maps JSON style that hides road names, business POIs, and transit labels
 * while keeping road geometry, circles, and lakes clearly visible.
 */
export const LABEL_FREE_MAP_STYLES = [
  {
    featureType: "all",
    elementType: "labels",
    stylers: [{ visibility: "off" }],
  },
  {
    featureType: "poi",
    stylers: [{ visibility: "off" }],
  },
  {
    featureType: "transit",
    stylers: [{ visibility: "off" }],
  },
  {
    featureType: "water",
    elementType: "geometry",
    stylers: [{ color: "#aadaff" }],
  },
  {
    featureType: "road.arterial",
    elementType: "geometry",
    stylers: [{ color: "#ffffff" }],
  },
  {
    featureType: "road.local",
    elementType: "geometry",
    stylers: [{ color: "#f3f4f6" }],
  },
];
