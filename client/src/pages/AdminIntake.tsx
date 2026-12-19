import { useState } from "react";
import { trpc } from "@/lib/trpc";
import {
  csvColumns,
  maxCsvBytes,
  reviewInput,
  type ListingInput,
} from "../../../shared/intake";
import "./intake.css";

function Details({ item }: { item: ListingInput }) {
  return (
    <>
      <h3>
        {item.title} · {item.employer}
      </h3>
      <p>
        {item.location} · {item.type} · Ages {item.minAge}–{item.maxAge}
      </p>
      <p>{item.description}</p>
      <p>Deadline {item.deadline}</p>
      <p>Original listing — {item.canonicalUrl}</p>
      <p>Application — {item.applicationUrl}</p>
    </>
  );
}

export default function AdminIntake() {
  const queue = trpc.intake.queue.useQuery();
  const verify = trpc.intake.verify.useMutation();
  const reject = trpc.intake.reject.useMutation();
  const partner = trpc.intake.partner.useMutation();
  const publish = trpc.admin.opportunities.approveAndPublish.useMutation();
  const [sourceId, setSource] = useState("");
  const [evidence, setEvidence] = useState("");
  const [date, setDate] = useState("");
  const [checked, setChecked] = useState(false);
  const [file, setFile] = useState<File>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const selected = queue.data?.partners.find(p => p.id === sourceId);
  const preview = partner.data?.previewId;
  function reset() {
    partner.reset();
    setChecked(false);
    setMessage("");
  }
  function review() {
    const result = reviewInput.safeParse({
      sourceId,
      evidence,
      nextReviewAt: date + ":00Z",
      permissionChecked: checked,
    });
    if (!result.success)
      throw new Error(
        "Choose a permitted source, enter evidence and a future review date, then confirm permission."
      );
    return result.data;
  }
  async function run(action: () => Promise<string>, refresh = true) {
    setBusy(true);
    setMessage("");
    try {
      const status = await action();
      if (refresh) {
        reset();
        setEvidence("");
        setDate("");
        await queue.refetch();
      }
      setMessage(status);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Request failed. Please try again."
      );
    } finally {
      setBusy(false);
    }
  }
  async function batch() {
    if (!file || !file.size || file.size > maxCsvBytes)
      throw new Error("Choose a non-empty CSV up to 256 KiB.");
    const csv = new TextDecoder("utf-8", { fatal: true }).decode(
      await file.arrayBuffer()
    );
    const result = await partner.mutateAsync({
      csv,
      review: review(),
      previewId: preview ?? undefined,
    });
    return result.previewId
      ? "Dry run passed. Check every row below before importing."
      : result.rows.length + " imported for publication review.";
  }
  return (
    <main className="intake">
      <a href="/admin">Back to admin</a>
      <h1>Listing intake</h1>
      <p role="status">
        {busy || queue.isPending
          ? "Working…"
          : queue.isError
            ? "Unable to load the review queue."
            : message}
      </p>
      {queue.isError && <button onClick={() => queue.refetch()}>Retry</button>}
      {queue.data && (
        <fieldset disabled={busy}>
          <legend>Verification for the next listing or batch</legend>
          <label>
            Permitted source
            <select
              value={sourceId}
              onChange={e => {
                reset();
                setSource(e.target.value);
              }}
            >
              <option value="">Choose a source</option>
              {queue.data.partners.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          {selected && (
            <p>
              {selected.rightsHolderName} ·{" "}
              {selected.permissionEvidenceReference}
              <br />
              Listing domains — {selected.approvedDomains.join(", ")}
              <br />
              Application domains —{" "}
              {selected.approvedRecruitmentProviderDomains.join(", ")}
            </p>
          )}
          <label>
            Verification evidence (20–2,000 characters)
            <textarea
              value={evidence}
              maxLength={2000}
              onChange={e => {
                reset();
                setEvidence(e.target.value);
              }}
            />
          </label>
          <label>
            Next review (UTC)
            <input
              type="datetime-local"
              value={date}
              onChange={e => {
                reset();
                setDate(e.target.value);
              }}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={checked}
              onChange={e => {
                partner.reset();
                setChecked(e.target.checked);
              }}
            />{" "}
            I verified each employer, UK location, age range, links and
            permission to republish.
          </label>
          <h2>Partner CSV</h2>
          <p>
            UTF-8, up to 50 rows and 256 KiB. Use UTC timestamps ending in Z.
            Required header
          </p>
          <code>{csvColumns.join(",")}</code>
          <label>
            Partner file
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={e => {
                reset();
                setFile(e.target.files?.[0]);
              }}
            />
          </label>
          <button
            disabled={!file || !checked}
            onClick={() => run(batch, Boolean(preview))}
          >
            {preview ? "Import verified rows" : "Run dry run"}
          </button>
          {preview &&
            partner.data?.rows.map(row => (
              <article key={row.reference}>
                Reference {row.reference}
                <Details item={row.listing} />
              </article>
            ))}
          <h2>Review queue</h2>
          {!queue.data.rows.length && <p>No listings awaiting review.</p>}
          {queue.data.rows.map(row => (
            <article key={row.id}>
              <Details item={row.payload} />
              <p>
                {row.origin} · {row.status} · {row.contactEmail}
              </p>
              {row.opportunityId ? (
                <button
                  onClick={() => {
                    const id = row.opportunityId;
                    if (
                      id &&
                      window.confirm("Publish this listing publicly now?")
                    )
                      void run(async () => {
                        await publish.mutateAsync({ id });
                        return "Listing published.";
                      });
                  }}
                >
                  Publish listing
                </button>
              ) : (
                <>
                  <button
                    disabled={!checked}
                    onClick={() =>
                      run(async () => {
                        await verify.mutateAsync({
                          id: row.id,
                          review: review(),
                        });
                        return "Verified. Publication requires a separate decision.";
                      })
                    }
                  >
                    Verify listing
                  </button>
                  <form
                    onSubmit={event => {
                      event.preventDefault();
                      const reason = String(
                        new FormData(event.currentTarget).get("reason")
                      );
                      void run(async () => {
                        await reject.mutateAsync({ id: row.id, reason });
                        return "Submission rejected.";
                      });
                    }}
                  >
                    <label>
                      Reason for rejection
                      <input required name="reason" maxLength={1000} />
                    </label>
                    <button>Reject submission</button>
                  </form>
                </>
              )}
            </article>
          ))}
        </fieldset>
      )}
    </main>
  );
}
