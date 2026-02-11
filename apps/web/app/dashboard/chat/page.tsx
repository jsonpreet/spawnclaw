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
  const [ws, setWs] = useState<WebSocket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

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
    if (selectedInstance && address) {
      // Connect to chat proxy instead of direct gateway
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:6702";
      // Ensure we use ws:// or wss:// based on the API URL protocol
      const wsProtocol = apiUrl.startsWith("https") ? "wss" : "ws";
      const wsHost = apiUrl.replace(/^https?:\/\//, "");
      const wsUrl = `${wsProtocol}://${wsHost}/ws/chat/${selectedInstance.id}?token=${address}`;

      console.log("Connecting to chat proxy:", wsUrl);

      try {
        const socket = new WebSocket(wsUrl);

        socket.onopen = () => {
          console.log("Connected to chat proxy");
          // Connection established, waiting for ready message
        };

        socket.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);

            if (data.type === "ready") {
              setMessages((prev) => [
                ...prev,
                {
                  id: "system-ready",
                  text: "Connected to agent via secure proxy.",
                  sender: "agent",
                  timestamp: Date.now(),
                },
              ]);
            } else if (data.type === "delta") {
              setMessages((prev) => {
                const lastMsg = prev[prev.length - 1];
                if (
                  lastMsg &&
                  lastMsg.sender === "agent" &&
                  lastMsg.id.startsWith("streaming-")
                ) {
                  // Append to existing streaming message
                  return [
                    ...prev.slice(0, -1),
                    { ...lastMsg, text: lastMsg.text + data.text },
                  ];
                } else {
                  // Start new streaming message
                  return [
                    ...prev,
                    {
                      id: `streaming-${Date.now()}`,
                      text: data.text,
                      sender: "agent",
                      timestamp: Date.now(),
                    },
                  ];
                }
              });
            } else if (data.type === "final") {
              setMessages((prev) => {
                const lastMsg = prev[prev.length - 1];
                if (
                  lastMsg &&
                  lastMsg.sender === "agent" &&
                  lastMsg.id.startsWith("streaming-")
                ) {
                  // Finalize the streaming message
                  return [
                    ...prev.slice(0, -1),
                    {
                      ...lastMsg,
                      text: lastMsg.text + data.text,
                      id: `final-${Date.now()}`,
                    },
                  ];
                } else {
                  return [
                    ...prev,
                    {
                      id: `final-${Date.now()}`,
                      text: data.text,
                      sender: "agent",
                      timestamp: Date.now(),
                    },
                  ];
                }
              });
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

        socket.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);

            if (msg.type === "ready") {
              // Handshake complete
              setMessages((prev) => [
                ...prev,
                {
                  id: "system-ready",
                  text: msg.message || "Connected to agent",
                  sender: "agent",
                  timestamp: Date.now(),
                },
              ]);
            } else if (msg.type === "delta") {
              // Streaming delta - append or update last message
              setMessages((prev) => {
                const last = prev[prev.length - 1];
                if (
                  last &&
                  last.sender === "agent" &&
                  last.id === "streaming"
                ) {
                  // Update existing streaming message
                  return [
                    ...prev.slice(0, -1),
                    {
                      ...last,
                      text: last.text + msg.text,
                    },
                  ];
                } else {
                  // Start new streaming message
                  return [
                    ...prev,
                    {
                      id: "streaming",
                      text: msg.text,
                      sender: "agent",
                      timestamp: Date.now(),
                    },
                  ];
                }
              });
            } else if (msg.type === "final") {
              // Final response - mark streaming as complete
              setMessages((prev) => {
                const last = prev[prev.length - 1];
                if (last && last.id === "streaming") {
                  return [
                    ...prev.slice(0, -1),
                    {
                      id: Date.now().toString(),
                      text: last.text + msg.text,
                      sender: "agent",
                      timestamp: Date.now(),
                    },
                  ];
                } else {
                  return [
                    ...prev,
                    {
                      id: Date.now().toString(),
                      text: msg.text,
                      sender: "agent",
                      timestamp: Date.now(),
                    },
                  ];
                }
              });
            } else if (msg.type === "error") {
              setMessages((prev) => [
                ...prev,
                {
                  id: Date.now().toString(),
                  text: `Error: ${msg.message}`,
                  sender: "agent",
                  timestamp: Date.now(),
                },
              ]);
            } else if (msg.type === "keepalive") {
              // Ignore keepalive messages
            }
          } catch (err) {
            console.error("Message error:", err);
          }
        };

        socket.onclose = (event) => {
          console.log("Disconnected:", event.code, event.reason);
          setMessages((prev) => [
            ...prev,
            {
              id: "system-disconnect",
              text: "Disconnected from agent",
              sender: "agent",
              timestamp: Date.now(),
            },
          ]);
        };

        socket.onerror = (err) => {
          console.error("WebSocket error:", err);
        };

        setWs(socket);

        return () => {
          socket.close();
        };
      } catch (err) {
        console.error("WS Connection failed:", err);
      }
    }
  }, [selectedInstance, address]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || !ws) return;

    // Optimistic UI
    const msg: Message = {
      id: Date.now().toString(),
      text: inputText,
      sender: "user",
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, msg]);

    // Send to agent via proxy
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ action: "send", text: inputText }));
    } else {
      console.warn("WebSocket not connected");
      setMessages((prev) => [
        ...prev,
        {
          id: `error-${Date.now()}`,
          text: "Error: Not connected to agent. Please refresh.",
          sender: "agent",
          timestamp: Date.now(),
        },
      ]);
    }

    setInputText("");
  };

  if (!isConnected) return null;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-8 h-8 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-140px)] flex gap-6">
      {/* Sidebar - Instance List */}
      <div className="w-64 flex-shrink-0 bg-white border border-border rounded-xl flex flex-col overflow-hidden">
        <div className="p-4 border-b border-border bg-light-gray">
          <h2 className="font-display font-bold text-sm text-dark">
            Active Agents
          </h2>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {instances.length === 0 ? (
            <p className="text-xs text-muted text-center py-4">
              No running instances
            </p>
          ) : (
            instances.map((inst) => (
              <button
                key={inst.id}
                onClick={() => {
                  setSelectedInstance(inst);
                  setMessages([]);
                }}
                className={`w-full text-left p-3 rounded-lg text-sm transition-colors flex items-center gap-3 ${
                  selectedInstance?.id === inst.id
                    ? "bg-highlight text-white"
                    : "hover:bg-light-gray text-dark"
                }`}
              >
                <div
                  className={`w-2 h-2 rounded-full flex-shrink-0 ${selectedInstance?.id === inst.id ? "bg-white" : "bg-emerald-500"}`}
                />
                <div className="min-w-0">
                  <div className="font-medium truncate capitalize">
                    {inst.activator} Agent
                  </div>
                  <div
                    className={`text-[10px] truncate ${selectedInstance?.id === inst.id ? "text-white/80" : "text-muted"}`}
                  >
                    {inst.id.slice(0, 8)}...
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 bg-white border border-border rounded-xl flex flex-col overflow-hidden">
        {selectedInstance ? (
          <>
            <div className="p-4 border-b border-border flex justify-between items-center bg-light-gray">
              <div>
                <h2 className="font-display font-bold text-sm text-dark capitalize">
                  {selectedInstance.activator} Agent
                </h2>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-[10px] text-muted font-mono">
                    Proxy Connected (ID: {selectedInstance.id.slice(0, 8)})
                  </span>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#fcfcfc]">
              {messages.length === 0 && (
                <div className="text-center py-12">
                  <div className="w-12 h-12 bg-light-gray rounded-full flex items-center justify-center mx-auto mb-3">
                    <svg
                      className="w-6 h-6 text-muted"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.5}
                        d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                      />
                    </svg>
                  </div>
                  <p className="text-sm text-muted">
                    Start chatting with your agent
                  </p>
                </div>
              )}
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${
                    msg.sender === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[70%] rounded-2xl px-4 py-2.5 text-sm ${
                      msg.sender === "user"
                        ? "bg-highlight text-white rounded-br-none"
                        : "bg-light-gray text-dark border border-border rounded-bl-none"
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>

            <div className="p-4 border-t border-border bg-white">
              <form onSubmit={sendMessage} className="flex gap-3">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Type a message..."
                  className="flex-1 input bg-light-gray border-transparent focus:bg-white transition-colors"
                />
                <button
                  type="submit"
                  disabled={!inputText.trim()}
                  className="px-4 py-2 bg-highlight hover:bg-highlight-hover text-white rounded-xl font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5"
                    />
                  </svg>
                </button>
              </form>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
            <div className="w-16 h-16 bg-light-gray rounded-full flex items-center justify-center mb-4">
              <svg
                className="w-8 h-8 text-muted"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M19.5 12c0-1.232-.046-2.453-.138-3.662a4.006 4.006 0 00-3.7-3.7 48.678 48.678 0 00-7.324 0 4.006 4.006 0 00-3.7 3.7c-.017.22-.032.441-.046.662M19.5 12l3-3m-3 3l-3-3m-12 3c0 1.232.046 2.453.138 3.662a4.006 4.006 0 003.7 3.7 48.656 48.656 0 007.324 0 4.006 4.006 0 003.7-3.7c.017-.22.032-.441.046-.662M4.5 12l3 3m-3-3l-3 3"
                />
              </svg>
            </div>
            <h3 className="font-display font-bold text-lg text-dark mb-2">
              Select an Agent
            </h3>
            <p className="text-muted text-sm max-w-xs">
              Choose a running instance from the sidebar to start chatting
              directly via the gateway.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
