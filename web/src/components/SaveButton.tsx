import React from "react";
import { useAuth, type SavedItem } from "../auth";

/** Bookmark toggle. Hidden where accounts are off; asks for sign-in otherwise. */
export default function SaveButton({ kind, refId, label = "Save" }: { kind: SavedItem["kind"]; refId: string; label?: string }) {
  const { enabled, user, isSaved, save, unsave } = useAuth();
  if (!enabled) return null;
  if (!user) return <span className="muted small">Sign in with Google (top right) to save this.</span>;
  const on = isSaved(kind, refId);
  return (
    <button type="button" className={`btn ${on ? "btn-brand" : "btn-quiet"}`} aria-pressed={!!on}
      onClick={() => (on ? unsave(kind, refId) : save(kind, refId))}>
      {on ? "Saved" : label}
    </button>
  );
}
