/**
 * WebRTC Adaptive Network & Quality Telemetry Monitor
 * Collects privacy-safe RTCPeerConnection.getStats() metrics using consecutive deltas.
 * Missing or unsupported browser metrics remain null (never coerced to 0).
 */

export const DEFAULT_QUALITY_THRESHOLDS = Object.freeze({
  rttExcellentMaxMs: 100,
  rttGoodMaxMs: 200,
  jitterExcellentMaxMs: 20,
  jitterGoodMaxMs: 30,
  lossExcellentMaxPct: 1,
  lossGoodMaxPct: 3,
});

export function classifyWebRtcQualityBand(
  { rttMs = null, jitterMs = null, packetLossPercent = null } = {},
  thresholds = DEFAULT_QUALITY_THRESHOLDS,
) {
  const hasRtt = Number.isFinite(rttMs);
  const hasJitter = Number.isFinite(jitterMs);
  const hasLoss = Number.isFinite(packetLossPercent);

  if (!hasRtt && !hasJitter && !hasLoss) return "unavailable";

  if (
    (hasRtt && rttMs > thresholds.rttGoodMaxMs) ||
    (hasJitter && jitterMs > thresholds.jitterGoodMaxMs) ||
    (hasLoss && packetLossPercent > thresholds.lossGoodMaxPct)
  ) {
    return "poor";
  }

  if (!hasRtt || !hasJitter || !hasLoss) {
    return "good";
  }

  if (
    rttMs < thresholds.rttExcellentMaxMs &&
    jitterMs < thresholds.jitterExcellentMaxMs &&
    packetLossPercent < thresholds.lossExcellentMaxPct
  ) {
    return "excellent";
  }

  return "good";
}

const cleanCodecName = (mimeType) => {
  if (!mimeType || typeof mimeType !== "string") return null;
  const parts = mimeType.split("/");
  return (parts[1] || mimeType).slice(0, 32);
};

export class NetworkQualityMonitor {
  constructor({
    pc,
    isVideoCall = false,
    connectStartTs = Date.now(),
    thresholds = DEFAULT_QUALITY_THRESHOLDS,
    onQualityChange,
    onStatsUpdate,
    onTelemetrySample,
    intervalMs = 5000,
  }) {
    this.pc = pc;
    this.isVideoCall = Boolean(isVideoCall);
    this.connectStartTs = connectStartTs || Date.now();
    this.connectionEstablishmentMs = null;
    this.thresholds = { ...DEFAULT_QUALITY_THRESHOLDS, ...thresholds };
    this.onQualityChange = onQualityChange || (() => {});
    this.onStatsUpdate = onStatsUpdate || (() => {});
    this.onTelemetrySample = onTelemetrySample || null;
    this.intervalMs = intervalMs;
    this.timer = null;

    this.seq = 0;
    this.prevTimestamp = 0;
    this.prevAudioBytesIn = 0;
    this.prevAudioBytesOut = 0;
    this.prevVideoBytesIn = 0;
    this.prevVideoBytesOut = 0;
    this.prevAudioPacketsIn = 0;
    this.prevAudioPacketsLost = 0;
    this.prevVideoPacketsIn = 0;
    this.prevVideoPacketsLost = 0;

    this.currentQuality = "good";
    this.pendingQuality = null;
    this.pendingCount = 0;
    this.HYSTERESIS_THRESHOLD = 2;
  }

  markConnected(ts = Date.now()) {
    if (this.connectionEstablishmentMs === null && this.connectStartTs) {
      this.connectionEstablishmentMs = Math.max(0, Math.round(ts - this.connectStartTs));
    }
  }

  start() {
    this.stop();
    this.markConnected();
    // Collect an initial baseline immediately so counters calibrate for the first 5s delta
    this._pollStats();
    this.timer = setInterval(() => this._pollStats(), this.intervalMs);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async _pollStats() {
    if (!this.pc || this.pc.connectionState === "closed" || this.pc.signalingState === "closed") {
      this.stop();
      return;
    }

    try {
      const stats = await this.pc.getStats();
      if (!stats || typeof stats.forEach !== "function") return;

      const now = Date.now();
      const dtSec = this.prevTimestamp > 0 && now > this.prevTimestamp
        ? (now - this.prevTimestamp) / 1000
        : 0;

      let rttMs = null;
      let availableOutgoingBitrateKbps = null;
      let activeLocalCandidateId = null;

      let audioPacketsReceived = 0;
      let audioPacketsLost = 0;
      let hasAudioInbound = false;
      let audioJitterMs = null;
      let audioBytesIn = 0;
      let audioBytesOut = 0;
      let audioCodec = null;

      let videoPacketsReceived = 0;
      let videoPacketsLost = 0;
      let hasVideoInbound = false;
      let hasVideoOutbound = false;
      let videoBytesIn = 0;
      let videoBytesOut = 0;
      let fps = null;
      let frameWidth = null;
      let frameHeight = null;
      let framesDropped = null;
      let videoCodec = null;

      let selectedTransportPair = null;
      const candidatePairs = [];

      stats.forEach((report) => {
        if (report.type === "transport" && report.selectedCandidatePairId) {
          selectedTransportPair = report.selectedCandidatePairId;
        }
        if (report.type === "candidate-pair") {
          candidatePairs.push(report);
        }

        if (report.type === "inbound-rtp" && !report.isRemote) {
          const kind = report.kind || report.mediaType;
          const codecReport = report.codecId && stats.get ? stats.get(report.codecId) : null;
          if (kind === "audio") {
            hasAudioInbound = true;
            if (typeof report.packetsReceived === "number") {
              audioPacketsReceived += report.packetsReceived;
            }
            if (typeof report.packetsLost === "number") {
              audioPacketsLost += Math.max(0, report.packetsLost);
            }
            if (typeof report.jitter === "number") {
              const jMs = Math.round(report.jitter * 10000) / 10;
              audioJitterMs = audioJitterMs === null ? jMs : Math.max(audioJitterMs, jMs);
            }
            if (typeof report.bytesReceived === "number") {
              audioBytesIn += report.bytesReceived;
            }
            if (!audioCodec && codecReport?.mimeType) {
              audioCodec = cleanCodecName(codecReport.mimeType);
            }
          } else if (kind === "video") {
            hasVideoInbound = true;
            if (typeof report.packetsReceived === "number") {
              videoPacketsReceived += report.packetsReceived;
            }
            if (typeof report.packetsLost === "number") {
              videoPacketsLost += Math.max(0, report.packetsLost);
            }
            if (typeof report.bytesReceived === "number") {
              videoBytesIn += report.bytesReceived;
            }
            if (typeof report.framesPerSecond === "number") {
              fps = Math.round(report.framesPerSecond * 10) / 10;
            }
            if (typeof report.frameWidth === "number" && report.frameWidth > 0) {
              frameWidth = report.frameWidth;
            }
            if (typeof report.frameHeight === "number" && report.frameHeight > 0) {
              frameHeight = report.frameHeight;
            }
            if (typeof report.framesDropped === "number") {
              framesDropped = (framesDropped || 0) + report.framesDropped;
            }
            if (!videoCodec && codecReport?.mimeType) {
              videoCodec = cleanCodecName(codecReport.mimeType);
            }
          }
        }

        if (report.type === "outbound-rtp" && !report.isRemote) {
          const kind = report.kind || report.mediaType;
          const codecReport = report.codecId && stats.get ? stats.get(report.codecId) : null;
          if (kind === "audio") {
            if (typeof report.bytesSent === "number") {
              audioBytesOut += report.bytesSent;
            }
            if (!audioCodec && codecReport?.mimeType) {
              audioCodec = cleanCodecName(codecReport.mimeType);
            }
          } else if (kind === "video") {
            hasVideoOutbound = true;
            if (typeof report.bytesSent === "number") {
              videoBytesOut += report.bytesSent;
            }
            if (fps === null && typeof report.framesPerSecond === "number") {
              fps = Math.round(report.framesPerSecond * 10) / 10;
            }
            if (frameWidth === null && typeof report.frameWidth === "number" && report.frameWidth > 0) {
              frameWidth = report.frameWidth;
            }
            if (frameHeight === null && typeof report.frameHeight === "number" && report.frameHeight > 0) {
              frameHeight = report.frameHeight;
            }
            if (!videoCodec && codecReport?.mimeType) {
              videoCodec = cleanCodecName(codecReport.mimeType);
            }
          }
        }
      });

      const activePair =
        (selectedTransportPair && stats.get?.(selectedTransportPair)) ||
        candidatePairs.find((p) => p.nominated && p.state === "succeeded") ||
        candidatePairs.find((p) => p.state === "succeeded") ||
        null;

      if (activePair) {
        if (typeof activePair.currentRoundTripTime === "number") {
          rttMs = Math.round(activePair.currentRoundTripTime * 10000) / 10;
        }
        if (typeof activePair.availableOutgoingBitrate === "number") {
          availableOutgoingBitrateKbps = Math.round(activePair.availableOutgoingBitrate / 1000);
        }
        if (activePair.localCandidateId) {
          activeLocalCandidateId = activePair.localCandidateId;
        }
      }

      let candidateType = "unknown";
      let relayUsed = false;
      let transportProtocol = null;

      if (activeLocalCandidateId && stats.get) {
        const localCand = stats.get(activeLocalCandidateId);
        const rawType = String(localCand?.candidateType || "").toLowerCase();
        if (rawType === "relay") {
          candidateType = "relayed";
          relayUsed = true;
        } else if (rawType === "host" || rawType === "srflx" || rawType === "prflx") {
          candidateType = "direct";
          relayUsed = false;
        }
        if (typeof localCand?.protocol === "string") {
          transportProtocol = localCand.protocol.toLowerCase().slice(0, 16);
        }
      }

      let audioBitrateKbps = null;
      let videoBitrateKbps = null;
      let incomingBitrateKbps = null;
      let outgoingBitrateKbps = null;
      let packetLossPercent = null;

      if (dtSec > 0) {
        const dAudioIn = Math.max(0, audioBytesIn - this.prevAudioBytesIn);
        const dAudioOut = Math.max(0, audioBytesOut - this.prevAudioBytesOut);
        const dVideoIn = Math.max(0, videoBytesIn - this.prevVideoBytesIn);
        const dVideoOut = Math.max(0, videoBytesOut - this.prevVideoBytesOut);

        if (hasAudioInbound || audioBytesOut > 0) {
          audioBitrateKbps = Math.round(((dAudioIn + dAudioOut) * 8) / (dtSec * 1000));
        }
        if (hasVideoInbound || hasVideoOutbound) {
          videoBitrateKbps = Math.round(((dVideoIn + dVideoOut) * 8) / (dtSec * 1000));
        }
        incomingBitrateKbps = Math.round(((dAudioIn + dVideoIn) * 8) / (dtSec * 1000));
        outgoingBitrateKbps = Math.round(((dAudioOut + dVideoOut) * 8) / (dtSec * 1000));

        const dAudioRx = Math.max(0, audioPacketsReceived - this.prevAudioPacketsIn);
        const dAudioLost = Math.max(0, audioPacketsLost - this.prevAudioPacketsLost);
        const dVideoRx = Math.max(0, videoPacketsReceived - this.prevVideoPacketsIn);
        const dVideoLost = Math.max(0, videoPacketsLost - this.prevVideoPacketsLost);
        const totalDeltaRx = dAudioRx + dVideoRx;
        const totalDeltaLost = dAudioLost + dVideoLost;
        if (totalDeltaRx + totalDeltaLost > 0) {
          packetLossPercent = Math.min(
            100,
            Math.round((totalDeltaLost / (totalDeltaRx + totalDeltaLost)) * 1000) / 10,
          );
        }
      }

      this.prevTimestamp = now;
      this.prevAudioBytesIn = audioBytesIn;
      this.prevAudioBytesOut = audioBytesOut;
      this.prevVideoBytesIn = videoBytesIn;
      this.prevVideoBytesOut = videoBytesOut;
      this.prevAudioPacketsIn = audioPacketsReceived;
      this.prevAudioPacketsLost = audioPacketsLost;
      this.prevVideoPacketsIn = videoPacketsReceived;
      this.prevVideoPacketsLost = videoPacketsLost;

      const jitterMs = audioJitterMs;
      const qualityBand = classifyWebRtcQualityBand(
        { rttMs, jitterMs, packetLossPercent },
        this.thresholds,
      );

      // Map to UI adaptive preset band with hysteresis
      let instantQuality = "good";
      if (this.pc.iceConnectionState === "disconnected") {
        instantQuality = "reconnecting";
      } else if (qualityBand === "excellent") {
        instantQuality = "excellent";
      } else if (qualityBand === "good") {
        instantQuality = "good";
      } else if (qualityBand === "poor") {
        instantQuality =
          (rttMs !== null && rttMs > 400) || (packetLossPercent !== null && packetLossPercent > 8)
            ? "poor"
            : "weak";
      }

      if (instantQuality === this.currentQuality) {
        this.pendingQuality = null;
        this.pendingCount = 0;
      } else if (instantQuality === this.pendingQuality) {
        this.pendingCount += 1;
        if (this.pendingCount >= this.HYSTERESIS_THRESHOLD) {
          this.currentQuality = instantQuality;
          this.pendingQuality = null;
          this.pendingCount = 0;
          this.onQualityChange(this.currentQuality);
        }
      } else {
        this.pendingQuality = instantQuality;
        this.pendingCount = 1;
      }

      const audioStatus = hasAudioInbound
        ? "active"
        : audioBytesOut > 0
          ? "outbound-only"
          : "inactive";
      const videoStatus =
        hasVideoInbound || hasVideoOutbound
          ? "active"
          : this.isVideoCall
            ? "inactive"
            : "audio-only";

      const combinedBitrate =
        incomingBitrateKbps !== null && outgoingBitrateKbps !== null
          ? incomingBitrateKbps + outgoingBitrateKbps
          : incomingBitrateKbps ?? outgoingBitrateKbps ?? null;

      this.seq += 1;

      const telemetry = {
        seq: this.seq,
        sampledAt: new Date(now).toISOString(),
        rttMs,
        jitterMs,
        packetLossPercent,
        incomingBitrateKbps,
        outgoingBitrateKbps,
        availableOutgoingBitrateKbps,
        bitrateKbps: combinedBitrate,
        candidateType,
        relayUsed,
        connectionState: this.pc.connectionState || "unknown",
        audio: {
          packetsReceived: hasAudioInbound ? audioPacketsReceived : null,
          packetsLost: hasAudioInbound ? audioPacketsLost : null,
          jitterMs: audioJitterMs,
          bitrateKbps: audioBitrateKbps,
          codec: audioCodec,
          status: audioStatus,
        },
        video: {
          packetsReceived: hasVideoInbound ? videoPacketsReceived : null,
          packetsLost: hasVideoInbound ? videoPacketsLost : null,
          bitrateKbps: videoBitrateKbps,
          fps,
          frameWidth,
          frameHeight,
          framesDropped,
          codec: videoCodec,
          status: videoStatus,
        },
        connection: {
          iceConnectionState: this.pc.iceConnectionState || "unknown",
          iceGatheringState: this.pc.iceGatheringState || "unknown",
          peerConnectionState: this.pc.connectionState || "unknown",
          candidateType,
          relayUsed,
          transportProtocol,
          connectionEstablishmentMs: this.connectionEstablishmentMs,
        },
      };

      const uiMetrics = {
        ...telemetry,
        rtt: rttMs,
        packetLoss: packetLossPercent,
        jitter: jitterMs,
        bitrate: combinedBitrate,
        fps,
        droppedFrames: framesDropped,
      };

      this.onStatsUpdate(uiMetrics);

      // Emit telemetry sample once delta calculations are valid (seq >= 2 or valid RTT/jitter)
      if (
        typeof this.onTelemetrySample === "function" &&
        (this.seq >= 2 || rttMs !== null || jitterMs !== null)
      ) {
        this.onTelemetrySample(telemetry);
      }
    } catch {
      // getStats() failure fallback — never crash active call
    }
  }
}
