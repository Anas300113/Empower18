import {
  ArrowLeft,
  Bookmark,
  Check,
  MapPin,
  Search,
  ShieldCheck,
} from "lucide-react";
import { useEffect } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { applyOpportunityMetadata } from "@/lib/routeMetadata";
import type { JobPostingCandidate } from "@shared/seo";
import { Button } from "@/pages/workspace/components/controls";
import {
  type OpportunityApiItem,
  formatOpportunityDate,
  toOpening,
} from "@/pages/workspace/opportunity";

export default function OpeningDetail({
  id,
  navigate,
}: {
  id: string;
  navigate: (path: string) => void;
}) {
  const { user } = useAuth();
  const query = trpc.opportunities.getById.useQuery(
    { id },
    { enabled: Boolean(id) }
  );
  const saved = trpc.opportunities.isSaved.useQuery(
    { opportunityId: id },
    { enabled: Boolean(user && id) }
  );
  const related = trpc.opportunities.related.useQuery(
    { id },
    { enabled: Boolean(id) }
  );
  useEffect(() => {
    applyOpportunityMetadata(
      id,
      (query.data as JobPostingCandidate | null | undefined) ?? null,
      query.isError
    );
  }, [id, query.data, query.isError]);
  const utils = trpc.useUtils();
  const save = trpc.opportunities.save.useMutation({
    onSuccess: () =>
      utils.opportunities.isSaved.invalidate({ opportunityId: id }),
  });
  const unsave = trpc.opportunities.unsave.useMutation({
    onSuccess: () =>
      utils.opportunities.isSaved.invalidate({ opportunityId: id }),
  });
  const track = trpc.applications.create.useMutation({
    onSuccess: () => {
      utils.applications.list.invalidate();
      toast.success("Added to your private application tracker.");
    },
    onError: error => toast.error(error.message),
  });
  if (query.isLoading)
    return (
      <div className="empty-state" role="status" aria-busy="true">
        <Search size={28} />
        <h3>Loading opportunity…</h3>
        <p>Checking the published catalogue.</p>
      </div>
    );
  const raw = query.data as OpportunityApiItem | null | undefined;
  if (query.isError)
    return (
      <div className="empty-state">
        <Search size={28} />
        <h3>We could not load this opportunity.</h3>
        <p>
          The live catalogue could not be reached. Try again, or return to
          Explore.
        </p>
        <Button variant="secondary" onClick={() => void query.refetch()}>
          Try again
        </Button>
        <Button variant="secondary" onClick={() => navigate("/app/explore")}>
          Back to opportunities
        </Button>
      </div>
    );
  if (!raw)
    return (
      <div className="empty-state">
        <Search size={28} />
        <h3>This opportunity is no longer published.</h3>
        <p>It may have expired, been paused or returned for review.</p>
        <Button variant="secondary" onClick={() => navigate("/app/explore")}>
          Back to opportunities
        </Button>
      </div>
    );
  const opening = toOpening(raw);
  const currentSaved = Boolean(saved.data);
  const toggle = () => {
    if (!user) {
      toast.error("Sign in to save opportunities.");
      return;
    }
    (currentSaved ? unsave : save).mutate({ opportunityId: id });
  };
  return (
    <>
      <div className="breadcrumb">
        <button
          className="text-button"
          onClick={() => navigate("/app/explore")}
        >
          <ArrowLeft size={15} />
          Openings
        </button>
        <span>/</span>
        <span>{opening.category}</span>
      </div>
      <div className="detail-heading">
        <div>
          <p className="employer-line">
            {opening.employer}{" "}
            {opening.verifiedAt && (
              <span className="sample-verified">
                <ShieldCheck size={15} />
                Source verified {formatOpportunityDate(opening.verifiedAt)}
              </span>
            )}
          </p>
          <h1>{opening.title}</h1>
          <p className="detail-loc">
            <MapPin size={16} />
            {opening.location}
          </p>
        </div>
        <span className="status-tag">{opening.closing}</span>
      </div>
      <div className="fact-grid">
        <Fact label="Closing date" value={opening.closing} tone="pink" />
        <Fact label="Pay" value={opening.pay} tone="peach" />
        <Fact label="Route" value={opening.level} tone="lilac" />
        <Fact label="Where" value={opening.location} tone="mint" />
      </div>
      <section
        className="source-meta"
        aria-label="Listing source and verification"
      >
        <p>
          <strong>Source:</strong> {opening.sourceName || "Source not recorded"}
        </p>
        <p>
          <strong>Last checked:</strong>{" "}
          {formatOpportunityDate(
            opening.sourceLastChecked,
            "Check date unavailable"
          )}
        </p>
        <p>
          <strong>Verification:</strong>{" "}
          {formatOpportunityDate(
            opening.verifiedAt,
            "Verification date unavailable"
          )}
        </p>
        {(opening.canonicalUrl ||
          opening.sourceOfficialUrl ||
          opening.externalApplicationUrl) && (
          <a
            href={
              opening.canonicalUrl ||
              opening.sourceOfficialUrl ||
              opening.externalApplicationUrl ||
              undefined
            }
            target="_blank"
            rel="noopener noreferrer"
          >
            View original organisation listing
          </a>
        )}
      </section>
      <div className="detail-columns">
        <div className="detail-main">
          <section className="content-block">
            <h2>What you'll do</h2>
            <p>{opening.description}</p>
          </section>
          <section className="content-block">
            <h2>What you need</h2>
            <ul className="check-list">
              {(opening.requirements.length
                ? opening.requirements
                : ["Check the official listing for current requirements."]
              ).map(item => (
                <li key={item}>
                  <span className="check-circle">
                    <Check size={14} />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </section>
          <section className="content-block similar-block">
            <h2>Similar openings</h2>
            {related.isLoading && (
              <p role="status" aria-busy="true">
                Checking for related published openings…
              </p>
            )}
            {related.isError && (
              <p role="alert">
                Related openings could not be checked.{" "}
                <button
                  className="text-button"
                  type="button"
                  onClick={() => void related.refetch()}
                >
                  Try again
                </button>
              </p>
            )}
            {(related.data || []).map(item => {
              const relatedOpening = toOpening(item as OpportunityApiItem);
              return (
                <button
                  key={relatedOpening.id}
                  className="similar-row"
                  onClick={() => navigate(`/app/opening/${relatedOpening.id}`)}
                >
                  <span>
                    <strong>{relatedOpening.title}</strong>
                    <small>
                      {relatedOpening.employer} · {relatedOpening.location}
                    </small>
                  </span>
                  <span className="status-tag">{relatedOpening.closing}</span>
                </button>
              );
            })}
            {!related.isLoading &&
              !related.isError &&
              !related.data?.length && (
                <p>
                  No related published opportunities are available right now.
                </p>
              )}
          </section>
        </div>
        <aside className="detail-actions">
          <Button onClick={toggle}>
            <Bookmark size={17} fill={currentSaved ? "currentColor" : "none"} />
            {currentSaved ? "Saved to my tracker" : "Save opportunity"}
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              opening.externalApplicationUrl &&
              window.open(
                opening.externalApplicationUrl,
                "_blank",
                "noopener,noreferrer"
              )
            }
            disabled={!opening.externalApplicationUrl}
          >
            Open official application
          </Button>
          <Button variant="secondary" onClick={() => navigate("/app/cv")}>
            Tailor my CV
          </Button>
          <Button
            variant="quiet"
            onClick={() => track.mutate({ opportunityId: id })}
            disabled={track.isPending}
          >
            {track.isPending ? "Adding…" : "Add to application tracker"}
          </Button>
          <p>
            Empower18 does not submit applications. Always review the original
            organisation listing before applying.
          </p>
        </aside>
      </div>
      <p className="source-note">
        Source: {raw.sourceName || "Verified opportunity source"}
        {raw.sourceLastChecked
          ? ` · checked ${formatOpportunityDate(raw.sourceLastChecked)}`
          : ""}
      </p>
    </>
  );
}

function Fact({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: string;
}) {
  return (
    <div className={`fact-tile pastel-${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
