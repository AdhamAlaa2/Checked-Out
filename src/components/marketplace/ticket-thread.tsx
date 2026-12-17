import { cn } from "@/lib/utils";

export interface TicketMessage { id: string; author_id: string; body: string; is_internal: boolean; created_at: string }

export function TicketThread({ messages, viewerId, dateLocale = "en-GB" }: { messages: TicketMessage[]; viewerId: string; dateLocale?: string }) {
  return (
    <ol className="space-y-3">
      {messages.map((m) => (
        <li
          key={m.id}
          className={cn(
            "max-w-[85%] rounded-2xl p-4 text-sm",
            m.author_id === viewerId ? "ms-auto bg-foreground text-background" : "bg-muted",
            m.is_internal && "border border-dashed border-gold bg-gold/10 text-foreground",
          )}
        >
          {m.is_internal && <p className="mb-1 text-xs font-semibold uppercase tracking-wider">Internal note</p>}
          <p dir="auto" className="whitespace-pre-line">{m.body}</p>
          <p className="mt-2 text-[11px] opacity-60">{new Date(m.created_at).toLocaleString(dateLocale)}</p>
        </li>
      ))}
    </ol>
  );
}
