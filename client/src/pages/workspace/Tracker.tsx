import { ArrowRight, ShieldCheck } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { opportunityLocationLabel } from "@shared/location-label";
import { Button, EmptyState } from "@/pages/workspace/components/controls";
import { formatOpportunityDate } from "@/pages/workspace/opportunity";

type Stage =
  | "Saved"
  | "Preparing"
  | "Applied"
  | "Interview"
  | "Offer"
  | "Rejected"
  | "Withdrawn";

export default function TrackerScreen({
  navigate,
}: {
  navigate: (path: string) => void;
}) {
  const applications = trpc.applications.list.useQuery();
  const utils = trpc.useUtils();
  const updateStage = trpc.applications.updateStage.useMutation({
    onSuccess: () => {
      utils.applications.list.invalidate();
      toast.success("Application stage updated.");
    },
    onError: error => toast.error(error.message),
  });
  const stageLabels: Record<string, Stage> = {
    interested: "Saved",
    started: "Preparing",
    submitted: "Applied",
    under_review: "Applied",
    interview: "Interview",
    offer: "Offer",
    rejected: "Rejected",
    withdrawn: "Withdrawn",
  };
  const visualStages: Stage[] = [
    "Saved",
    "Preparing",
    "Applied",
    "Interview",
    "Offer",
    "Rejected",
    "Withdrawn",
  ];
  const items = applications.data || [];
  return (
    <>
      <div className="page-heading heading-with-actions">
        <div>
          <h1>Opportunity tracker</h1>
          <p>Keep your real applications and next steps together.</p>
        </div>
        <Button variant="secondary" onClick={() => navigate("/app/explore")}>
          Add opportunity <ArrowRight size={16} />
        </Button>
      </div>
      <div className="tracker-summary">
        <strong>{items.length} tracked opportunities</strong>
        <span>·</span>
        <span>Private to your account</span>
        <span>·</span>
        <span>{applications.isLoading ? "Loading…" : "Updated just now"}</span>
      </div>
      <div className="tracker-switch" role="group" aria-label="Tracker layout">
        <button
          type="button"
          className="filter-chip is-selected"
          aria-pressed="true"
        >
          Board
        </button>
        <button
          type="button"
          className="filter-chip"
          aria-pressed="false"
          disabled
        >
          List (coming soon)
        </button>
      </div>
      {applications.isLoading && (
        <div className="empty-state" role="status" aria-busy="true">
          <h3>Loading your tracker…</h3>
        </div>
      )}
      {applications.isError && (
        <EmptyState
          title="We could not load your tracker"
          text="Your saved records have not been changed. Try again to reload them."
          action="Try again"
          onAction={() => void applications.refetch()}
        />
      )}
      {!applications.isLoading && !applications.isError && !items.length && (
        <EmptyState
          title="Your tracker is empty"
          text="Save an opportunity or add one to start tracking your next step."
          action="Explore opportunities"
          onAction={() => navigate("/app/explore")}
        />
      )}{" "}
      {!applications.isLoading && !applications.isError && items.length > 0 && (
        <div className="tracker-board">
          {visualStages.map(stage => (
            <section className="tracker-column" key={stage}>
              <div className="column-heading">
                <h2>{stage}</h2>
                <span>
                  {
                    items.filter(item => stageLabels[item.stage] === stage)
                      .length
                  }
                </span>
              </div>
              {items
                .filter(item => stageLabels[item.stage] === stage)
                .map(item => (
                  <article className="tracker-card" key={item.id}>
                    <div className="tracker-card-top">
                      <span className="list-category">
                        {item.opportunity.title}
                      </span>
                      <span className="sample-mini">Private</span>
                    </div>
                    <button
                      className="opening-row-title"
                      onClick={() =>
                        navigate(`/app/opening/${item.opportunity.id}`)
                      }
                    >
                      <strong>{item.opportunity.title}</strong>
                      <span>{opportunityLocationLabel(item.opportunity)}</span>
                    </button>
                    <span className="tracker-deadline">
                      {item.opportunity.applicationDeadlineAt
                        ? `Closes ${formatOpportunityDate(item.opportunity.applicationDeadlineAt)}`
                        : "No closing date supplied"}
                    </span>
                    <label className="stage-select-label">
                      Move to{" "}
                      <select
                        aria-label={`Stage for ${item.opportunity.title}`}
                        value={item.stage}
                        onChange={e =>
                          updateStage.mutate({
                            applicationId: item.id,
                            stage: e.target.value as never,
                          })
                        }
                      >
                        {[
                          "interested",
                          "started",
                          "submitted",
                          "under_review",
                          "interview",
                          "offer",
                          "rejected",
                          "withdrawn",
                        ].map(value => (
                          <option key={value} value={value}>
                            {value.replaceAll("_", " ")}
                          </option>
                        ))}
                      </select>
                    </label>
                  </article>
                ))}
            </section>
          ))}
        </div>
      )}
      <p className="data-note">
        <ShieldCheck size={15} />
        Application stages and records are stored in your production account.
      </p>
    </>
  );
}
