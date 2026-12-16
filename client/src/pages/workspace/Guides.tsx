import { ArrowRight, ShieldCheck } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { EmptyState } from "@/pages/workspace/components/controls";
import { formatOpportunityDate } from "@/pages/workspace/opportunity";

export default function GuidesScreen({
  navigate,
}: {
  navigate: (path: string) => void;
}) {
  const resources = trpc.resources.list.useQuery({ kind: "career" });
  return (
    <>
      <div className="page-heading">
        <h1>Work experience guides</h1>
        <p>Official resources and practical next steps from the programme.</p>
      </div>
      {resources.isLoading && (
        <div className="empty-state" role="status" aria-busy="true">
          <h3>Loading guides…</h3>
        </div>
      )}
      {resources.isError && (
        <EmptyState
          title="We could not load the published guides"
          text="Try again to check the current programme resources."
          action="Try again"
          onAction={() => void resources.refetch()}
        />
      )}
      {!resources.isLoading &&
        !resources.isError &&
        !resources.data?.length && (
          <EmptyState
            title="No guides are published yet"
            text="Check back after the next content review."
            action="Back to home"
            onAction={() => navigate("/app")}
          />
        )}
      <div className="guide-grid">
        {(resources.data || []).map(resource => (
          <article className="guide-card pastel-lilac" key={resource.id}>
            <span className="guide-category">
              {resource.organisation || resource.kind}
            </span>
            <h2>{resource.title}</h2>
            <p>{resource.summary}</p>
            <div className="guide-card-bottom">
              <span>
                {resource.reviewedAt
                  ? `Reviewed ${formatOpportunityDate(resource.reviewedAt)}`
                  : "Official resource"}
              </span>
              <a
                className="round-arrow"
                aria-label={`Open ${resource.title}`}
                href={resource.officialUrl || resource.sourceUrl}
                target="_blank"
                rel="noreferrer"
              >
                <ArrowRight size={17} />
              </a>
            </div>
          </article>
        ))}
      </div>
      <p className="data-note">
        <ShieldCheck size={15} />
        Official links and review information come from production resource
        records.
      </p>
    </>
  );
}
