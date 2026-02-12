"use client";

import { useState, useEffect } from "react";
import { apiClient } from "@/lib/api";
import ConfirmDialog from "./ConfirmDialog";

interface WorkspaceFile {
  name: string;
  path: string;
  fullPath: string;
}

interface FileBrowserProps {
  instanceId: string;
  instanceStatus: string;
  onSelectFile: (file: WorkspaceFile) => void;
  selectedFile: WorkspaceFile | null;
}

export default function FileBrowser({
  instanceId,
  instanceStatus,
  onSelectFile,
  selectedFile,
}: FileBrowserProps) {
  const [files, setFiles] = useState<WorkspaceFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    file: WorkspaceFile | null;
  }>({ open: false, file: null });

  const isRunning = instanceStatus === "running";

  useEffect(() => {
    if (isRunning) {
      loadFiles();
    }
  }, [instanceId, instanceStatus]);

  const loadFiles = async () => {
    if (!isRunning) return;

    try {
      setLoading(true);
      setError(null);
      const data = await apiClient.listWorkspaceFiles(instanceId);
      setFiles(data.files || []);
    } catch (err) {
      console.error("Failed to load workspace files:", err);
      setError(err instanceof Error ? err.message : "Failed to load files");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (file: WorkspaceFile) => {
    setConfirmDialog({ open: true, file });
  };

  const confirmDelete = async () => {
    if (!confirmDialog.file) return;

    try {
      await apiClient.deleteWorkspaceFile(instanceId, confirmDialog.file.path);
      setFiles((prev) =>
        prev.filter((f) => f.path !== confirmDialog.file!.path),
      );
      if (selectedFile?.path === confirmDialog.file.path) {
        onSelectFile({ name: "", path: "", fullPath: "" });
      }
    } catch (err) {
      console.error("Failed to delete file:", err);
      setError(err instanceof Error ? err.message : "Failed to delete file");
    } finally {
      setConfirmDialog({ open: false, file: null });
    }
  };

  const formatFileName = (name: string) => {
    // Remove .md extension for display
    return name.replace(/\.md$/i, "");
  };

  const getFileIcon = (name: string) => {
    if (name.toLowerCase().includes("skill")) {
      return (
        <svg
          className="w-4 h-4 text-emerald-500"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19.428 15.428a2 2 0 00-1.022-.547l-2.384-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z"
          />
        </svg>
      );
    } else if (name.toLowerCase().includes("heartbeat")) {
      return (
        <svg
          className="w-4 h-4 text-rose-500"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
          />
        </svg>
      );
    } else if (name.toLowerCase().includes("system")) {
      return (
        <svg
          className="w-4 h-4 text-blue-500"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
          />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
          />
        </svg>
      );
    }
    return (
      <svg
        className="w-4 h-4 text-gray-400"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
        />
      </svg>
    );
  };

  if (!isRunning) {
    return (
      <div className="card">
        <h2 className="font-display font-bold text-base text-dark mb-4">
          Workspace Files
        </h2>
        <div className="text-sm text-muted text-center py-8">
          Instance must be running to view workspace files
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display font-bold text-base text-dark">
          Workspace Files
        </h2>
        <button
          onClick={loadFiles}
          disabled={loading}
          className="text-xs text-highlight hover:underline disabled:opacity-50 uppercase tracking-wider font-bold"
        >
          {loading ? (
            <span className="flex items-center gap-1">
              <svg
                className="w-3 h-3 animate-spin"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
              Loading...
            </span>
          ) : (
            "Refresh"
          )}
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-100 rounded-lg text-xs text-red-600">
          {error}
        </div>
      )}

      <div className="space-y-1 max-h-[300px] overflow-y-auto custom-scrollbar">
        {loading && files.length === 0 ? (
          <div className="text-center py-8 text-muted text-sm">
            <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            Loading files...
          </div>
        ) : files.length === 0 ? (
          <div className="text-center py-8 text-muted text-sm">
            <svg
              className="w-10 h-10 mx-auto mb-3 text-gray-200"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M9 13h6m-3-3v6m-9 1V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"
              />
            </svg>
            <p>No .md files found in workspace</p>
            <p className="text-xs mt-1 text-gray-400">
              Files will appear here once created
            </p>
          </div>
        ) : (
          files.map((file) => (
            <div
              key={file.path}
              className={`group flex items-center justify-between p-2.5 rounded-lg cursor-pointer transition-colors ${
                selectedFile?.path === file.path
                  ? "bg-highlight/10 border border-highlight/30"
                  : "hover:bg-light-gray border border-transparent"
              }`}
              onClick={() => onSelectFile(file)}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {getFileIcon(file.name)}
                <span
                  className={`text-sm font-medium truncate ${
                    selectedFile?.path === file.path
                      ? "text-highlight"
                      : "text-dark"
                  }`}
                >
                  {formatFileName(file.name)}
                </span>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete(file);
                }}
                className="opacity-0 group-hover:opacity-100 p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded transition-all"
                title="Delete file"
              >
                <svg
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                  />
                </svg>
              </button>
            </div>
          ))
        )}
      </div>

      <div className="mt-4 pt-4 border-t border-border">
        <div className="text-xs text-muted">
          {files.length} file{files.length !== 1 ? "s" : ""} in workspace
        </div>
      </div>

      <ConfirmDialog
        open={confirmDialog.open}
        onClose={() => setConfirmDialog({ open: false, file: null })}
        title="Delete File"
        message={`Are you sure you want to delete "${confirmDialog.file?.name}"? This action cannot be undone.`}
        onConfirm={confirmDelete}
        variant="danger"
        confirmLabel="Delete"
      />
    </div>
  );
}
