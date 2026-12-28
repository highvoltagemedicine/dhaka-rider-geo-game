export type Zone = "gulshan" | "banani" | "baridhara";

export type QuestionType = "text_pin" | "street_view";

export type GameMode = "qualifier" | "final_exam" | "vip_cleanup";

export interface ExamQuestion {
  address_id: string;
  zone: Zone;
  sub_area: string | null;
  block: string | null;
  road_no: string;
  house_no: string;
  lat: number;
  lng: number;
  gate_note: string | null;
  photo_url: string | null;
  sv_heading: number | null;
  is_top_50: boolean;
  question_type: QuestionType;
}

export interface AnswerRecord {
  address_id: string;
  question_type: QuestionType;
  dropped_lat: number | null;
  dropped_lng: number | null;
  distance_m: number | null;
  seconds_left: number;
  is_correct: boolean;
  points_awarded: number;
}

export interface RiderCertStatus {
  rider_id: string;
  full_name: string;
  qualifier_stamps: number;
  required_stamps: number;
  lifetime_points: number;
  top_50_mastered: number;
  total_top_50: number;
  final_exam_unlocked: boolean;
  final_exam_passed: boolean;
}
