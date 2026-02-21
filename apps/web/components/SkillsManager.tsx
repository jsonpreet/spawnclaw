"use client";

import { useState, useEffect } from "react";
import { apiClient } from "@/lib/api";
import ConfirmDialog from "./ConfirmDialog";

interface Skill {
  name: string;
  description: string;
  emoji: string;
  enabled: boolean;
  hasApiKey: boolean;
  hasConfig: boolean;
}

interface SkillsManagerProps {
  instanceId: string;
  instanceStatus: string;
}

export default function SkillsManager({
  instanceId,
  instanceStatus,
}: SkillsManagerProps) {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "enabled" | "disabled">("all");

  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    skill: Skill | null;
    action: "enable" | "disable";
  }>({
    open: false,
    skill: null,
    action: "enable",
  });

  const isRunning = instanceStatus === "running";

  const loadSkills = async () => {
    if (!isRunning) return;

    try {
      setLoading(true);
      setError(null);
      const data = await apiClient.getSkills(instanceId);
      setSkills(data.skills || []);
    } catch (err) {
      console.error("Failed to load skills:", err);
      setError(err instanceof Error ? err.message : "Failed to load skills");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isRunning) {
      loadSkills();
    }
  }, [instanceId, instanceStatus]);

  const handleToggle = (skill: Skill) => {
    setConfirmDialog({
      open: true,
      skill,
      action: skill.enabled ? "disable" : "enable",
    });
  };

  const confirmToggle = async () => {
    if (!confirmDialog.skill) return;

    const { skill, action } = confirmDialog;
    const enabled = action === "enable";

    try {
      setLoading(true);
      setError(null);
      setSuccess(null);

      const result = await apiClient.toggleSkill(
        instanceId,
        skill.name,
        enabled,
      );

      setSuccess(result.message);

      // Update local state
      setSkills((prev) =>
        prev.map((s) => (s.name === skill.name ? { ...s, enabled } : s)),
      );
    } catch (err) {
      console.error("Failed to toggle skill:", err);
      setError(err instanceof Error ? err.message : "Failed to toggle skill");
    } finally {
      setLoading(false);
      setConfirmDialog({ open: false, skill: null, action: "enable" });
    }
  };

  const filteredSkills = skills.filter((skill) => {
    const matchesSearch =
      skill.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      skill.description.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesFilter =
      filter === "all" ||
      (filter === "enabled" && skill.enabled) ||
      (filter === "disabled" && !skill.enabled);

    return matchesSearch && matchesFilter;
  });

  const enabledCount = skills.filter((s) => s.enabled).length;

  if (!isRunning) {
    return (
      <div className="card">
        <h2 className="font-display font-bold text-base text-dark mb-4">
          Skills
        </h2>
        <div className="text-sm text-muted text-center py-8">
          Instance must be running to manage skills
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display font-bold text-base text-dark">Skills</h2>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted">
            {enabledCount}/{skills.length} enabled
          </span>
          <button
            onClick={loadSkills}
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

      {/* Search and Filter */}
      <div className="flex gap-3 mb-4">
        <input
          type="text"
          placeholder="Search skills..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="flex-1 px-3 py-2 bg-white border border-border rounded-lg text-sm focus:border-highlight focus:outline-none"
        />
        <select
          value={filter}
          onChange={(e) =>
            setFilter(e.target.value as "all" | "enabled" | "disabled")
          }
          className="px-3 py-2 bg-white border border-border rounded-lg text-sm focus:border-highlight focus:outline-none"
        >
          <option value="all">All</option>
          <option value="enabled">Enabled</option>
          <option value="disabled">Disabled</option>
        </select>
      </div>

      {loading && !skills.length ? (
        <div className="text-center py-8">
          <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <span className="text-sm text-muted">Loading skills...</span>
        </div>
      ) : (
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {filteredSkills.length === 0 ? (
            <div className="text-center py-8 text-muted text-sm">
              No skills found
            </div>
          ) : (
            filteredSkills.map((skill) => (
              <div
                key={skill.name}
                className="flex items-center justify-between p-3 bg-light-gray rounded-lg hover:bg-gray-100 transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    {skill.emoji && (
                      <span className="text-base">{skill.emoji}</span>
                    )}
                    <span className="font-medium text-dark text-sm">
                      {skill.name}
                    </span>
                    {skill.hasApiKey && (
                      <span className="text-xs bg-blue-100 text-blue-600 px-1.5 py-0.5 rounded">
                        API
                      </span>
                    )}
                    {skill.hasConfig && (
                      <span className="text-xs bg-purple-100 text-purple-600 px-1.5 py-0.5 rounded">
                        Config
                      </span>
                    )}
                  </div>
                  {skill.description && (
                    <p className="text-xs text-muted mt-0.5 truncate">
                      {skill.description}
                    </p>
                  )}
                </div>
                <button
                  onClick={() => handleToggle(skill)}
                  disabled={loading}
                  className={`ml-3 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    skill.enabled
                      ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                      : "bg-gray-200 text-gray-600 hover:bg-gray-300"
                  } disabled:opacity-50`}
                >
                  {skill.enabled ? "Enabled" : "Disabled"}
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Info Box */}
      <div className="mt-4 bg-blue-50 border border-blue-200 rounded-xl p-3">
        <h3 className="font-medium text-blue-800 mb-1 text-xs">About Skills</h3>
        <ul className="text-xs text-blue-700 space-y-0.5">
          <li>• Skills extend your agent with new capabilities</li>
          <li>• Some skills require API keys or configuration</li>
          <li>• Restart instance after enabling/disabling skills</li>
        </ul>
      </div>

      <ConfirmDialog
        open={confirmDialog.open}
        onClose={() =>
          setConfirmDialog({ open: false, skill: null, action: "enable" })
        }
        title={`${confirmDialog.action === "enable" ? "Enable" : "Disable"} Skill`}
        message={`Are you sure you want to ${confirmDialog.action} the "${confirmDialog.skill?.name}" skill?

${confirmDialog.action === "enable" ? "This will add the skill to your agent's capabilities." : "The agent will no longer be able to use this skill."}

You'll need to restart the instance for changes to take effect.`}
        onConfirm={confirmToggle}
        confirmLabel={confirmDialog.action === "enable" ? "Enable" : "Disable"}
        variant={confirmDialog.action === "disable" ? "danger" : "default"}
      />
    </div>
  );
}
