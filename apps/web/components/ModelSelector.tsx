"use client";

import { useState, useEffect, useMemo } from "react";
import { apiClient } from "@/lib/api";
import ConfirmDialog from "./ConfirmDialog";
import { AVAILABLE_MODELS, ModelInfo } from "@/constants/models";

interface ModelSelectorProps {
  instanceId: string;
  instanceStatus: string;
  currentModel?: string;
  onModelChanged?: () => void;
}

export default function ModelSelector({
  instanceId,
  instanceStatus,
  currentModel,
  onModelChanged,
}: ModelSelectorProps) {
  const [selectedModel, setSelectedModel] = useState(currentModel || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [changeResult, setChangeResult] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const isRunning = instanceStatus === "running";

  const filteredModels = useMemo(() => {
    if (!searchQuery.trim()) return AVAILABLE_MODELS;
    const query = searchQuery.toLowerCase();
    return AVAILABLE_MODELS.filter(
      (model) =>
        model.name.toLowerCase().includes(query) ||
        model.provider.toLowerCase().includes(query) ||
        model.id.toLowerCase().includes(query),
    );
  }, [searchQuery]);

  const newModels = useMemo(
    () => filteredModels.filter((m) => m.isNew),
    [filteredModels],
  );

  const popularModels = useMemo(
    () => filteredModels.filter((m) => m.isPopular && !m.isNew),
    [filteredModels],
  );

  const otherModels = useMemo(
    () => filteredModels.filter((m) => !m.isNew && !m.isPopular),
    [filteredModels],
  );

  // Model option component
  const ModelOption = ({
    model,
    isSelected,
    onSelect,
  }: {
    model: ModelInfo;
    isSelected: boolean;
    onSelect: () => void;
  }) => (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full text-left px-3 py-2.5 hover:bg-gray-50 transition-colors flex items-center justify-between ${
        isSelected ? "bg-highlight/10 border-l-2 border-highlight" : ""
      }`}
    >
      <div>
        <div className="text-sm font-medium text-dark">
          {model.name}
          {model.isNew && (
            <span className="ml-2 text-[10px] bg-highlight text-white px-1.5 py-0.5 rounded">
              NEW
            </span>
          )}
          {model.isPopular && !model.isNew && (
            <span className="ml-2 text-[10px] bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded">
              POPULAR
            </span>
          )}
        </div>
        <div className="text-xs text-muted">
          {model.provider} • {model.description}
        </div>
      </div>
      {isSelected && (
        <svg
          className="w-5 h-5 text-highlight"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M5 13l4 4L19 7"
          />
        </svg>
      )}
    </button>
  );

  // Update selected model when prop changes
  useEffect(() => {
    if (currentModel) {
      setSelectedModel(currentModel);
    }
  }, [currentModel]);

  const initiateModelChange = () => {
    if (!selectedModel || selectedModel === currentModel) {
      setError("Please select a different model");
      return;
    }
    setShowConfirmDialog(true);
    setError(null);
  };

  const confirmModelChange = async () => {
    setShowConfirmDialog(false);
    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const result = await apiClient.changeModel(instanceId, selectedModel);
      setChangeResult(result);
      setSuccess(`Model changed to ${result.newModel}. ${result.message}`);
      onModelChanged?.();
    } catch (err) {
      console.error("Failed to change model:", err);
      setError(err instanceof Error ? err.message : "Failed to change model");
      // Revert selection on error
      setSelectedModel(currentModel || "");
    } finally {
      setLoading(false);
    }
  };

  const getCurrentModelName = () => {
    if (!currentModel) return "Not set";
    const model = AVAILABLE_MODELS.find(
      (m) =>
        m.id === currentModel ||
        currentModel.includes(m.id.split("/").pop() || ""),
    );
    return model?.name || currentModel;
  };

  const getSelectedModelName = () => {
    const model = AVAILABLE_MODELS.find(
      (m) =>
        m.id === selectedModel ||
        selectedModel.includes(m.id.split("/").pop() || ""),
    );
    return model?.name || selectedModel;
  };

  if (!isRunning) {
    return (
      <div className="card">
        <h2 className="font-display font-bold text-base text-dark mb-4">
          Change AI Model
        </h2>
        <div className="text-sm text-muted text-center py-4">
          Instance must be running to change model
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display font-bold text-base text-dark">
          Change AI Model
        </h2>
        {currentModel && (
          <span className="text-xs text-muted">
            Current:{" "}
            <span className="font-medium text-dark">
              {getCurrentModelName()}
            </span>
          </span>
        )}
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-100 rounded-lg text-xs text-red-600">
          {error}
        </div>
      )}

      {success && (
        <div className="mb-4 p-3 bg-emerald-50 border border-emerald-100 rounded-lg text-xs text-emerald-600">
          {success}
          {changeResult?.restartRequired && (
            <div className="mt-2 font-bold">
              ⚠️ Please restart the instance to apply the new model.
            </div>
          )}
        </div>
      )}

      <div className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-dark mb-1.5">
            Search Models
          </label>
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, provider..."
              className="w-full px-3 py-2.5 bg-white border border-border rounded-lg text-sm focus:border-highlight focus:outline-none"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-dark"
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
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            )}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-dark mb-1.5">
            Select Model
          </label>
          <div className="border border-border rounded-lg max-h-80 overflow-y-auto">
            {filteredModels.length === 0 ? (
              <div className="p-4 text-center text-sm text-muted">
                No models found matching "{searchQuery}"
              </div>
            ) : (
              <>
                {newModels.length > 0 && (
                  <div className="sticky top-0 bg-highlight text-white text-xs font-bold px-3 py-2">
                    NEW MODELS
                  </div>
                )}
                {newModels.map((model) => (
                  <ModelOption
                    key={model.id}
                    model={model}
                    isSelected={selectedModel === model.id}
                    onSelect={() => setSelectedModel(model.id)}
                  />
                ))}

                {popularModels.length > 0 && (
                  <div className="sticky top-0 bg-emerald-600 text-white text-xs font-bold px-3 py-2">
                    POPULAR MODELS
                  </div>
                )}
                {popularModels.map((model) => (
                  <ModelOption
                    key={model.id}
                    model={model}
                    isSelected={selectedModel === model.id}
                    onSelect={() => setSelectedModel(model.id)}
                  />
                ))}

                {otherModels.length > 0 && (
                  <div className="sticky top-0 bg-gray-100 text-gray-600 text-xs font-bold px-3 py-2">
                    ALL MODELS
                  </div>
                )}
                {otherModels.map((model) => (
                  <ModelOption
                    key={model.id}
                    model={model}
                    isSelected={selectedModel === model.id}
                    onSelect={() => setSelectedModel(model.id)}
                  />
                ))}
              </>
            )}
          </div>
        </div>

        {selectedModel && selectedModel !== currentModel && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
            <div className="text-xs text-amber-800">
              <span className="font-bold">Change: </span>
              {getCurrentModelName()} → {getSelectedModelName()}
            </div>
          </div>
        )}

        <button
          onClick={initiateModelChange}
          disabled={loading || !selectedModel || selectedModel === currentModel}
          className="w-full btn-primary text-sm py-2.5 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? (
            <span className="flex items-center justify-center gap-2">
              <svg
                className="w-4 h-4 animate-spin"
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
              Changing Model...
            </span>
          ) : (
            "Change Model"
          )}
        </button>

        <div className="text-xs text-muted">
          <p className="mb-1">💡 Tips:</p>
          <ul className="list-disc list-inside space-y-0.5">
            <li>GPT-4o is fast and cost-effective</li>
            <li>Claude 3.5 Sonnet follows instructions best</li>
            <li>Always restart instance after changing model</li>
            <li>Different models have different pricing</li>
          </ul>
        </div>
      </div>

      <ConfirmDialog
        open={showConfirmDialog}
        onClose={() => setShowConfirmDialog(false)}
        title="Change AI Model"
        message={`Are you sure you want to change the AI model from "${getCurrentModelName()}" to "${getSelectedModelName()}"?

This will update the configuration file. You'll need to restart the instance afterward to apply the changes.`}
        onConfirm={confirmModelChange}
        confirmLabel="Change Model"
        variant="default"
      />
    </div>
  );
}
