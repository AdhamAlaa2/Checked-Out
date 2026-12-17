const labels = {
  condition: {
    new_with_tags: "New with tags", like_new: "Like new", excellent: "Excellent",
    very_good: "Very good", good: "Good", fair: "Fair",
  } as Record<string, string>,
  fit: {
    slim: "Slim", regular: "Regular", relaxed: "Relaxed", oversized: "Oversized",
    cropped: "Cropped", tailored: "Tailored", not_applicable: "—",
  } as Record<string, string>,
  measurement: {
    chest: "Chest (pit to pit)", length: "Length", shoulder: "Shoulder", sleeve: "Sleeve",
    waist: "Waist", hip: "Hip", inseam: "Inseam", rise: "Rise", thigh: "Thigh", leg_opening: "Leg opening",
    insole_length: "Insole length", width: "Width", height: "Height", depth: "Depth",
    strap_drop: "Strap drop", heel_height: "Heel height", case_diameter: "Case diameter",
    band_width: "Band width", lens_width: "Lens width", bridge: "Bridge", temple_length: "Temple length",
  } as Record<string, string>,
  status: {
    listed: "Listed", in_auction: "In auction", sold: "Sold", delivered: "Delivered", reserved: "Reserved",
    pending_seller_approval: "Awaiting your decision", draft: "In inspection", withdrawn: "Withdrawn", returned: "Returned",
    pending_payment: "Awaiting payment", paid: "Paid", preparing: "Preparing", out_for_delivery: "Out for delivery",
    completed: "Completed", cancelled: "Cancelled", refunded: "Refunded", disputed: "Disputed",
    submitted: "Submitted", awaiting_dropoff: "Awaiting pickup", received: "Received", in_authentication: "Proof check",
    in_quality: "Quality check", in_photography: "Photography", assessment_ready: "Decision needed", accepted: "Accepted",
    rejected_counterfeit: "Failed proof check", rejected_quality: "Below quality standard", rejected_by_seller: "Declined by you",
    return_requested: "Return requested", returned_to_seller: "Returned to you",
    live: "Live", settled: "Won", unsold: "Unsold", scheduled: "Scheduled", ended: "Ended",
    requested: "Requested", approved: "Approved", processing: "Processing", rejected: "Rejected", failed: "Failed",
    active: "Active", past_due: "Past due", expired: "Expired", pending: "Pending",
    open: "Open", pending_customer: "Waiting for you", pending_internal: "With our team", resolved: "Resolved", closed: "Closed",
    queued: "Queued", in_progress: "In progress", done: "Done", blocked: "Blocked", captured: "Captured",
    outbid: "Outbid", won: "Won", lost: "Lost", none: "Not verified", verified: "Verified",
    order: "Order", auction_delivery: "Auction delivery", subscription: "Seller membership", wallet_topup: "Wallet top-up",
    authentic: "Authentic", counterfeit: "Counterfeit", inconclusive: "Inconclusive",
    minor: "Minor", moderate: "Moderate", major: "Major",
    buyer: "Buyer", seller: "Seller", admin: "Admin", authenticator: "Authenticator", quality_inspector: "Quality inspector",
    photographer: "Photographer", warehouse: "Warehouse", delivery: "Delivery", support: "Support", finance: "Finance",
  } as Record<string, string>,
  methods: {
    tags: "Tags", stitching: "Stitching", labels: "Labels", serial_number: "Serial number", hardware: "Hardware",
    materials: "Materials", uv_light: "UV light", smell: "Smell", packaging: "Packaging", receipt: "Receipt", third_party: "Third-party check",
  } as Record<string, string>,
  submissionSteps: {
    submitted: "Submitted", received: "Received", authentication: "Proof check", quality: "Quality & measurements",
    photography: "Photography", assessment: "Your decision", live: "Live",
  } as Record<string, string>,
  events: {
    received: "Received at studio", authenticated: "Proof checked", authentication_failed: "Failed proof check", listing_expired: "Taken off sale: not sold in time", graded: "Graded", photographed: "Photographed",
    listed: "Listed", auction_started: "Auction started", sold: "Sold", delivered: "Delivered", price_changed: "Price changed", seller_accepted: "Seller approved the price", relisted: "Back on sale",
  } as Record<string, string>,
  tier: { mainstream: "Everyday", premium: "Premium", luxury: "Luxury" } as Record<string, string>,
};
export default labels;
