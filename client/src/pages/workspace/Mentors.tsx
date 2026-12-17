import {
  ArrowRight,
  HeartHandshake,
  MessageCircle,
  ShieldCheck,
} from "lucide-react";
import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { Button } from "@/pages/workspace/components/controls";

export default function MentorsScreen() {
  const [requestType, setRequestType] = useState<
    "career_advice" | "group_event" | "support_referral"
  >("career_advice");
  const [message, setMessage] = useState("");
  const request = trpc.mentoring.request.useMutation({
    onSuccess: () => {
      setMessage("");
      toast.success("Request sent to the programme team.");
    },
    onError: error => toast.error(error.message),
  });
  const options = [
    [
      "career_advice",
      "Career advice",
      "Ask for guidance about routes, training or work.",
    ],
    [
      "group_event",
      "Group event",
      "Request a supported programme event or session.",
    ],
    [
      "support_referral",
      "Support referral",
      "Ask the programme team for help finding the right support.",
    ],
  ] as const;
  return (
    <>
      <div className="page-heading">
        <h1>Connect</h1>
        <p>
          Request staff-mediated support. Private contact details are not
          shared.
        </p>
      </div>
      <div className="mentor-grid">
        {options.map(([value, title, description]) => (
          <article
            className={`mentor-card ${requestType === value ? "selected" : ""}`}
            key={value}
          >
            <div className="mentor-avatar">
              <HeartHandshake size={24} />
            </div>
            <h2>{title}</h2>
            <p>{description}</p>
            <button
              className="button button-secondary"
              onClick={() => setRequestType(value)}
            >
              Choose <MessageCircle size={16} />
            </button>
          </article>
        ))}
      </div>
      <section className="mentor-request">
        <label className="field-label" htmlFor="mentor-message">
          What would you like help with?
        </label>
        <textarea
          id="mentor-message"
          className="text-area"
          rows={5}
          minLength={10}
          maxLength={3000}
          value={message}
          onChange={e => setMessage(e.target.value)}
          placeholder="Tell the programme team what you would like to know…"
        />
        <p className="privacy-note">
          <ShieldCheck size={16} />
          Your request is reviewed by staff first. Do not include your phone
          number or address.
        </p>
        <Button
          onClick={() =>
            request.mutate({ requestType, message: message.trim() })
          }
          disabled={message.trim().length < 10 || request.isPending}
        >
          {request.isPending ? "Sending…" : "Send request"}{" "}
          <ArrowRight size={15} />
        </Button>
      </section>
    </>
  );
}
