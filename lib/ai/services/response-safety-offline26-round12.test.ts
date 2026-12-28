import { describe, expect, it } from "vitest";
import { appendKeepBookingAckLine } from "@/lib/ai/services/ai-orchestrator";

// Offline 26 Dec round 12: keep-booking acknowledgement rescue.
// Transcript T116: "cancel mat karo, booking waisi hi rakho, sirf jaankari
// ke liye pucha tha" got reschedule policy repeated + a reschedule question
// instead of an acknowledgement (FAIL expect:theek/rakh/note/koi baat).
// Pattern family appears 17x in the 150-task transcript.
describe("append keep booking ack line", () => {
  it("acks the exact T116 turn and removes the reschedule question", () => {
    const out = appendKeepBookingAckLine(
      "Reschedule kam se kam 6 ghante pehle batane par hota hai. Home visit, delivery, ya office appointment?",
      "Theek hai cancel mat karo, booking waisi hi rakho. Ye sirf jaankari ke liye pucha tha.",
    );
    expect(out).toContain("booking waisi hi rakhi hai");
    expect(out).toContain("koi change nahi kiya");
    expect(out).not.toContain("Home visit");
  });
  it("acks a short keep-booking message", () => {
    const out = appendKeepBookingAckLine(
      "Is jaankari ke liye hamari team aapki madad karegi.",
      "Booking waisi hi rakho, sirf jaankari thi.",
    );
    expect(out).toContain("Theek hai, booking waisi hi rakhi hai");
  });
  it("acks in English for an English customer", () => {
    const out = appendKeepBookingAckLine(
      "Rescheduling needs at least 6 hours notice.",
      "Don't cancel, keep my booking, just asking.",
    );
    expect(out).toContain("your booking stays as it is");
    expect(out).toContain("no change made");
  });
  it("leaves a reply that already acknowledges untouched", () => {
    const ok = "Theek hai, booking waisi hi rakhi hai, koi change nahi kiya.";
    expect(appendKeepBookingAckLine(ok, "Cancel mat karo, booking rakho.")).toBe(ok);
  });
  it("leaves an actual cancel request untouched", () => {
    const reply = "Team aapki booking cancel karke confirm karegi.";
    expect(appendKeepBookingAckLine(reply, "Cancel kar do booking, nahi chahiye.")).toBe(reply);
  });
  it("leaves a plain cancel-policy question untouched", () => {
    const reply = "24 ghante se pehle cancel karne par advance poora wapas milta hai.";
    expect(appendKeepBookingAckLine(reply, "Cancel policy kya hai, sirf jaankari ke liye puch raha hu.")).toBe(reply);
  });
  it("leaves an actual reschedule request untouched", () => {
    const reply = "Reschedule kam se kam 6 ghante pehle batane par hota hai.";
    expect(appendKeepBookingAckLine(reply, "Reschedule karna hai, kitne ghante pehle batana padega?")).toBe(reply);
  });
  it("never claims the booking is confirmed", () => {
    const out = appendKeepBookingAckLine(
      "Team check karegi.",
      "Change mat karo, booking waisi hi rakho.",
    );
    expect(out).not.toMatch(/confirm ho gayi|confirm ho gaya|booking confirmed/iu);
    expect(out).toContain("Team confirm karke bata degi");
  });
});
