import { Bookmark } from "lucide-react";

export function BearMark({ small = false }: { small?: boolean }) {
  return (
    <span
      className={`bear-mark${small ? " bear-mark-small" : ""}`}
      aria-label="Empower18 bear logo"
    >
      <img src="/empower18-bear-logo.png" alt="" aria-hidden="true" />
    </span>
  );
}

export function Button({
  children,
  variant = "primary",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "quiet";
}) {
  return (
    <button className={`button button-${variant} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function EmptyState({
  title,
  text,
  action,
  onAction,
}: {
  title: string;
  text: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Bookmark size={24} />
      </span>
      <h2>{title}</h2>
      <p>{text}</p>
      <Button onClick={onAction}>{action}</Button>
    </div>
  );
}
