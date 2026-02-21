"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { apiClient } from "@/lib/api";

interface ConfigFile {
  name: string;
  path: string;
  type: string;
}

interface ConfigDirectory {
  name: string;
  path: string;
  type: string;
}

interface ConfigEditorProps {
  instanceId: string;
  instanceStatus: string;
}

export default function ConfigEditor({
  instanceId,
  instanceStatus,
}: ConfigEditorProps) {
  const [currentPath, setCurrentPath] = useState(".openclaw");
  const [files, setFiles] = useState<ConfigFile[]>([]);
  const [directories, setDirectories] = useState<ConfigDirectory[]>([]);
  const [selectedFile, setSelectedFile] = useState<ConfigFile | null>(null);
  const [fileContent, setFileContent] = useState<string>("");
  const [isJson, setIsJson] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"browse" | "edit">("browse");
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [newFileName, setNewFileName] = useState("");
  const [newFileContent, setNewFileContent] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isRunning = instanceStatus === "running";

  const loadDirectory = useCallback(async () => {
    if (!isRunning) return;

    try {
      setLoading(true);
      setError(null);
      const data = await apiClient.listConfigDirectory(instanceId, currentPath);
      setFiles(data.files || []);
      setDirectories(data.directories || []);
    } catch (err) {
      console.error("Failed to load directory:", err);
      setError(err instanceof Error ? err.message : "Failed to load directory");
    } finally {
      setLoading(false);
    }
  }, [instanceId, currentPath, isRunning]);

  useEffect(() => {
    if (isRunning) {
      loadDirectory();
    }
  }, [loadDirectory]);

  const loadFile = async (file: ConfigFile) => {
    if (!isRunning) return;

    try {
      setLoading(true);
      setError(null);
      const data = await apiClient.readConfigFile(instanceId, file.path);

      if (data.isJson && typeof data.content === "object") {
        setFileContent(JSON.stringify(data.content, null, 2));
        setIsJson(true);
      } else {
        setFileContent(String(data.content));
        setIsJson(file.path.endsWith(".json"));
      }

      setSelectedFile(file);
      setViewMode("edit");
    } catch (err) {
      console.error("Failed to load file:", err);
      setError(err instanceof Error ? err.message : "Failed to load file");
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!selectedFile || !isRunning) return;

    try {
      setSaving(true);
      setError(null);
      setSuccess(null);

      let contentToSave: any = fileContent;

      // Try to parse as JSON if it's a JSON file
      if (isJson) {
        try {
          contentToSave = JSON.parse(fileContent);
        } catch (e) {
          setError("Invalid JSON format. Please fix the syntax before saving.");
          setSaving(false);
          return;
        }
      }

      await apiClient.writeConfigFile(
        instanceId,
        selectedFile.path,
        contentToSave,
      );
      setSuccess(`File saved successfully`);
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      console.error("Failed to save file:", err);
      setError(err instanceof Error ? err.message : "Failed to save file");
    } finally {
      setSaving(false);
    }
  };

  const navigateToDirectory = (dir: ConfigDirectory) => {
    setCurrentPath(dir.path);
    setSelectedFile(null);
    setFileContent("");
    setViewMode("browse");
  };

  const navigateUp = () => {
    const parts = currentPath.split("/");
    parts.pop();
    const parentPath = parts.join("/") || ".openclaw";
    setCurrentPath(parentPath);
    setSelectedFile(null);
    setFileContent("");
    setViewMode("browse");
  };

  const handleDownload = async (file: ConfigFile) => {
    try {
      setLoading(true);
      const data = await apiClient.readConfigFile(instanceId, file.path);
      const content =
        typeof data.content === "object"
          ? JSON.stringify(data.content, null, 2)
          : String(data.content);

      const blob = new Blob([content], { type: "text/plain" });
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
    } finally {
      setLoading(false);
    }
  };

  const handleUpload = async () => {
    if (!newFileName.trim()) {
      setError("Please enter a file name");
      return;
    }

    const fullPath =
      currentPath === ".openclaw"
        ? newFileName
        : `${currentPath}/${newFileName}`;

    try {
      setLoading(true);
      setError(null);

      let contentToSave: any = newFileContent;
      if (newFileName.endsWith(".json")) {
        try {
          contentToSave = JSON.parse(newFileContent);
        } catch {
          setError("Invalid JSON format");
          setLoading(false);
          return;
        }
      }

      await apiClient.writeConfigFile(instanceId, fullPath, contentToSave);
      setSuccess(`File ${newFileName} uploaded successfully`);
      setNewFileName("");
      setNewFileContent("");
      setShowUploadForm(false);
      loadDirectory();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      console.error("Failed to upload file:", err);
      setError("Failed to upload file");
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      setNewFileName(file.name);
      setNewFileContent((event.target?.result as string) || "");
    };
    reader.readAsText(file);
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  if (!isRunning) {
    return (
      <div className="card h-full">
        <h2 className="font-display font-bold text-base text-dark mb-4">
          Files Manager
        </h2>
        <div className="text-sm text-muted text-center py-12">
          Instance must be running to manage files
        </div>
      </div>
    );
  }

  return (
    <div className="card h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display font-bold text-base text-dark">
          Files Manager
        </h2>
        <div className="flex items-center gap-2">
          {viewMode === "browse" && (
            <button
              onClick={() => setShowUploadForm(!showUploadForm)}
              className="text-xs px-3 py-1.5 bg-highlight text-white rounded-full hover:bg-highlight-hover transition-colors"
            >
              {showUploadForm ? "Cancel" : "+ Upload"}
            </button>
          )}
          {viewMode === "edit" && (
            <button
              onClick={() => {
                if (selectedFile) handleDownload(selectedFile);
              }}
              className="text-xs px-3 py-1.5 bg-green-500 text-white rounded-full hover:bg-green-600 transition-colors"
            >
              Download
            </button>
          )}
          {viewMode === "edit" && (
            <button
              onClick={() => {
                setViewMode("browse");
                setSelectedFile(null);
                setFileContent("");
              }}
              className="text-xs text-muted hover:text-dark px-3 py-1.5"
            >
              ← Back
            </button>
          )}
          <button
            onClick={loadDirectory}
            disabled={loading}
            className="text-xs text-highlight hover:underline disabled:opacity-50 uppercase tracking-wider font-bold"
          >
            {loading ? "Loading..." : "Refresh"}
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
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-dark">Upload File</h3>
            <button
              onClick={() => setShowUploadForm(false)}
              className="text-xs text-muted hover:text-dark"
            >
              ✕
            </button>
          </div>
          <div>
            <label className="block text-xs font-medium text-dark mb-1">
              File Name
            </label>
            <input
              type="text"
              value={newFileName}
              onChange={(e) => setNewFileName(e.target.value)}
              placeholder="my-file.json"
              className="w-full px-3 py-2 bg-white border border-border rounded-lg text-sm focus:border-highlight focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-dark mb-1">
              Or upload from computer
            </label>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              className="w-full text-xs text-muted"
              accept=".json,.md,.txt"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-dark mb-1">
              Content
            </label>
            <textarea
              value={newFileContent}
              onChange={(e) => setNewFileContent(e.target.value)}
              placeholder='{"key": "value"}'
              rows={6}
              className="w-full px-3 py-2 bg-white border border-border rounded-lg text-sm focus:border-highlight focus:outline-none font-mono"
            />
          </div>
          <button
            onClick={handleUpload}
            disabled={loading || !newFileName.trim()}
            className="w-full btn-primary text-sm py-2 disabled:opacity-50"
          >
            {loading ? "Uploading..." : "Upload File"}
          </button>
        </div>
      )}

      {viewMode === "browse" ? (
        <div className="flex-1 overflow-y-auto custom-scrollbar">
          {/* Breadcrumb */}
          <div className="flex items-center gap-2 mb-4 text-sm">
            <span className="text-muted">Path:</span>
            <code className="bg-light-gray px-2 py-1 rounded text-xs">
              ~/{currentPath}
            </code>
            {currentPath !== ".openclaw" && (
              <button
                onClick={navigateUp}
                className="text-xs text-highlight hover:underline"
              >
                ↑ Up
              </button>
            )}
          </div>

          {/* Directories */}
          {directories.length > 0 && (
            <div className="mb-4">
              <h3 className="text-xs font-bold text-muted uppercase tracking-wider mb-2">
                Directories
              </h3>
              <div className="space-y-1">
                {directories.map((dir) => (
                  <div
                    key={dir.path}
                    onClick={() => navigateToDirectory(dir)}
                    className="flex items-center gap-2 p-2.5 rounded-lg hover:bg-light-gray cursor-pointer group"
                  >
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
                    <span className="text-sm font-medium text-dark group-hover:text-highlight">
                      {dir.name}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Files */}
          <div>
            <h3 className="text-xs font-bold text-muted uppercase tracking-wider mb-2">
              Files
            </h3>
            {files.length === 0 ? (
              <div className="text-center py-8 text-muted text-sm">
                No files in this directory
              </div>
            ) : (
              <div className="space-y-1">
                {files.map((file) => (
                  <div
                    key={file.path}
                    onClick={() => loadFile(file)}
                    className="flex items-center justify-between p-2.5 rounded-lg hover:bg-light-gray cursor-pointer group"
                  >
                    <div className="flex items-center gap-2">
                      {file.name.endsWith(".json") ? (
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
                            d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"
                          />
                        </svg>
                      ) : file.name.endsWith(".md") ? (
                        <svg
                          className="w-4 h-4 text-purple-500"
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
                      ) : (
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
                            d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
                          />
                        </svg>
                      )}
                      <span className="text-sm font-medium text-dark group-hover:text-highlight">
                        {file.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDownload(file);
                        }}
                        className="p-1.5 text-green-500 hover:bg-green-50 rounded opacity-0 group-hover:opacity-100"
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
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col">
          {/* File editor */}
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <code className="text-xs bg-light-gray px-2 py-1 rounded">
                ~/{selectedFile?.path}
              </code>
              {isJson && (
                <span className="text-xs text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                  JSON
                </span>
              )}
            </div>
            <button
              onClick={handleSave}
              disabled={saving}
              className="btn-primary text-xs py-1.5 px-4 disabled:opacity-50"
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
                "Save Changes"
              )}
            </button>
          </div>

          <div className="flex-1 relative">
            <textarea
              value={fileContent}
              onChange={(e) => setFileContent(e.target.value)}
              className="w-full h-full min-h-[300px] p-4 bg-dark text-gray-300 font-mono text-sm rounded-xl border border-white/5 focus:border-highlight/50 focus:outline-none resize-none custom-scrollbar"
              spellCheck={false}
            />
          </div>

          {isJson && (
            <div className="mt-2 text-xs text-muted">
              This file is in JSON format. Make sure to maintain valid JSON
              syntax.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
