import type en from "../en/labels";
const labels: typeof en = {
  condition: {
    new_with_tags: "جديد بالتيكيت", like_new: "كالجديد", excellent: "ممتاز",
    very_good: "جيد جدًا", good: "جيد", fair: "مقبول",
  },
  fit: {
    slim: "ضيق", regular: "عادي", relaxed: "مريح", oversized: "أوفر سايز",
    cropped: "قصير", tailored: "مفصَّل", not_applicable: "—",
  },
  measurement: {
    chest: "الصدر (من الإبط للإبط)", length: "الطول", shoulder: "عرض الكتف", sleeve: "الكم",
    waist: "الوسط", hip: "الأرداف", inseam: "طول الرجل الداخلي", rise: "ارتفاع الخصر", thigh: "الفخذ", leg_opening: "فتحة الرجل",
    insole_length: "طول النعل الداخلي", width: "العرض", height: "الارتفاع", depth: "العمق",
    strap_drop: "طول الحزام", heel_height: "ارتفاع الكعب", case_diameter: "قطر العلبة",
    band_width: "عرض السوار", lens_width: "عرض العدسة", bridge: "الجسر", temple_length: "طول الذراع",
  },
  status: {
    listed: "معروض", in_auction: "في المزاد", sold: "تم البيع", delivered: "تم التوصيل", reserved: "محجوز",
    pending_seller_approval: "في انتظار قرارك", draft: "قيد الفحص", withdrawn: "مسحوب", returned: "مُرتجَع",
    pending_payment: "في انتظار الدفع", paid: "مدفوع", preparing: "قيد التجهيز", out_for_delivery: "في الطريق إليك",
    completed: "مكتمل", cancelled: "ملغي", refunded: "تم الاسترداد", disputed: "قيد المراجعة",
    submitted: "تم الإرسال", awaiting_dropoff: "في انتظار الاستلام", received: "تم الاستلام", in_authentication: "فحص الإثبات",
    in_quality: "فحص الجودة", in_photography: "التصوير", assessment_ready: "مطلوب قرارك", accepted: "مقبول",
    rejected_counterfeit: "لم يجتز فحص الإثبات", rejected_quality: "أقل من معيار الجودة", rejected_by_seller: "رفضته",
    return_requested: "طلب إرجاع", returned_to_seller: "أُعيد إليك",
    live: "مباشر", settled: "تم الفوز", unsold: "لم يُبَع", scheduled: "مجدول", ended: "انتهى",
    requested: "مطلوب", approved: "تمت الموافقة", processing: "قيد التنفيذ", rejected: "مرفوض", failed: "فشل",
    active: "نشط", past_due: "متأخر", expired: "منتهي", pending: "قيد الانتظار",
    open: "مفتوحة", pending_customer: "في انتظار ردك", pending_internal: "لدى فريقنا", resolved: "تم الحل", closed: "مغلقة",
    queued: "في الانتظار", in_progress: "جارٍ العمل", done: "تم", blocked: "متوقف", captured: "تم التحصيل",
    outbid: "تم تجاوزك", won: "فزت", lost: "لم تفز", none: "غير موثَّق", verified: "موثَّق",
    order: "طلب شراء", auction_delivery: "توصيل مزاد", subscription: "اشتراك البائع", wallet_topup: "شحن المحفظة",
    authentic: "أصلية", counterfeit: "مقلدة", inconclusive: "غير حاسم",
    minor: "بسيط", moderate: "متوسط", major: "كبير",
    buyer: "مشتري", seller: "بائع", admin: "مدير", authenticator: "خبير توثيق", quality_inspector: "مفتش جودة",
    photographer: "مصوّر", warehouse: "المخزن", delivery: "التوصيل", support: "الدعم", finance: "المالية",
  },
  methods: {
    tags: "التيكت", stitching: "الخياطة", labels: "الليبل", serial_number: "الرقم التسلسلي", hardware: "الإكسسوارات المعدنية",
    materials: "الخامات", uv_light: "الأشعة فوق البنفسجية", smell: "الرائحة", packaging: "العلبة", receipt: "الفاتورة", third_party: "فحص جهة خارجية",
  },
  submissionSteps: {
    submitted: "تم الإرسال", received: "تم الاستلام", authentication: "فحص الإثبات", quality: "الجودة والمقاسات",
    photography: "التصوير", assessment: "قرارك", live: "معروض",
  },
  events: {
    received: "استُلمت في الاستوديو", authenticated: "تم فحص الإثبات", authentication_failed: "لم تجتز فحص الإثبات", listing_expired: "رُفعت من البيع: لم تُبع في المدة", graded: "تم التقييم", photographed: "تم التصوير",
    listed: "عُرضت للبيع", auction_started: "بدأ المزاد", sold: "تم البيع", delivered: "تم التوصيل", price_changed: "تغيّر السعر", seller_accepted: "وافق البائع على السعر", relisted: "عادت للبيع",
  },
  tier: { mainstream: "يومي", premium: "بريميوم", luxury: "فاخر" },
};
export default labels;
