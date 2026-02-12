"use client";

import React from "react";

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  message: string | React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  variant?: "default" | "danger";
  loading?: boolean;
  /** If false, only show one button (OK). Use for alert-style. */
  showCancel?: boolean;
  disabled?: boolean;
}

export default function ConfirmDialog({
  open,
  onClose,
  title,
  message,
  confirmLabel = "OK",
  cancelLabel = "Cancel",
  onConfirm,
  variant = "default",
  loading = false,
  showCancel = true,
  disabled = false,
}: ConfirmDialogProps) {
  if (!open) return null;

  const handleConfirm = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!loading) {
      onConfirm();
      // Parent may close for async flows; close now for sync
      onClose();
    }
  };

  const handleCancel = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onClose();
  };

  const confirmClass =
    variant === "danger"
      ? "bg-red-600 hover:bg-red-700 text-white"
      : "bg-highlight hover:bg-highlight-hover text-white";

  return (
    <div
      className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4"
      onClick={handleCancel}
    >
      <div
        className="bg-white border border-border rounded-2xl w-full max-w-md p-6 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-display font-bold text-lg text-dark mb-2">
          {title}
        </h2>
        <div className="text-sm text-muted whitespace-pre-wrap">{message}</div>
        <div className="flex justify-end gap-3 mt-6">
          {showCancel && (
            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-2 text-sm text-muted hover:text-dark transition-all duration-300 rounded-full"
            >
              {cancelLabel}
            </button>
          )}
          <button
            type="button"
            onClick={handleConfirm}
            disabled={loading || disabled}
            className={`rounded-full font-bold text-sm px-6 py-2 transition-all duration-300 disabled:opacity-50 ${confirmClass}`}
          >
            {loading ? "Please wait..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
