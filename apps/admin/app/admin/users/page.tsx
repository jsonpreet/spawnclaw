'use client';

import { useState, useEffect } from 'react';
import { adminApi } from '@/lib/admin-api';

export default function UsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    try {
      const data = await adminApi.getUsers();
      setUsers(data);
    } catch (err) {
      console.error('Failed to load users:', err);
    } finally {
      setLoading(false);
    }
  };

  const toggleBlock = async (user: any) => {
    const isBlocked = !!user.blocked_at;
    const reason = !isBlocked ? prompt('Block reason (optional):') : undefined;
    if (!isBlocked && reason === null) return; // cancelled prompt

    setActionLoading(user.id);
    try {
      await adminApi.blockUser(user.id, !isBlocked, reason || undefined);
      await loadUsers();
    } catch (err) {
      alert('Failed: ' + (err as Error).message);
    } finally {
      setActionLoading(null);
    }
  };

  const filtered = users.filter((u) =>
    search === '' || u.wallet_address?.toLowerCase().includes(search.toLowerCase())
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-6 h-6 border-2 border-red-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display font-bold text-2xl">Users</h1>
          <p className="text-gray-400 text-sm mt-1">{users.length} total users</p>
        </div>
        <input
          type="text"
          placeholder="Search by wallet..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="bg-[#12121a] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 w-64 focus:outline-none focus:border-red-600"
        />
      </div>

      <div className="bg-[#12121a] border border-[#2a2a3a] rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#2a2a3a] text-left text-gray-400 text-xs uppercase tracking-wider">
              <th className="px-5 py-3">Wallet</th>
              <th className="px-5 py-3">Balance</th>
              <th className="px-5 py-3">Instances</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3">Joined</th>
              <th className="px-5 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((user) => (
              <tr key={user.id} className="border-b border-[#2a2a3a] last:border-0 hover:bg-white/[0.02]">
                <td className="px-5 py-3.5">
                  <span className="font-mono text-xs">
                    {user.wallet_address?.slice(0, 6)}...{user.wallet_address?.slice(-4)}
                  </span>
                </td>
                <td className="px-5 py-3.5">${Number(user.balance ?? 0).toFixed(2)}</td>
                <td className="px-5 py-3.5">{user.instance_count ?? 0}</td>
                <td className="px-5 py-3.5">
                  {user.blocked_at ? (
                    <span className="inline-flex items-center gap-1.5 text-xs">
                      <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                      Blocked
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Active
                    </span>
                  )}
                </td>
                <td className="px-5 py-3.5 text-gray-400 text-xs">
                  {user.created_at ? new Date(user.created_at).toLocaleDateString() : '-'}
                </td>
                <td className="px-5 py-3.5 text-right">
                  <button
                    onClick={() => toggleBlock(user)}
                    disabled={actionLoading === user.id}
                    className={`text-xs px-3 py-1.5 rounded-md font-medium transition-colors disabled:opacity-50 ${
                      user.blocked_at
                        ? 'bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20'
                        : 'bg-red-500/10 text-red-400 hover:bg-red-500/20'
                    }`}
                  >
                    {actionLoading === user.id ? '...' : user.blocked_at ? 'Unblock' : 'Block'}
                  </button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-8 text-center text-gray-400">
                  {search ? 'No users match your search.' : 'No users yet.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
