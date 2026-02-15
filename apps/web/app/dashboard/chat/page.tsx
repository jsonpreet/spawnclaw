"use client";

import { useState, useEffect, useRef } from "react";
import { useWallet } from "@/components/WalletProvider";
import { apiClient, Instance } from "@/lib/api";
import { GatewayClient } from "@/lib/gateway-client";

interface Message {
  id: string;
  text: string;
  sender: "user" | "agent";
  timestamp: number;
}

export default function ChatPage() {
  const { address, isConnected } = useWallet();
  const [instances, setInstances] = useState<Instance[]>([]);
  const [selectedInstance, setSelectedInstance] = useState<Instance | null>(
    null,
  );
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState("");
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [thinking, setThinking] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const gatewayClientRef = useRef<GatewayClient | null>(null);
  const sessionKeyRef = useRef<string>("default");

  useEffect(() => {
    if (isConnected && address) {
      apiClient.setToken(address);
      apiClient
        .getInstances()
        .then((data) => {
          const running = data.filter((i) => i.status === "running");
          setInstances(running);
          if (running.length > 0) {
            setSelectedInstance(running[0]);
          }
        })
        .finally(() => setLoading(false));
    }
  }, [isConnected, address]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!selectedInstance || !address) return;

    // Clean up previous connection
    if (gatewayClientRef.current) {
      gatewayClientRef.current.stop();
    }

    // Create new gateway client
    const endpoint =
      selectedInstance.gatewayEndpoint?.replace(/^http/, "ws") ||
      `ws://173.249.24.210:18790`;
    // Use gateway token as password for authentication
    const token = selectedInstance.gatewayToken || address;
    const wsUrl = `${endpoint}?token=${token}`;

    console.log("[Chat] Connecting to gateway:", wsUrl);

    const client = new GatewayClient(
      wsUrl,
      undefined,
      token, // use as password
      selectedInstance.id,
    );
    gatewayClientRef.current = client;

    client.connect(
      // onEvent
      (event, payload) => {
        console.log("[Chat] Gateway event:", event, payload);

        if (
          event === "chat.start" ||
          event === "chat.delta" ||
          event === "chat.final"
        ) {
          const data = payload as {
            runId?: string;
            message?: unknown;
            sessionKey?: string;
          };

          if (event === "chat.start") {
            setThinking(true);
          } else if (event === "chat.delta") {
            setMessages((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.sender === "agent") {
                const text =
                  typeof data.message === "string"
                    ? data.message
                    : JSON.stringify(data.message);
                return [
                  ...prev.slice(0, -1),
                  { ...last, text: last.text + text },
                ];
              }
              return [
                ...prev,
                {
                  id: `agent-${Date.now()}`,
                  text: "",
                  sender: "agent" as const,
                  timestamp: Date.now(),
                },
              ];
            });
          } else if (event === "chat.final") {
            setThinking(false);
            sessionKeyRef.current = data.sessionKey || "default";
          }
        }
      },
      // onClose
      (code, reason) => {
        console.log("[Chat] Gateway closed:", code, reason);
        setConnected(false);
        setMessages((prev) => [
          ...prev,
          {
            id: `system-${Date.now()}`,
            text: "Disconnected from agent",
            sender: "agent",
            timestamp: Date.now(),
          },
        ]);
      },
      // onHello
      (hello) => {
        console.log("[Chat] Gateway hello:", hello);
        setConnected(true);
        setMessages((prev) => [
          ...prev,
          {
            id: `system-${Date.now()}`,
            text: "Connected to agent",
            sender: "agent",
            timestamp: Date.now(),
          },
        ]);

        // Load chat history
        client
          .request("chat.history", {
            sessionKey: sessionKeyRef.current,
            limit: 50,
          })
          .then((res: unknown) => {
            const data = res as {
              messages?: Array<{ role: string; content: unknown }>;
            };
            if (data.messages) {
              const loaded: Message[] = data.messages.map((m, i) => ({
                id: `history-${i}`,
                text:
                  typeof m.content === "string"
                    ? m.content
                    : JSON.stringify(m.content),
                sender:
                  m.role === "user" ? ("user" as const) : ("agent" as const),
                timestamp: Date.now(),
              }));
              setMessages(loaded);
            }
          })
          .catch(console.error);
      },
    );

    return () => {
      client.stop();
    };
  }, [selectedInstance, address]);

  const sendMessage = async () => {
    if (!inputText.trim() || !gatewayClientRef.current || !connected) return;

    const text = inputText.trim();
    setInputText("");

    // Add user message
    setMessages((prev) => [
      ...prev,
      { id: `user-${Date.now()}`, text, sender: "user", timestamp: Date.now() },
    ]);

    try {
      await gatewayClientRef.current.request("chat.send", {
        sessionKey: sessionKeyRef.current,
        message: text,
        deliver: false,
      });
    } catch (err) {
      console.error("[Chat] Send error:", err);
      setMessages((prev) => [
        ...prev,
        {
          id: `error-${Date.now()}`,
          text: `Error: ${err}`,
          sender: "agent",
          timestamp: Date.now(),
        },
      ]);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-white">Loading...</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen bg-gray-900 text-white">
      <div className="p-4 border-b border-gray-700">
        <select
          className="bg-gray-800 text-white px-4 py-2 rounded"
          value={selectedInstance?.id || ""}
          onChange={(e) => {
            const inst = instances.find((i) => i.id === e.target.value);
            setSelectedInstance(inst || null);
            setMessages([]);
          }}
        >
          {instances.map((inst) => (
            <option key={inst.id} value={inst.id}>
              {inst.name || inst.id}
            </option>
          ))}
        </select>
        <span className="ml-4 text-sm text-gray-400">
          {connected ? "● Connected" : "○ Disconnected"}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.sender === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[70%] px-4 py-2 rounded-lg ${
                msg.sender === "user"
                  ? "bg-blue-600"
                  : msg.id.startsWith("system")
                    ? "bg-gray-700 text-gray-300"
                    : "bg-gray-800"
              }`}
            >
              {msg.text}
            </div>
          </div>
        ))}
        {thinking && (
          <div className="flex justify-start">
            <div className="bg-gray-800 px-4 py-2 rounded-lg text-gray-400">
              Thinking...
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="p-4 border-t border-gray-700 flex gap-2">
        <input
          type="text"
          className="flex-1 bg-gray-800 text-white px-4 py-2 rounded"
          placeholder="Type a message..."
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && sendMessage()}
          disabled={!connected}
        />
        <button
          className="bg-blue-600 px-4 py-2 rounded disabled:opacity-50"
          onClick={sendMessage}
          disabled={!connected || !inputText.trim()}
        >
          Send
        </button>
      </div>
    </div>
  );
}
