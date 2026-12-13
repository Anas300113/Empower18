import {
  getSession,
  onAuthStateChange,
  type Session,
} from "@/_core/auth";

type AuthSessionSnapshot = {
  session: Session | null;
  loading: boolean;
};

const INITIAL_SNAPSHOT: AuthSessionSnapshot = {
  session: null,
  loading: true,
};

let snapshot = INITIAL_SNAPSHOT;
let stopListening: (() => void) | null = null;
const subscribers = new Set<() => void>();

function publish(next: AuthSessionSnapshot) {
  snapshot = next;
  for (const subscriber of subscribers) subscriber();
}

function startListening() {
  let active = true;
  let authEventReceived = false;

  const unsubscribe = onAuthStateChange((_event, session) => {
    authEventReceived = true;
    publish({ session, loading: false });
  });

  stopListening = () => {
    active = false;
    unsubscribe();
  };

  void getSession()
    .then(result => {
      if (!active || authEventReceived) return;
      publish({
        session: result.ok ? result.data : null,
        loading: false,
      });
    })
    .catch(() => {
      if (!active || authEventReceived) return;
      publish({ session: null, loading: false });
    });
}

export function subscribeAuthSession(subscriber: () => void) {
  subscribers.add(subscriber);
  if (subscribers.size === 1) startListening();

  return () => {
    subscribers.delete(subscriber);
    if (subscribers.size === 0) {
      stopListening?.();
      stopListening = null;
      snapshot = INITIAL_SNAPSHOT;
    }
  };
}

export function getAuthSessionSnapshot() {
  return snapshot;
}

export function setAuthSession(session: Session | null) {
  publish({ session, loading: false });
}

export async function refreshAuthSession() {
  const result = await getSession();
  if (result.ok) setAuthSession(result.data);
  return result.ok;
}
