import { useEffect, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { listingSchema, listingTypes } from "../../../shared/intake";
import "./intake.css";

type Widget = {
  render: (
    node: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      size: string;
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
    }
  ) => string;
  remove: (id: string) => void;
};
function Challenge({
  siteKey,
  onToken,
}: {
  siteKey: string;
  onToken: (token: string) => void;
}) {
  const target = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let widget: Widget | undefined;
    let id: string | undefined;
    const fail = () => {
      onToken("");
      setError("Security check unavailable. Retry the check.");
    };
    const script = document.createElement("script");
    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.onerror = fail;
    script.onload = () => {
      widget = (window as Window & { turnstile?: Widget }).turnstile;
      if (!widget || !target.current) return fail();
      try {
        id = widget.render(target.current, {
          sitekey: siteKey,
          action: "listing_intake",
          size: "flexible",
          callback: token => {
            setError("");
            onToken(token);
          },
          "expired-callback": () => {
            onToken("");
            setError("Security check expired.");
          },
          "error-callback": fail,
        });
      } catch {
        fail();
      }
    };
    document.head.append(script);
    return () => {
      script.onload = null;
      script.onerror = null;
      if (id) widget?.remove(id);
      script.remove();
    };
  }, [siteKey, onToken]);
  return (
    <>
      <div ref={target} />
      <span role="status">{error}</span>
    </>
  );
}

export default function ListingSubmission() {
  const config = trpc.intake.config.useQuery(undefined, { retry: false });
  const submit = trpc.intake.submit.useMutation();
  const [token, setToken] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [message, setMessage] = useState("");
  function retry() {
    setToken("");
    setAttempt(value => value + 1);
  }
  return (
    <main className="intake">
      <a href="/">Empower18 home</a>
      <h1>Submit an opportunity</h1>
      <p>
        Share a UK opening suitable for ages 16–18. An admin will check your
        permission before publication. Keep personal details out of the listing.
      </p>
      <div role="status">
        {config.isPending
          ? "Checking availability…"
          : !config.data?.siteKey
            ? "Employer submissions are currently unavailable."
            : submit.isSuccess
              ? "Received for review. Your listing is not public."
              : submit.isPending
                ? "Sending…"
                : message}
      </div>
      {config.data?.siteKey && !submit.isSuccess && (
        <form
          onSubmit={event => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const value = (name: string) => String(data.get(name));
            const contactEmail = value("contactEmail");
            data.delete("contactEmail");
            const result = listingSchema.safeParse({
              ...Object.fromEntries(data),
              minAge: Number(value("minAge")),
              maxAge: Number(value("maxAge")),
              deadline: value("deadline") + ":00Z",
            });
            if (!result.success) {
              const issue = result.error.issues[0];
              setMessage(
                [issue.path.join("."), issue.message]
                  .filter(Boolean)
                  .join(" — ")
              );
              return;
            }
            if (Date.parse(result.data.deadline) <= Date.now()) {
              setMessage("Choose a future deadline.");
              return;
            }
            submit.mutate(
              {
                listing: result.data,
                contactEmail,
                permissionConfirmed: true,
                token,
              },
              {
                onError: () => {
                  setMessage(
                    "Submission failed. Check the fields and complete the security check again before retrying."
                  );
                  retry();
                },
              }
            );
          }}
        >
          <fieldset disabled={submit.isPending}>
            <legend>Employer and listing</legend>
            <label>
              Employer name
              <input required name="employer" maxLength={160} />
            </label>
            <label>
              Business email (private)
              <input
                required
                type="email"
                name="contactEmail"
                maxLength={254}
              />
            </label>
            <label>
              Job title
              <input required name="title" maxLength={255} />
            </label>
            <label>
              Description
              <textarea required name="description" maxLength={10000} />
            </label>
            <label>
              Opportunity type
              <select name="type">
                {listingTypes.map(type => (
                  <option key={type} value={type}>
                    {type.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </label>
            <label>
              UK location
              <input name="location" maxLength={255} required />
            </label>
            <label>
              Minimum age
              <input required type="number" min={13} max={18} name="minAge" />
            </label>
            <label>
              Maximum age
              <input required type="number" min={16} max={100} name="maxAge" />
            </label>
            <label>
              Application deadline (UTC)
              <input required name="deadline" type="datetime-local" />
            </label>
            <label>
              Original listing URL
              <input type="url" name="canonicalUrl" required maxLength={1024} />
            </label>
            <label>
              Application URL
              <input
                type="url"
                name="applicationUrl"
                required
                maxLength={1024}
              />
            </label>
            <label>
              <input type="checkbox" required /> I have permission to share this
              listing with Empower18 for publication.
            </label>
            <Challenge
              key={attempt}
              siteKey={config.data.siteKey}
              onToken={setToken}
            />
            <button type="button" onClick={retry}>
              Retry security check
            </button>
            <button disabled={!token}>Send for review</button>
          </fieldset>
        </form>
      )}
    </main>
  );
}
