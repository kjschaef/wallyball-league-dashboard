"use client";

import { useState, useRef } from "react";
import { Camera, Loader2, Upload, RotateCcw, ZoomIn, AlertTriangle, PenLine } from "lucide-react";
import { prepareWhiteboardPhoto, uploadWhiteboardPhoto } from "./chatbot/whiteboardUpload";
import { WhiteboardManualReview } from "./record-match/WhiteboardManualReview";
import { WhiteboardPhotoLightbox } from "./record-match/WhiteboardPhotoLightbox";
import type { Player } from "./record-match/PlayerGrid";
import type { WhiteboardMatch } from "../lib/whiteboard";

interface WhiteboardUploadPanelProps {
  knownPlayers: Player[];
  onLogged?: (count: number, date: string) => void;
  onSwitchToManual?: () => void;
}

interface ParsedWhiteboardResult {
  id: number;
  matches: WhiteboardMatch[];
  roster: string[];
  date: string;
}

export function WhiteboardUploadPanel({
  knownPlayers,
  onLogged,
  onSwitchToManual,
}: WhiteboardUploadPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadCounterRef = useRef(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isPhotoExpanded, setIsPhotoExpanded] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<ParsedWhiteboardResult | null>(null);

  const openFilePicker = () => {
    fileInputRef.current?.click();
  };

  const resetToIdle = () => {
    setErrorMessage(null);
    setResult(null);
    setPreviewUrl(null);
    setIsPhotoExpanded(false);
  };

  const processFile = async (file: File) => {
    setErrorMessage(null);
    setResult(null);
    setIsPhotoExpanded(false);
    setIsAnalyzing(true);

    try {
      const { uploadFile, previewUrl: nextPreviewUrl } = await prepareWhiteboardPhoto(file);
      setPreviewUrl(nextPreviewUrl);

      const data = await uploadWhiteboardPhoto(uploadFile, knownPlayers);
      if (data?.type === "whiteboard_results" && Array.isArray(data?.additionalData?.matches)) {
        const fallbackDate = new Date().toISOString().split("T")[0];
        uploadCounterRef.current += 1;
        setResult({
          id: uploadCounterRef.current,
          matches: data.additionalData.matches as WhiteboardMatch[],
          roster: Array.isArray(data.additionalData.roster) ? data.additionalData.roster : [],
          date: data.additionalData.date || data.date || fallbackDate,
        });
      } else {
        setErrorMessage(
          data?.response ||
            data?.error ||
            "Could not read the whiteboard photo. Please try a clearer photo."
        );
      }
    } catch (error) {
      console.error("Failed to upload whiteboard photo:", error);
      setErrorMessage("Sorry, I encountered an error processing your whiteboard photo. Please try again.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    void processFile(file);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (isAnalyzing) return;
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const renderThumbnailButton = (imgClassName: string) => {
    if (!previewUrl) return null;
    return (
      <button
        type="button"
        onClick={() => setIsPhotoExpanded(true)}
        aria-label="Enlarge uploaded whiteboard"
        className="group relative shrink-0 rounded border border-[#191D23]/40 bg-white overflow-hidden cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
      >
        <img
          src={previewUrl}
          alt="Uploaded whiteboard preview"
          className={imgClassName}
        />
        <span className="absolute bottom-1 right-1 inline-flex items-center justify-center rounded bg-[#191D23]/75 p-0.5 text-white group-hover:bg-[#1D4ED8] transition-colors">
          <ZoomIn className="h-3 w-3" aria-hidden="true" />
        </span>
      </button>
    );
  };

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
        data-testid="modal-whiteboard-file-input"
      />

      {!isAnalyzing && !result && !errorMessage && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-[12px] border-2 border-dashed p-8 text-center transition-colors ${
            isDragging
              ? "border-[#1D4ED8] bg-[#EFF6FF]"
              : "border-[#191D23]/40 bg-[#FAF7F2] hover:border-[#191D23]"
          }`}
        >
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#191D23] bg-[#F59E0B] text-[#191D23] shadow-[2px_2px_0_#191D23]">
            <Camera className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="font-display text-lg font-extrabold text-[#191D23]">
            Upload a whiteboard photo
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-xs text-[#525866]">
            Reads all matches and game scores at once — no admin login required. You&apos;ll review
            and confirm in the match editor before anything is logged.
          </p>
          <button
            type="button"
            onClick={openFilePicker}
            className="varsity-btn mt-5 inline-flex items-center gap-2 rounded-md bg-[#1D4ED8] px-5 py-2.5 text-sm font-extrabold text-white hover:bg-[#1E40AF] cursor-pointer"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            Choose Whiteboard Photo
          </button>
          <p className="mt-3 text-[11px] font-medium text-[#525866]">
            Or drag and drop a JPEG / PNG photo here
          </p>
        </div>
      )}

      {isAnalyzing && (
        <div className="flex flex-col items-center gap-4 rounded-[12px] border-[1.5px] border-[#191D23] bg-[#FAF7F2] p-6 text-center">
          {renderThumbnailButton("max-h-40 object-contain bg-white")}
          <div className="flex items-center gap-2 text-sm font-bold text-[#191D23]">
            <Loader2 className="h-4 w-4 animate-spin text-[#1D4ED8]" aria-hidden="true" />
            <span>Reading whiteboard photo…</span>
          </div>
          <p className="text-xs text-[#525866]">
            This usually takes 10–20 seconds. Tap the preview to enlarge.
          </p>
        </div>
      )}

      {!isAnalyzing && errorMessage && (
        <div className="space-y-3 rounded-[12px] border-[1.5px] border-red-700 bg-red-50 p-4 text-center">
          <div className="flex justify-center">
            {renderThumbnailButton("max-h-32 object-contain bg-white")}
          </div>
          <p className="text-xs font-semibold text-red-900">{errorMessage}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                resetToIdle();
                openFilePicker();
              }}
              className="inline-flex items-center gap-1.5 rounded-md border-[1.5px] border-[#191D23] bg-white px-3.5 py-2 text-xs font-bold text-[#191D23] hover:bg-[#F1ECE1] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Try Another Photo
            </button>
            {onSwitchToManual && (
              <button
                type="button"
                onClick={onSwitchToManual}
                className="inline-flex items-center gap-1.5 rounded-md border-[1.5px] border-[#191D23] bg-white px-3.5 py-2 text-xs font-bold text-[#191D23] hover:bg-[#F1ECE1] cursor-pointer"
              >
                <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                Switch to Manual Entry
              </button>
            )}
          </div>
        </div>
      )}

      {!isAnalyzing && result && result.matches.length === 0 && (
        <div
          role="alert"
          className="space-y-3 rounded-[12px] border-[1.5px] border-amber-600 bg-amber-50 p-4 text-center"
        >
          <div className="flex justify-center">
            {renderThumbnailButton("max-h-32 object-contain bg-white")}
          </div>
          <div className="flex items-center justify-center gap-1.5 text-sm font-extrabold text-amber-950">
            <AlertTriangle className="h-4 w-4 text-amber-700" aria-hidden="true" />
            <span>No matches found</span>
          </div>
          <p className="text-xs font-medium text-amber-900">
            Could not read any matches from this whiteboard. Tap the preview to inspect it, try
            another upload, or switch to Manual Entry.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                resetToIdle();
                openFilePicker();
              }}
              className="inline-flex items-center gap-1.5 rounded-md border-[1.5px] border-[#191D23] bg-white px-3.5 py-2 text-xs font-bold text-[#191D23] hover:bg-[#F1ECE1] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Try Another Photo
            </button>
            {onSwitchToManual && (
              <button
                type="button"
                onClick={onSwitchToManual}
                className="inline-flex items-center gap-1.5 rounded-md border-[1.5px] border-[#191D23] bg-white px-3.5 py-2 text-xs font-bold text-[#191D23] hover:bg-[#F1ECE1] cursor-pointer"
              >
                <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                Switch to Manual Entry
              </button>
            )}
          </div>
        </div>
      )}

      {!isAnalyzing && result && result.matches.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border-[1.5px] border-[#191D23] bg-[#FAF7F2] p-2.5">
            <div className="flex items-center gap-3 min-w-0">
              {renderThumbnailButton("h-14 w-20 object-cover bg-white")}
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#191D23]">Whiteboard photo ready</p>
                <p className="text-[11px] text-[#525866]">
                  Tap the photo to enlarge and double-check names or scores below.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                resetToIdle();
                openFilePicker();
              }}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-md border-[1.5px] border-[#191D23] bg-white px-3 py-1.5 text-xs font-bold text-[#191D23] hover:bg-[#F1ECE1] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Upload Different Photo
            </button>
          </div>

          <WhiteboardManualReview
            key={result.id}
            matches={result.matches}
            initialDate={result.date}
            roster={result.roster}
            knownPlayers={knownPlayers}
            previewUrl={previewUrl}
            onEnlargePhoto={() => setIsPhotoExpanded(true)}
            onLogged={onLogged}
            onUploadAnother={() => {
              resetToIdle();
              openFilePicker();
            }}
          />
        </div>
      )}

      <WhiteboardPhotoLightbox
        isOpen={isPhotoExpanded}
        src={previewUrl}
        onClose={() => setIsPhotoExpanded(false)}
      />
    </div>
  );
}
