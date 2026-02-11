"use client";

import { useState, useEffect } from "react";
import { apiClient } from "@/lib/api";
import ConfirmDialog from "./ConfirmDialog";

interface TelegramPairingRequest {
  id: string;
  code: string;
  createdAt: string;
  lastSeenAt: string;
  meta?: {
    username?: string;
    firstName?: string;
    lastName?: string;
  };
}

interface WhatsAppStatus {
  connected: boolean;
  phoneNumber?: string | null;
  jid?: string | null;
}

interface ChannelSettingsProps {
  instanceId: string;
  channel: string;
  channelConfig: Record<string, any>;
  instanceStatus: string;
  onUpdate?: () => void;
}

// Get the spawn agent secret from environment
const SPAWN_AGENT_SECRET = process.env.NEXT_PUBLIC_SPAWNCLAW_SECRET || "";

export default function ChannelSettings({
  instanceId,
  channel,
  channelConfig,
  instanceStatus,
  onUpdate,
}: ChannelSettingsProps) {
  const [activeTab, setActiveTab] = useState<"telegram" | "whatsapp">(
    "telegram",
  );

  // Telegram state
  const [telegramRequests, setTelegramRequests] = useState<
    TelegramPairingRequest[]
  >([]);
  const [telegramLoading, setTelegramLoading] = useState(false);
  const [approving, setApproving] = useState<string | null>(null);

  // WhatsApp state
  const [whatsappStatus, setWhatsappStatus] = useState<WhatsAppStatus | null>(
    null,
  );
  const [whatsappQr, setWhatsappQr] = useState<string | null>(null);
  const [whatsappLoading, setWhatsappLoading] = useState(false);
  const [generatingQr, setGeneratingQr] = useState(false);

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

  const isTelegramOpenMode =
    channelConfig.TELEGRAM_ALLOW_ALL === "true" ||
    channelConfig.TELEGRAM_ALLOW_ALL === true ||
    channelConfig.telegram_allow_all === "true" ||
    channelConfig.telegram_allow_all === true;

  useEffect(() => {
    if (instanceStatus !== "running") return;

    if (activeTab === "telegram" && !isTelegramOpenMode) {
      loadTelegramPairingRequests();
    } else if (activeTab === "whatsapp") {
      loadWhatsAppStatus();
    }
  }, [activeTab, instanceId, instanceStatus, isTelegramOpenMode]);

  const loadTelegramPairingRequests = async () => {
    try {
      setTelegramLoading(true);
      const data = await apiClient.getTelegramPairingRequests(instanceId);
      setTelegramRequests(data.requests || []);
    } catch (error) {
      console.warn("Failed to load Telegram pairing requests:", error);
    } finally {
      setTelegramLoading(false);
    }
  };

  const approveTelegramPairing = async (
    code: string,
    notify: boolean = false,
  ) => {
    try {
      setApproving(code);
      await apiClient.approveTelegramPairing(instanceId, code, notify);
      await loadTelegramPairingRequests();
      onUpdate?.();
    } catch (error) {
      setConfirmDialog({
        open: true,
        title: "Error",
        message: `Failed to approve: ${(error as Error).message}`,
        onConfirm: () => {},
        showCancel: false,
        confirmLabel: "OK",
      });
    } finally {
      setApproving(null);
    }
  };

  const loadWhatsAppStatus = async () => {
    try {
      setWhatsappLoading(true);
      const data = await apiClient.getWhatsAppStatus(instanceId);
      setWhatsappStatus(data);
    } catch (error) {
      console.warn("Failed to load WhatsApp status:", error);
    } finally {
      setWhatsappLoading(false);
    }
  };

  const generateWhatsAppQr = async (force: boolean = false) => {
    try {
      setGeneratingQr(true);
      setWhatsappQr(null);
      const data = await apiClient.generateWhatsAppQR(instanceId, force);

      if (data.qrDataUrl) {
        setWhatsappQr(data.qrDataUrl);
        // Poll for connection status
        const pollInterval = setInterval(async () => {
          await loadWhatsAppStatus();
          if (whatsappStatus?.connected) {
            clearInterval(pollInterval);
            setWhatsappQr(null);
            onUpdate?.();
          }
        }, 3000);

        // Stop polling after 3 minutes
        setTimeout(() => clearInterval(pollInterval), 180000);
      } else {
        setConfirmDialog({
          open: true,
          title: "WhatsApp Status",
          message: data.message || "WhatsApp is already connected",
          onConfirm: () => {},
          showCancel: false,
          confirmLabel: "OK",
        });
      }
    } catch (error) {
      setConfirmDialog({
        open: true,
        title: "Error",
        message: `Failed to generate QR: ${(error as Error).message}`,
        onConfirm: () => {},
        showCancel: false,
        confirmLabel: "OK",
      });
    } finally {
      setGeneratingQr(false);
    }
  };

  const formatTimeAgo = (dateString: string) => {
    const seconds = Math.floor(
      (Date.now() - new Date(dateString).getTime()) / 1000,
    );
    if (seconds < 60) return `${seconds}s ago`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  return (
    <div className="card bg-white">
      <div className="mb-6">
        <h3 className="text-lg font-semibold mb-4 text-dark">Channel Config</h3>
        <div className="space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted">Type</span>
            <span className="text-dark capitalize font-medium">{channel}</span>
          </div>
          {Object.entries(channelConfig).map(([key, value]) => (
            <div key={key} className="flex items-start justify-between text-sm">
              <span className="text-muted capitalize shrink-0">
                {key.replace(/_/g, " ")}
              </span>
              <span className="text-dark font-mono text-xs text-right ml-4 break-all">
                {String(value).length > 25
                  ? String(value).slice(0, 15) + "..." + String(value).slice(-8)
                  : String(value)}
              </span>
            </div>
          ))}
          {instanceStatus === "running" && channel === "telegram" && (
            <div className="flex items-center gap-2 text-sm mt-2">
              <span className="w-2 h-2 bg-emerald-500 rounded-full" />
              <span className="text-emerald-600 font-medium">Connected</span>
            </div>
          )}
        </div>
      </div>

      <div className="h-px bg-border w-full mb-6" />

      {instanceStatus === "running" ? (
        <>
          {/* Tabs */}
          <div className="flex gap-2 mb-6 border-b border-border">
            <button
              onClick={() => setActiveTab("telegram")}
              className={`px-4 py-2 font-medium transition-colors ${
                activeTab === "telegram"
                  ? "text-primary border-b-2 border-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Telegram
            </button>
            <button
              onClick={() => setActiveTab("whatsapp")}
              className={`px-4 py-2 font-medium transition-colors ${
                activeTab === "whatsapp"
                  ? "text-primary border-b-2 border-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              WhatsApp
            </button>
          </div>

          {/* Telegram Tab */}
          {activeTab === "telegram" && (
            <div>
              {isTelegramOpenMode ? (
                <div className="text-center py-10 px-6 bg-emerald-50/30 rounded-xl border border-emerald-100/50">
                  <div className="w-14 h-14 bg-emerald-100/50 rounded-full flex items-center justify-center mx-auto mb-4">
                    <svg
                      className="w-7 h-7 text-emerald-600"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2.5}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z"
                      />
                    </svg>
                  </div>
                  <h4 className="font-bold text-emerald-900 text-base mb-1.5">
                    Open Mode Enabled
                  </h4>
                  <p className="text-sm text-emerald-700/80 max-w-sm mx-auto leading-relaxed">
                    This instance is configured in <strong>Open Mode</strong>.
                    Anyone who messages your Telegram bot can use the AI without
                    needing a pairing code.
                  </p>
                </div>
              ) : (
                <>
                  <div className="mb-4">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="font-medium">Pending Pairing Requests</h4>
                      <button
                        onClick={loadTelegramPairingRequests}
                        disabled={telegramLoading}
                        className="text-xs text-highlight hover:underline uppercase tracking-wider font-bold flex items-center gap-1"
                      >
                        {telegramLoading && (
                          <span className="w-2.5 h-2.5 border border-highlight border-t-transparent rounded-full animate-spin" />
                        )}
                        Refresh
                      </button>
                    </div>
                    <p className="text-sm text-muted-foreground mb-2">
                      Users who message your bot get a pairing code from the
                      bot. Their request (with that code) appears here for you
                      to approve.
                    </p>
                    <p className="text-xs text-muted-foreground">
                      There is no code to copy in advance. Share your bot’s link
                      or @username with users; when they message the bot, the
                      bot gives them a code and their request shows up below.
                    </p>
                  </div>

                  {telegramLoading && telegramRequests.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      Loading...
                    </div>
                  ) : telegramRequests.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <p className="font-medium text-foreground">
                        No pending pairing requests
                      </p>
                      <p className="text-sm mt-2">
                        When someone messages your Telegram bot, the bot will
                        reply with a pairing code and their request will appear
                        here. You then click Approve to allow them access.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {telegramRequests.map((request) => (
                        <div
                          key={request.code}
                          className="flex items-center justify-between p-4 border border-border rounded-lg hover:bg-accent/50 transition-colors"
                        >
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              {request.meta?.username && (
                                <span className="font-medium">
                                  @{request.meta.username}
                                </span>
                              )}
                              {request.meta?.firstName && (
                                <span className="text-muted-foreground">
                                  ({request.meta.firstName}{" "}
                                  {request.meta.lastName || ""})
                                </span>
                              )}
                            </div>
                            <div className="text-sm text-muted-foreground space-y-0.5">
                              <div>
                                User ID:{" "}
                                <span className="font-mono">{request.id}</span>
                              </div>
                              <div>
                                Code:{" "}
                                <span className="font-mono font-semibold text-foreground">
                                  {request.code}
                                </span>
                              </div>
                              <div>
                                Requested: {formatTimeAgo(request.createdAt)}
                              </div>
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <button
                              onClick={() =>
                                approveTelegramPairing(request.code, true)
                              }
                              disabled={approving === request.code}
                              className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 disabled:opacity-50 text-sm font-medium"
                            >
                              {approving === request.code
                                ? "Approving..."
                                : "Approve & Notify"}
                            </button>
                            <button
                              onClick={() =>
                                approveTelegramPairing(request.code, false)
                              }
                              disabled={approving === request.code}
                              className="px-4 py-2 border border-border rounded-md hover:bg-accent text-sm font-medium"
                            >
                              Approve
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* WhatsApp Tab */}
          {activeTab === "whatsapp" && (
            <div>
              <div className="mb-4">
                <h4 className="font-medium mb-2">WhatsApp Connection</h4>
                <p className="text-sm text-muted-foreground mb-4">
                  Scan the QR code with WhatsApp to link your account
                </p>
              </div>

              {whatsappLoading ? (
                <div className="text-center py-8 text-muted-foreground">
                  Loading...
                </div>
              ) : whatsappStatus?.connected ? (
                <div className="space-y-4">
                  <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="w-2 h-2 bg-emerald-500 rounded-full" />
                      <span className="font-medium text-emerald-900">
                        Connected
                      </span>
                    </div>
                    {whatsappStatus.phoneNumber && (
                      <p className="text-sm text-emerald-700">
                        Phone: {whatsappStatus.phoneNumber}
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() => generateWhatsAppQr(true)}
                    disabled={generatingQr}
                    className="px-4 py-2 border border-border rounded-md hover:bg-accent"
                  >
                    Generate New QR (Relink)
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {whatsappQr ? (
                    <div className="space-y-4">
                      <div className="p-6 bg-white border border-border rounded-lg text-center">
                        <img
                          src={whatsappQr}
                          alt="WhatsApp QR Code"
                          className="mx-auto mb-4 w-64 h-64"
                        />
                        <p className="text-sm text-muted-foreground">
                          1. Open WhatsApp on your phone
                          <br />
                          2. Go to Settings → Linked Devices
                          <br />
                          3. Tap "Link a Device" and scan this code
                        </p>
                      </div>
                      <p className="text-xs text-center text-muted-foreground">
                        Waiting for connection... (QR expires in 3 minutes)
                      </p>
                    </div>
                  ) : (
                    <div className="text-center py-8">
                      <button
                        onClick={() => generateWhatsAppQr(false)}
                        disabled={generatingQr}
                        className="px-6 py-3 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 disabled:opacity-50 font-medium"
                      >
                        {generatingQr ? "Generating QR..." : "Generate QR Code"}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="text-center py-4">
          <p className="text-sm text-muted italic">
            Start the instance to manage channel pairings.
          </p>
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
