import { useEffect, useRef, useState } from "react";
import type { inferRouterOutputs } from "@trpc/server";
import { trpc, type AppRouter } from "@/lib/trpc";
import { getAccessToken } from "@/_core/auth";
import {
  dateKinds,
  dateNames,
  dateTitle,
  type DateKind,
} from "@shared/tracker-dates";
import { Button } from "./controls";
import { dateText } from "./UpcomingDates";

type Entry =
  inferRouterOutputs<AppRouter>["applications"]["dates"]["list"][number];

export function CalendarDownload() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function download() {
    setBusy(true);
    setMessage("Preparing calendar…");
    try {
      const token = await getAccessToken();
      if (!token) throw new Error("Missing session");
      const response = await fetch("/api/calendar.ics", {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
      });
      if (response.status === 204) {
        setMessage("Add a personal date to download your calendar.");
        return;
      }
      if (
        !response.ok ||
        !response.headers.get("content-type")?.startsWith("text/calendar")
      )
        throw new Error("Calendar unavailable");
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await response.blob());
      link.download = "empower18-tracker.ics";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      setMessage("Calendar downloaded without private notes.");
    } catch {
      setMessage(
        "Could not download your calendar. Check your sign-in and try again."
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button variant="secondary" onClick={download} disabled={busy}>
        Download calendar (.ics)
      </Button>
      <span role="status">{message}</span>
    </>
  );
}

export function TrackerDetails({
  applicationId,
  title,
  notes,
  close,
}: {
  applicationId: string;
  title: string;
  notes: string | null;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [note, setNote] = useState(notes ?? "");
  const [noteStatus, setNoteStatus] = useState("");
  const [dateStatus, setDateStatus] = useState("");
  const [editing, setEditing] = useState<Entry | null>(null);
  const [kind, setKind] = useState<DateKind>("deadline");
  const editor = useRef<HTMLFormElement>(null);
  const utils = trpc.useUtils();
  const entries = trpc.applications.dates.list.useQuery();
  const saveNote = trpc.applications.updateNotes.useMutation();
  const save = trpc.applications.dates.save.useMutation();
  const remove = trpc.applications.dates.remove.useMutation();
  const busy = save.isPending || remove.isPending;
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function storeNote() {
    setNoteStatus("Saving note…");
    try {
      const saved = await saveNote.mutateAsync({
        applicationId,
        notes: note.trim() || null,
      });
      if (!saved) throw new Error("Application unavailable");
      setNote(saved.notes ?? "");
      setNoteStatus("Note saved.");
      await utils.applications.list.invalidate();
    } catch {
      setNoteStatus("Note not saved. Try again.");
    }
  }

  function edit(entry: Entry | null) {
    setEditing(entry);
    setKind(entry?.kind ?? "deadline");
    setDateStatus("");
    editor.current?.querySelector("select")?.focus();
  }

  async function storeDate(form: HTMLFormElement) {
    const values = new FormData(form);
    setDateStatus("Saving date…");
    try {
      await save.mutateAsync({
        applicationId,
        id: editing?.id,
        kind,
        label: kind === "custom" ? String(values.get("label")).trim() : null,
        day: String(values.get("day")),
        clock: String(values.get("clock")) || null,
      });
      form.reset();
      edit(null);
      setDateStatus("Date saved.");
      await utils.applications.dates.invalidate();
    } catch {
      setDateStatus(
        "Date not saved. Check the date, UK time and label, then try again."
      );
    }
  }

  async function deleteDate(entry: Entry) {
    if (
      !window.confirm(
        "Delete " + dateTitle(entry) + " on " + dateText(entry) + "?"
      )
    )
      return;
    try {
      await remove.mutateAsync({ id: entry.id });
      if (editing?.id === entry.id) edit(null);
      setDateStatus("Date deleted.");
      await utils.applications.dates.invalidate();
    } catch {
      setDateStatus("Date not deleted. Try again.");
    }
  }

  return (
    <dialog
      className="tracker-details"
      ref={dialog}
      aria-labelledby="tracker-title"
      onClose={close}
    >
      <header>
        <h2 id="tracker-title">{title}</h2>
        <Button variant="quiet" onClick={() => dialog.current?.close()}>
          Close
        </Button>
      </header>
      <label>
        Private notes
        <textarea
          value={note}
          rows={4}
          maxLength={5000}
          disabled={saveNote.isPending}
          onChange={event => {
            setNote(event.target.value);
            setNoteStatus("Unsaved changes.");
          }}
        />
      </label>
      <div className="tracker-actions">
        <Button disabled={saveNote.isPending} onClick={storeNote}>
          Save note
        </Button>
        <small>{note.length.toLocaleString("en-GB")} / 5,000</small>
      </div>
      <p role="status">{noteStatus}</p>
      <h3>Personal dates</h3>
      <p>
        These dates are separate from the listing deadline. Calendar downloads
        include your labels and opportunity titles, never your notes.
      </p>
      {entries.isLoading && <p role="status">Loading dates…</p>}
      {entries.isError && (
        <p role="alert">
          Could not load dates.{" "}
          <button onClick={() => void entries.refetch()}>Try again</button>
        </p>
      )}
      <ul>
        {entries.data
          ?.filter(item => item.applicationId === applicationId)
          .map(entry => (
            <li key={entry.id}>
              <strong>{dateTitle(entry)}</strong> · {dateText(entry)}
              <div className="tracker-actions">
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => edit(entry)}
                >
                  Edit
                </Button>
                <Button
                  variant="quiet"
                  disabled={busy}
                  onClick={() => void deleteDate(entry)}
                >
                  Delete
                </Button>
              </div>
            </li>
          ))}
      </ul>
      <form
        ref={editor}
        onSubmit={event => {
          event.preventDefault();
          void storeDate(event.currentTarget);
        }}
      >
        <fieldset disabled={busy}>
          <legend>{editing ? "Edit date" : "New date"}</legend>
          <label>
            Date type
            <select
              value={kind}
              onChange={event => setKind(event.target.value as DateKind)}
            >
              {dateKinds.map(value => (
                <option value={value} key={value}>
                  {dateNames[value]}
                </option>
              ))}
            </select>
          </label>
          <div key={editing?.id ?? "new"}>
            {kind === "custom" && (
              <label>
                Custom label
                <input
                  name="label"
                  defaultValue={editing?.label ?? ""}
                  required
                  pattern=".*\S.*"
                  maxLength={80}
                />
              </label>
            )}
            <label>
              Date
              <input
                name="day"
                type="date"
                required
                defaultValue={editing?.day ?? ""}
              />
            </label>
            <label>
              UK time (optional)
              <input
                name="clock"
                type="time"
                defaultValue={editing?.clock ?? ""}
              />
            </label>
          </div>
          <div className="tracker-actions">
            <Button type="submit">{editing ? "Save date" : "Add date"}</Button>
            {editing && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => edit(null)}
              >
                Cancel edit
              </Button>
            )}
          </div>
        </fieldset>
      </form>
      <p role="status">{dateStatus}</p>
    </dialog>
  );
}
