export type NormalizedWhatsAppMessage = {
  phoneNumberId: string;
  customerPhone: string;
  customerName?: string | null;
  externalMessageId: string;
  messageType: string;
  text: string;
  providerTimestamp?: Date;
};

export type NormalizedWhatsAppStatusUpdate = {
  phoneNumberId: string;
  externalMessageId: string;
  recipientPhone?: string;
  status: string;
  providerTimestamp?: Date;
  errorCode?: number;
};

export type AIConversationDecision = {
  replyText: string;
  needsHumanFollowUp: boolean;
  leadData: {
    name?: string | null;
    phone?: string | null;
    serviceNeeded?: string | null;
  } | null;
  bookingData: {
    name?: string | null;
    phone?: string | null;
    serviceRequested?: string | null;
    preferredDateText?: string | null;
    preferredTimeText?: string | null;
  } | null;
  confidence: "high" | "medium" | "low";
  responseConfidence?: number;
  responseConfidenceSource?: "validated_ai_response_schema";
  responseConfidenceAt?: string;
  reason: string;
  intent?: "FAQ" | "PRICING" | "BOOKING" | "LEAD" | "SUPPORT" | "OTHER";
  selectedLanguage?: "en" | "hi" | "hinglish";
  sourceChunkIds?: string[];
  sources?: Array<{ id: string; title: string; sourceType: string; category: string | null; score?: number }>;
  provider?: string;
  model?: string | null;
  fallbackReason?: string | null;
};
