/**
 * Dedicated Web Worker boundary for the future compiled OpenMLS (RFC 9420) Rust WASM core.
 * Keeps all cryptographic state transitions, TreeKEM operations, and encryption off the UI thread.
 *
 * SECURITY RULE: Never implement custom JS cryptography or unaudited TS MLS fallback here.
 * Until the compiled `chatty_crypto_core` WASM binary is supplied and instantiated,
 * every cryptographic operation fails closed with `MLS_WASM_NOT_COMPILED`.
 */

let wasmModule = null;

function createNotCompiledError(method) {
  return {
    code: "MLS_WASM_NOT_COMPILED",
    message: `Cannot invoke MLS worker method '${method}': compiled OpenMLS WASM binary is not loaded yet.`,
  };
}

self.onmessage = async (event) => {
  const { id, method, params = {} } = event.data || {};
  if (!id || !method) return;

  try {
    if (method === "probeCapabilities") {
      self.postMessage({
        id,
        ok: true,
        result: {
          wasmSupported: typeof WebAssembly === "object" && typeof WebAssembly.instantiate === "function",
          cryptoSupported: Boolean(self.crypto?.getRandomValues && self.crypto?.subtle),
          wasmLoaded: Boolean(wasmModule),
          status: wasmModule ? "ready" : "engine_not_compiled",
        },
      });
      return;
    }

    if (method === "initEngine") {
      if (!wasmModule) {
        self.postMessage({
          id,
          ok: false,
          error: createNotCompiledError(method),
        });
        return;
      }
      self.postMessage({
        id,
        ok: true,
        result: { initialized: true, protocolVersion: "mls-v3" },
      });
      return;
    }

    if (!wasmModule) {
      self.postMessage({
        id,
        ok: false,
        error: createNotCompiledError(method),
      });
      return;
    }

    const fn = wasmModule?.[method];
    if (typeof fn !== "function") {
      self.postMessage({
        id,
        ok: false,
        error: {
          code: "MLS_METHOD_UNSUPPORTED",
          message: `Unknown MLS WASM operation: ${String(method)}`,
        },
      });
      return;
    }

    const result = await fn(params);
    self.postMessage({ id, ok: true, result });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: {
        code: err?.code || "MLS_WORKER_ERROR",
        message: err?.message || "MLS worker execution failed",
      },
    });
  }
};
