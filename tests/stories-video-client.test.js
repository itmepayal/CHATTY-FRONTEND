import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { useStoryStore } from "../src/store/useStoryStore.js";
import { axiosInstance } from "../src/lib/axios.js";

describe("Web Client Video Stories Store, Upload Cancellation & Cross-Platform Compatibility", () => {
  beforeEach(() => {
    useStoryStore.setState({
      feed: [],
      myStories: [],
      activeUserIndex: 0,
      activeStoryIndex: 0,
      isViewerOpen: false,
      isCreatorOpen: true,
      isPaused: false,
      isUploading: false,
      uploadProgress: 0,
    });
  });

  test("1. cancelUpload aborts an active video upload and resets upload state without clearing draft", async () => {
    const origPost = axiosInstance.post.bind(axiosInstance);
    let receivedSignal = null;
    axiosInstance.post = async (_url, _body, config) => {
      receivedSignal = config?.signal || null;
      return new Promise((_resolve, reject) => {
        config?.signal?.addEventListener("abort", () => {
          const err = new Error("canceled");
          err.code = "ERR_CANCELED";
          reject(err);
        });
      });
    };

    try {
      const fd = new FormData();
      fd.append("mediaType", "video");
      fd.append("duration", "12");

      const promise = useStoryStore.getState().createStory(fd);
      assert.equal(useStoryStore.getState().isUploading, true);
      assert.ok(receivedSignal);

      useStoryStore.getState().cancelUpload();
      assert.equal(receivedSignal.aborted, true);

      await assert.rejects(() => promise, (e) => e.code === "ERR_CANCELED");
      assert.equal(useStoryStore.getState().isUploading, false);
      assert.equal(useStoryStore.getState().uploadProgress, 0);
      assert.equal(useStoryStore.getState().isCreatorOpen, true);
    } finally {
      axiosInstance.post = origPost;
    }
  });

  test("2. Cross-platform video story payload (mediaUrl, thumbnailUrl, mimeType, duration) opens & navigates cleanly", () => {
    const mobileCreatedVideo = {
      _id: "st-rn-vid-1",
      mediaType: "video",
      mediaUrl: "https://res.cloudinary.com/demo/video/upload/sample.mp4",
      thumbnailUrl: "https://res.cloudinary.com/demo/video/upload/so_0/sample.jpg",
      mimeType: "video/mp4",
      duration: 22,
      expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      hasViewed: true,
    };

    useStoryStore.setState({
      feed: [
        {
          user: { _id: "u-self", fullName: "Mobile User" },
          isSelf: true,
          stories: [mobileCreatedVideo],
        },
      ],
      myStories: [mobileCreatedVideo],
    });

    useStoryStore.getState().openMyStoryViewer("st-rn-vid-1");
    const st = useStoryStore.getState();
    assert.equal(st.isViewerOpen, true);
    const active = st.feed[st.activeUserIndex].stories[st.activeStoryIndex];
    assert.equal(active.mediaType, "video");
    assert.equal(active.thumbnailUrl, mobileCreatedVideo.thumbnailUrl);
    assert.equal(active.duration, 22);

    st.nextStory();
    assert.equal(useStoryStore.getState().isViewerOpen, false);
  });
});
