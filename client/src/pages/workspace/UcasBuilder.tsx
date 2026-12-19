import { useState } from "react";
import { TRPCClientError } from "@trpc/client";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { draftLimit } from "@shared/ucas";
import { Button } from "./components/controls";
import { StatementEditor, type Draft } from "./components/StatementEditor";
import "./components/ucas.css";

export default function UcasBuilder() {
  const { user } = useAuth({
    redirectOnUnauthenticated: true,
    redirectPath: "/signin?next=%2Fapp%2Fucas",
  });
  if (!user) return <p role="status">Checking your sign-in…</p>;
  return <DraftLibrary key={user.id} owner={user.id} />;
}

function DraftLibrary({ owner }: { owner: string }) {
  const drafts = trpc.ucas.list.useQuery(undefined, {
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const create = trpc.ucas.create.useMutation({ networkMode: "always" });
  const remove = trpc.ucas.remove.useMutation({ networkMode: "always" });
  const [selected, select] = useState<Draft | null>(null);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const rows = drafts.data?.filter(row => row.userId === owner) ?? [];
  const busy = create.isPending || remove.isPending || drafts.isFetching;

  async function start() {
    setMessage("");
    try {
      const draft = await create.mutateAsync({ title: name.trim() });
      setName("");
      if (draft.userId === owner) select(draft);
    } catch (error) {
      setMessage(
        error instanceof TRPCClientError && error.data?.code === "CONFLICT"
          ? "All three drafts are in use. Open a draft to edit it."
          : "Could not create a draft. Check your connection and try again."
      );
      await drafts.refetch();
    }
  }
  async function discard(row: Draft) {
    if (!window.confirm("Delete “" + row.title + "”? This cannot be undone."))
      return;
    try {
      await remove.mutateAsync({ id: row.id, revision: row.revision });
      setMessage("Draft deleted.");
    } catch {
      setMessage(
        "Draft not deleted. Check the latest version before trying again."
      );
    }
    await drafts.refetch();
  }

  return (
    <section className="statement-page">
      <div className="page-heading">
        <h1>UCAS personal statement</h1>
        <p>
          Your statement must be your own work. Only you can see these drafts.
          Nothing is sent to UCAS.
        </p>
      </div>
      {selected ? (
        <StatementEditor
          key={selected.id}
          draft={selected}
          back={() => {
            select(null);
            setMessage("");
            void drafts.refetch();
          }}
        />
      ) : (
        <div className="statement-library">
          <h2>My drafts</h2>
          {drafts.isLoading ? (
            <p role="status">Loading drafts…</p>
          ) : drafts.isError ? (
            <p role="alert">
              Could not load your drafts.{" "}
              <Button onClick={() => void drafts.refetch()}>Try again</Button>
            </p>
          ) : (
            <>
              <p>
                {rows.length} of {draftLimit} drafts · Each statement has three
                answers and a shared 4,000-character limit.
              </p>
              <ul>
                {rows.map(row => (
                  <li key={row.id}>
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => select(row)}
                    >
                      {row.title}
                    </Button>
                    <Button
                      variant="quiet"
                      disabled={busy}
                      aria-label={"Delete " + row.title}
                      onClick={() => void discard(row)}
                    >
                      Delete
                    </Button>
                  </li>
                ))}
              </ul>
              {rows.length < draftLimit && (
                <form
                  onSubmit={event => {
                    event.preventDefault();
                    void start();
                  }}
                >
                  <label>
                    Draft name
                    <input
                      value={name}
                      disabled={busy}
                      onChange={event => setName(event.target.value)}
                      required
                      maxLength={80}
                      placeholder="e.g. Environmental science"
                    />
                  </label>
                  <Button disabled={busy || !name.trim()} type="submit">
                    {create.isPending ? "Creating…" : "Create draft"}
                  </Button>
                </form>
              )}
            </>
          )}
          <p role="status">{message}</p>
        </div>
      )}
    </section>
  );
}
