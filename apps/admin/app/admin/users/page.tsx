"use client";

import { useState, useEffect } from "react";
import { adminApi } from "@/lib/admin-api";
import Link from "next/link";
import ConfirmDialog from "@/components/ConfirmDialog";

export default function UsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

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
    loadUsers();
  }, []);

  const loadUsers = async () => {
    try {
      const data = await adminApi.getUsers();
      setUsers(data);
    } catch (err) {
      console.error("Failed to load users:", err);
    } finally {
      setLoading(false);
    }
  };

  const toggleBlock = async (user: any) => {
    const isBlocked = !!user.blocked_at;

    setConfirmDialog({
      open: true,
      title: isBlocked ? "Unblock User" : "Block User",
      message: `Are you sure you want to ${isBlocked ? "unblock" : "block"} this user?`,
      variant: isBlocked ? "default" : "danger",
      confirmLabel: isBlocked ? "Unblock" : "Block",
      onConfirm: async () => {
        setActionLoading(user.id);
        try {
          await adminApi.blockUser(user.id, !isBlocked);
          await loadUsers();
        } catch (err) {
          setConfirmDialog({
            open: true,
            title: "Error",
            message: "Failed: " + (err as Error).message,
            onConfirm: () => {},
            showCancel: false,
            confirmLabel: "OK",
          });
        } finally {
          setActionLoading(null);
        }
      },
    });
  };

  const filtered = users.filter(
    (u) =>
      search === "" ||
      u.wallet_address?.toLowerCase().includes(search.toLowerCase()),
  );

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
          <h1 className="font-display font-bold text-2xl text-dark">Users</h1>
          <p className="text-muted text-sm mt-1">{users.length} total users</p>
        </div>
        <input
          type="text"
          placeholder="Search by wallet..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted w-64 focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
        />
      </div>

      <div className="bg-white border border-border rounded-2xl overflow-hidden shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted text-xs uppercase tracking-wider">
              <th className="px-5 py-3">Wallet</th>
              <th className="px-5 py-3">Balance</th>
              <th className="px-5 py-3">Instances</th>
              <th className="px-5 py-3">Credits (Free)</th>
              <th className="px-5 py-3">Credits (Addon)</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3">Joined</th>
              <th className="px-5 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((user) => {
              const totalCredits = Number(user.credits ?? 0);
              const freeLimit = 500; // $5.00
              const freeLeft = Math.min(totalCredits, freeLimit);
              const addonCredits = Math.max(0, totalCredits - freeLimit);

              return (
                <tr
                  key={user.id}
                  className="border-b border-border last:border-0 hover:bg-light-gray transition-colors"
                >
                  <td className="px-5 py-3.5">
                    <Link
                      href={`/admin/users/${user.id}`}
                      className="font-mono text-xs text-dark hover:text-highlight transition-colors"
                    >
                      {user.wallet_address?.slice(0, 6)}...
                      {user.wallet_address?.slice(-4)}
                    </Link>
                  </td>
                  <td className="px-5 py-3.5 text-dark font-medium">
                    ${Number(user.balance ?? 0).toFixed(2)}
                  </td>
                  <td className="px-5 py-3.5 text-dark">
                    {user.instance_count ?? 0}
                  </td>
                  <td className="px-5 py-3.5 text-dark font-mono text-xs">
                    ${(freeLeft / 100).toFixed(2)}
                  </td>
                  <td className="px-5 py-3.5 text-dark font-mono text-xs">
                    ${(addonCredits / 100).toFixed(2)}
                  </td>
                  <td className="px-5 py-3.5">
                    {user.blocked_at ? (
                      <span className="inline-flex items-center gap-1.5 text-xs text-red-600">
                        <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                        Blocked
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs text-emerald-600">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Active
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-muted text-xs">
                    {user.created_at
                      ? new Date(user.created_at).toLocaleDateString()
                      : "-"}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      onClick={() => toggleBlock(user)}
                      disabled={actionLoading === user.id}
                      className={`text-xs px-3 py-1.5 rounded-full font-bold transition-colors disabled:opacity-50 ${
                        user.blocked_at
                          ? "bg-emerald-50 text-emerald-600 hover:bg-emerald-100"
                          : "bg-red-50 text-red-600 hover:bg-red-100"
                      }`}
                    >
                      {actionLoading === user.id
                        ? "..."
                        : user.blocked_at
                          ? "Unblock"
                          : "Block"}
                    </button>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-8 text-center text-muted">
                  {search ? "No users match your search." : "No users yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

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
