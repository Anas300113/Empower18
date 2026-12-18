import { ArrowDownToLine, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { Button } from "@/pages/workspace/components/controls";
import { useDisplayPreferences } from "@/contexts/DisplayPreferences";

export default function ProfileScreen() {
  const utils = trpc.useUtils();
  const profile = trpc.profile.me.useQuery();
  const accountExport = trpc.account.exportData.useQuery(undefined, {
    enabled: false,
    retry: false,
  });
  const update = trpc.profile.update.useMutation({
    onSuccess: () => {
      profile.refetch();
      toast.success("Profile saved.");
    },
    onError: error => toast.error(error.message),
  });
  const [name, setName] = useState("");
  const display = useDisplayPreferences();
  useEffect(() => {
    setName(profile.data?.profile?.displayName || "");
  }, [profile.data?.profile?.displayName]);
  const student = profile.data?.studentProfile;
  const routes = student?.routesOfInterest || [];
  const downloadAccountData = async () => {
    const result = await accountExport.refetch();
    if (result.error || !result.data) {
      utils.account.exportData.reset();
      toast.error("We could not prepare your export. Please try again.");
      return;
    }
    const blob = new Blob([JSON.stringify(result.data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `empower18-account-export-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    utils.account.exportData.reset();
    toast.success("Your account data export has been downloaded.");
  };
  return (
    <>
      <div className="page-heading">
        <h1>Profile</h1>
        <p>Manage your details and display settings.</p>
      </div>
      <div className="profile-layout">
        <section className="profile-card">
          <div className="avatar avatar-panel">
            {(name || "?").slice(0, 1).toUpperCase()}
          </div>
          <div>
            <h2>
              {name || "Your profile"}{" "}
              <span className="sample-tag">Production account</span>
            </h2>
            <p>
              {student?.educationLevel || "Student profile"} ·{" "}
              {student?.district || "District not set"}
            </p>
          </div>
          <div className="profile-field">
            <label className="field-label" htmlFor="profile-name">
              Display name
            </label>
            <input
              id="profile-name"
              className="text-input"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Your name"
            />
          </div>
          <div className="profile-field">
            <label className="field-label">Routes you follow</label>
            <div className="chip-cloud">
              {routes.length ? (
                routes.map(route => (
                  <span className="filter-chip is-selected" key={route}>
                    {route}
                  </span>
                ))
              ) : (
                <span className="field-hint">
                  Complete onboarding to add routes.
                </span>
              )}
            </div>
          </div>
          <Button
            onClick={() => update.mutate({ displayName: name.trim() || null })}
            disabled={update.isPending}
          >
            {update.isPending ? "Saving…" : "Save profile"}
          </Button>
          <p className="privacy-note">
            <ShieldCheck size={16} />
            Your answers are private and protected by production permissions.
          </p>
          <div className="profile-export">
            <h3>Your Empower18 data</h3>
            <p>
              The JSON export contains application-managed profile, saved
              opportunity, tracker, CV, pathway, mentoring request and
              notification data. It excludes sign-in records, operational logs,
              backups and binary file contents.
            </p>
            <Button
              variant="secondary"
              onClick={() => void downloadAccountData()}
              disabled={accountExport.isFetching}
            >
              <ArrowDownToLine size={16} />{" "}
              {accountExport.isFetching
                ? "Preparing export…"
                : "Download my data"}
            </Button>
          </div>
        </section>
        <section className="display-settings">
          <h2>Display and comfort</h2>
          <p className="field-hint">
            {display.signedIn
              ? "Your display preferences are saved to your account and follow you across devices."
              : "These display preferences are saved only in this browser and will not follow you to another device."}
          </p>
          {display.loadFailed && (
            <p role="alert">
              We could not load your display preferences.{" "}
              <button type="button" onClick={display.retry}>
                Try again
              </button>
            </p>
          )}
          {display.saveFailed && (
            <p role="alert">We could not save that change. Please try again.</p>
          )}
          <label className="comfort-setting">
            <span>
              <strong>Calm mode</strong>
              <small>Stops shimmer and loops.</small>
            </span>
            <input
              type="checkbox"
              checked={display.calmMode}
              disabled={display.disabled}
              onChange={e => display.change("calmMode", e.target.checked)}
            />
          </label>
          <label className="comfort-setting">
            <span>
              <strong>Larger text</strong>
              <small>Increase text size.</small>
            </span>
            <input
              type="checkbox"
              checked={display.largeText}
              disabled={display.disabled}
              onChange={e => display.change("largeText", e.target.checked)}
            />
          </label>
        </section>
      </div>
    </>
  );
}
