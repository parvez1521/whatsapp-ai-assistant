"use client";

import { ArrowUpRight, CalendarDays, MessageSquareText, UserRoundPlus } from "lucide-react";
import { useState } from "react";

const useCases = [
  {
    name: "Restaurants",
    icon: "01",
    question: "Do you have a table for four this evening?",
    reply: "I can take your booking request. What time should I note for the team?",
    tasks: ["Answer opening-hour questions", "Record reservation requests", "Hand off special requests"],
  },
  {
    name: "Salons",
    icon: "02",
    question: "Can I book a haircut for Saturday?",
    reply: "I can record your appointment request. Which service and time work for you?",
    tasks: ["Share services and pricing notes", "Capture appointment requests", "Send requests to the team"],
  },
  {
    name: "Real estate",
    icon: "03",
    question: "Is the two-bedroom flat still available?",
    reply: "I can share the details in our business information and ask the team to follow up.",
    tasks: ["Answer questions from saved FAQs", "Capture buyer enquiries", "Escalate property-specific questions"],
  },
  {
    name: "Coaching",
    icon: "04",
    question: "When does your next course begin?",
    reply: "I can check the course details added by the team and record your interest.",
    tasks: ["Share course FAQs", "Capture prospective students", "Route detailed questions to staff"],
  },
  {
    name: "E-commerce",
    icon: "05",
    question: "Can you tell me more about this product?",
    reply: "I can answer from your saved product notes or ask a team member to help.",
    tasks: ["Answer product FAQs", "Capture customer details", "Hand off order-specific requests"],
  },
  {
    name: "Services",
    icon: "06",
    question: "Do you cover repairs in my area?",
    reply: "Tell me your location and I can pass your request to the right person.",
    tasks: ["Share service-area information", "Capture job enquiries", "Record booking requests"],
  },
];

export function UseCaseSelector() {
  const [selected, setSelected] = useState(0);
  const active = useCases[selected];

  return (
    <div className="usecase-layout">
      <div className="usecase-list" aria-label="Choose an industry">
        {useCases.map((item, index) => (
          <button
            aria-pressed={selected === index}
            className={`usecase-option${selected === index ? " is-active" : ""}`}
            key={item.name}
            onClick={() => setSelected(index)}
            type="button"
          >
            <span className="usecase-index">{item.icon}</span>
            <span>{item.name}</span>
            <ArrowUpRight aria-hidden="true" size={16} />
          </button>
        ))}
      </div>
      <div className="usecase-preview" aria-live="polite">
        <div className="usecase-preview-top">
          <div>
            <span className="tiny-label">A sample workflow for</span>
            <h3>{active.name}</h3>
          </div>
          <span className="sample-pill">Illustrative example</span>
        </div>
        <div className="usecase-sample-chat">
          <div className="sample-message from-customer">
            <MessageSquareText aria-hidden="true" size={15} />
            <p>{active.question}</p>
          </div>
          <div className="sample-message from-assistant">
            <span className="ai-mini-mark" aria-hidden="true">✳</span>
            <p>{active.reply}</p>
          </div>
        </div>
        <ul className="usecase-tasks">
          {active.tasks.map((task, index) => {
            const Icon = index === 0 ? MessageSquareText : index === 1 ? UserRoundPlus : CalendarDays;
            return (
              <li key={task}>
                <Icon aria-hidden="true" size={16} />
                {task}
              </li>
            );
          })}
        </ul>
        <p className="usecase-note">Answers use the information your team adds. No inventory, booking, or property system is connected.</p>
      </div>
    </div>
  );
}
