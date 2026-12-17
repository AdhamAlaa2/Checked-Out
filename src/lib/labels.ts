export const CONDITION_LABELS: Record<string, string> = {
  new_with_tags: "New with tags",
  like_new: "Like new",
  excellent: "Excellent",
  very_good: "Very good",
  good: "Good",
  fair: "Fair",
};

export const FIT_LABELS: Record<string, string> = {
  slim: "Slim", regular: "Regular", relaxed: "Relaxed", oversized: "Oversized",
  cropped: "Cropped", tailored: "Tailored", not_applicable: "—",
};

export const MEASUREMENT_LABELS: Record<string, string> = {
  chest: "Chest (pit to pit)", length: "Length", shoulder: "Shoulder", sleeve: "Sleeve",
  waist: "Waist", hip: "Hip", inseam: "Inseam", rise: "Rise", thigh: "Thigh", leg_opening: "Leg opening",
  insole_length: "Insole length", width: "Width", height: "Height", depth: "Depth",
  strap_drop: "Strap drop", heel_height: "Heel height", case_diameter: "Case diameter",
  band_width: "Band width", lens_width: "Lens width", bridge: "Bridge", temple_length: "Temple length",
};

export const SUBMISSION_STEPS: { key: string; label: string; statuses: string[] }[] = [
  { key: "submitted", label: "Submitted", statuses: ["submitted", "awaiting_dropoff"] },
  { key: "received", label: "Received", statuses: ["received"] },
  { key: "authentication", label: "Proof check", statuses: ["in_authentication"] },
  { key: "quality", label: "Quality & measurements", statuses: ["in_quality"] },
  { key: "assessment", label: "Your decision", statuses: ["assessment_ready"] },
  { key: "photography", label: "Photography", statuses: ["in_photography"] },
  { key: "live", label: "Live", statuses: ["accepted"] },
];

export const STATUS_TONE: Record<string, "default" | "secondary" | "destructive" | "outline" | "success" | "gold"> = {
  listed: "success", in_auction: "gold", sold: "default", delivered: "default", reserved: "secondary",
  pending_seller_approval: "gold", draft: "secondary", withdrawn: "outline", returned: "outline",
  pending_payment: "secondary", paid: "success", preparing: "secondary", out_for_delivery: "gold",
  completed: "default", cancelled: "outline", refunded: "outline", disputed: "destructive",
  submitted: "secondary", in_authentication: "secondary", in_quality: "secondary", in_photography: "secondary",
  assessment_ready: "gold", accepted: "success", rejected_counterfeit: "destructive", rejected_quality: "destructive",
  rejected_by_seller: "outline", return_requested: "outline", live: "gold", settled: "success", unsold: "outline",
  requested: "secondary", approved: "success", processing: "secondary", rejected: "destructive", failed: "destructive",
  active: "success", past_due: "destructive", expired: "outline", open: "gold", resolved: "success", closed: "outline",
  queued: "secondary", in_progress: "gold", done: "success", blocked: "destructive", captured: "success",
};

export function humanize(value: string | null | undefined): string {
  if (!value) return "—";
  return value.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}
