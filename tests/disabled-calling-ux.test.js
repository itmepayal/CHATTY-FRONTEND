import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  usePlatformConfigStore,
  DEFAULT_PUBLIC_CONFIG,
} from "../src/store/usePlatformConfigStore.js";
import {
  CALLING_DISABLED_MESSAGE,
  CALLING_LOADING_MESSAGE,
  getCallingFeatureState,
  guardCallingAction,
} from "../src/hooks/useCallingEnabled.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readClient = (relPath) =>
  fs.readFileSync(path.resolve(__dirname, "..", relPath), "utf8");

describe("CHATTY Disabled Audio & Video Calling UI/UX & State Protection", () => {
  it("1. derives accurate calling feature states for enabled (true), disabled (false), and loading (null)", () => {
    const enabled = getCallingFeatureState(true);
    assert.equal(enabled.isEnabled, true);
    assert.equal(enabled.isDisabled, false);
    assert.equal(enabled.isLoading, false);
    assert.equal(enabled.canInitiate, true);
    assert.equal(enabled.tooltip, null);

    const disabled = getCallingFeatureState(false);
    assert.equal(disabled.isEnabled, false);
    assert.equal(disabled.isDisabled, true);
    assert.equal(disabled.isLoading, false);
    assert.equal(disabled.canInitiate, false);
    assert.equal(disabled.tooltip, CALLING_DISABLED_MESSAGE);

    const loading = getCallingFeatureState(null);
    assert.equal(loading.isEnabled, false);
    assert.equal(loading.isDisabled, false);
    assert.equal(loading.isLoading, true);
    assert.equal(loading.canInitiate, false);
    assert.equal(loading.tooltip, CALLING_LOADING_MESSAGE);
  });

  it("2. enforces centralized store synchronization and guardCallingAction across false -> true transitions", async () => {
    usePlatformConfigStore.setState({
      config: { ...DEFAULT_PUBLIC_CONFIG, callsEnabled: null },
      loaded: false,
      status: "loading",
    });
    assert.equal(guardCallingAction({ silent: true }), false);

    usePlatformConfigStore.getState().applyPublicConfig({
      callsEnabled: false,
      configVersion: 10,
    });
    assert.equal(usePlatformConfigStore.getState().config.callsEnabled, false);
    assert.equal(guardCallingAction({ silent: true }), false);

    usePlatformConfigStore.getState().applyPublicConfig({
      callsEnabled: true,
      configVersion: 11,
    });
    assert.equal(usePlatformConfigStore.getState().config.callsEnabled, true);
    assert.equal(guardCallingAction({ silent: true }), true);
  });

  it("3. guards group call startCall, joinCall, incoming calls, and live termination when callsEnabled becomes false", () => {
    const groupStoreSrc = readClient("src/store/useGroupCallStore.js");
    assert.ok(groupStoreSrc.includes("if (!guardCallingAction()) return;"));
    assert.ok(groupStoreSrc.includes('if (usePlatformConfigStore.getState().config?.callsEnabled === false) return;'));
    assert.ok(groupStoreSrc.includes("usePlatformConfigStore.subscribe("));
    assert.ok(groupStoreSrc.includes("calls-disabled-by-admin"));
    assert.ok(groupStoreSrc.includes("groupState.reset()"));
  });

  it("4. renders reusable CallFeatureIcon with Phone/Video, red circular X badge, reduced opacity, and loading state", () => {
    const iconSrc = readClient("src/components/Call/common/CallFeatureIcon.jsx");
    assert.ok(iconSrc.includes('from "lucide-react"'));
    assert.ok(iconSrc.includes("Phone"));
    assert.ok(iconSrc.includes("Video"));
    assert.ok(iconSrc.includes("X"));
    assert.ok(iconSrc.includes("bg-error"));
    assert.ok(iconSrc.includes("rounded-full"));
    assert.ok(iconSrc.includes("opacity-45"));
    assert.ok(iconSrc.includes("animate-pulse"));
    assert.ok(iconSrc.includes("data-calling-disabled"));
  });

  it("5. covers every 1:1 and group calling UI entry point with CallFeatureIcon, disabled, aria-disabled, cursor-not-allowed, and tooltip", () => {
    const entryPoints = [
      "src/components/Chat/Common/ChatHeader.jsx",
      "src/components/group/GroupChatHeader.jsx",
      "src/components/Chat/userInfo/UserInfoProfileHeader.jsx",
      "src/components/contact/ProfileCardModal.jsx",
      "src/components/Chat/ChatContainer.jsx",
      "src/components/group/GroupChatContainer.jsx",
      "src/components/group/GroupCallBanner.jsx",
      "src/components/group/common/IncomingGroupCall.jsx",
      "src/components/Call/CallHistoryPanel.jsx",
      "src/components/Sidebar/SidebarCallsTab.jsx",
      "src/components/modal/NewCallModal.jsx",
      "src/components/modal/CallDetailsModal.jsx",
    ];

    for (const file of entryPoints) {
      const src = readClient(file);
      assert.ok(
        src.includes("useCallingEnabled"),
        `${file} must subscribe to useCallingEnabled`,
      );
      assert.ok(
        src.includes("CallFeatureIcon"),
        `${file} must render CallFeatureIcon so icons stay visible with red X badge`,
      );
    }

    const chatPrimitives = readClient("src/components/Chat/Common/ChatHeaderPrimitives.jsx");
    assert.ok(chatPrimitives.includes('aria-disabled={disabled ? "true" : undefined}'));
    assert.ok(chatPrimitives.includes("cursor-not-allowed"));

    const headerMenu = readClient("src/components/Chat/Common/ChatHeaderActionsMenu.jsx");
    assert.ok(headerMenu.includes('aria-disabled={isDisabled ? "true" : undefined}'));
    assert.ok(headerMenu.includes("cursor-not-allowed"));

    const callUi = readClient("src/components/Call/CallUI.jsx");
    assert.ok(callUi.includes("useCallingEnabled"));
    assert.ok(callUi.includes("disabled={!isCallingEnabled}"));

    const callContext = readClient("src/context/CallContext.jsx");
    assert.ok(callContext.includes("guardCallingAction"));
    assert.ok(callContext.includes("calls-disabled-by-admin"));
    assert.ok(callContext.includes("cleanup(CALLING_DISABLED_MESSAGE)"));
  });
});
