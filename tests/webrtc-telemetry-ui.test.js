import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  NetworkQualityMonitor,
  classifyWebRtcQualityBand,
} from "../src/lib/networkMonitor.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, "..");

async function runUiAndUnitTests() {
  let passed = 0;

  // 1. Quality classification thresholds & missing metrics check
  assert.equal(
    classifyWebRtcQualityBand({ rttMs: 50, jitterMs: 10, packetLossPercent: 0.5 }),
    "excellent",
  );
  assert.equal(
    classifyWebRtcQualityBand({ rttMs: 150, jitterMs: 25, packetLossPercent: 2 }),
    "good",
  );
  assert.equal(
    classifyWebRtcQualityBand({ rttMs: 250, jitterMs: 10, packetLossPercent: 0.5 }),
    "poor",
  );
  assert.equal(
    classifyWebRtcQualityBand({ rttMs: null, jitterMs: null, packetLossPercent: null }),
    "unavailable",
  );
  assert.notEqual(
    classifyWebRtcQualityBand({ rttMs: 40, jitterMs: null, packetLossPercent: 0 }),
    "excellent",
  );
  console.log("[PASS] classifyWebRtcQualityBand thresholds & missing-metric safety");
  passed += 1;

  // 2. NetworkQualityMonitor consecutive delta bitrate, packet loss & missing stats check
  let sampleIdx = 0;
  const mockPc = {
    connectionState: "connected",
    iceConnectionState: "connected",
    iceGatheringState: "complete",
    signalingState: "stable",
    async getStats() {
      sampleIdx += 1;
      const bytesMult = sampleIdx === 1 ? 1000 : 1000 + 25_000;
      const rxPackets = sampleIdx === 1 ? 100 : 200;
      const lostPackets = sampleIdx === 1 ? 0 : 2;
      const entries = [
        [
          "tp-1",
          { type: "transport", selectedCandidatePairId: "cp-1" },
        ],
        [
          "cp-1",
          {
            type: "candidate-pair",
            state: "succeeded",
            nominated: true,
            currentRoundTripTime: 0.045,
            localCandidateId: "lc-1",
            // availableOutgoingBitrate intentionally omitted to test missing browser stat -> null
          },
        ],
        [
          "lc-1",
          { type: "local-candidate", candidateType: "srflx", protocol: "udp" },
        ],
        [
          "codec-a",
          { type: "codec", mimeType: "audio/opus" },
        ],
        [
          "in-a",
          {
            type: "inbound-rtp",
            kind: "audio",
            packetsReceived: rxPackets,
            packetsLost: lostPackets,
            jitter: 0.012,
            bytesReceived: bytesMult,
            codecId: "codec-a",
          },
        ],
      ];
      return new Map(entries);
    },
  };

  const capturedSamples = [];
  const mon = new NetworkQualityMonitor({
    pc: mockPc,
    isVideoCall: false,
    intervalMs: 60_000,
    onTelemetrySample: (sample) => capturedSamples.push(sample),
  });

  await mon._pollStats();
  await new Promise((r) => setTimeout(r, 25));
  await mon._pollStats();
  mon.stop();

  assert.equal(capturedSamples.length, 2);
  const second = capturedSamples[1];
  assert.equal(second.rttMs, 45);
  assert.equal(second.jitterMs, 12);
  assert.ok(second.packetLossPercent > 0 && second.packetLossPercent < 5);
  assert.ok(second.incomingBitrateKbps > 0);
  assert.equal(second.availableOutgoingBitrateKbps, null); // missing browser stat stays null
  assert.equal(second.audio.codec, "opus");
  assert.equal(second.video.status, "audio-only");
  assert.equal(second.connection.candidateType, "direct");
  assert.equal(second.connection.transportProtocol, "udp");
  console.log("[PASS] NetworkQualityMonitor delta calculations & unsupported metric null preservation");
  passed += 1;

  // 3. Verify static security & UI integration invariants
  const webrtcSrc = fs.readFileSync(path.join(clientRoot, "src/lib/webrtc.js"), "utf8");
  assert.ok(!webrtcSrc.includes("VITE_TURN_"), "webrtc.js must not bundle VITE_TURN credentials");

  const callCtxSrc = fs.readFileSync(path.join(clientRoot, "src/context/CallContext.jsx"), "utf8");
  assert.ok(callCtxSrc.includes('socket.emit("call:quality-stats"'), "CallContext emits call:quality-stats");
  assert.ok(!callCtxSrc.includes("VITE_TURN_"), "CallContext must not bundle VITE_TURN credentials");

  const groupStoreSrc = fs.readFileSync(
    path.join(clientRoot, "src/store/useGroupCallStore.js"),
    "utf8",
  );
  assert.ok(groupStoreSrc.includes('sock.emit("gcall:quality-stats"'), "useGroupCallStore emits gcall:quality-stats");

  const adminCallsSrc = fs.readFileSync(
    path.join(clientRoot, "src/admin/pages/AdminCallsPage.tsx"),
    "utf8",
  );
  assert.ok(adminCallsSrc.includes("No active WebRTC calls"));
  assert.ok(adminCallsSrc.includes("Waiting for WebRTC telemetry"));
  assert.ok(adminCallsSrc.includes("Telemetry Stale"));
  assert.ok(adminCallsSrc.includes("Not Supported"));

  const themeSrc = fs.readFileSync(
    path.join(clientRoot, "src/admin/components/AdminThemeSelector.tsx"),
    "utf8",
  );
  assert.ok(themeSrc.includes("Theme:"));

  console.log("[PASS] Client calling & AdminCallsPage UI contract assertions");
  passed += 1;

  console.log(`\nALL ${passed} CLIENT TELEMETRY & UI TESTS PASSED`);
}

runUiAndUnitTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
