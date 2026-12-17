import type { Locale } from "./config";

/**
 * Arabic for the messages server actions and SQL functions return. Actions keep
 * returning English (logs, staff tools, tests); customer-facing forms pass the
 * text through `translateMessage` before showing it. Unknown text is shown as is.
 */
const EXACT: Record<string, string> = {
  "added to bag": "أُضيفت إلى السلة",
  "address saved": "تم حفظ العنوان",
  "an account with this email already exists. sign in instead, or reset your password.": "يوجد حساب بهذا البريد بالفعل. سجّل الدخول أو أعد تعيين كلمة المرور.",
  "an active seller membership is required.": "يلزم اشتراك بائع نشط.",
  "another bidder's maximum is higher. try a higher amount.": "الحد الأقصى لمزايد آخر أعلى. جرّب مبلغاً أكبر.",
  "check your inbox": "راجع بريدك الوارد",
  "choose a brand or type it in.": "اختر الماركة أو اكتبها.",
  "choose a pickup address.": "اختر عنوان الاستلام.",
  "choose how you want to list the item.": "اختر طريقة عرض القطعة.",
  "enter a valid bid amount.": "أدخل مبلغ مزايدة صحيحاً.",
  "enter a valid email": "أدخل بريداً إلكترونياً صحيحاً",
  "enter a valid email.": "أدخل بريداً إلكترونياً صحيحاً.",
  "enter an egyptian mobile number": "أدخل رقم موبايل مصري",
  "enter an egyptian mobile number, e.g. 010 1234 5678": "أدخل رقم موبايل مصري، مثل 010 1234 5678",
  "enter an egyptian mobile number, e.g. 010 1234 5678.": "أدخل رقم موبايل مصري، مثل 010 1234 5678.",
  "enter an amount and payout destination.": "أدخل المبلغ ووسيلة السحب.",
  "enter your email and password.": "أدخل البريد الإلكتروني وكلمة المرور.",
  "enter your full name": "أدخل اسمك بالكامل",
  "give a reason (5+ characters).": "اكتب السبب (5 أحرف على الأقل).",
  "if an account exists for that email, a reset link is on its way.": "إذا كان هناك حساب بهذا البريد فرابط إعادة التعيين في الطريق إليك.",
  "include a letter": "يجب أن تحتوي على حرف",
  "include a number": "يجب أن تحتوي على رقم",
  "incorrect email or password.": "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
  "invalid item": "قطعة غير صالحة",
  "payout requested — usually paid within 2 business days.": "تم طلب السحب — يُصرف عادةً خلال يومي عمل.",
  "plan unavailable": "الباقة غير متاحة",
  "please check your details.": "يرجى مراجعة بياناتك.",
  "please choose a stronger password.": "اختر كلمة مرور أقوى.",
  "please complete the address.": "أكمل بيانات العنوان.",
  "please complete the required fields.": "أكمل الحقول المطلوبة.",
  "please confirm your email first. we sent you a link when you signed up.": "أكّد بريدك الإلكتروني أولاً، أرسلنا لك رابطاً عند التسجيل.",
  "please describe your issue (10+ characters).": "اشرح المشكلة (10 أحرف على الأقل).",
  "please fix the highlighted fields.": "صحّح الحقول المحددة.",
  "profile updated": "تم تحديث الملف الشخصي",
  "sent": "تم الإرسال",
  "sign in to bid.": "سجّل الدخول للمزايدة.",
  "sign-up with email is switched off right now. please continue with google, or try again later.": "التسجيل بالبريد متوقف حالياً. حاول لاحقاً.",
  "something went wrong. please try again.": "حدث خطأ ما. حاول مرة أخرى.",
  "thanks! we'll verify your identity within 24 hours.": "شكراً! سنوثّق هويتك خلال 24 ساعة.",
  "this email address can't be used. please check it.": "لا يمكن استخدام هذا البريد. راجعه من فضلك.",
  "this mobile number is already linked to another account": "هذا الرقم مرتبط بحساب آخر",
  "this mobile number is already linked to another account.": "هذا الرقم مرتبط بحساب آخر.",
  "too many emails sent in a short time. please wait a few minutes and try again.": "تم إرسال رسائل كثيرة في وقت قصير. انتظر بضع دقائق وحاول مجدداً.",
  "top-ups must be between 100 and 200,000 egp.": "الشحن يجب أن يكون بين 100 و200,000 جنيه.",
  "upload your id photos first.": "ارفع صور البطاقة أولاً.",
  "use at least 10 characters": "استخدم 10 أحرف على الأقل",
  "we could not complete that request. please try again or contact support.": "تعذّر إتمام الطلب. حاول مرة أخرى أو تواصل مع الدعم.",
  "we couldn't send the confirmation email. please try again in a few minutes.": "تعذّر إرسال بريد التأكيد. حاول بعد دقائق.",
  "write a message first.": "اكتب رسالة أولاً.",
  "you must accept the terms": "يجب الموافقة على الشروط",
  "you're the highest bidder!": "أنت صاحب أعلى مزايدة!",
  "your account was created. please sign in.": "تم إنشاء حسابك. سجّل الدخول.",
  "your bag is empty.": "سلتك فارغة.",
  "keep the gift note under 300 characters.": "اجعل كارت الهدية أقل من 300 حرف.",
  "your maximum bid was raised.": "تم رفع الحد الأقصى لمزايدتك.",
  "approved — your item is going to the photo studio.": "تمت الموافقة — قطعتك في طريقها لاستوديو التصوير.",
  "cash on delivery is not available for your account": "الدفع عند الاستلام غير متاح لحسابك",
  "confirm that you collected the cash": "أكّد أنك استلمت المبلغ نقداً",
  "only cash orders out for delivery can be refused": "يمكن تسجيل الرفض فقط لطلبات الدفع عند الاستلام التي في الطريق",
  "this order can no longer be cancelled": "لم يعد من الممكن إلغاء هذا الطلب",
  "cash has not been collected for this order": "لم يُحصّل المبلغ النقدي لهذا الطلب بعد",
  "choose how you want to pay.": "اختر طريقة الدفع.",
  // SQL function messages customers can see
  "account not active": "الحساب غير نشط",
  "add a default delivery address before bidding": "أضف عنوان توصيل افتراضياً قبل المزايدة",
  "address not found": "العنوان غير موجود",
  "amount below minimum payout": "المبلغ أقل من الحد الأدنى للسحب",
  "assessment is not ready for a decision": "التقييم غير جاهز لاتخاذ قرار بعد",
  "auction duration must be 1-4 weeks": "مدة المزاد من أسبوع إلى 4 أسابيع",
  "auction is not accepting bids": "المزاد لا يقبل مزايدات الآن",
  "auction not found": "المزاد غير موجود",
  "authentication required": "يجب تسجيل الدخول",
  "cart is empty": "السلة فارغة",
  "forbidden": "غير مسموح",
  "identity verification required before payouts": "يجب توثيق الهوية قبل السحب",
  "insufficient wallet balance": "رصيد المحفظة غير كافٍ",
  "max 10 items per order": "الحد الأقصى 10 قطع في الطلب",
  "new maximum must exceed your current maximum": "الحد الأقصى الجديد يجب أن يكون أعلى من الحالي",
  "not a seller": "ليس حساب بائع",
  "order is not awaiting payment": "الطلب لا ينتظر الدفع",
  "order not found": "الطلب غير موجود",
  "reservation expired": "انتهت مدة الحجز",
  "reserve must be >= start price": "الحد الأدنى يجب أن يكون أكبر من أو يساوي سعر البداية",
  "sellers cannot bid on their own auction": "لا يمكن للبائع المزايدة على قطعته",
  "some items were not found": "بعض القطع غير موجودة",
  "submission not found": "الطلب غير موجود",
  "too many bids, slow down": "مزايدات كثيرة، تمهّل قليلاً",
  "we do not deliver to this area yet": "لا نوصّل لهذه المنطقة بعد",
  "you cannot buy your own item": "لا يمكنك شراء قطعتك",
  "your default address is outside our delivery zones": "عنوانك الافتراضي خارج مناطق التوصيل",
};

const PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^bid must be at least (.+) EGP$/i, (m) => `المزايدة يجب ألا تقل عن ${m[1]} جنيه`],
  [/^item (.+) is no longer available$/i, (m) => `القطعة ${m[1]} لم تعد متاحة`],
  [/^price must be at least (.+) EGP$/i, (m) => `السعر يجب ألا يقل عن ${m[1]} جنيه`],
  [/^cash on delivery is only available for orders under (.+) EGP$/i, (m) => `الدفع عند الاستلام متاح فقط للطلبات الأقل من ${m[1]} جنيه`],
  [/^You've reached your plan's limit of (\d+) items this month\. Upgrade to Premium to submit more\.$/, (m) => `وصلت للحد الشهري لباقتك (${m[1]} قطعة). رقِّ اشتراكك للباقة المميزة لإرسال المزيد.`],
  [/^We sent a new confirmation link to (.+)\.$/i, (m) => `أرسلنا رابط تأكيد جديداً إلى ${m[1]}.`],
  [/^(.+) — your items are reserved for 15 minutes; you can pay by card instead\.$/, (m) => `${translateMessage("ar", m[1])} — القطع محجوزة لك 15 دقيقة، ويمكنك الدفع بالكارت بدلاً من ذلك.`],
];

export function translateMessage(locale: Locale, message: string | undefined | null): string {
  if (!message) return "";
  if (locale !== "ar") return message;
  const exact = EXACT[message.trim().toLowerCase()];
  if (exact) return exact;
  for (const [re, f] of PATTERNS) {
    const m = message.match(re);
    if (m) return f(m);
  }
  return message;
}
