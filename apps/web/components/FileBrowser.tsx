"use client";

import { useState, useEffect, useMemo } from "react";
import { apiClient } from "@/lib/api";
import ConfirmDialog from "./ConfirmDialog";

interface WorkspaceFile {
  name: string;
  path: string;
  fullPath: string;
  isDirectory?: boolean;
  children?: WorkspaceFile[];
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
  const [success, setSuccess] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    file: WorkspaceFile | null;
  }>({ open: false, file: null });
  const [expandedDirs, setExpandedDirs] = useState<Set<string>>(new Set());
  const [newFileName, setNewFileName] = useState("");
  const [newFileContent, setNewFileContent] = useState("");
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [selectedFileContent, setSelectedFileContent] = useState("");
  const [viewingFile, setViewingFile] = useState<WorkspaceFile | null>(null);

  const isRunning = instanceStatus === "running";

  useEffect(() => {
    if (isRunning) {
      loadFiles();
    }
  }, [instanceId, isRunning]);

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

  const toggleDir = (path: string) => {
    setExpandedDirs((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  };

  const handleDownload = async (file: WorkspaceFile) => {
    try {
      const data = await apiClient.readWorkspaceFile(instanceId, file.path);
      const content = data.content || "";

      const blob = new Blob([content], { type: "text/markdown" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setSuccess(`Downloaded ${file.name}`);
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      console.error("Failed to download file:", err);
      setError("Failed to download file");
    }
  };

  const handleView = async (file: WorkspaceFile) => {
    try {
      const data = await apiClient.readWorkspaceFile(instanceId, file.path);
      setSelectedFileContent(data.content || "");
      setViewingFile(file);
    } catch (err) {
      console.error("Failed to read file:", err);
      setError("Failed to read file content");
    }
  };

  const handleUpload = async () => {
    if (!newFileName.trim() || !newFileContent.trim()) {
      setError("Please enter a file name and content");
      return;
    }

    if (!newFileName.endsWith(".md")) {
      setError("Only .md files are allowed");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await apiClient.writeWorkspaceFile(
        instanceId,
        newFileName,
        newFileContent,
      );
      setSuccess(`File ${newFileName} uploaded successfully`);
      setNewFileName("");
      setNewFileContent("");
      setShowUploadForm(false);
      loadFiles();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      console.error("Failed to upload file:", err);
      setError("Failed to upload file");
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
      setSuccess(`Deleted ${confirmDialog.file.name}`);
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      console.error("Failed to delete file:", err);
      setError(err instanceof Error ? err.message : "Failed to delete file");
    } finally {
      setConfirmDialog({ open: false, file: null });
    }
  };

  const getFileIcon = (name: string, isDir = false) => {
    if (isDir) {
      return (
        <svg
          className="w-4 h-4 text-amber-500"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"
          />
        </svg>
      );
    }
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

  const formatFileName = (name: string) => {
    return name.replace(/\.md$/i, "");
  };

  const renderFileTree = (items: WorkspaceFile[], depth = 0) => {
    return items.map((file) => {
      const isDir = file.isDirectory;
      const isExpanded = expandedDirs.has(file.path);
      const isSelected = selectedFile?.path === file.path;

      return (
        <div key={file.path}>
          <div
            className={`group flex items-center justify-between p-2 rounded-lg cursor-pointer transition-colors ${
              isSelected
                ? "bg-highlight/10 border border-highlight/30"
                : "hover:bg-light-gray border border-transparent"
            }`}
            style={{ paddingLeft: `${depth * 16 + 8}px` }}
            onClick={() => {
              if (isDir) {
                toggleDir(file.path);
              } else {
                onSelectFile(file);
              }
            }}
          >
            <div className="flex items-center gap-2 min-w-0">
              {isDir && (
                <svg
                  className={`w-3 h-3 text-muted transition-transform ${isExpanded ? "rotate-90" : ""}`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 5l7 7-7 7"
                  />
                </svg>
              )}
              {getFileIcon(file.name, isDir)}
              <span
                className={`text-sm font-medium truncate ${isSelected ? "text-highlight" : "text-dark"}`}
              >
                {isDir ? file.name : formatFileName(file.name)}
              </span>
            </div>
            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100">
              {!isDir && (
                <>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleView(file);
                    }}
                    className="p-1.5 text-blue-500 hover:bg-blue-50 rounded transition-all"
                    title="View/Download"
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
                        d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                      />
                    </svg>
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDownload(file);
                    }}
                    className="p-1.5 text-green-500 hover:bg-green-50 rounded transition-all"
                    title="Download"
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
                        d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                      />
                    </svg>
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(file);
                    }}
                    className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded transition-all"
                    title="Delete"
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
                </>
              )}
            </div>
          </div>
          {isDir &&
            isExpanded &&
            file.children &&
            renderFileTree(file.children, depth + 1)}
        </div>
      );
    });
  };

  const fileTree = useMemo(() => {
    const tree: WorkspaceFile[] = [];
    const dirMap = new Map<string, WorkspaceFile>();

    files.forEach((file) => {
      const parts = file.path.split("/").filter(Boolean);

      if (parts.length === 1) {
        tree.push(file);
      } else {
        let currentPath = "";
        for (let i = 0; i < parts.length - 1; i++) {
          currentPath += (currentPath ? "/" : "") + parts[i];
          if (!dirMap.has(currentPath)) {
            const dir: WorkspaceFile = {
              name: parts[i],
              path: currentPath,
              fullPath: currentPath,
              isDirectory: true,
              children: [],
            };
            dirMap.set(currentPath, dir);
            if (i === 0) tree.push(dir);
            else {
              const parentPath = currentPath.substring(
                0,
                currentPath.lastIndexOf("/"),
              );
              const parent = dirMap.get(parentPath);
              if (parent?.children) parent.children.push(dir);
            }
          }
        }
        const parentPath = file.path.substring(0, file.path.lastIndexOf("/"));
        const parent = dirMap.get(parentPath);
        if (parent?.children) parent.children.push(file);
        else tree.push(file);
      }
    });

    return tree;
  }, [files]);

  if (!isRunning) {
    return (
      <div className="card">
        <h2 className="font-display font-bold text-base text-dark mb-4">
          Files & Memory
        </h2>
        <div className="text-sm text-muted text-center py-8">
          Instance must be running to view files
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display font-bold text-base text-dark">
          Files & Memory
        </h2>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowUploadForm(!showUploadForm)}
            className="text-xs px-3 py-1.5 bg-highlight text-white rounded-full hover:bg-highlight-hover transition-colors"
          >
            {showUploadForm ? "Cancel" : "+ New File"}
          </button>
          <button
            onClick={loadFiles}
            disabled={loading}
            className="text-xs text-highlight hover:underline disabled:opacity-50"
          >
            {loading ? "..." : "Refresh"}
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-100 rounded-lg text-xs text-red-600">
          {error}
        </div>
      )}

      {success && (
        <div className="mb-4 p-3 bg-emerald-50 border border-emerald-100 rounded-lg text-xs text-emerald-600">
          {success}
        </div>
      )}

      {showUploadForm && (
        <div className="mb-4 p-4 bg-light-gray rounded-lg space-y-3">
          <div>
            <label className="block text-xs font-medium text-dark mb-1">
              File Name
            </label>
            <input
              type="text"
              value={newFileName}
              onChange={(e) => setNewFileName(e.target.value)}
              placeholder="my-notes.md"
              className="w-full px-3 py-2 bg-white border border-border rounded-lg text-sm focus:border-highlight focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-dark mb-1">
              Content
            </label>
            <textarea
              value={newFileContent}
              onChange={(e) => setNewFileContent(e.target.value)}
              placeholder="Enter file content..."
              rows={6}
              className="w-full px-3 py-2 bg-white border border-border rounded-lg text-sm focus:border-highlight focus:outline-none font-mono"
            />
          </div>
          <button
            onClick={handleUpload}
            disabled={loading}
            className="w-full btn-primary text-sm py-2 disabled:opacity-50"
          >
            {loading ? "Creating..." : "Create File"}
          </button>
        </div>
      )}

      <div className="border border-border rounded-lg max-h-[500px] overflow-y-auto custom-scrollbar">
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
            <p>No files in workspace</p>
            <p className="text-xs mt-1 text-gray-400">
              Click "New File" to create one
            </p>
          </div>
        ) : (
          renderFileTree(fileTree)
        )}
      </div>

      <div className="mt-4 pt-4 border-t border-border">
        <div className="flex items-center justify-between text-xs text-muted">
          <span>
            {files.length} file{files.length !== 1 ? "s" : ""}
          </span>
          <span>Workspace: ~/.openclaw/workspace/</span>
        </div>
      </div>

      {viewingFile && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-3xl w-full max-h-[80vh] overflow-hidden flex flex-col">
            <div className="flex items-center justify-between p-4 border-b">
              <div>
                <h3 className="font-bold text-dark">{viewingFile.name}</h3>
                <p className="text-xs text-muted">{viewingFile.path}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleDownload(viewingFile)}
                  className="text-xs px-3 py-1.5 bg-green-500 text-white rounded-full hover:bg-green-600 transition-colors flex items-center gap-1"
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
                      d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                    />
                  </svg>
                  Download
                </button>
                <button
                  onClick={() => {
                    setViewingFile(null);
                    setSelectedFileContent("");
                  }}
                  className="text-xs px-3 py-1.5 bg-gray-100 text-dark rounded-full hover:bg-gray-200 transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
            <div className="p-4 overflow-auto flex-1">
              <pre className="text-sm text-dark whitespace-pre-wrap font-mono bg-light-gray p-4 rounded-lg">
                {selectedFileContent}
              </pre>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmDialog.open}
        onClose={() => setConfirmDialog({ open: false, file: null })}
        title="Delete File"
        message={`Are you sure you want to delete "${confirmDialog.file?.name}"? This cannot be undone.`}
        onConfirm={confirmDelete}
        variant="danger"
        confirmLabel="Delete"
      />
    </div>
  );
}
