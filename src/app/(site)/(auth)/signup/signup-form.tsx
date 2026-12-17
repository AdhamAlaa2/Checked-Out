"use client";
import { useActionState } from "react";
import { ShoppingBag, Store, Sparkles } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/forms/submit-button";
import { cn } from "@/lib/utils";
import { signUp } from "@/lib/actions/auth";
import { ResendForm } from "../resend-form";
import { usePreserveFormOnError } from "@/hooks/use-preserve-form";
import { MailCheck } from "lucide-react";
import { useI18n } from "@/i18n/client";

export function SignupForm() {
  const { tr, m } = useI18n();
  const INTENTS = [
    { value: "buyer", label: tr("Buy", "شراء"), icon: ShoppingBag, note: tr("Shop & bid", "تسوّق وزايد") },
    { value: "seller", label: tr("Sell", "بيع"), icon: Store, note: tr("$5 membership", "اشتراك 5$") },
    { value: "both", label: tr("Both", "الاثنين"), icon: Sparkles, note: tr("Buy & sell", "شراء وبيع") },
  ];
  const [state, action] = useActionState(signUp, null);
  const { formRef, capture } = usePreserveFormOnError(state);
  const err = (k: string) => (state?.fieldErrors?.[k]?.[0] ? m(state.fieldErrors[k]![0]) : undefined);

  if (state?.ok) {
    const email = state.data?.email ?? "";
    return (
      <div className="mt-8 rounded-2xl border p-6">
        <MailCheck className="size-6" aria-hidden />
        <h2 className="mt-3 text-lg font-semibold">{tr("Confirm your email", "أكّد بريدك الإلكتروني")}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          {tr("We sent a link to ", "أرسلنا رابطاً إلى ")}<strong className="text-foreground" dir="ltr">{email}</strong>
          {tr(". Open it to activate your account — it can take a minute to arrive, and sometimes lands in spam.", ". افتحه لتفعيل حسابك — قد يستغرق دقيقة، وأحياناً يصل إلى السبام.")}
        </p>
        <div className="mt-5"><ResendForm email={email} /></div>
      </div>
    );
  }

  return (
    <form ref={formRef} onSubmit={capture} action={action} className="space-y-4" noValidate>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">{tr("I want to", "أريد أن")}</legend>
        <div className="grid grid-cols-3 gap-2">
          {INTENTS.map(({ value, label, icon: Icon, note }) => (
            <label key={value} className={cn("cursor-pointer rounded-xl border p-3 text-center transition-colors has-[:checked]:border-foreground has-[:checked]:bg-muted")}>
              <input type="radio" name="intent" value={value} defaultChecked={value === "buyer"} className="sr-only" />
              <Icon className="mx-auto size-5" aria-hidden />
              <span className="mt-1 block text-sm font-medium">{label}</span>
              <span className="block text-[11px] text-muted-foreground">{note}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {(
        [
          ["full_name", tr("Full name", "الاسم بالكامل"), "text", "name"],
          ["email", tr("Email", "البريد الإلكتروني"), "email", "email"],
          ["phone", tr("Mobile number", "رقم الموبايل"), "tel", "tel"],
          ["password", tr("Password", "كلمة المرور"), "password", "new-password"],
        ] as const
      ).map(([name, label, type, ac]) => (
        <div key={name} className="grid gap-1.5">
          <Label htmlFor={name}>{label}</Label>
          <Input id={name} name={name} type={type} autoComplete={ac} dir={type === "text" ? undefined : "ltr"} aria-invalid={Boolean(err(name)) || undefined} required />
          {err(name) && <p className="text-xs text-destructive">{err(name)}</p>}
        </div>
      ))}
      <label className="flex items-start gap-2 text-sm text-muted-foreground">
        <input type="checkbox" name="terms" className="mt-0.5" />
        <span>{tr("I agree to the Terms of Service and Privacy Policy, including authentication and return policies.", "أوافق على شروط الخدمة وسياسة الخصوصية، بما فيها سياسات التوثيق والإرجاع.")}</span>
      </label>
      {err("terms") && <p className="text-xs text-destructive">{err("terms")}</p>}
      {state && !state.ok && <p role="alert" className="text-sm text-destructive">{m(state.message)}</p>}
      <SubmitButton className="h-10 w-full" pendingText={tr("Creating account…", "جارٍ إنشاء الحساب…")}>{tr("Create account", "إنشاء حساب")}</SubmitButton>
    </form>
  );
}
