/**
 * Technical-drawing illustrations (fashion "tech pack" style): thin ink
 * lines on paper, dimension callouts in millimetres. They carry the brand
 * idea — every piece is checked and measured — without stock photography.
 * All strokes use theme tokens, so they work in light and dark mode.
 */
import { cn } from "@/lib/utils";

function Arrow({ x, y, dir }: { x: number; y: number; dir: "l" | "r" | "u" | "d" }) {
  const d =
    dir === "l" ? `M${x + 7} ${y - 3.5} L${x} ${y} L${x + 7} ${y + 3.5}`
    : dir === "r" ? `M${x - 7} ${y - 3.5} L${x} ${y} L${x - 7} ${y + 3.5}`
    : dir === "u" ? `M${x - 3.5} ${y + 7} L${x} ${y} L${x + 3.5} ${y + 7}`
    : `M${x - 3.5} ${y - 7} L${x} ${y} L${x + 3.5} ${y - 7}`;
  return <path d={d} fill="none" />;
}

/** Hero: an oversized tee drawn flat with dimension lines and an authentication hang tag. */
export function TeeSpecDrawing({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 520 540" className={cn("h-auto w-full", className)} role="img" direction="ltr"
      aria-labelledby="tee-title tee-desc">
      <title id="tee-title">Technical drawing of a T-shirt</title>
      <desc id="tee-desc">A tee laid flat, measured 570 millimetres across the chest and 740 millimetres long, with an authentication tag showing grade 4.5 out of 5.</desc>

      <g className="fill-card stroke-foreground" strokeWidth="1.4" strokeLinejoin="round">
        {/* body + sleeves */}
        <path d="M205 78 L140 96 L70 158 L106 204 L150 176 L152 452 L368 452 L370 176 L414 204 L450 158 L380 96 L315 78 Q260 124 205 78 Z" />
      </g>
      <g className="fill-none stroke-foreground" strokeWidth="1.1">
        {/* collar rib */}
        <path d="M213 82 Q260 114 307 82" />
        {/* stitching */}
        <g strokeDasharray="3 3" className="stroke-muted-foreground" strokeWidth="0.9">
          <path d="M158 440 L362 440" />
          <path d="M78 164 L112 196" />
          <path d="M442 164 L408 196" />
          <path d="M218 90 Q260 120 302 90" />
        </g>
      </g>

      {/* chest dimension (pit to pit) */}
      <g className="fill-none stroke-foreground" strokeWidth="0.9">
        <path d="M152 206 L152 226 M370 206 L370 226" className="stroke-muted-foreground" />
        <path d="M154 218 L368 218" />
        <Arrow x={154} y={218} dir="l" />
        <Arrow x={368} y={218} dir="r" />
      </g>
      <text x="261" y="210" textAnchor="middle" className="fill-foreground font-mono text-[12px] tracking-wide">570 mm</text>

      {/* length dimension (HPS to hem) */}
      <g className="fill-none stroke-foreground" strokeWidth="0.9">
        <path d="M318 78 L482 78 M372 452 L482 452" className="stroke-muted-foreground" strokeDasharray="2 3" />
        <path d="M472 80 L472 450" />
        <Arrow x={472} y={80} dir="u" />
        <Arrow x={472} y={450} dir="d" />
      </g>
      <text x="486" y="265" className="fill-foreground font-mono text-[12px] tracking-wide" transform="rotate(90 486 265)" textAnchor="middle">740 mm</text>

      {/* sleeve dimension */}
      <g className="fill-none stroke-muted-foreground" strokeWidth="0.8">
        <path d="M56 150 L128 84" />
        <Arrow x={128} y={84} dir="r" />
      </g>
      <text x="46" y="118" className="fill-muted-foreground font-mono text-[11px]" transform="rotate(-42 70 118)">230 mm</text>

      {/* hang tag + string */}
      <path d="M300 96 C 312 150, 300 205, 322 258" className="fill-none stroke-muted-foreground" strokeWidth="1" />
      <g transform="rotate(-7 360 330)">
        <rect x="290" y="252" width="150" height="176" rx="10" className="fill-background stroke-foreground" strokeWidth="1.3" />
        <circle cx="365" cy="272" r="6" className="fill-card stroke-foreground" strokeWidth="1.1" />
        <text x="365" y="306" textAnchor="middle" className="fill-foreground text-[12px] font-semibold tracking-[0.2em]">CHECKED</text>
        <text x="365" y="321" textAnchor="middle" className="fill-foreground text-[12px] font-light tracking-[0.2em]">OUT</text>
        <path d="M306 336 L424 336" className="stroke-border" strokeWidth="1" />
        <text x="306" y="356" className="fill-muted-foreground font-mono text-[9px] tracking-widest">STATUS</text>
        <text x="424" y="356" textAnchor="end" className="fill-success font-mono text-[9px] font-semibold tracking-widest">AUTHENTIC</text>
        <text x="306" y="376" className="fill-muted-foreground font-mono text-[9px] tracking-widest">GRADE</text>
        <text x="424" y="376" textAnchor="end" className="fill-foreground font-mono text-[9px] font-semibold tracking-widest">4.5 / 5</text>
        <text x="306" y="396" className="fill-muted-foreground font-mono text-[9px] tracking-widest">CHEST</text>
        <text x="424" y="396" textAnchor="end" className="fill-foreground font-mono text-[9px] font-semibold tracking-widest">570 MM</text>
        <text x="365" y="418" textAnchor="middle" className="fill-muted-foreground font-mono text-[8px] tracking-[0.25em]">NO. CO-7Q2K9X</text>
      </g>
    </svg>
  );
}

const stroke = "fill-none stroke-foreground";

/** Small line drawings for category tiles. 96×96 viewBox. */
export function CategoryDrawing({ kind, className }: { kind: string; className?: string }) {
  const common = { viewBox: "0 0 96 96", className: cn("h-auto w-full", className), "aria-hidden": true } as const;
  switch (kind) {
    case "men":
      return (
        <svg {...common}>
          <path className={stroke} strokeWidth="1.3" strokeLinejoin="round" d="M38 18 L26 22 L12 36 L20 46 L28 40 L28 80 L68 80 L68 40 L76 46 L84 36 L70 22 L58 18 Q48 28 38 18 Z" />
          <path className="fill-none stroke-muted-foreground" strokeWidth="0.8" strokeDasharray="2 2" d="M30 76 L66 76" />
        </svg>
      );
    case "women":
      return (
        <svg {...common}>
          <path className={stroke} strokeWidth="1.3" strokeLinejoin="round" d="M38 12 L40 26 Q36 32 36 38 L20 82 L76 82 L60 38 Q60 32 56 26 L58 12 M40 26 Q48 30 56 26" />
          <path className="fill-none stroke-muted-foreground" strokeWidth="0.8" d="M36 38 Q48 42 60 38" />
        </svg>
      );
    case "shoes":
      return (
        <svg {...common}>
          <path className={stroke} strokeWidth="1.3" strokeLinejoin="round" d="M14 64 L14 40 Q22 36 30 40 L44 50 Q60 54 76 58 Q84 60 84 68 L84 72 L14 72 Z" />
          <path className="fill-none stroke-muted-foreground" strokeWidth="0.8" d="M14 66 L84 66 M34 44 L30 52 M40 48 L36 55 M46 51 L43 57" />
        </svg>
      );
    case "bags":
      return (
        <svg {...common}>
          <path className={stroke} strokeWidth="1.3" strokeLinejoin="round" d="M18 38 L78 38 L72 80 L24 80 Z" />
          <path className={stroke} strokeWidth="1.3" d="M34 38 Q34 18 48 18 Q62 18 62 38" />
          <path className="fill-none stroke-muted-foreground" strokeWidth="0.8" d="M40 50 L56 50 L56 56 L40 56 Z" />
        </svg>
      );
    default: // accessories: watch
      return (
        <svg {...common}>
          <path className={stroke} strokeWidth="1.3" d="M38 10 L58 10 L56 28 M40 28 L38 10 M38 86 L58 86 L56 68 M40 68 L38 86" />
          <circle cx="48" cy="48" r="20" className={stroke} strokeWidth="1.3" />
          <path className="fill-none stroke-muted-foreground" strokeWidth="1" d="M48 36 L48 48 L56 52 M70 46 L72 46" />
        </svg>
      );
  }
}
