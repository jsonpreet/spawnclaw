"use client";

import { useState, useEffect } from "react";
import { adminApi } from "@/lib/admin-api";
import ConfirmDialog from "@/components/ConfirmDialog";

interface Coupon {
  id: string;
  code: string;
  type: "percent" | "fixed";
  value: number;
  applies_to: "instances" | "credits" | "both";
  max_uses: number | null;
  used_count: number;
  min_purchase: number;
  valid_from: string;
  valid_until: string | null;
  enabled: boolean;
  created_at: string;
}

interface CouponForm {
  code: string;
  type: "percent" | "fixed";
  value: number;
  applies_to: "instances" | "credits" | "both";
  max_uses: string;
  min_purchase: number;
  valid_from: string;
  valid_until: string;
  enabled: boolean;
}

const emptyCouponForm: CouponForm = {
  code: "",
  type: "percent",
  value: 0,
  applies_to: "both",
  max_uses: "",
  min_purchase: 0,
  valid_from: new Date().toISOString().split("T")[0],
  valid_until: "",
  enabled: true,
};

export default function CouponsPage() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CouponForm>(emptyCouponForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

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
    loadCoupons();
  }, []);

  const loadCoupons = async () => {
    try {
      const data = await adminApi.getCoupons();
      setCoupons(data);
    } catch (err) {
      console.error("Failed to load coupons:", err);
    } finally {
      setLoading(false);
    }
  };

  const openAddCoupon = () => {
    setForm(emptyCouponForm);
    setEditingId(null);
    setError("");
    setShowModal(true);
  };

  const openEditCoupon = (coupon: Coupon) => {
    setForm({
      code: coupon.code,
      type: coupon.type,
      value: coupon.value,
      applies_to: coupon.applies_to,
      max_uses: coupon.max_uses !== null ? String(coupon.max_uses) : "",
      min_purchase: coupon.min_purchase || 0,
      valid_from: coupon.valid_from ? coupon.valid_from.split("T")[0] : "",
      valid_until: coupon.valid_until ? coupon.valid_until.split("T")[0] : "",
      enabled: coupon.enabled,
    });
    setEditingId(coupon.id);
    setError("");
    setShowModal(true);
  };

  const saveCoupon = async () => {
    if (!form.code.trim()) {
      setError("Coupon code is required.");
      return;
    }
    if (form.value <= 0) {
      setError("Value must be greater than 0.");
      return;
    }
    if (form.type === "percent" && form.value > 100) {
      setError("Percentage value cannot exceed 100.");
      return;
    }
    if (!form.valid_from) {
      setError("Valid from date is required.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const payload = {
        code: form.code.toUpperCase().trim(),
        type: form.type,
        value: form.value,
        applies_to: form.applies_to,
        max_uses: form.max_uses ? Number(form.max_uses) : null,
        min_purchase: form.min_purchase,
        valid_from: form.valid_from,
        valid_until: form.valid_until || null,
        enabled: form.enabled,
      };

      if (editingId) {
        await adminApi.updateCoupon(editingId, payload);
      } else {
        await adminApi.createCoupon(payload);
      }
      setShowModal(false);
      await loadCoupons();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const deleteCoupon = async (coupon: Coupon) => {
    setConfirmDialog({
      open: true,
      title: "Delete Coupon",
      message: `Are you sure you want to delete coupon "${coupon.code}"? This cannot be undone.`,
      variant: "danger",
      confirmLabel: "Delete",
      onConfirm: async () => {
        try {
          await adminApi.deleteCoupon(coupon.id);
          await loadCoupons();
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

  const getCouponStatus = (
    coupon: Coupon,
  ): { label: string; className: string } => {
    if (!coupon.enabled) {
      return { label: "Disabled", className: "text-muted" };
    }
    if (coupon.valid_until && new Date(coupon.valid_until) < new Date()) {
      return { label: "Expired", className: "text-red-600" };
    }
    if (coupon.max_uses !== null && coupon.used_count >= coupon.max_uses) {
      return { label: "Exhausted", className: "text-red-600" };
    }
    return { label: "Active", className: "text-brand-green" };
  };

  const getStatusDot = (coupon: Coupon): string => {
    const status = getCouponStatus(coupon);
    if (status.label === "Active") return "bg-brand-green";
    if (status.label === "Disabled") return "bg-gray-400";
    return "bg-red-500";
  };

  const formatUsage = (coupon: Coupon): string => {
    const used = coupon.used_count || 0;
    if (coupon.max_uses === null || coupon.max_uses === undefined) {
      return `${used} / \u221E`;
    }
    return `${used} / ${coupon.max_uses}`;
  };

  const formatAppliesTo = (value: string): string => {
    switch (value) {
      case "instances":
        return "Instances";
      case "credits":
        return "Credits";
      case "both":
        return "Both";
      default:
        return value;
    }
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
          <h1 className="font-display font-bold text-2xl text-dark">Coupons</h1>
          <p className="text-muted text-sm mt-1">
            {coupons.length} coupon{coupons.length !== 1 ? "s" : ""} configured
          </p>
        </div>
        <button
          onClick={openAddCoupon}
          className="bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm px-6 py-2 transition-all duration-300"
        >
          + Create Coupon
        </button>
      </div>

      {/* Coupons Table */}
      <div className="bg-white border border-border rounded-2xl overflow-hidden shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted text-xs uppercase tracking-wider">
              <th className="px-5 py-3">Code</th>
              <th className="px-5 py-3">Type</th>
              <th className="px-5 py-3">Value</th>
              <th className="px-5 py-3">Applies To</th>
              <th className="px-5 py-3">Usage</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3">Created</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {coupons.map((coupon) => {
              const status = getCouponStatus(coupon);
              return (
                <tr
                  key={coupon.id}
                  className="border-b border-border last:border-0 hover:bg-light-gray transition-colors"
                >
                  <td className="px-5 py-3.5">
                    <span className="font-mono text-xs font-bold text-dark bg-light-gray px-2 py-1 rounded-md">
                      {coupon.code}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-dark capitalize">
                    {coupon.type}
                  </td>
                  <td className="px-5 py-3.5 text-dark">
                    {coupon.type === "percent"
                      ? `${coupon.value}%`
                      : `$${Number(coupon.value).toFixed(2)}`}
                  </td>
                  <td className="px-5 py-3.5 text-dark">
                    {formatAppliesTo(coupon.applies_to)}
                  </td>
                  <td className="px-5 py-3.5 text-dark font-mono text-xs">
                    {formatUsage(coupon)}
                  </td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs ${status.className}`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${getStatusDot(coupon)}`}
                      />
                      {status.label}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-muted text-xs">
                    {coupon.created_at
                      ? new Date(coupon.created_at).toLocaleDateString()
                      : "-"}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => openEditCoupon(coupon)}
                        className="text-xs px-3 py-1.5 rounded-full text-muted hover:text-dark hover:bg-light-gray transition-colors"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => deleteCoupon(coupon)}
                        className="text-xs px-3 py-1.5 rounded-full text-red-500 hover:bg-red-50 transition-colors"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {coupons.length === 0 && (
              <tr>
                <td colSpan={8} className="px-5 py-8 text-center text-muted">
                  No coupons created yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Coupon Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-border rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
            <h2 className="font-display font-bold text-lg text-dark mb-4">
              {editingId ? "Edit Coupon" : "Create Coupon"}
            </h2>

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-xl p-3 mb-4">
                {error}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="text-xs text-muted block mb-1">
                  Coupon Code
                </label>
                <input
                  type="text"
                  value={form.code}
                  onChange={(e) =>
                    setForm({ ...form, code: e.target.value.toUpperCase() })
                  }
                  placeholder="SUMMER25"
                  className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight font-mono uppercase"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted block mb-1">Type</label>
                  <select
                    value={form.type}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        type: e.target.value as "percent" | "fixed",
                      })
                    }
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
                  >
                    <option value="percent">Percentage (%)</option>
                    <option value="fixed">Fixed ($)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-muted block mb-1">
                    Value {form.type === "percent" ? "(%)" : "(USD)"}
                  </label>
                  <input
                    type="number"
                    value={form.value || ""}
                    onChange={(e) =>
                      setForm({ ...form, value: Number(e.target.value) })
                    }
                    placeholder={form.type === "percent" ? "25" : "5.00"}
                    min="0"
                    step={form.type === "percent" ? "1" : "0.01"}
                    max={form.type === "percent" ? "100" : undefined}
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-muted block mb-1">
                  Applies To
                </label>
                <select
                  value={form.applies_to}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      applies_to: e.target.value as
                        | "instances"
                        | "credits"
                        | "both",
                    })
                  }
                  className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
                >
                  <option value="both">Both (Instances & Credits)</option>
                  <option value="instances">Instances Only</option>
                  <option value="credits">Credits Only</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted block mb-1">
                    Max Uses (optional)
                  </label>
                  <input
                    type="number"
                    value={form.max_uses}
                    onChange={(e) =>
                      setForm({ ...form, max_uses: e.target.value })
                    }
                    placeholder="Unlimited"
                    min="0"
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
                  />
                  <p className="text-xs text-muted mt-1">
                    Leave empty for unlimited.
                  </p>
                </div>
                <div>
                  <label className="text-xs text-muted block mb-1">
                    Min Purchase (USD)
                  </label>
                  <input
                    type="number"
                    value={form.min_purchase || ""}
                    onChange={(e) =>
                      setForm({ ...form, min_purchase: Number(e.target.value) })
                    }
                    placeholder="0"
                    min="0"
                    step="0.01"
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
                  />
                  <p className="text-xs text-muted mt-1">
                    Minimum order amount to apply.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted block mb-1">
                    Valid From
                  </label>
                  <input
                    type="date"
                    value={form.valid_from}
                    onChange={(e) =>
                      setForm({ ...form, valid_from: e.target.value })
                    }
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted block mb-1">
                    Valid Until (optional)
                  </label>
                  <input
                    type="date"
                    value={form.valid_until}
                    onChange={(e) =>
                      setForm({ ...form, valid_until: e.target.value })
                    }
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
                  />
                  <p className="text-xs text-muted mt-1">
                    Leave empty for no expiry.
                  </p>
                </div>
              </div>

              <div className="border-t border-border pt-3">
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
                  <span className="text-sm text-dark">Enabled</span>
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
                onClick={saveCoupon}
                disabled={saving}
                className="bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm px-6 py-2 transition-all duration-300 disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Save Changes"
                    : "Create Coupon"}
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
