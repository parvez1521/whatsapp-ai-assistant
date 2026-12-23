export type DashboardSummary = {
  totalConversations: number;
  leadsCaptured: number;
  bookingRequests: number;
  unansweredMessages: number;
  trends7d: Array<{ date: string; conversations: number; leads: number; bookings: number }>;
  trends30d: Array<{ date: string; conversations: number; leads: number; bookings: number }>;
  aiResolvedPercent30d: number | null;
};

export type ConversationListItem = {
  id: string;
  customerName: string | null;
  customerPhone: string;
  assignedToUserId: string | null;
  status: "OPEN" | "NEEDS_HUMAN" | "CLOSED";
  unansweredCount: number;
  lastMessageAt: Date;
  lastMessagePreview: string;
  channelPhoneNumber: string | null;
  tags: Array<{ id: string; name: string; color: string }>;
};

export type LeadListItem = {
  id: string;
  name: string | null;
  phone: string;
  serviceNeeded: string | null;
  status: "NEW" | "CONTACTED" | "CLOSED";
  notes: string | null;
  createdAt: Date;
};

export type BookingRequestListItem = {
  id: string;
  name: string | null;
  phone: string;
  serviceRequested: string | null;
  preferredDateText: string | null;
  preferredTimeText: string | null;
  requestedSlotStartAt: Date | null;
  requestedSlotEndAt: Date | null;
  status: "NEW" | "CONTACTED" | "CONFIRMED" | "CLOSED";
  notes: string | null;
  createdAt: Date;
};

export type BookingAppointmentListItem = {
  id: string;
  bookingRequestId: string | null;
  conversationId: string | null;
  customerName: string | null;
  customerPhone: string;
  serviceRequested: string | null;
  startAt: Date;
  endAt: Date;
  status: "CONFIRMED" | "CANCELLED";
  notes: string | null;
  cancelledAt: Date | null;
  createdAt: Date;
};
