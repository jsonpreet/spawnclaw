"use client";

import { useState, useEffect, useCallback } from "react";
import { apiClient, Instance } from "@/lib/api";
import Editor from "@monaco-editor/react";
import { goeyToast as toast } from "goey-toast";

interface FileItem {
  name: string;
  path: string;
  type: string;
  isDirectory: boolean;
  children?: FileItem[];
  expanded?: boolean;
}

export default function FilesPage() {
  const [instances, setInstances] = useState<Instance[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedInstance, setSelectedInstance] = useState<Instance | null>(
    null,
  );
  const [fileTree, setFileTree] = useState<FileItem[]>([]);
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(
    new Set([".openclaw"]),
  );
  const [selectedFile, setSelectedFile] = useState<FileItem | null>(null);
  const [fileContent, setFileContent] = useState<string>("");
  const [isJson, setIsJson] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"browse" | "edit">("browse");
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [newFileName, setNewFileName] = useState("");
  const [newFileContent, setNewFileContent] = useState("");
  const [newFilePath, setNewFilePath] = useState(".openclaw");
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    item: FileItem;
  } | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [loadingFilePath, setLoadingFilePath] = useState<string | null>(null);
  const [loadingDirPath, setLoadingDirPath] = useState<string | null>(null);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [renameTarget, setRenameTarget] = useState<FileItem | null>(null);
  const [renameFileName, setRenameFileName] = useState("");
  const [fileInfo, setFileInfo] = useState<{
    name: string;
    path: string;
    isDirectory: boolean;
    size: string;
    modified: string;
    created: string;
  } | null>(null);

  const loadInstances = async () => {
    try {
      const data = await apiClient.getInstances();
      setInstances(data);
      if (data.length > 0 && !selectedInstance) {
        setSelectedInstance(data[0]);
      }
    } catch (err) {
      console.error("Failed to load instances:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInstances();
  }, []);

  const loadDirectory = useCallback(
    async (path: string): Promise<{ files: any[]; directories: any[] }> => {
      if (!selectedInstance) return { files: [], directories: [] };

      try {
        const data = await apiClient.listConfigDirectory(
          selectedInstance.id,
          path,
        );
        return data || { files: [], directories: [] };
      } catch (err) {
        console.error("Failed to load directory:", err);
        return { files: [], directories: [] };
      }
    },
    [selectedInstance],
  );

  const buildFileTree = useCallback(async () => {
    if (!selectedInstance || selectedInstance.status !== "running") return;

    setLoadingFiles(true);
    setError(null);

    try {
      const { files, directories } = await loadDirectory(".openclaw");

      const tree: FileItem[] = [];

      // Add directories
      for (const dir of directories) {
        tree.push({
          name: dir.name,
          path: dir.path,
          type: dir.type,
          isDirectory: true,
          children: [],
          expanded: expandedPaths.has(dir.path),
        });
      }

      // Add files
      for (const file of files) {
        tree.push({
          name: file.name,
          path: file.path,
          type: file.type,
          isDirectory: false,
        });
      }

      setFileTree(tree);
    } catch (err) {
      console.error("Failed to build file tree:", err);
      setError("Failed to load files");
    } finally {
      setLoadingFiles(false);
    }
  }, [selectedInstance, expandedPaths, loadDirectory]);

  const loadSubDirectory = async (path: string): Promise<FileItem[]> => {
    if (!selectedInstance) return [];

    try {
      const data = await apiClient.listConfigDirectory(
        selectedInstance.id,
        path,
      );
      const items: FileItem[] = [];

      for (const dir of data.directories || []) {
        items.push({
          name: dir.name,
          path: dir.path,
          type: dir.type,
          isDirectory: true,
          children: [],
          expanded: expandedPaths.has(dir.path),
        });
      }

      for (const file of data.files || []) {
        items.push({
          name: file.name,
          path: file.path,
          type: file.type,
          isDirectory: false,
        });
      }

      return items;
    } catch (err) {
      console.error("Failed to load subdirectory:", err);
      return [];
    }
  };

  useEffect(() => {
    if (selectedInstance && selectedInstance.status === "running") {
      buildFileTree();
    }
  }, [selectedInstance]);

  const toggleExpand = async (item: FileItem) => {
    if (!item.isDirectory) return;

    const newExpanded = new Set(expandedPaths);
    if (newExpanded.has(item.path)) {
      newExpanded.delete(item.path);
    } else {
      newExpanded.add(item.path);
      // Load children if not already loaded
      if (!item.children || item.children.length === 0) {
        setLoadingDirPath(item.path);
        const children = await loadSubDirectory(item.path);
        updateTreeWithChildren(item.path, children);
        setLoadingDirPath(null);
      }
    }
    setExpandedPaths(newExpanded);
  };

  const updateTreeWithChildren = (parentPath: string, children: FileItem[]) => {
    const update = (items: FileItem[]): FileItem[] => {
      return items.map((item) => {
        if (item.path === parentPath) {
          return { ...item, children };
        }
        if (item.children) {
          return { ...item, children: update(item.children) };
        }
        return item;
      });
    };
    setFileTree((prev) => update(prev));
  };

  const loadFile = async (file: FileItem) => {
    if (!selectedInstance) return;

    try {
      setLoadingFile(true);
      setLoadingFilePath(file.path);
      const data = await apiClient.readConfigFile(
        selectedInstance.id,
        file.path,
      );

      if (data.isJson && typeof data.content === "object") {
        setFileContent(JSON.stringify(data.content, null, 2));
        setIsJson(true);
      } else {
        setFileContent(String(data.content));
        setIsJson(file.name.endsWith(".json"));
      }

      setSelectedFile(file);
      setViewMode("edit");
    } catch (err) {
      console.error("Failed to load file:", err);
      setError("Failed to load file");
    } finally {
      setLoadingFile(false);
      setLoadingFilePath(null);
    }
  };

  const handleSave = async () => {
    if (!selectedInstance || !selectedFile) return;

    try {
      setSaving(true);
      setError(null);

      let contentToSave: any = fileContent;
      if (isJson) {
        try {
          contentToSave = JSON.parse(fileContent);
        } catch {
          toast.error("Invalid JSON format");
          setSaving(false);
          return;
        }
      }

      await apiClient.writeConfigFile(
        selectedInstance.id,
        selectedFile.path,
        contentToSave,
      );
      toast.success("File saved successfully");
      setSuccess("File saved successfully");
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      console.error("Failed to save file:", err);
      toast.error("Failed to save file");
      setError("Failed to save file");
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = async (file: FileItem) => {
    if (!selectedInstance) return;

    try {
      const data = await apiClient.readConfigFile(
        selectedInstance.id,
        file.path,
      );
      const content =
        typeof data.content === "object"
          ? JSON.stringify(data.content, null, 2)
          : String(data.content);

      const blob = new Blob([content], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.click();
      URL.revokeObjectURL(url);

      toast.success(`Downloaded ${file.name}`);
    } catch (err) {
      toast.error("Failed to download file");
    }
  };

  const handleDownloadDirectory = async (item: FileItem) => {
    if (!selectedInstance) return;

    try {
      const path = item.path.replace(".openclaw/", "");
      const blob = await apiClient.downloadWorkspaceZip(
        selectedInstance.id,
        path,
      );

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${item.name}.zip`;
      a.click();
      URL.revokeObjectURL(url);

      toast.success(`Downloaded ${item.name} as zip`);
    } catch (err) {
      console.error("Failed to download directory:", err);
      toast.error("Failed to download directory");
    }
    setContextMenu(null);
  };

  const handleUpload = async () => {
    if (!selectedInstance || !newFileName.trim()) return;

    const fullPath =
      newFilePath === ".openclaw"
        ? newFileName
        : `${newFilePath}/${newFileName}`;

    try {
      setLoadingFiles(true);
      let contentToSave: any = newFileContent;
      if (newFileName.endsWith(".json")) {
        try {
          contentToSave = JSON.parse(newFileContent);
        } catch {
          toast.error("Invalid JSON format");
          setError("Invalid JSON format");
          return;
        }
      }

      await apiClient.writeConfigFile(
        selectedInstance.id,
        fullPath,
        contentToSave,
      );
      toast.success(`File ${newFileName} uploaded`);
      setNewFileName("");
      setNewFileContent("");
      setShowUploadForm(false);
      buildFileTree();
    } catch (err) {
      toast.error("Failed to upload file");
      setError("Failed to upload file");
    } finally {
      setLoadingFiles(false);
    }
  };

  const getFileIcon = (item: FileItem) => {
    if (item.isDirectory) {
      const isExpanded = expandedPaths.has(item.path);
      return (
        <svg
          className={`w-4 h-4 text-amber-500 transition-transform ${isExpanded ? "rotate-90" : ""}`}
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
      );
    }
    if (item.name.endsWith(".json")) {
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
            d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"
          />
        </svg>
      );
    }
    if (item.name.endsWith(".md")) {
      return (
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
          d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
        />
      </svg>
    );
  };

  const renderTree = (items: FileItem[], depth = 0) => {
    return items.map((item) => (
      <div key={item.path}>
        <div
          onClick={() =>
            item.isDirectory ? toggleExpand(item) : loadFile(item)
          }
          onContextMenu={(e) => {
            e.preventDefault();
            setContextMenu({ x: e.clientX, y: e.clientY, item });
          }}
          className={`flex items-center justify-between px-2 py-1.5 rounded cursor-pointer hover:bg-light-gray group ${selectedFile?.path === item.path ? "bg-highlight/10" : ""}`}
          style={{ paddingLeft: `${depth * 16 + 8}px` }}
        >
          <div className="flex items-center gap-2 min-w-0">
            {loadingDirPath === item.path ? (
              <svg
                className="w-4 h-4 text-highlight animate-spin"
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
            ) : (
              getFileIcon(item)
            )}
            <span
              className={`text-sm truncate transition-all duration-200 ${
                selectedFile?.path === item.path
                  ? "text-highlight font-medium"
                  : "text-dark"
              } ${loadingFilePath === item.path ? "opacity-50" : ""}`}
            >
              {item.name}
            </span>
            {loadingFilePath === item.path && (
              <svg
                className="w-3 h-3 text-highlight animate-spin"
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
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                />
              </svg>
            )}
          </div>
          {!item.isDirectory && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleDownload(item);
              }}
              className="opacity-0 group-hover:opacity-100 p-1 text-green-500 hover:bg-green-50 rounded mr-1"
            >
              <svg
                className="w-3.5 h-3.5"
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
          )}
        </div>
        {item.isDirectory &&
          expandedPaths.has(item.path) &&
          item.children &&
          item.children.length > 0 &&
          renderTree(item.children, depth + 1)}
      </div>
    ));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col">
      {/* Header */}
      <div className="bg-white border-b border-border p-4">
        <h1 className="font-display font-bold text-xl text-dark mb-4">
          Files Manager
        </h1>

        {/* Instance Selector */}
        <div className="flex items-center gap-4">
          <label className="text-sm font-medium text-dark">
            Select Instance:
          </label>
          <select
            value={selectedInstance?.id || ""}
            onChange={(e) => {
              const inst = instances.find((i) => i.id === e.target.value);
              setSelectedInstance(inst || null);
            }}
            className="px-3 py-2 bg-white border border-border rounded-lg text-sm focus:border-highlight focus:outline-none"
          >
            <option value="">Choose an instance...</option>
            {instances.map((inst) => (
              <option key={inst.id} value={inst.id}>
                {inst.id.slice(0, 8)}... ({inst.status})
              </option>
            ))}
          </select>
          {selectedInstance && (
            <span
              className={`text-xs px-2 py-1 rounded-full ${selectedInstance.status === "running" ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-700"}`}
            >
              {selectedInstance.status}
            </span>
          )}
        </div>
      </div>

      {/* Error/Success Messages */}
      {error && (
        <div className="mx-4 mt-4 p-3 bg-red-50 border border-red-100 rounded-lg text-xs text-red-600">
          {error}
        </div>
      )}
      {success && (
        <div className="mx-4 mt-4 p-3 bg-emerald-50 border border-emerald-100 rounded-lg text-xs text-emerald-600">
          {success}
        </div>
      )}

      {/* Upload Form */}
      {showUploadForm && selectedInstance?.status === "running" && (
        <div className="mx-4 mt-4 p-4 bg-light-gray rounded-lg space-y-3">
          <h3 className="font-bold text-dark">Upload File</h3>
          <input
            type="text"
            value={newFileName}
            onChange={(e) => setNewFileName(e.target.value)}
            placeholder="filename.json"
            className="w-full px-3 py-2 bg-white border border-border rounded-lg text-sm"
          />
          <textarea
            value={newFileContent}
            onChange={(e) => setNewFileContent(e.target.value)}
            placeholder="File content..."
            rows={4}
            className="w-full px-3 py-2 bg-white border border-border rounded-lg text-sm font-mono"
          />
          <div className="flex gap-2">
            <button
              onClick={handleUpload}
              disabled={loadingFiles}
              className="btn-primary text-sm py-2"
            >
              Upload
            </button>
            <button
              onClick={() => setShowUploadForm(false)}
              className="px-4 py-2 bg-gray-100 text-dark rounded-lg text-sm"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      {!selectedInstance ? (
        <div className="flex-1 flex items-center justify-center text-muted">
          Select an instance to manage files
        </div>
      ) : selectedInstance.status !== "running" ? (
        <div className="flex-1 flex items-center justify-center text-muted">
          Instance must be running to manage files
        </div>
      ) : (
        <div className="flex-1 flex overflow-hidden">
          {/* File Tree */}
          <div className="w-80 border-r border-border bg-white flex flex-col">
            {/* Toolbar */}
            <div className="p-3 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setExpandedPaths(new Set([".openclaw"]))}
                  className="text-xs font-medium text-dark hover:text-highlight"
                >
                  ~/
                </button>
                {expandedPaths.size > 1 && (
                  <button
                    onClick={() => setExpandedPaths(new Set([".openclaw"]))}
                    className="text-xs text-muted hover:text-highlight"
                  >
                    ← Back to root
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setShowUploadForm(!showUploadForm)}
                  className="text-xs px-2 py-1 bg-highlight text-white rounded"
                >
                  + Upload
                </button>
                <button
                  onClick={() => {
                    setExpandedPaths(new Set([".openclaw"]));
                    buildFileTree();
                  }}
                  disabled={loadingFiles}
                  className="text-xs px-2 py-1 text-highlight hover:underline"
                >
                  Refresh
                </button>
              </div>
            </div>

            {/* File Tree */}
            <div className="flex-1 overflow-y-auto p-2">
              {loadingFiles ? (
                <div className="text-center py-8 text-muted text-sm">
                  <div className="w-5 h-5 border-2 border-highlight border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                  Loading...
                </div>
              ) : fileTree.length === 0 ? (
                <div className="text-center py-8 text-muted text-sm">
                  No files yet
                </div>
              ) : (
                renderTree(fileTree)
              )}

              {/* Context Menu */}
              {contextMenu && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setContextMenu(null)}
                  />
                  <div
                    className="fixed z-50 bg-white border border-border rounded-lg shadow-lg py-1 min-w-[180px]"
                    style={{ left: contextMenu.x, top: contextMenu.y }}
                  >
                    {!contextMenu.item.isDirectory && (
                      <>
                        <button
                          onClick={() => {
                            loadFile(contextMenu.item);
                            setContextMenu(null);
                          }}
                          className="w-full px-4 py-2 text-left text-sm text-dark hover:bg-light-gray flex items-center gap-2"
                        >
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
                              d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                            />
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                            />
                          </svg>
                          View/Edit
                        </button>
                        <button
                          onClick={() => {
                            setRenameTarget(contextMenu.item);
                            setRenameFileName(contextMenu.item.name);
                            setShowRenameModal(true);
                            setContextMenu(null);
                          }}
                          className="w-full px-4 py-2 text-left text-sm text-dark hover:bg-light-gray flex items-center gap-2"
                        >
                          <svg
                            className="w-4 h-4 text-orange-500"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                            />
                          </svg>
                          Rename
                        </button>
                        <button
                          onClick={() => {
                            handleDownload(contextMenu.item);
                            setContextMenu(null);
                          }}
                          className="w-full px-4 py-2 text-left text-sm text-dark hover:bg-light-gray flex items-center gap-2"
                        >
                          <svg
                            className="w-4 h-4 text-green-500"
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
                        <div className="border-t border-border my-1" />
                      </>
                    )}
                    {contextMenu.item.isDirectory && (
                      <>
                        <button
                          onClick={() => {
                            handleDownloadDirectory(contextMenu.item);
                            setContextMenu(null);
                          }}
                          className="w-full px-4 py-2 text-left text-sm text-dark hover:bg-light-gray flex items-center gap-2"
                        >
                          <svg
                            className="w-4 h-4 text-green-500"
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
                          Download as Zip
                        </button>
                        <div className="border-t border-border my-1" />
                      </>
                    )}
                    <button
                      onClick={async () => {
                        try {
                          const data = await apiClient.getFileInfo(
                            selectedInstance!.id,
                            contextMenu.item.path,
                          );
                          setFileInfo({
                            name: contextMenu.item.name,
                            path: contextMenu.item.path,
                            isDirectory: contextMenu.item.isDirectory,
                            size: data.size ? `${data.size} bytes` : "Unknown",
                            modified: data.modified || "Unknown",
                            created: data.created || "Unknown",
                          });
                          setShowInfoModal(true);
                        } catch (err) {
                          setError("Failed to get file info");
                        }
                        setContextMenu(null);
                      }}
                      className="w-full px-4 py-2 text-left text-sm text-dark hover:bg-light-gray flex items-center gap-2"
                    >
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
                          d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                        />
                      </svg>
                      Info
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* File Editor */}
          <div className="flex-1 flex flex-col bg-white">
            {viewMode === "browse" ? (
              <div className="flex-1 flex items-center justify-center text-gray-500">
                Select a file to view/edit
              </div>
            ) : loadingFilePath ? (
              <div className="flex-1 flex items-center justify-center text-gray-500">
                <svg
                  className="w-5 h-5 text-highlight animate-spin mr-2"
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
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                  />
                </svg>
                Loading file...
              </div>
            ) : (
              <>
                {/* Editor Toolbar */}
                <div className="h-14 bg-white/5 border-b border-white/10 flex items-center justify-between px-4">
                  <div className="flex items-center gap-2">
                    <span className="text-gray-400 text-sm">
                      ~/{selectedFile?.path}
                    </span>
                    {isJson && (
                      <span className="text-xs bg-blue-500/20 text-blue-400 px-2 py-0.5 rounded">
                        JSON
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() =>
                        selectedFile && handleDownload(selectedFile)
                      }
                      className="px-3 py-1.5 bg-green-500 text-white rounded text-sm hover:bg-green-600"
                    >
                      Download
                    </button>
                    <button
                      onClick={handleSave}
                      disabled={saving}
                      className="px-3 py-1.5 bg-highlight text-white rounded text-sm hover:bg-highlight-hover disabled:opacity-50"
                    >
                      {saving ? "Saving..." : "Save"}
                    </button>
                    <button
                      onClick={() => {
                        setViewMode("browse");
                        setSelectedFile(null);
                        setFileContent("");
                      }}
                      className="px-3 py-1.5 bg-gray-700 text-gray-300 rounded text-sm hover:bg-gray-600"
                    >
                      Close
                    </button>
                  </div>
                </div>

                {/* Editor */}
                <Editor
                  height="100%"
                  language={isJson ? "json" : "markdown"}
                  theme="vs-light"
                  value={fileContent}
                  onChange={(value) => setFileContent(value || "")}
                  options={{
                    minimap: { enabled: false },
                    fontSize: 14,
                    fontFamily: "monospace",
                    lineNumbers: "on",
                    wordWrap: "on",
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                    readOnly: false,
                  }}
                />
              </>
            )}
          </div>
        </div>
      )}

      {/* Rename Modal */}
      {showRenameModal && renameTarget && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-md">
            <h3 className="font-display font-bold text-lg text-dark mb-4">
              Rename File
            </h3>
            <input
              type="text"
              value={renameFileName}
              onChange={(e) => setRenameFileName(e.target.value)}
              className="w-full border border-border rounded-lg px-4 py-2 text-dark mb-4"
              placeholder="New file name"
            />
            <div className="flex gap-3">
              <button
                onClick={() => setShowRenameModal(false)}
                className="flex-1 px-4 py-2 border border-border rounded-lg text-dark hover:bg-light-gray"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  if (!renameFileName.trim() || !selectedInstance) return;
                  try {
                    const oldPath = renameTarget.path;
                    const parentPath = oldPath.substring(
                      0,
                      oldPath.lastIndexOf("/"),
                    );
                    const newPath = parentPath
                      ? `${parentPath}/${renameFileName}`
                      : renameFileName;

                    // Read old content
                    const data = await apiClient.readConfigFile(
                      selectedInstance.id,
                      oldPath,
                    );
                    // Write to new path
                    await apiClient.writeConfigFile(
                      selectedInstance.id,
                      newPath,
                      data.content,
                    );

                    setSuccess("File renamed successfully");
                    setShowRenameModal(false);
                    buildFileTree();
                  } catch (err) {
                    setError("Failed to rename file");
                  }
                }}
                className="flex-1 px-4 py-2 bg-highlight text-white rounded-lg hover:bg-highlight-hover"
              >
                Rename
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Info Modal */}
      {showInfoModal && fileInfo && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-md">
            <h3 className="font-display font-bold text-lg text-dark mb-4">
              File Info
            </h3>
            <div className="space-y-3 mb-4">
              <div className="flex justify-between">
                <span className="text-muted">Name:</span>
                <span className="text-dark font-medium">{fileInfo.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Path:</span>
                <span className="text-dark font-mono text-sm">
                  {fileInfo.path}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Type:</span>
                <span className="text-dark">
                  {fileInfo.isDirectory ? "Directory" : "File"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Size:</span>
                <span className="text-dark">{fileInfo.size}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Created:</span>
                <span className="text-dark">{fileInfo.created}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Modified:</span>
                <span className="text-dark">{fileInfo.modified}</span>
              </div>
            </div>
            <button
              onClick={() => setShowInfoModal(false)}
              className="w-full px-4 py-2 border border-border rounded-lg text-dark hover:bg-light-gray"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
