'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2, Trash2, Upload, X } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Button } from './ui/button';
import {
  ALLOWED_CHAMPION_IMAGE_MIME_TYPES,
  MAX_CHAMPION_IMAGE_BYTES,
  isAllowedChampionImageMimeType,
} from '../lib/championImages';

export interface ChampionImageModalProps {
  isOpen: boolean;
  onClose: () => void;
  seasonYear: string;
  championName?: string | null;
  currentImageUrl?: string | null;
  hasUploadedImage: boolean;
  onSaved: () => void;
}

export function ChampionImageModal({
  isOpen,
  onClose,
  seasonYear,
  championName,
  currentImageUrl,
  hasUploadedImage,
  onSaved,
}: ChampionImageModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(selectedFile);
    setPreviewUrl(objectUrl);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [selectedFile]);

  useEffect(() => {
    if (!isOpen) {
      setSelectedFile(null);
      setError(null);
      setIsDragging(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }, [isOpen]);

  const validateAndSelectFile = (file: File | null | undefined) => {
    if (!file) return;

    if (!isAllowedChampionImageMimeType(file.type)) {
      setSelectedFile(null);
      setError('Unsupported image format. Please upload a JPG, PNG, WebP, or GIF.');
      return;
    }

    if (file.size > MAX_CHAMPION_IMAGE_BYTES) {
      setSelectedFile(null);
      setError('Image must be 4 MB or smaller.');
      return;
    }

    setError(null);
    setSelectedFile(file);
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    validateAndSelectFile(file);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    validateAndSelectFile(file);
  };

  const handleSave = async () => {
    if (!selectedFile) {
      setError('Please select an image to upload.');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('image', selectedFile);

      const response = await fetch(`/api/champion-images/${seasonYear}`, {
        method: 'PUT',
        body: formData,
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(payload?.error || 'Failed to upload champion picture.');
        return;
      }

      onSaved();
      onClose();
    } catch {
      setError('Failed to upload champion picture. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemove = async () => {
    setIsRemoving(true);
    setError(null);
    try {
      const response = await fetch(`/api/champion-images/${seasonYear}`, {
        method: 'DELETE',
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(payload?.error || 'Failed to remove champion picture.');
        return;
      }

      onSaved();
      onClose();
    } catch {
      setError('Failed to remove champion picture. Please try again.');
    } finally {
      setIsRemoving(false);
    }
  };

  const displayedPreview = previewUrl || currentImageUrl || null;
  const isBusy = isSaving || isRemoving;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isBusy && onClose()}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {seasonYear} Annual Champion Picture
          </DialogTitle>
          <DialogDescription>
            {championName
              ? `Upload or replace the champion artwork for ${seasonYear} (${championName}).`
              : `Upload or replace the champion artwork for ${seasonYear}.`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Preview Frame */}
          <div className="relative aspect-[2/3] w-full max-w-[200px] mx-auto overflow-hidden rounded-[10px] border-2 border-[#191D23] bg-[#F1ECE1] flex items-center justify-center">
            {displayedPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={displayedPreview}
                alt={`${seasonYear} champion preview`}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-center p-4 text-[#525866]">
                <ImagePlus className="w-10 h-10 mb-2 opacity-50" aria-hidden="true" />
                <span className="text-xs font-semibold">No picture yet</span>
              </div>
            )}
            {selectedFile && (
              <button
                type="button"
                aria-label="Clear selected file"
                disabled={isBusy}
                onClick={() => {
                  setSelectedFile(null);
                  setError(null);
                  if (fileInputRef.current) {
                    fileInputRef.current.value = '';
                  }
                }}
                className="absolute top-2 right-2 rounded-full bg-[#191D23]/85 text-white p-1 hover:bg-[#191D23] transition-colors"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => !isBusy && fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !isBusy) {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`cursor-pointer rounded-[10px] border-2 border-dashed p-4 text-center transition-colors ${
              isDragging
                ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                : 'border-[#191D23]/35 bg-[#FAF7F2] hover:border-[#1D4ED8] hover:bg-[#F1ECE1]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept={ALLOWED_CHAMPION_IMAGE_MIME_TYPES.join(',')}
              onChange={handleFileChange}
              aria-label={`Choose ${seasonYear} champion picture`}
              className="hidden"
              disabled={isBusy}
            />
            <Upload className="w-5 h-5 mx-auto mb-1.5 text-[#1D4ED8]" aria-hidden="true" />
            <p className="text-sm font-bold text-[#191D23]">
              {selectedFile ? selectedFile.name : 'Click to choose an image or drag and drop'}
            </p>
            <p className="text-xs text-[#525866] mt-1">
              Recommended: 2:3 portrait image &bull; JPG, PNG, WebP, or GIF up to 4 MB
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700"
            >
              {error}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-2 flex-col sm:flex-row sm:justify-between pt-2">
          <div>
            {hasUploadedImage && (
              <Button
                type="button"
                variant="outline"
                onClick={handleRemove}
                disabled={isBusy}
                className="w-full sm:w-auto border-red-300 text-red-700 hover:bg-red-50 hover:text-red-800"
              >
                {isRemoving ? (
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="w-4 h-4 mr-1.5" aria-hidden="true" />
                )}
                Remove Uploaded Picture
              </Button>
            )}
          </div>
          <div className="flex flex-col-reverse sm:flex-row gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isBusy}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSave}
              disabled={isBusy || !selectedFile}
            >
              {isSaving && (
                <Loader2 className="w-4 h-4 mr-1.5 animate-spin" aria-hidden="true" />
              )}
              Save Picture
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
