"use client";

import { useState, useEffect, useCallback } from "react";
import { apiClient } from "@/lib/api";

interface WorkspaceFile {
  name: string;
  path: string;
  fullPath: string;
}

interface FileEditorProps {
  instanceId: string;
  instanceStatus: string;
  selectedFile: WorkspaceFile | null;
  onFileSaved?: () => void;
}

export default function FileEditor({
  instanceId,
  instanceStatus,
  selectedFile,
  onFileSaved,
}: FileEditorProps) {
  const [content, setContent] = useState("");
  const [originalContent, setOriginalContent] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"edit" | "preview">("edit");

  const isRunning = instanceStatus === "running";
  const hasChanges = content !== originalContent;

  const loadFile = useCallback(async () => {
    if (!selectedFile?.path || !isRunning) {
      setContent("");
      setOriginalContent("");
      return;
    }

    try {
      setLoading(true);
      setError(null);
      setSuccess(null);
      const data = await apiClient.readWorkspaceFile(
        instanceId,
        selectedFile.path,
      );
      setContent(data.content);
      setOriginalContent(data.content);
    } catch (err) {
      console.error("Failed to load file:", err);
      setError(err instanceof Error ? err.message : "Failed to load file");
      setContent("");
      setOriginalContent("");
    } finally {
      setLoading(false);
    }
  }, [instanceId, selectedFile?.path, isRunning]);

  useEffect(() => {
    loadFile();
  }, [loadFile]);

  const handleSave = async () => {
    if (!selectedFile?.path || !isRunning) return;

    try {
      setSaving(true);
      setError(null);
      setSuccess(null);
      await apiClient.writeWorkspaceFile(
        instanceId,
        selectedFile.path,
        content,
      );
      setOriginalContent(content);
      setSuccess("File saved successfully");
      onFileSaved?.();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      console.error("Failed to save file:", err);
      setError(err instanceof Error ? err.message : "Failed to save file");
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    setContent(originalContent);
    setError(null);
  };

  const formatFileName = (name: string) => {
    return name.replace(/\.md$/i, "");
  };

  // Simple markdown preview renderer
  const renderMarkdown = (text: string) => {
    // Convert markdown to HTML (basic implementation)
    let html = text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      // Headers
      .replace(
        /^### (.*$)/gim,
        '<h3 class="text-lg font-bold mt-4 mb-2">$1</h3>',
      )
      .replace(
        /^## (.*$)/gim,
        '<h2 class="text-xl font-bold mt-5 mb-3">$1</h2>',
      )
      .replace(
        /^# (.*$)/gim,
        '<h1 class="text-2xl font-bold mt-6 mb-4">$1</h1>',
      )
      // Bold and italic
      .replace(/\*\*\*(.*?)\*\*\*/g, "<strong><em>$1</em></strong>")
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.*?)\*/g, "<em>$1</em>")
      // Code blocks
      .replace(
        /```([\s\S]*?)```/g,
        '<pre class="bg-gray-100 p-3 rounded-lg my-3 overflow-x-auto text-sm font-mono"><code>$1</code></pre>',
      )
      // Inline code
      .replace(
        /`([^`]+)`/g,
        '<code class="bg-gray-100 px-1.5 py-0.5 rounded text-sm font-mono">$1</code>',
      )
      // Links
      .replace(
        /\[([^\]]+)\]\(([^)]+)\)/g,
        '<a href="$2" target="_blank" rel="noopener noreferrer" class="text-highlight hover:underline">$1</a>',
      )
      // Lists
      .replace(/^- (.*$)/gim, '<li class="ml-4">$1</li>')
      .replace(/^\d+\. (.*$)/gim, '<li class="ml-4">$1</li>')
      // Line breaks
      .replace(/\n/g, "<br />");

    return { __html: html };
  };

  if (!isRunning) {
    return (
      <div className="card h-full">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-bold text-base text-dark">
            File Editor
          </h2>
        </div>
        <div className="text-sm text-muted text-center py-12">
          Instance must be running to edit files
        </div>
      </div>
    );
  }

  if (!selectedFile?.path) {
    return (
      <div className="card h-full">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-bold text-base text-dark">
            File Editor
          </h2>
        </div>
        <div className="text-center py-12 text-muted">
          <svg
            className="w-12 h-12 mx-auto mb-3 text-gray-200"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
            />
          </svg>
          <p className="text-sm">Select a file to edit</p>
        </div>
      </div>
    );
  }

  return (
    <div className="card h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <h2 className="font-display font-bold text-base text-dark">
            {formatFileName(selectedFile.name)}
          </h2>
          {hasChanges && (
            <span className="text-xs text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full font-medium">
              Unsaved changes
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {/* View mode toggle */}
          <div className="flex items-center bg-light-gray rounded-lg p-0.5">
            <button
              onClick={() => setViewMode("edit")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                viewMode === "edit"
                  ? "bg-white text-dark shadow-sm"
                  : "text-muted hover:text-dark"
              }`}
            >
              Edit
            </button>
            <button
              onClick={() => setViewMode("preview")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                viewMode === "preview"
                  ? "bg-white text-dark shadow-sm"
                  : "text-muted hover:text-dark"
              }`}
            >
              Preview
            </button>
          </div>

          {hasChanges && (
            <button
              onClick={handleDiscard}
              disabled={saving}
              className="text-xs text-muted hover:text-red-600 px-3 py-1.5 transition-colors"
            >
              Discard
            </button>
          )}
          <button
            onClick={handleSave}
            disabled={!hasChanges || saving}
            className="btn-primary text-xs py-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? (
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
                Saving...
              </span>
            ) : (
              "Save"
            )}
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-3 p-3 bg-red-50 border border-red-100 rounded-lg text-xs text-red-600">
          {error}
        </div>
      )}

      {success && (
        <div className="mb-3 p-3 bg-emerald-50 border border-emerald-100 rounded-lg text-xs text-emerald-600">
          {success}
        </div>
      )}

      <div className="flex-1 min-h-[300px] relative">
        {loading ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
          </div>
        ) : viewMode === "edit" ? (
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="w-full h-full min-h-[300px] p-4 bg-dark text-gray-300 font-mono text-sm rounded-xl border border-white/5 focus:border-highlight/50 focus:outline-none resize-none custom-scrollbar"
            placeholder="# Start typing your markdown here..."
            spellCheck={false}
          />
        ) : (
          <div
            className="w-full h-full min-h-[300px] p-4 bg-white text-dark text-sm rounded-xl border border-border overflow-y-auto custom-scrollbar prose prose-sm max-w-none"
            dangerouslySetInnerHTML={renderMarkdown(
              content || "*No content to preview*",
            )}
          />
        )}
      </div>

      <div className="mt-3 flex items-center justify-between text-xs text-muted">
        <span>
          {content.length} characters | {content.split("\n").length} lines
        </span>
        <span className="font-mono text-[10px]">{selectedFile.path}</span>
      </div>
    </div>
  );
}
