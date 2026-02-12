"use client";

import { useState, useEffect } from "react";
import { apiClient } from "@/lib/api";
import ConfirmDialog from "./ConfirmDialog";

interface ModelSelectorProps {
  instanceId: string;
  instanceStatus: string;
  currentModel?: string;
  onModelChanged?: () => void;
}

const AVAILABLE_MODELS = [
  {
    id: "openrouter/openai/gpt-4o",
    name: "GPT-4o",
    provider: "OpenAI",
    description: "Fast and capable",
  },
  {
    id: "openrouter/anthropic/claude-3.5-sonnet",
    name: "Claude 3.5 Sonnet",
    provider: "Anthropic",
    description: "Excellent reasoning",
  },
  {
    id: "openrouter/anthropic/claude-3-opus",
    name: "Claude 3 Opus",
    provider: "Anthropic",
    description: "Most powerful",
  },
  {
    id: "openrouter/google/gemini-1.5-pro",
    name: "Gemini 1.5 Pro",
    provider: "Google",
    description: "Great for long context",
  },
  {
    id: "openrouter/meta-llama/llama-3.1-70b-instruct",
    name: "Llama 3.1 70B",
    provider: "Meta",
    description: "Open source",
  },
  {
    id: "openrouter/nousresearch/hermes-3-llama-3.1-405b",
    name: "Hermes 3 405B",
    provider: "Nous",
    description: "Open source large",
  },
  {
    id: "openrouter/mistralai/mistral-large",
    name: "Mistral Large",
    provider: "Mistral",
    description: "European quality",
  },
  {
    id: "openrouter/cohere/command-r-plus",
    name: "Command R+",
    provider: "Cohere",
    description: "Enterprise focused",
  },
];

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

  const isRunning = instanceStatus === "running";

  // Update selected model when prop changes
  useEffect(() => {
    if (currentModel) {
      setSelectedModel(currentModel);
    }
  }, [currentModel]);

  const handleModelChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newModel = e.target.value;
    if (newModel !== selectedModel) {
      setSelectedModel(newModel);
    }
  };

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
          AI Model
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
        <h2 className="font-display font-bold text-base text-dark">AI Model</h2>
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
            Select Model
          </label>
          <select
            value={selectedModel}
            onChange={handleModelChange}
            disabled={loading}
            className="w-full px-3 py-2.5 bg-white border border-border rounded-lg text-sm focus:border-highlight focus:outline-none disabled:opacity-50"
          >
            <option value="">Choose a model...</option>
            {AVAILABLE_MODELS.map((model) => (
              <option key={model.id} value={model.id}>
                {model.name} ({model.provider}) - {model.description}
              </option>
            ))}
          </select>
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
