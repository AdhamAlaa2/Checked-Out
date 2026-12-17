"use client";
import { useEffect, useState } from "react";
import { WifiOff, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";

/** Shown instead of a blank crash page when something fails, most often a lost connection. */
export function ErrorScreen({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { tr } = useI18n();
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    console.error(error);
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, [error]);
  const network = offline || /failed to fetch|network|load failed/i.test(error.message);
  return (
    <div id="main" role="alert" className="container-page flex flex-1 flex-col items-center py-24 text-center">
      {network && <WifiOff className="size-8 text-muted-foreground" aria-hidden />}
      <h1 className="mt-3 text-2xl font-semibold">
        {network ? tr("You seem to be offline", "يبدو أنك غير متصل بالإنترنت") : tr("Something went wrong", "حدث خطأ ما")}
      </h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        {network
          ? tr("Check your connection and try again. If you were placing an order, look in My orders first so you don't order twice.", "تأكد من اتصالك وحاول مرة أخرى. لو كنت تُتم طلباً، راجع «طلباتي» أولاً حتى لا تطلب مرتين.")
          : tr("Please try again. If it keeps happening, contact us.", "حاول مرة أخرى. إذا تكرر الأمر، تواصل معنا.")}
      </p>
      <Button onClick={() => reset()} className="mt-6">
        <RotateCcw className="size-4" aria-hidden /> {tr("Try again", "حاول مرة أخرى")}
      </Button>
    </div>
  );
}
