import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { Button, EmptyState } from "@/pages/workspace/components/controls";

export default function GoalsScreen({
  navigate,
}: {
  navigate: (path: string) => void;
}) {
  const plans = trpc.resources.pathway.list.useQuery();
  const utils = trpc.useUtils();
  const save = trpc.resources.pathway.save.useMutation({
    onSuccess: () => {
      void utils.resources.pathway.list.invalidate();
      toast.success("Goal saved.");
    },
    onError: error =>
      toast.error(`We could not save your goal: ${error.message}`),
  });
  const [title, setTitle] = useState("");
  const [goal, setGoal] = useState("");
  return (
    <section className="page-section">
      <div className="page-heading">
        <h1>Saved goals</h1>
        <p>Keep a private record of what you are working toward.</p>
      </div>
      {plans.isLoading && (
        <p role="status" aria-busy="true">
          Loading your saved goals…
        </p>
      )}
      {plans.isError && (
        <div role="alert">
          We could not load your saved goals.{" "}
          <button type="button" onClick={() => void plans.refetch()}>
            Try again
          </button>
        </div>
      )}
      {plans.isSuccess && plans.data.length === 0 && (
        <EmptyState
          title="No goals saved yet"
          text="Add a goal to keep your next step visible. Your goals stay in your account."
          action="Explore opportunities"
          onAction={() => navigate("/app/explore")}
        />
      )}
      {plans.data?.map(plan => (
        <article className="alert-row" key={plan.id}>
          <div>
            <strong>{plan.title}</strong>
            {plan.goal && <p>{plan.goal}</p>}
            <small>
              {plan.route || "No route selected"} · Saved pathway plan
            </small>
          </div>
        </article>
      ))}
      <form
        className="profile-card"
        onSubmit={event => {
          event.preventDefault();
          save.mutate({
            title: title.trim(),
            goal: goal.trim() || null,
            steps: [],
          });
        }}
      >
        <h2>Add a goal</h2>
        <label className="field-label" htmlFor="saved-goal-title">
          Goal title
        </label>
        <input
          id="saved-goal-title"
          className="text-input"
          value={title}
          onChange={event => setTitle(event.target.value)}
          required
          maxLength={255}
          placeholder="For example, explore university options"
        />
        <label className="field-label" htmlFor="saved-goal-detail">
          What would you like to work toward? (optional)
        </label>
        <textarea
          id="saved-goal-detail"
          className="text-input"
          value={goal}
          onChange={event => setGoal(event.target.value)}
          maxLength={2000}
          rows={3}
        />
        <Button type="submit" disabled={save.isPending || !title.trim()}>
          {save.isPending ? "Saving goal…" : "Save goal"}
        </Button>
        {save.isError && (
          <p role="alert">
            Your goal was not saved. Check the details and try again.
          </p>
        )}
      </form>
    </section>
  );
}
