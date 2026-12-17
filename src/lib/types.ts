/**
 * Hand-maintained row types for the tables the UI reads. Regenerate the full
 * set with `npm run db:types` (supabase gen types) once a project is linked.
 */
export type AppRole =
  | "buyer" | "seller" | "admin" | "authenticator" | "quality_inspector"
  | "photographer" | "warehouse" | "delivery" | "support" | "finance";

export const STAFF_ROLES: AppRole[] = [
  "admin", "authenticator", "quality_inspector", "photographer", "warehouse", "delivery", "support", "finance",
];

export type ProductStatus =
  | "draft" | "pending_seller_approval" | "listed" | "reserved" | "in_auction" | "sold" | "delivered" | "returned" | "withdrawn";

export type SubmissionStatus =
  | "submitted" | "awaiting_dropoff" | "received" | "in_authentication" | "in_quality" | "in_photography"
  | "assessment_ready" | "accepted" | "rejected_by_seller" | "rejected_counterfeit" | "rejected_quality"
  | "return_requested" | "returned_to_seller" | "cancelled";

export type OrderStatus =
  | "pending_payment" | "paid" | "preparing" | "out_for_delivery" | "delivered" | "completed" | "cancelled" | "refunded" | "disputed";

export interface Profile {
  id: string;
  email: string | null;
  phone: string | null;
  phone_verified_at: string | null;
  full_name: string | null;
  display_name: string | null;
  avatar_url: string | null;
  city: string | null;
  status: "active" | "suspended" | "banned" | "deleted";
  kyc_status: "none" | "pending" | "verified" | "rejected";
  seller_rating: number | null;
  seller_sales_count: number;
  seller_problem_count: number;
  created_at: string;
}

export interface Brand { id: string; name: string; slug: string; tier: string }
export interface Category { id: string; parent_id: string | null; name: string; name_ar?: string | null; slug: string; measurement_template: string[] }

export interface ProductCardData {
  id: string;
  slug: string;
  sku: string;
  title: string;
  price: number | null;
  listing_type: "fixed" | "auction";
  status: ProductStatus;
  quality_score: number | null;
  condition_grade: string | null;
  size_label: string | null;
  primary_image_url: string | null;
  proof_level: ProofLevel;
  original_price: number | null;
  brand: { name: string; slug: string; tier: string } | null;
}

export type ProofLevel = "receipt_tags" | "bought_abroad" | "tags_box" | "none";

export interface Product extends ProductCardData {
  seller_id: string;
  submission_id: string;
  description: string | null;
  gender: string | null;
  fit: string | null;
  material: string | null;
  color: string | null;
  authenticity: "authentic" | "counterfeit" | "inconclusive" | null;
  recommended_price: number | null;
  purchase_country: string | null;
  defect_count: number;
  listed_at: string | null;
  category: { name: string; name_ar?: string | null; slug: string } | null;
}

export interface Auction {
  id: string;
  product_id: string;
  seller_id: string;
  status: "scheduled" | "live" | "ended" | "settled" | "unsold" | "cancelled";
  start_price: number;
  reserve_price: number | null;
  current_price: number;
  bid_count: number;
  bidder_count: number;
  leading_bidder_id: string | null;
  ends_at: string;
  original_ends_at: string;
  extension_count: number;
  winner_id: string | null;
}
