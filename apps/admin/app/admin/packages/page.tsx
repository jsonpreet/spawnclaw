"use client";

import { useState, useEffect } from "react";
import { adminApi } from "@/lib/admin-api";
import ConfirmDialog from "@/components/ConfirmDialog";

interface PackageForm {
  name: string;
  badge: string;
  price_usd: number;
  credits: number;
  subtitle: string;
  features: string[];
  button_text: string;
  is_featured: boolean;
  enabled: boolean;
  sort_order: number;
}

const emptyForm: PackageForm = {
  name: "",
  badge: "",
  price_usd: 0,
  credits: 5,
  subtitle: "",
  features: [],
  button_text: "Spawn Instance",
  is_featured: false,
  enabled: true,
  sort_order: 0,
};

export default function PackagesPage() {
  const [packages, setPackages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<PackageForm>(emptyForm);
  const [featureInput, setFeatureInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    variant?: "default" | "danger";
    confirmLabel?: string;
    showCancel?: boolean;
  }>({
    open: false,
    title: "",
    message: "",
    onConfirm: () => {},
  });

  useEffect(() => {
    loadPackages();
  }, []);

  useEffect(() => {
    if (success) {
      const t = setTimeout(() => setSuccess(""), 3000);
      return () => clearTimeout(t);
    }
  }, [success]);

  const loadPackages = async () => {
    try {
      const data = await adminApi.getInstancePackages();
      setPackages(data);
    } catch (err) {
      console.error("Failed to load packages:", err);
    } finally {
      setLoading(false);
    }
  };

  const openAddModal = () => {
    setForm(emptyForm);
    setFeatureInput("");
    setEditingId(null);
    setError("");
    setShowModal(true);
  };

  const openEditModal = (pkg: any) => {
    const features =
      typeof pkg.features === "string"
        ? JSON.parse(pkg.features || "[]")
        : pkg.features || [];
    setForm({
      name: pkg.name || "",
      badge: pkg.badge || "",
      price_usd: Number(pkg.price_usd) || 0,
      credits: Number(pkg.credits) || 5,
      subtitle: pkg.subtitle || "",
      features,
      button_text: pkg.button_text || "Spawn Instance",
      is_featured: !!pkg.is_featured,
      enabled: !!pkg.enabled,
      sort_order: pkg.sort_order || 0,
    });
    setFeatureInput("");
    setEditingId(pkg.id);
    setError("");
    setShowModal(true);
  };

  const addFeature = () => {
    const text = featureInput.trim();
    if (text && !form.features.includes(text)) {
      setForm({ ...form, features: [...form.features, text] });
      setFeatureInput("");
    }
  };

  const removeFeature = (idx: number) => {
    setForm({ ...form, features: form.features.filter((_, i) => i !== idx) });
  };

  const savePackage = async () => {
    if (!form.name) {
      setError("Package name is required.");
      return;
    }
    if (form.price_usd <= 0) {
      setError("Price must be greater than 0.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const payload = {
        name: form.name,
        badge: form.badge,
        price_usd: form.price_usd,
        credits: form.credits,
        subtitle: form.subtitle,
        features: form.features,
        button_text: form.button_text,
        is_featured: form.is_featured,
        enabled: form.enabled,
        sort_order: form.sort_order,
      };

      if (editingId) {
        await adminApi.updateInstancePackage(editingId, payload);
        setSuccess("Package updated successfully.");
      } else {
        await adminApi.createInstancePackage(payload);
        setSuccess("Package created successfully.");
      }
      setShowModal(false);
      await loadPackages();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const deletePackage = async (pkg: any) => {
    setConfirmDialog({
      open: true,
      title: "Delete Package",
      message: `Are you sure you want to delete package "${pkg.name}"? This cannot be undone.`,
      variant: "danger",
      confirmLabel: "Delete",
      onConfirm: async () => {
        try {
          await adminApi.deleteInstancePackage(pkg.id);
          setSuccess("Package deleted.");
          await loadPackages();
        } catch (err) {
          setConfirmDialog({
            open: true,
            title: "Error",
            message: "Failed: " + (err as Error).message,
            onConfirm: () => {},
            showCancel: false,
            confirmLabel: "OK",
          });
        }
      },
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display font-bold text-2xl text-dark">
            Packages
          </h1>
          <p className="text-muted text-sm mt-1">
            Manage instance pricing packages shown on the frontend.
          </p>
        </div>
        <button
          onClick={openAddModal}
          className="bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm px-6 py-2 transition-all duration-300"
        >
          + Add Package
        </button>
      </div>

      {success && (
        <div className="bg-brand-green/10 text-brand-green text-sm rounded-xl p-3 mb-4">
          {success}
        </div>
      )}

      {/* Package Cards - Preview as they'd look on frontend */}
      {packages.length === 0 ? (
        <div className="bg-white border border-border rounded-2xl p-12 text-center shadow-sm">
          <p className="text-muted mb-4">No packages configured yet.</p>
          <button
            onClick={openAddModal}
            className="bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm px-6 py-2 transition-all duration-300"
          >
            Add Your First Package
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {packages.map((pkg: any) => {
            const features =
              typeof pkg.features === "string"
                ? JSON.parse(pkg.features || "[]")
                : pkg.features || [];

            return (
              <div
                key={pkg.id}
                className={`relative bg-white rounded-2xl p-6 shadow-sm transition-all duration-300 ${
                  pkg.is_featured
                    ? "border-2 border-highlight shadow-xl shadow-highlight/5"
                    : "border border-border hover:border-highlight"
                }`}
              >
                {/* Badge */}
                {pkg.badge && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 bg-highlight text-white text-[10px] font-bold rounded-full uppercase tracking-wider">
                    {pkg.badge}
                  </div>
                )}

                {/* Enabled/Disabled indicator */}
                <div className="flex justify-end mb-2">
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                      pkg.enabled
                        ? "bg-brand-green/10 text-brand-green"
                        : "bg-gray-100 text-muted"
                    }`}
                  >
                    {pkg.enabled ? "Enabled" : "Disabled"}
                  </span>
                </div>

                {/* Name & Price */}
                <div className="text-center mb-4">
                  <h3 className="font-display font-semibold text-lg text-dark mb-1">
                    {pkg.name}
                  </h3>
                  <div className="text-3xl font-bold text-highlight mb-1">
                    ${Number(pkg.price_usd).toFixed(0)}
                  </div>
                  <div className="text-sm text-brand-green mb-1">
                    ${Number(pkg.credits || 5).toFixed(0)} credits
                  </div>
                  {pkg.subtitle && (
                    <p className="text-muted text-xs">{pkg.subtitle}</p>
                  )}
                </div>

                {/* Features */}
                {features.length > 0 && (
                  <ul className="space-y-2 mb-6 text-sm">
                    {features.map((f: string, i: number) => (
                      <li
                        key={i}
                        className="flex items-center gap-2 text-muted"
                      >
                        <span className="text-brand-green text-xs">
                          &#10003;
                        </span>
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {/* Button preview */}
                <div className="bg-highlight/10 text-highlight text-center rounded-full py-2.5 text-sm font-bold mb-4">
                  {pkg.button_text || "Spawn Instance"}
                </div>

                {/* Admin actions */}
                <div className="flex gap-2 border-t border-border pt-3">
                  <button
                    onClick={() => openEditModal(pkg)}
                    className="text-xs px-3 py-1.5 rounded-md text-muted hover:text-dark hover:bg-light-gray transition-all duration-300"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => deletePackage(pkg)}
                    className="text-xs px-3 py-1.5 rounded-md text-red-500 hover:bg-red-50 transition-all duration-300"
                  >
                    Delete
                  </button>
                  <span className="ml-auto text-xs text-muted">
                    Order: {pkg.sort_order}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-border rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
            <h2 className="font-display font-bold text-lg text-dark mb-4">
              {editingId ? "Edit Package" : "Add Package"}
            </h2>

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-xl p-3 mb-4">
                {error}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="text-xs text-muted block mb-1">
                  Package Name
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Starter Instance"
                  className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs text-muted block mb-1">
                    Price (USD)
                  </label>
                  <input
                    type="number"
                    value={form.price_usd || ""}
                    onChange={(e) =>
                      setForm({ ...form, price_usd: Number(e.target.value) })
                    }
                    placeholder="15"
                    min="0"
                    step="0.01"
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted block mb-1">
                    Credits (USD Limit)
                  </label>
                  <input
                    type="number"
                    value={form.credits || ""}
                    onChange={(e) =>
                      setForm({ ...form, credits: Number(e.target.value) })
                    }
                    placeholder="5"
                    min="0"
                    step="0.01"
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
                  />
                  <p className="text-[10px] text-muted mt-1">
                    OpenRouter key limit
                  </p>
                </div>
                <div>
                  <label className="text-xs text-muted block mb-1">
                    Badge Text
                  </label>
                  <input
                    type="text"
                    value={form.badge}
                    onChange={(e) =>
                      setForm({ ...form, badge: e.target.value })
                    }
                    placeholder="Starting Pack"
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-muted block mb-1">
                  Subtitle
                </label>
                <input
                  type="text"
                  value={form.subtitle}
                  onChange={(e) =>
                    setForm({ ...form, subtitle: e.target.value })
                  }
                  placeholder="One-time payment per AI instance"
                  className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
                />
              </div>

              {/* Features */}
              <div>
                <label className="text-xs text-muted block mb-1">
                  Features
                </label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={featureInput}
                    onChange={(e) => setFeatureInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addFeature();
                      }
                    }}
                    placeholder="Add a feature..."
                    className="flex-1 bg-white border border-border rounded-xl px-4 py-2.5 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
                  />
                  <button
                    type="button"
                    onClick={addFeature}
                    className="bg-highlight hover:bg-highlight-hover text-white rounded-xl px-4 py-2.5 text-sm font-bold transition-all duration-300"
                  >
                    Add
                  </button>
                </div>
                {form.features.length > 0 && (
                  <div className="space-y-1.5">
                    {form.features.map((f, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between bg-light-gray rounded-lg px-3 py-2"
                      >
                        <div className="flex items-center gap-2 text-sm">
                          <span className="text-brand-green text-xs">
                            &#10003;
                          </span>
                          <span className="text-dark">{f}</span>
                        </div>
                        <button
                          onClick={() => removeFeature(idx)}
                          className="text-red-400 hover:text-red-600 text-xs transition-colors"
                        >
                          &#10005;
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted block mb-1">
                    Button Text
                  </label>
                  <input
                    type="text"
                    value={form.button_text}
                    onChange={(e) =>
                      setForm({ ...form, button_text: e.target.value })
                    }
                    placeholder="Spawn Instance"
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted block mb-1">
                    Sort Order
                  </label>
                  <input
                    type="number"
                    value={form.sort_order}
                    onChange={(e) =>
                      setForm({ ...form, sort_order: Number(e.target.value) })
                    }
                    placeholder="0"
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
                  />
                </div>
              </div>

              {/* Toggles */}
              <div className="border-t border-border pt-3 space-y-3">
                <label className="flex items-center gap-3 cursor-pointer">
                  <button
                    type="button"
                    onClick={() =>
                      setForm({ ...form, is_featured: !form.is_featured })
                    }
                    className={`w-9 h-5 rounded-full transition-colors relative ${
                      form.is_featured ? "bg-highlight" : "bg-border"
                    }`}
                  >
                    <span
                      className={`block w-3.5 h-3.5 rounded-full bg-white absolute top-[3px] transition-transform ${
                        form.is_featured
                          ? "translate-x-[18px]"
                          : "translate-x-[3px]"
                      }`}
                    />
                  </button>
                  <div>
                    <span className="text-sm text-dark">Featured</span>
                    <p className="text-[10px] text-muted">
                      Highlighted with accent border on frontend
                    </p>
                  </div>
                </label>

                <label className="flex items-center gap-3 cursor-pointer">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, enabled: !form.enabled })}
                    className={`w-9 h-5 rounded-full transition-colors relative ${
                      form.enabled ? "bg-highlight" : "bg-border"
                    }`}
                  >
                    <span
                      className={`block w-3.5 h-3.5 rounded-full bg-white absolute top-[3px] transition-transform ${
                        form.enabled
                          ? "translate-x-[18px]"
                          : "translate-x-[3px]"
                      }`}
                    />
                  </button>
                  <div>
                    <span className="text-sm text-dark">Enabled</span>
                    <p className="text-[10px] text-muted">
                      Show on public pricing page
                    </p>
                  </div>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setShowModal(false)}
                className="px-4 py-2 text-sm text-muted hover:text-dark transition-all duration-300"
              >
                Cancel
              </button>
              <button
                onClick={savePackage}
                disabled={saving}
                className="bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm px-6 py-2 transition-all duration-300 disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Save Changes"
                    : "Add Package"}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmDialog.open}
        onClose={() => setConfirmDialog((prev) => ({ ...prev, open: false }))}
        title={confirmDialog.title}
        message={confirmDialog.message}
        onConfirm={confirmDialog.onConfirm}
        variant={confirmDialog.variant}
        confirmLabel={confirmDialog.confirmLabel}
        showCancel={confirmDialog.showCancel}
      />
    </div>
  );
}
