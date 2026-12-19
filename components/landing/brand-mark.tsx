import { MessageCircle } from "lucide-react";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="brand-lockup">
      <span className="brand-symbol" aria-hidden="true">
        <MessageCircle className="size-[18px]" strokeWidth={2.4} />
        <span />
      </span>
      {!compact ? (
        <span className="brand-name">
          WhatsApp AI <span>Receptionist</span>
        </span>
      ) : null}
    </span>
  );
}
