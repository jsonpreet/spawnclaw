"use client";

import { useState, useEffect } from "react";
import { adminApi } from "@/lib/admin-api";
import ConfirmDialog from "@/components/ConfirmDialog";

interface CreditPackage {
  id: string;
  name: string;
  price_usd: number;
  credits: number;
  description: string;
  sort_order: number;
  enabled: boolean;
}

interface PackageForm {
  name: string;
  price_usd: number;
  credits: number;
  description: string;
  sort_order: number;
  enabled: boolean;
}

const emptyPackageForm: PackageForm = {
  name: "",
  price_usd: 0,
  credits: 0,
  description: "",
  sort_order: 0,
  enabled: true,
};

export default function CreditsPage() {
  // Settings state
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [settingsError, setSettingsError] = useState("");

  // Credit packages state
  const [packages, setPackages] = useState<CreditPackage[]>([]);
  const [packagesLoading, setPackagesLoading] = useState(true);
  const [showPackageModal, setShowPackageModal] = useState(false);
  const [editingPackageId, setEditingPackageId] = useState<string | null>(null);
  const [packageForm, setPackageForm] = useState<PackageForm>(emptyPackageForm);
  const [packageSaving, setPackageSaving] = useState(false);
  const [packageError, setPackageError] = useState("");

  // Grant credits state
  const [grantWallet, setGrantWallet] = useState("");
  const [grantAmount, setGrantAmount] = useState("");
  const [grantDescription, setGrantDescription] = useState("");
  const [grantLoading, setGrantLoading] = useState(false);
  const [grantSuccess, setGrantSuccess] = useState("");
  const [grantError, setGrantError] = useState("");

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
    loadSettings();
    loadPackages();
  }, []);

  // --- Settings ---
  const loadSettings = async () => {
    try {
      const data = await adminApi.getSettings();
      setSettings(data);
    } catch (err) {
      console.error("Failed to load settings:", err);
    } finally {
      setSettingsLoading(false);
    }
  };

  const handleSettingChange = (key: string, value: string) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    setSettingsSaved(false);
  };

  const saveSettings = async () => {
    setSettingsSaving(true);
    setSettingsError("");
    setSettingsSaved(false);
    try {
      await adminApi.updateSettings([
        {
          key: "MONTHLY_FREE_CREDITS",
          value: settings["MONTHLY_FREE_CREDITS"] || "",
        },
        {
          key: "INSTANCE_COST_USD",
          value: settings["INSTANCE_COST_USD"] || "",
        },
      ]);
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 3000);
    } catch (err) {
      setSettingsError((err as Error).message);
    } finally {
      setSettingsSaving(false);
    }
  };

  // --- Credit Packages ---
  const loadPackages = async () => {
    try {
      const data = await adminApi.getCreditPackages();
      setPackages(data);
    } catch (err) {
      console.error("Failed to load credit packages:", err);
    } finally {
      setPackagesLoading(false);
    }
  };

  const openAddPackage = () => {
    setPackageForm(emptyPackageForm);
    setEditingPackageId(null);
    setPackageError("");
    setShowPackageModal(true);
  };

  const openEditPackage = (pkg: CreditPackage) => {
    setPackageForm({
      name: pkg.name,
      price_usd: pkg.price_usd,
      credits: pkg.credits,
      description: pkg.description || "",
      sort_order: pkg.sort_order || 0,
      enabled: pkg.enabled,
    });
    setEditingPackageId(pkg.id);
    setPackageError("");
    setShowPackageModal(true);
  };

  const savePackage = async () => {
    if (!packageForm.name) {
      setPackageError("Package name is required.");
      return;
    }
    if (packageForm.price_usd <= 0) {
      setPackageError("Price must be greater than 0.");
      return;
    }
    if (packageForm.credits <= 0) {
      setPackageError("Credits must be greater than 0.");
      return;
    }

    setPackageSaving(true);
    setPackageError("");
    try {
      if (editingPackageId) {
        await adminApi.updateCreditPackage(editingPackageId, packageForm);
      } else {
        await adminApi.createCreditPackage(packageForm);
      }
      setShowPackageModal(false);
      await loadPackages();
    } catch (err) {
      setPackageError((err as Error).message);
    } finally {
      setPackageSaving(false);
    }
  };

  const deletePackage = async (pkg: CreditPackage) => {
    setConfirmDialog({
      open: true,
      title: "Delete Package",
      message: `Are you sure you want to delete package "${pkg.name}"? This cannot be undone.`,
      variant: "danger",
      confirmLabel: "Delete",
      onConfirm: async () => {
        try {
          await adminApi.deleteCreditPackage(pkg.id);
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

  // --- Grant Credits ---
  const handleGrant = async () => {
    if (!grantWallet.trim()) {
      setGrantError("Wallet address is required.");
      return;
    }
    if (!grantAmount || Number(grantAmount) <= 0) {
      setGrantError("Amount must be greater than 0.");
      return;
    }

    setGrantLoading(true);
    setGrantError("");
    setGrantSuccess("");
    try {
      await adminApi.grantCredits({
        walletAddress: grantWallet.trim(),
        amount: Number(grantAmount),
        description: grantDescription.trim() || undefined,
      });
      setGrantSuccess(
        `Successfully granted $${Number(grantAmount).toFixed(2)} credits to ${grantWallet.slice(0, 6)}...${grantWallet.slice(-4)}`,
      );
      setGrantWallet("");
      setGrantAmount("");
      setGrantDescription("");
      setTimeout(() => setGrantSuccess(""), 5000);
    } catch (err) {
      setGrantError((err as Error).message);
    } finally {
      setGrantLoading(false);
    }
  };

  const isLoading = settingsLoading || packagesLoading;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display font-bold text-2xl text-dark">
          Credits & Pricing
        </h1>
        <p className="text-muted text-sm mt-1">
          Manage free credits, pricing, credit packages, and manual grants.
        </p>
      </div>

      {/* Section 1: Settings */}
      <div className="bg-white border border-border rounded-2xl p-6 shadow-sm mb-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-display font-bold text-base text-dark">
              Pricing Settings
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Configure monthly free credits and instance cost.
            </p>
          </div>
          <button
            onClick={saveSettings}
            disabled={settingsSaving}
            className="bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm px-6 py-2 transition-all duration-300 disabled:opacity-50"
          >
            {settingsSaving ? "Saving..." : "Save Settings"}
          </button>
        </div>

        {settingsError && (
          <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-xl p-3 mb-4">
            {settingsError}
          </div>
        )}

        {settingsSaved && (
          <div className="bg-brand-green/10 border border-brand-green/20 text-brand-green text-sm rounded-xl p-3 mb-4">
            Settings saved successfully.
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-muted block mb-1">
              Monthly Free Credits (USD)
            </label>
            <input
              type="number"
              value={settings["MONTHLY_FREE_CREDITS"] || ""}
              onChange={(e) =>
                handleSettingChange("MONTHLY_FREE_CREDITS", e.target.value)
              }
              placeholder="0"
              className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
            />
            <p className="text-xs text-muted mt-1">
              Credits given to each user monthly at no cost.
            </p>
          </div>
          <div>
            <label className="text-xs text-muted block mb-1">
              Instance Cost (USD)
            </label>
            <input
              type="number"
              value={settings["INSTANCE_COST_USD"] || ""}
              onChange={(e) =>
                handleSettingChange("INSTANCE_COST_USD", e.target.value)
              }
              placeholder="15"
              className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
            />
            <p className="text-xs text-muted mt-1">
              Cost per instance spawn in USD.
            </p>
          </div>
        </div>
      </div>

      {/* Section 2: Credit Packages */}
      <div className="bg-white border border-border rounded-2xl overflow-hidden shadow-sm mb-6">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div>
            <h2 className="font-display font-bold text-base text-dark">
              Credit Packages
            </h2>
            <p className="text-xs text-muted mt-0.5">
              {packages.length} package{packages.length !== 1 ? "s" : ""}{" "}
              configured
            </p>
          </div>
          <button
            onClick={openAddPackage}
            className="bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm px-6 py-2 transition-all duration-300"
          >
            + Add Package
          </button>
        </div>

        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted text-xs uppercase tracking-wider">
              <th className="px-5 py-3">Name</th>
              <th className="px-5 py-3">Price (USD)</th>
              <th className="px-5 py-3">Credits</th>
              <th className="px-5 py-3">Enabled</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {packages.map((pkg) => (
              <tr
                key={pkg.id}
                className="border-b border-border last:border-0 hover:bg-light-gray transition-colors"
              >
                <td className="px-5 py-3.5">
                  <div>
                    <span className="text-dark font-medium">{pkg.name}</span>
                    {pkg.description && (
                      <p className="text-xs text-muted mt-0.5">
                        {pkg.description}
                      </p>
                    )}
                  </div>
                </td>
                <td className="px-5 py-3.5 text-dark">
                  ${Number(pkg.price_usd).toFixed(2)}
                </td>
                <td className="px-5 py-3.5 text-dark">
                  {Number(pkg.credits).toLocaleString()}
                </td>
                <td className="px-5 py-3.5">
                  {pkg.enabled ? (
                    <span className="inline-flex items-center gap-1.5 text-xs text-brand-green">
                      <span className="w-1.5 h-1.5 rounded-full bg-brand-green" />
                      Yes
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                      <span className="w-1.5 h-1.5 rounded-full bg-gray-400" />
                      No
                    </span>
                  )}
                </td>
                <td className="px-5 py-3.5 text-right">
                  <div className="flex items-center justify-end gap-2">
                    <button
                      onClick={() => openEditPackage(pkg)}
                      className="text-xs px-3 py-1.5 rounded-full text-muted hover:text-dark hover:bg-light-gray transition-colors"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => deletePackage(pkg)}
                      className="text-xs px-3 py-1.5 rounded-full text-red-500 hover:bg-red-50 transition-colors"
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {packages.length === 0 && (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-muted">
                  No credit packages configured yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Section 3: Grant Credits */}
      <div className="bg-white border border-border rounded-2xl p-6 shadow-sm">
        <h2 className="font-display font-bold text-base text-dark mb-1">
          Grant Credits
        </h2>
        <p className="text-xs text-muted mb-4">
          Manually add credits to a user's account.
        </p>

        {grantError && (
          <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-xl p-3 mb-4">
            {grantError}
          </div>
        )}

        {grantSuccess && (
          <div className="bg-brand-green/10 border border-brand-green/20 text-brand-green text-sm rounded-xl p-3 mb-4">
            {grantSuccess}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
          <div>
            <label className="text-xs text-muted block mb-1">
              Wallet Address
            </label>
            <input
              type="text"
              value={grantWallet}
              onChange={(e) => setGrantWallet(e.target.value)}
              placeholder="0x..."
              className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
            />
          </div>
          <div>
            <label className="text-xs text-muted block mb-1">
              Amount (USD)
            </label>
            <input
              type="number"
              value={grantAmount}
              onChange={(e) => setGrantAmount(e.target.value)}
              placeholder="10.00"
              min="0"
              step="0.01"
              className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
            />
          </div>
          <div>
            <label className="text-xs text-muted block mb-1">
              Description (optional)
            </label>
            <input
              type="text"
              value={grantDescription}
              onChange={(e) => setGrantDescription(e.target.value)}
              placeholder="Promotional credit"
              className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
            />
          </div>
        </div>

        <button
          onClick={handleGrant}
          disabled={grantLoading}
          className="bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm px-6 py-2 transition-all duration-300 disabled:opacity-50"
        >
          {grantLoading ? "Granting..." : "Grant Credits"}
        </button>
      </div>

      {/* Credit Package Modal */}
      {showPackageModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-border rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
            <h2 className="font-display font-bold text-lg text-dark mb-4">
              {editingPackageId ? "Edit Package" : "Add Credit Package"}
            </h2>

            {packageError && (
              <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-xl p-3 mb-4">
                {packageError}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="text-xs text-muted block mb-1">
                  Package Name
                </label>
                <input
                  type="text"
                  value={packageForm.name}
                  onChange={(e) =>
                    setPackageForm({ ...packageForm, name: e.target.value })
                  }
                  placeholder="Starter Pack"
                  className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted block mb-1">
                    Price (USD)
                  </label>
                  <input
                    type="number"
                    value={packageForm.price_usd || ""}
                    onChange={(e) =>
                      setPackageForm({
                        ...packageForm,
                        price_usd: Number(e.target.value),
                      })
                    }
                    placeholder="9.99"
                    min="0"
                    step="0.01"
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted block mb-1">
                    Credits
                  </label>
                  <input
                    type="number"
                    value={packageForm.credits || ""}
                    onChange={(e) =>
                      setPackageForm({
                        ...packageForm,
                        credits: Number(e.target.value),
                      })
                    }
                    placeholder="100"
                    min="0"
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-muted block mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={packageForm.description}
                  onChange={(e) =>
                    setPackageForm({
                      ...packageForm,
                      description: e.target.value,
                    })
                  }
                  placeholder="Great for getting started"
                  className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
                />
              </div>

              <div>
                <label className="text-xs text-muted block mb-1">
                  Sort Order
                </label>
                <input
                  type="number"
                  value={packageForm.sort_order}
                  onChange={(e) =>
                    setPackageForm({
                      ...packageForm,
                      sort_order: Number(e.target.value),
                    })
                  }
                  placeholder="0"
                  className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
                />
                <p className="text-xs text-muted mt-1">
                  Lower numbers appear first.
                </p>
              </div>

              <div className="border-t border-border pt-3">
                <label className="flex items-center gap-3 cursor-pointer">
                  <button
                    type="button"
                    onClick={() =>
                      setPackageForm({
                        ...packageForm,
                        enabled: !packageForm.enabled,
                      })
                    }
                    className={`w-9 h-5 rounded-full transition-colors relative ${
                      packageForm.enabled ? "bg-highlight" : "bg-border"
                    }`}
                  >
                    <span
                      className={`block w-3.5 h-3.5 rounded-full bg-white absolute top-[3px] transition-transform ${
                        packageForm.enabled
                          ? "translate-x-[18px]"
                          : "translate-x-[3px]"
                      }`}
                    />
                  </button>
                  <span className="text-sm text-dark">Enabled</span>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setShowPackageModal(false)}
                className="px-4 py-2 text-sm text-muted hover:text-dark transition-all duration-300"
              >
                Cancel
              </button>
              <button
                onClick={savePackage}
                disabled={packageSaving}
                className="bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm px-6 py-2 transition-all duration-300 disabled:opacity-50"
              >
                {packageSaving
                  ? "Saving..."
                  : editingPackageId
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
