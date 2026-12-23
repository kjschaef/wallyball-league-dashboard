"use client";

import { useState, useEffect } from "react";
import { X, ZoomIn, ZoomOut } from "lucide-react";

interface WhiteboardPhotoLightboxProps {
  isOpen: boolean;
  src: string | null;
  onClose: () => void;
}

export function WhiteboardPhotoLightbox({
  isOpen,
  src,
  onClose,
}: WhiteboardPhotoLightboxProps) {
  const [isZoomed, setIsZoomed] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setIsZoomed(false);
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !src) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Enlarged whiteboard preview"
      className="fixed inset-0 z-[60] bg-[#191D23]/90 backdrop-blur-[2px] flex flex-col items-center justify-center p-4 gap-3"
    >
      <button
        type="button"
        aria-hidden="true"
        tabIndex={-1}
        onClick={onClose}
        className="fixed inset-0 h-full w-full cursor-default bg-transparent border-0 p-0"
      />

      <div className="relative z-10 w-full max-w-[92vw] flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setIsZoomed((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-md border-[1.5px] border-white/40 bg-[#191D23]/80 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/15 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
        >
          {isZoomed ? (
            <>
              <ZoomOut className="h-4 w-4" aria-hidden="true" />
              <span>Fit to Screen</span>
            </>
          ) : (
            <>
              <ZoomIn className="h-4 w-4" aria-hidden="true" />
              <span>Zoom In</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close enlarged preview"
          className="inline-flex items-center justify-center rounded-md border-[1.5px] border-white/40 bg-[#191D23]/80 p-1.5 text-white hover:bg-white/15 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div
        className={
          isZoomed
            ? "relative z-10 overflow-auto max-h-[80vh] max-w-[92vw] rounded-lg border-2 border-white/25 bg-[#191D23] p-2"
            : "relative z-10 flex items-center justify-center max-h-[80vh] max-w-[92vw]"
        }
      >
        <img
          src={src}
          alt="Enlarged uploaded whiteboard"
          className={
            isZoomed
              ? "w-[160%] min-w-[900px] max-w-none rounded bg-white"
              : "max-h-[80vh] max-w-[92vw] rounded-lg border-2 border-white/25 object-contain bg-white"
          }
        />
      </div>

      <p className="relative z-10 text-[11px] font-medium text-white/75 text-center">
        {isZoomed
          ? "Scroll to inspect scores and names. Press Esc or tap outside to close."
          : "Tap Zoom In for a closer look. Press Esc or tap outside to close."}
      </p>
    </div>
  );
}
