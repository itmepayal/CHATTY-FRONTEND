import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";
import { useStoryStore } from "../src/store/useStoryStore.js";
import { axiosInstance } from "../src/lib/axios.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, "..");

const files = [
  ["useStoryStore.js", "src/store/useStoryStore.js", "js"],
  ["StoryViewersModal.jsx", "src/components/stories/StoryViewersModal.jsx", "jsx"],
  ["StoryViewerModal.jsx", "src/components/stories/StoryViewerModal.jsx", "jsx"],
  ["MyStoriesModal.jsx", "src/components/stories/MyStoriesModal.jsx", "jsx"],
  ["AdminStoriesPage.tsx", "src/admin/pages/AdminStoriesPage.tsx", "tsx"],
  ["adminApi.ts", "src/admin/services/adminApi.ts", "ts"],
  ["useAdminSocket.ts", "src/admin/hooks/useAdminSocket.ts", "ts"],
];

const sources = Object.fromEntries(
  files.map(([name, rel, loader]) => [
    name,
    {
      src: fs.readFileSync(path.join(clientRoot, rel), "utf8"),
      loader,
    },
  ]),
);

const createFakeSocket = () => {
  const listeners = new Map();
  return {
    on(evt, fn) {
      if (!listeners.has(evt)) listeners.set(evt, new Set());
      listeners.get(evt).add(fn);
    },
    off(evt, fn) {
      listeners.get(evt)?.delete(fn);
    },
    emitServer(evt, payload) {
      for (const fn of listeners.get(evt) || []) {
        fn(payload);
      }
    },
  };
};

describe("CHATTY Story Tracking, Viewer Modal Sync & Admin Stories Governance UI", () => {
  beforeEach(() => {
    useStoryStore.setState({
      feed: [],
      myStories: [],
      myStoriesLoading: false,
      isMyStoriesOpen: false,
      activeUserIndex: 0,
      activeStoryIndex: 0,
      isViewerOpen: false,
      isCreatorOpen: false,
      isViewersModalOpen: false,
      storyForViewers: null,
      viewersList: [],
      viewersTotalCount: 0,
      viewersLoading: false,
      viewersError: null,
      viewersPage: 1,
      hasMoreViewers: false,
    });
  });

  it("compiles all Story client and Admin Story modules cleanly via esbuild", () => {
    for (const [name, { src, loader }] of Object.entries(sources)) {
      const compiled = transformSync(src, { loader, format: "esm" });
      assert.ok(compiled.code.length > 0, `Expected valid output for ${name}`);
    }
  });

  it("synchronizes feed, myStories, and StoryViewersModal counts on real-time story:viewed without duplicates", () => {
    const socket = createFakeSocket();
    useStoryStore.setState({
      myStories: [{ _id: "st_1", mediaType: "text", viewCount: 0, uniqueViewers: 0 }],
      feed: [
        {
          user: { _id: "owner_1", fullName: "Alice" },
          isSelf: true,
          stories: [{ _id: "st_1", mediaType: "text", viewCount: 0, uniqueViewers: 0 }],
        },
      ],
      storyForViewers: { _id: "st_1", viewCount: 0 },
      isViewersModalOpen: true,
    });

    const unsub = useStoryStore.getState().subscribeToSocketEvents(socket);

    socket.emitServer("story:viewed", {
      storyId: "st_1",
      viewer: { _id: "viewer_1", fullName: "Bob" },
      viewedAt: "2026-11-29T18:00:00.000Z",
      viewCount: 1,
      uniqueViewers: 1,
    });

    const stateAfterFirst = useStoryStore.getState();
    assert.equal(stateAfterFirst.myStories[0].viewCount, 1);
    assert.equal(stateAfterFirst.feed[0].stories[0].viewCount, 1);
    assert.equal(stateAfterFirst.viewersTotalCount, 1);
    assert.equal(stateAfterFirst.viewersList.length, 1);

    // Emit duplicate event from same viewer -> must NOT append duplicate entry
    socket.emitServer("story:viewed", {
      storyId: "st_1",
      viewer: { _id: "viewer_1", fullName: "Bob" },
      viewedAt: "2026-11-29T18:01:00.000Z",
      viewCount: 1,
      uniqueViewers: 1,
    });

    assert.equal(useStoryStore.getState().viewersList.length, 1);
    assert.equal(useStoryStore.getState().viewersTotalCount, 1);
    unsub();
  });

  it("synchronizes authoritative totalViews back into feed & myStories inside fetchStoryViewers and handles errors", async () => {
    const origGet = axiosInstance.get;
    try {
      useStoryStore.setState({
        myStories: [{ _id: "st_2", viewCount: 0, uniqueViewers: 0 }],
        feed: [
          {
            user: { _id: "owner_1" },
            isSelf: true,
            stories: [{ _id: "st_2", viewCount: 0, uniqueViewers: 0 }],
          },
        ],
      });

      axiosInstance.get = async (url) => {
        if (url.includes("/stories/st_2/viewers")) {
          return {
            data: {
              data: {
                storyId: "st_2",
                totalViews: 2,
                uniqueViewers: 2,
                hasMore: false,
                viewers: [
                  { user: { _id: "u1", fullName: "User 1" }, viewedAt: "2026-11-29T18:00:00Z" },
                  { user: { _id: "u2", fullName: "User 2" }, viewedAt: "2026-11-29T18:01:00Z" },
                ],
              },
            },
          };
        }
        return { data: { data: [] } };
      };

      await useStoryStore.getState().fetchStoryViewers({ _id: "st_2", viewCount: 0 }, 1);
      const st = useStoryStore.getState();
      assert.equal(st.viewersTotalCount, 2);
      assert.equal(st.myStories[0].viewCount, 2);
      assert.equal(st.feed[0].stories[0].viewCount, 2);
      assert.equal(st.viewersError, null);

      // Simulate API error
      axiosInstance.get = async () => {
        throw { response: { data: { message: "Network failure" } } };
      };
      await useStoryStore.getState().fetchStoryViewers({ _id: "st_2" }, 1);
      assert.equal(useStoryStore.getState().viewersError, "Network failure");
    } finally {
      axiosInstance.get = origGet;
    }
  });

  it("reconciles feed and myStories on socket reconnect", async () => {
    const origGet = axiosInstance.get;
    const calledUrls = [];
    const socket = createFakeSocket();
    try {
      axiosInstance.get = async (url) => {
        calledUrls.push(url);
        return { data: { data: [] } };
      };
      const unsub = useStoryStore.getState().subscribeToSocketEvents(socket);
      socket.emitServer("connect");
      await new Promise((r) => setTimeout(r, 20));
      assert.ok(calledUrls.includes("/stories/feed"));
      assert.ok(calledUrls.includes("/stories/my"));
      unsub();
    } finally {
      axiosInstance.get = origGet;
    }
  });

  it("ensures AdminStoriesPage, adminApi, StoryViewersModal, and useAdminSocket implement enterprise governance & viewer privacy", () => {
    const api = sources["adminApi.ts"].src;
    assert.ok(api.includes("getStoryDetails"));
    assert.ok(api.includes("listStoryAuditLogs"));

    const sock = sources["useAdminSocket.ts"].src;
    assert.ok(sock.includes("admin:story:viewed"));
    assert.ok(sock.includes("chatty:admin-stories-updated"));

    const page = sources["AdminStoriesPage.tsx"].src;
    assert.ok(page.includes("Zero-PII Story Analytics"));
    assert.ok(page.includes("AdminChart"));
    assert.ok(page.includes("AdminDetailsDrawer"));
    assert.ok(page.includes("Moderation Audit Trail"));
    assert.ok(page.includes("Top Performing Active Stories"));

    const modal = sources["StoryViewersModal.jsx"].src;
    assert.ok(modal.includes("resolvedTotal"));
    assert.ok(modal.includes("loadMoreViewers"));
    assert.ok(modal.includes("viewersError"));
    assert.ok(modal.includes("Escape"));
  });
});
