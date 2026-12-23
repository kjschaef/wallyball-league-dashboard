"use client";

import { AlertCircle, AlertTriangle, ZoomIn } from "lucide-react";
import type { EditableManualMatch, MatchValidationSummary, TeamKey } from "./whiteboardManualModel";

interface WhiteboardMatchAlertsProps {
  match: EditableManualMatch;
  validation: MatchValidationSummary;
  previewUrl?: string | null;
  onEnlargePhoto?: () => void;
  onAddUnknownPlayer: (rawName: string) => void;
  onResolveAmbiguous: (unresolvedId: string, team: TeamKey, candidate: string) => void;
  onDismissUnresolved: (unresolvedId: string) => void;
}

export function WhiteboardMatchAlerts({
  match,
  validation,
  previewUrl,
  onEnlargePhoto,
  onAddUnknownPlayer,
  onResolveAmbiguous,
  onDismissUnresolved,
}: WhiteboardMatchAlertsProps) {
  if (!match.played) return null;

  return (
    <>
      {validation.blockingErrors.length > 0 && (
        <div
          role="alert"
          data-testid="match-error-box"
          className="rounded-lg border-[1.5px] border-red-700 bg-red-50 p-3 space-y-2 text-xs text-red-950"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-extrabold text-red-900">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
              <span>Action needed for Match {match.matchNumber}</span>
            </div>
            {previewUrl && onEnlargePhoto && (
              <button
                type="button"
                onClick={onEnlargePhoto}
                className="inline-flex items-center gap-1 rounded border border-red-400 bg-white px-2 py-0.5 text-[11px] font-bold text-red-900 hover:bg-red-100 cursor-pointer"
              >
                <ZoomIn className="h-3 w-3" aria-hidden="true" />
                Check photo
              </button>
            )}
          </div>
          <ul className="space-y-1.5">
            {validation.blockingErrors.map((err) => (
              <li key={err.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{err.message}</span>
                {err.unresolved && (
                  <div className="flex flex-wrap items-center gap-1">
                    {err.unresolved.confidence === "unknown" && (
                      <button
                        type="button"
                        onClick={() => onAddUnknownPlayer(err.unresolved!.raw)}
                        className="rounded border border-red-500 bg-white px-2 py-0.5 text-[11px] font-bold text-red-900 hover:bg-red-100 cursor-pointer"
                      >
                        + Add &quot;{err.unresolved.raw}&quot; as new player
                      </button>
                    )}
                    {err.unresolved.confidence === "ambiguous" &&
                      err.unresolved.candidates.map((cand) => (
                        <button
                          key={cand}
                          type="button"
                          onClick={() =>
                            onResolveAmbiguous(err.unresolved!.id, err.unresolved!.team, cand)
                          }
                          className="rounded border border-red-500 bg-white px-2 py-0.5 text-[11px] font-bold text-red-900 hover:bg-red-100 cursor-pointer"
                        >
                          Use &quot;{cand}&quot;
                        </button>
                      ))}
                    <button
                      type="button"
                      onClick={() => onDismissUnresolved(err.unresolved!.id)}
                      className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {validation.warnings.length > 0 && (
        <div
          role="status"
          data-testid="match-warning-box"
          className="rounded-lg border-[1.5px] border-amber-500 bg-amber-50 p-3 space-y-2 text-xs text-amber-950"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-extrabold text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <span>Please double-check Match {match.matchNumber}</span>
            </div>
            {previewUrl && onEnlargePhoto && (
              <button
                type="button"
                onClick={onEnlargePhoto}
                className="inline-flex items-center gap-1 rounded border border-amber-500 bg-white px-2 py-0.5 text-[11px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
              >
                <ZoomIn className="h-3 w-3" aria-hidden="true" />
                Check photo
              </button>
            )}
          </div>
          <ul className="space-y-1 list-disc pl-4">
            {validation.warnings.map((w) => (
              <li key={w.id} className="font-medium">
                {w.message}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
