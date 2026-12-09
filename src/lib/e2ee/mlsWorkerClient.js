import { MLS_ENGINE_STATUS } from "./e2ee.constants.js";

/**
 * Host RPC client for the dedicated OpenMLS Web Worker (`src/workers/mlsCrypto.worker.js`).
 * Ensures all WASM execution stays off the React UI thread and fails closed until
 * the compiled OpenMLS WASM artifact is present.
 */
class MlsWorkerClient {
  constructor() {
    this.worker = null;
    this.status = MLS_ENGINE_STATUS.UNINITIALIZED;
    this.pending = new Map();
    this.nextId = 1;
  }

  checkBrowserSupport() {
    const hasWorker = typeof Worker === "function";
    const hasWasm =
      typeof WebAssembly === "object" &&
      typeof WebAssembly.instantiate === "function";
    const hasWebCrypto = Boolean(
      globalThis.crypto?.subtle && globalThis.crypto?.getRandomValues,
    );
    const hasIndexedDb =
      typeof globalThis.indexedDB === "object" ||
      Boolean(typeof window !== "undefined" && window.indexedDB);

    return {
      supported: hasWorker && hasWasm && hasWebCrypto && hasIndexedDb,
      hasWorker,
      hasWasm,
      hasWebCrypto,
      hasIndexedDb,
    };
  }

  ensureWorker() {
    if (this.worker) return this.worker;
    const support = this.checkBrowserSupport();
    if (!support.supported) {
      this.status = MLS_ENGINE_STATUS.UNSUPPORTED;
      throw new Error(
        "Browser lacks required Web Worker, WebAssembly, WebCrypto, or IndexedDB support.",
      );
    }
    this.worker = new Worker(
      new URL("../../workers/mlsCrypto.worker.js", import.meta.url),
      { type: "module" },
    );
    this.worker.onmessage = (event) => {
      const { id, ok, result, error } = event.data || {};
      const entry = this.pending.get(id);
      if (!entry) return;
      this.pending.delete(id);
      if (ok) {
        entry.resolve(result);
      } else {
        const err = new Error(error?.message || "MLS worker request failed");
        err.code = error?.code || "MLS_WORKER_ERROR";
        entry.reject(err);
      }
    };
    this.worker.onerror = (event) => {
      const err = new Error(event?.message || "MLS worker crashed");
      err.code = "MLS_WORKER_CRASHED";
      for (const [, entry] of this.pending) {
        entry.reject(err);
      }
      this.pending.clear();
      this.status = MLS_ENGINE_STATUS.UNSUPPORTED;
    };
    return this.worker;
  }

  async call(method, params = {}, { timeoutMs = 15000 } = {}) {
    const worker = this.ensureWorker();
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          const err = new Error(`MLS worker timeout on '${method}'`);
          err.code = "MLS_WORKER_TIMEOUT";
          reject(err);
        }
      }, timeoutMs);

      this.pending.set(id, {
        resolve: (val) => {
          clearTimeout(timer);
          resolve(val);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      worker.postMessage({ id, method, params });
    });
  }

  async probe() {
    const support = this.checkBrowserSupport();
    if (!support.supported) {
      this.status = MLS_ENGINE_STATUS.UNSUPPORTED;
      return { ...support, status: this.status, wasmLoaded: false };
    }
    this.status = MLS_ENGINE_STATUS.CHECKING_WASM;
    const res = await this.call("probeCapabilities");
    this.status = res?.wasmLoaded
      ? MLS_ENGINE_STATUS.READY
      : MLS_ENGINE_STATUS.ENGINE_NOT_COMPILED;
    return { ...support, ...res, status: this.status };
  }

  initEngine(params) {
    return this.call("initEngine", params);
  }

  createKeyPackages(params) {
    return this.call("createKeyPackages", params);
  }

  createGroup(params) {
    return this.call("createGroup", params);
  }

  addMembers(params) {
    return this.call("addMembers", params);
  }

  processWelcome(params) {
    return this.call("processWelcome", params);
  }

  processProposal(params) {
    return this.call("processProposal", params);
  }

  processCommit(params) {
    return this.call("processCommit", params);
  }

  removeMembers(params) {
    return this.call("removeMembers", params);
  }

  encryptMessage(params) {
    return this.call("encryptMessage", params);
  }

  decryptMessage(params) {
    return this.call("decryptMessage", params);
  }

  getGroupEpoch(params) {
    return this.call("getGroupEpoch", params);
  }

  exportStateSnapshot(params) {
    return this.call("exportStateSnapshot", params);
  }

  importStateSnapshot(params) {
    return this.call("importStateSnapshot", params);
  }

  validateProtocolState(params) {
    return this.call("validateProtocolState", params);
  }

  dispose() {
    for (const [, entry] of this.pending) {
      entry.reject(new Error("MLS worker disposed"));
    }
    this.pending.clear();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.status = MLS_ENGINE_STATUS.UNINITIALIZED;
  }
}

export const mlsWorkerClient = new MlsWorkerClient();
export default MlsWorkerClient;
