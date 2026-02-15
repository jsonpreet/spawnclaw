/**
 * WebSocket Chat Proxy for SpawnClaw
 *
 * Proxies WebSocket connections from the web dashboard to OpenClaw gateway containers.
 * Handles authentication, protocol translation, and bidirectional message forwarding.
 */

import WebSocket from "ws";
import { v4 as uuidv4 } from "uuid";
import { resolveAuthWallet } from "./auth.js";
import { getUserByWalletOrId, getInstanceByIdAndUser } from "./db.js";

/**
 * Handle a WebSocket chat connection from the dashboard
 * @param {WebSocket} clientWs - WebSocket connection from the browser
 * @param {string} instanceId - The instance ID to connect to
 * @param {string} token - JWT or wallet address for authentication
 */
export async function handleChatConnection(clientWs, instanceId, token) {
  let gatewayWs = null;
  let authenticated = false;
  let handshakeComplete = false;
  const pendingRequests = new Map(); // Track RPC requests by ID

  try {
    // 1. Authenticate the user
    const userId = await resolveAuthWallet(token);
    if (!userId) {
      clientWs.close(1008, "Unauthorized: invalid token");
      return;
    }

    // 2. Verify user owns this instance
    const user = await getUserByWalletOrId(userId);
    if (!user) {
      clientWs.close(1008, "Unauthorized: user not found");
      return;
    }

    if (user.blocked_at) {
      clientWs.close(1008, "Forbidden: account is blocked");
      return;
    }

    const instance = await getInstanceByIdAndUser(instanceId, user.id);
    if (!instance) {
      clientWs.close(1008, "Forbidden: instance not found or access denied");
      return;
    }

    console.log(
      `[Chat Proxy] Instance ${instanceId} gateway_endpoint: ${instance.gateway_endpoint}, gateway_token: ${instance.gateway_token ? "set" : "missing"}`,
    );

    if (!instance.gateway_endpoint) {
      clientWs.close(1011, "Instance has no gateway endpoint");
      return;
    }

    if (!instance.gateway_token) {
      clientWs.close(1011, "Instance has no gateway token configured");
      return;
    }

    authenticated = true;
    console.log(
      `[Chat Proxy] User ${userId} authenticated for instance ${instanceId}`,
    );

    // 3. Connect to the OpenClaw gateway
    // Ensure we use IPv4 loopback if the endpoint is 0.0.0.0 (local container)
    let gatewayUrl = instance.gateway_endpoint.replace(/^http/, "ws");
    if (gatewayUrl.includes("0.0.0.0")) {
      gatewayUrl = gatewayUrl.replace("0.0.0.0", "127.0.0.1");
    }

    console.log(
      `[Chat Proxy] Connecting to gateway: ${gatewayUrl} for instance ${instanceId}`,
    );

    // Create WebSocket with headers to pass origin check
    gatewayWs = new WebSocket(gatewayUrl, [], {
      headers: {
        Origin: "http://localhost:18789",
      },
    });
    let connectNonce = null;

    // 4. Gateway connection handlers
    gatewayWs.on("open", () => {
      console.log(`[Chat Proxy] Connected to gateway ${instanceId}`);
    });

    gatewayWs.on("message", (data) => {
      try {
        const msg = JSON.parse(data.toString());

        // Handle OpenClaw protocol frames
        if (msg.type === "event") {
          handleGatewayEvent(msg, clientWs, gatewayWs, instance);
        } else if (msg.type === "res") {
          handleGatewayResponse(msg, clientWs, pendingRequests);
        }
      } catch (err) {
        console.error(`[Chat Proxy] Error parsing gateway message:`, err);
      }
    });

    gatewayWs.on("error", (err) => {
      console.error(
        `[Chat Proxy] Gateway error for ${instanceId}:`,
        err.message,
      );
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(
          JSON.stringify({
            type: "error",
            message: "Gateway connection error",
          }),
        );
      }
    });

    gatewayWs.on("close", (code, reason) => {
      console.log(
        `[Chat Proxy] Gateway closed for ${instanceId}: ${code} ${reason}`,
      );
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.close(1011, "Gateway disconnected");
      }
    });

    // 5. Client message handler
    clientWs.on("message", async (data) => {
      try {
        const msg = JSON.parse(data.toString());

        if (!handshakeComplete) {
          // Queue messages until handshake is done
          return;
        }

        await handleClientMessage(msg, gatewayWs, pendingRequests);
      } catch (err) {
        console.error(`[Chat Proxy] Error handling client message:`, err);
        clientWs.send(
          JSON.stringify({
            type: "error",
            message: "Invalid message format",
          }),
        );
      }
    });

    clientWs.on("close", () => {
      console.log(`[Chat Proxy] Client disconnected from ${instanceId}`);
      if (gatewayWs && gatewayWs.readyState === WebSocket.OPEN) {
        gatewayWs.close();
      }
    });

    clientWs.on("error", (err) => {
      console.error(`[Chat Proxy] Client error:`, err.message);
    });

    // 6. Wait for connect.challenge event and perform handshake
    function handleGatewayEvent(msg, clientWs, gatewayWs, instance) {
      const { event, payload } = msg;

      if (event === "connect.challenge" && !handshakeComplete) {
        // Received challenge from gateway - perform handshake
        connectNonce = payload?.nonce;
        console.log(
          `[Chat Proxy] Received connect.challenge, performing handshake`,
        );

        const connectReq = {
          type: "req",
          id: uuidv4(),
          method: "connect",
          params: {
            minProtocol: 3,
            maxProtocol: 3,
            client: {
              id: "gateway-client",
              displayName: `SpawnClaw Chat - ${instanceId.slice(0, 8)}`,
              version: "1.0.0",
              platform: process.platform,
              mode: "backend",
            },
            role: "operator",
            scopes: ["operator.admin"],
            caps: [],
            auth: {
              token: instance.gateway_token,
            },
          },
        };

        pendingRequests.set(connectReq.id, {
          method: "connect",
          sentAt: Date.now(),
        });

        gatewayWs.send(JSON.stringify(connectReq));
        return;
      }

      if (event === "chat") {
        // Forward chat events to client (streaming responses)
        const chatPayload = payload || {};
        const { state, message, seq } = chatPayload;

        if (state === "delta") {
          // Streaming text delta
          clientWs.send(
            JSON.stringify({
              type: "delta",
              text: message?.text || message?.content || "",
              seq,
            }),
          );
        } else if (state === "final") {
          // Final response
          clientWs.send(
            JSON.stringify({
              type: "final",
              text: message?.text || message?.content || "",
              seq,
            }),
          );
        } else if (state === "error") {
          clientWs.send(
            JSON.stringify({
              type: "error",
              message: chatPayload.errorMessage || "Chat error",
            }),
          );
        }
        return;
      }

      if (event === "tick") {
        // Keepalive - forward to client or suppress
        clientWs.send(JSON.stringify({ type: "keepalive" }));
        return;
      }

      // Forward other events as-is
      clientWs.send(JSON.stringify({ type: "event", event, payload }));
    }

    function handleGatewayResponse(msg, clientWs, pendingRequests) {
      const { id, ok, payload, error } = msg;

      const pending = pendingRequests.get(id);
      if (!pending) {
        console.warn(
          `[Chat Proxy] Received response for unknown request ID: ${id}`,
        );
        return;
      }

      pendingRequests.delete(id);

      if (pending.method === "connect") {
        if (ok && payload?.type === "hello-ok") {
          handshakeComplete = true;
          console.log(
            `[Chat Proxy] Handshake complete, protocol ${payload.protocol}`,
          );

          // Notify client that connection is ready
          clientWs.send(
            JSON.stringify({
              type: "ready",
              message: "Connected to agent",
              protocol: payload.protocol,
            }),
          );
        } else {
          console.error(`[Chat Proxy] Handshake failed:`, error, payload);
          clientWs.send(
            JSON.stringify({
              type: "error",
              message: `Gateway handshake failed: ${error?.message || "Unknown error"}`,
            }),
          );
          clientWs.close(1011, "Handshake failed");
        }
        return;
      }

      // Forward other RPC responses to client
      if (ok) {
        clientWs.send(
          JSON.stringify({
            type: "response",
            requestId: id,
            payload,
          }),
        );
      } else {
        clientWs.send(
          JSON.stringify({
            type: "error",
            message: error?.message || "Request failed",
            code: error?.code,
          }),
        );
      }
    }

    async function handleClientMessage(msg, gatewayWs, pendingRequests) {
      const { action, text, requestId } = msg;

      if (action === "send" && text) {
        // Translate to OpenClaw chat.send RPC
        const reqId = requestId || uuidv4();
        const chatSendReq = {
          type: "req",
          id: reqId,
          method: "chat.send",
          params: {
            message: text,
          },
        };

        pendingRequests.set(reqId, {
          method: "chat.send",
          sentAt: Date.now(),
        });

        gatewayWs.send(JSON.stringify(chatSendReq));
        return;
      }

      if (action === "history") {
        // Request chat history
        const reqId = requestId || uuidv4();
        const historyReq = {
          type: "req",
          id: reqId,
          method: "chat.history",
          params: {},
        };

        pendingRequests.set(reqId, {
          method: "chat.history",
          sentAt: Date.now(),
        });

        gatewayWs.send(JSON.stringify(historyReq));
        return;
      }

      // Unknown action
      clientWs.send(
        JSON.stringify({
          type: "error",
          message: `Unknown action: ${action}`,
        }),
      );
    }
  } catch (err) {
    console.error(`[Chat Proxy] Fatal error:`, err);
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(
        JSON.stringify({
          type: "error",
          message: err.message || "Internal server error",
        }),
      );
      clientWs.close(1011, "Internal error");
    }
  }
}

/**
 * Make an RPC request to a gateway via WebSocket
 * @param {string} gatewayEndpoint - WebSocket endpoint URL
 * @param {string} gatewayToken - Authentication token for the gateway
 * @param {string} method - RPC method name
 * @param {object} params - Method parameters
 * @returns {Promise<object>} - RPC response
 */
export async function callGatewayRpc(
  gatewayEndpoint,
  gatewayToken,
  method,
  params = {},
) {
  return new Promise((resolve, reject) => {
    let gatewayUrl = gatewayEndpoint.replace(/^http/, "ws");
    if (gatewayUrl.includes("0.0.0.0")) {
      gatewayUrl = gatewayUrl.replace("0.0.0.0", "127.0.0.1");
    }

    const ws = new WebSocket(gatewayUrl);
    const requestId = uuidv4();
    const timeout = setTimeout(() => {
      ws.close();
      reject(new Error("Gateway RPC timeout"));
    }, 10000);

    ws.on("open", () => {
      // Send connect first
      const connectReq = {
        type: "req",
        id: uuidv4(),
        method: "connect",
        params: {
          minProtocol: 3,
          maxProtocol: 3,
          client: {
            id: "gateway-client",
            displayName: "SpawnClaw API",
            version: "1.0.0",
            platform: process.platform,
            mode: "backend",
          },
          role: "operator",
          scopes: ["operator.admin"],
          caps: [],
          auth: gatewayToken ? { token: gatewayToken } : null,
        },
      };
      ws.send(JSON.stringify(connectReq));
    });

    ws.on("message", (data) => {
      try {
        const msg = JSON.parse(data.toString());

        if (msg.type === "event" && msg.event === "connect.challenge") {
          // Handle challenge - for token auth, we should be good
          return;
        }

        if (msg.type === "event" && msg.event === "connect.ok") {
          // Now send the actual request
          const req = {
            type: "req",
            id: requestId,
            method,
            params,
          };
          ws.send(JSON.stringify(req));
          return;
        }

        if (msg.id === requestId) {
          clearTimeout(timeout);
          ws.close();
          if (msg.error) {
            reject(new Error(msg.error.message || msg.error));
          } else {
            resolve(msg.result);
          }
        }
      } catch (err) {
        clearTimeout(timeout);
        ws.close();
        reject(err);
      }
    });

    ws.on("error", (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}
