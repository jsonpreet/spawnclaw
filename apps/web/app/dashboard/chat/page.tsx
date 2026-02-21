"use client";

import { useState, useEffect, useRef } from "react";
import { useWallet } from "@/components/WalletProvider";
import { apiClient, Instance } from "@/lib/api";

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
  const wsRef = useRef<WebSocket | null>(null);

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

    const wsProtocol = window.location.protocol === "https" ? "wss" : "ws";
    const wsHost =
      process.env.NEXT_PUBLIC_API_URL?.replace(/^https?:\/\//, "") ||
      "173.249.24.210:6702";
    const wsUrl = `${wsProtocol}://${wsHost}/ws/chat/${selectedInstance.id}?token=${address}`;

    console.log("[Chat] Connecting to proxy:", wsUrl);

    const socket = new WebSocket(wsUrl);
    wsRef.current = socket;

    socket.onopen = () => {
      console.log("[Chat] Connected to proxy");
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
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "ready") {
          // Already handled in onopen
        } else if (data.type === "delta") {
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
          setThinking(true);
        } else if (data.type === "final") {
          setThinking(false);
        } else if (data.type === "error") {
          setMessages((prev) => [
            ...prev,
            {
              id: `error-${Date.now()}`,
              text: `Error: ${data.message}`,
              sender: "agent",
              timestamp: Date.now(),
            },
          ]);
        }
      } catch (err) {
        console.error("Message handling error:", err);
      }
    };

    socket.onclose = (event) => {
      console.log("[Chat] Disconnected:", event.code, event.reason);
      setConnected(false);
      setMessages((prev) => [
        ...prev,
        {
          id: `system-${Date.now()}`,
          text: event.reason
            ? `Disconnected: ${event.reason}`
            : "Connection closed",
          sender: "agent",
          timestamp: Date.now(),
        },
      ]);
    };

    socket.onerror = (err) => {
      console.error("[Chat] WebSocket error:", err);
    };

    return () => {
      wsRef.current = null;
      socket.close();
    };
  }, [selectedInstance, address]);

  const sendMessage = () => {
    if (!inputText.trim() || !connected || !wsRef.current) return;

    const text = inputText.trim();
    setInputText("");

    wsRef.current.send(JSON.stringify({ action: "send", text }));

    setMessages((prev) => [
      ...prev,
      { id: `user-${Date.now()}`, text, sender: "user", timestamp: Date.now() },
    ]);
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
