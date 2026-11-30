import { create } from "zustand";
import { customToast as toast } from "../components/toast/customToastService.js";
import { axiosInstance } from "../lib/axios.js";
import { SOCKET_URL } from "../config/env.config.js";

const resolveMediaUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  if (rawUrl.startsWith("data:") || /^https?:\/\//i.test(rawUrl)) {
    return rawUrl;
  }
  const base = (SOCKET_URL || "http://localhost:8080").replace(/\/+$/, "");
  return rawUrl.startsWith("/") ? `${base}${rawUrl}` : `${base}/${rawUrl}`;
};

const normalizeImageDto = (item) => {
  if (!item) return null;
  const resolved = resolveMediaUrl(item.imageUrl || item.url || "");
  return {
    ...item,
    id: item.id || item._id || item.publicId,
    imageUrl: resolved,
    url: resolved,
  };
};

export const AI_MAX_TEXT_LENGTH = 2000;
export const AI_CHAT_MAX_LENGTH = 400;
export const AI_TONES = [
  "formal",
  "casual",
  "friendly",
  "professional",
  "persuasive",
  "shorter",
  "expand",
];

let requestSeq = 0;

const unwrap = (res) => res?.data?.data ?? {};

export const isAiAbort = (error) =>
  error?.code === "ERR_CANCELED" || error?.name === "CanceledError";

const errorMessage = (error) => {
  if (error?.response?.status === 429) {
    return "Too many AI requests. Please wait a minute.";
  }
  return (
    error?.response?.data?.message ||
    "AI is unavailable right now. Please try again."
  );
};

export const useAiStore = create((set, get) => ({
  isLoading: false,
  activeAction: null,
  result: null,

  // Stored state for Studio views
  smartReplies: [],
  generatedImages: [],
  tasks: [],
  dailyDigest: null,
  usage: null,
  conversations: [],
  activeConversation: null,

  _run: async ({ action, label, text, request, pick }) => {
    const clean = (text || "").trim();
    if (!clean) {
      toast.error("Type something first.");
      return null;
    }
    if (clean.length > AI_MAX_TEXT_LENGTH) {
      toast.error(`Text must be at most ${AI_MAX_TEXT_LENGTH} characters.`);
      return null;
    }

    const seq = ++requestSeq;
    set({ isLoading: true, activeAction: action, result: null });

    try {
      const res = await request(clean);
      if (seq !== requestSeq) return null; // stale

      const data = unwrap(res);
      const picked = pick(data);
      if (!picked.value) throw new Error("Empty AI response");

      const result = {
        action,
        label,
        original: clean,
        value: picked.value,
        changes: picked.changes ?? [],
      };
      set({ result });
      return result;
    } catch (error) {
      if (seq !== requestSeq) return null;
      console.error(`AI ${action} error:`, error);
      toast.error(errorMessage(error));
      return null;
    } finally {
      if (seq === requestSeq) set({ isLoading: false, activeAction: null });
    }
  },

  correctEnglish: (text) =>
    get()._run({
      action: "correct",
      label: "Grammar fixed",
      text,
      request: (t) =>
        axiosInstance.post(
          "/ai/correct",
          { text: t },
          { withCredentials: true },
        ),
      pick: (d) => ({
        value: d.corrected,
        changes: Array.isArray(d.changes) ? d.changes : [],
      }),
    }),

  rewriteText: (text, tone) => {
    if (!AI_TONES.includes(tone)) {
      toast.error("Invalid tone.");
      return Promise.resolve(null);
    }
    return get()._run({
      action: "rewrite",
      label: `Rewritten (${tone})`,
      text,
      request: (t) =>
        axiosInstance.post(
          "/ai/rewrite",
          { text: t, tone },
          { withCredentials: true },
        ),
      pick: (d) => ({ value: d.rewritten }),
    });
  },

  hinglishToEnglish: (text) =>
    get()._run({
      action: "hinglish",
      label: "Translated to English",
      text,
      request: (t) =>
        axiosInstance.post(
          "/ai/hinglish",
          { text: t },
          { withCredentials: true },
        ),
      pick: (d) => ({ value: d.translated }),
    }),

  composeMessage: async ({ intent, tone = "professional", length = "medium", format = "chat" }) => {
    set({ isLoading: true, activeAction: "compose" });
    try {
      const res = await axiosInstance.post("/ai/compose", { intent, tone, length, format });
      return unwrap(res).composed;
    } catch (e) {
      toast.error(errorMessage(e));
      return null;
    } finally {
      set({ isLoading: false, activeAction: null });
    }
  },

  generateEmail: async ({ recipient, subject, points, tone }) => {
    set({ isLoading: true, activeAction: "email" });
    try {
      const res = await axiosInstance.post("/ai/email", { recipient, subject, points, tone });
      return unwrap(res).email;
    } catch (e) {
      toast.error(errorMessage(e));
      return null;
    } finally {
      set({ isLoading: false, activeAction: null });
    }
  },

  translateMessage: async (text, targetLanguage = "en") => {
    set({ isLoading: true, activeAction: "translate" });
    try {
      const res = await axiosInstance.post("/ai/translate", { text, targetLanguage });
      return unwrap(res).translated;
    } catch (e) {
      toast.error(errorMessage(e));
      return null;
    } finally {
      set({ isLoading: false, activeAction: null });
    }
  },

  fetchSmartReplies: async (messages, lastMessage) => {
    try {
      const res = await axiosInstance.post("/ai/smart-reply", { messages, lastMessage });
      const suggestions = unwrap(res).suggestions || [];
      set({ smartReplies: suggestions });
      return suggestions;
    } catch (e) {
      return [];
    }
  },

  summarizeMessage: async (text) => {
    set({ isLoading: true, activeAction: "summarize" });
    try {
      const res = await axiosInstance.post("/ai/summarize", { text });
      return unwrap(res);
    } catch (e) {
      toast.error(errorMessage(e));
      return null;
    } finally {
      set({ isLoading: false, activeAction: null });
    }
  },

  summarizeConversation: async (messages, title) => {
    set({ isLoading: true, activeAction: "summarize_conv" });
    try {
      const res = await axiosInstance.post("/ai/conversation/summarize", { messages, title });
      return unwrap(res);
    } catch (e) {
      toast.error(errorMessage(e));
      return null;
    } finally {
      set({ isLoading: false, activeAction: null });
    }
  },

  recentImagesLoading: false,
  imageJobStatus: null,
  generateImage: async ({
    prompt,
    style = "digital-art",
    aspectRatio = "1:1",
    quality = "balanced",
    forceRegenerate = false,
    signal,
  }) => {
    const cleanPrompt = String(prompt || "").trim();
    if (!cleanPrompt) {
      toast.error("Please enter a prompt first.");
      return null;
    }
    set({
      isLoading: true,
      activeAction: "image",
      imageJobStatus: { status: "PENDING", queuePosition: null, waitTimeSec: null },
    });
    try {
      const startRes = await axiosInstance.post(
        "/ai/image/generate",
        {
          prompt: cleanPrompt,
          style,
          aspectRatio,
          quality,
          forceRegenerate,
          async: true,
        },
        { signal, timeout: 15000 },
      );
      const startData = unwrap(startRes);

      let img = null;
      if (startData?.jobId) {
        const jobId = startData.jobId;
        set({
          imageJobStatus: {
            jobId,
            status: startData.status || "PENDING",
            queuePosition: startData.queuePosition ?? null,
            waitTimeSec: startData.waitTimeSec ?? null,
          },
        });

        const deadline = Date.now() + 130000;
        while (Date.now() < deadline) {
          if (signal?.aborted) {
            await axiosInstance.post(`/ai/image/cancel/${jobId}`).catch(() => {});
            return null;
          }
          const statusRes = await axiosInstance.get(`/ai/image/status/${jobId}`, {
            signal,
            timeout: 15000,
          });
          const job = unwrap(statusRes);
          set({
            imageJobStatus: {
              jobId,
              status: job.status,
              queuePosition: job.queuePosition ?? null,
              waitTimeSec: job.waitTimeSec ?? null,
            },
          });

          if (job.status === "COMPLETED" && job.result) {
            img = normalizeImageDto(job.result);
            break;
          }
          if (job.status === "FAILED") {
            toast.error(job.failureReason || "Image generation failed.");
            return null;
          }
          if (job.status === "CANCELLED") {
            toast("Image generation cancelled.");
            return null;
          }

          const delayMs = Math.min(
            3500,
            Math.max(1200, Math.round((Number(job.waitTimeSec) || 3) * 300)),
          );
          await new Promise((r) => setTimeout(r, delayMs));
        }

        if (!img) {
          toast.error("Image generation timed out in worker queue.");
          return null;
        }
      } else {
        img = normalizeImageDto(startData);
      }

      if (!img?.imageUrl || !/^https:\/\//i.test(img.imageUrl)) {
        toast.error("Image generation did not return a valid image URL.");
        return null;
      }
      set((s) => ({
        generatedImages: [
          img,
          ...s.generatedImages.filter((x) => (x.id || x._id) !== img.id),
        ].slice(0, 12),
      }));
      toast.success(
        img.deduplicated ? "Loaded recent identical creation!" : "Image created in AI Studio!",
      );
      return img;
    } catch (e) {
      if (e?.name === "CanceledError" || e?.code === "ERR_CANCELED") {
        return null;
      }
      toast.error(errorMessage(e));
      return null;
    } finally {
      set({ isLoading: false, activeAction: null, imageJobStatus: null });
    }
  },

  cancelImageGeneration: async () => {
    const jobId = get().imageJobStatus?.jobId;
    if (!jobId) return;
    try {
      await axiosInstance.post(`/ai/image/cancel/${jobId}`);
    } catch {}
  },

  fetchRecentImages: async (limit = 12) => {
    set({ recentImagesLoading: true });
    try {
      const res = await axiosInstance.get("/ai/image/recent", {
        params: { limit },
        timeout: 15000,
      });
      const list = Array.isArray(unwrap(res)) ? unwrap(res) : [];
      set({
        generatedImages: list.map(normalizeImageDto).filter(Boolean),
      });
    } catch (_e) {
      // Keep existing list if transient network error
    } finally {
      set({ recentImagesLoading: false });
    }
  },

  deleteRecentImage: async (id) => {
    if (!id) return false;
    try {
      await axiosInstance.delete(`/ai/image/${id}`);
      set((s) => ({
        generatedImages: s.generatedImages.filter(
          (item) => (item.id || item._id) !== id,
        ),
      }));
      toast.success("Creation removed.");
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    }
  },

  downloadRecentImage: async (item) => {
    const id = item?.id || item?._id;
    try {
      if (id) {
        const res = await axiosInstance.get(`/ai/image/${id}/download`, {
          responseType: "blob",
          timeout: 30000,
        });
        const blobUrl = URL.createObjectURL(res.data);
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = `chatty-ai-${id}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(blobUrl);
        return true;
      }
      const fallbackUrl = item?.imageUrl || item?.url;
      if (fallbackUrl) {
        window.open(fallbackUrl, "_blank", "noopener,noreferrer");
      }
      return false;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    }
  },

  generateAvatar: async (name, style = "modern") => {
    set({ isLoading: true, activeAction: "avatar" });
    try {
      const res = await axiosInstance.post("/ai/image/avatar", { name, style });
      return unwrap(res);
    } catch (e) {
      toast.error(errorMessage(e));
      return null;
    } finally {
      set({ isLoading: false, activeAction: null });
    }
  },

  generateSticker: async (prompt, emotion = "happy") => {
    set({ isLoading: true, activeAction: "sticker" });
    try {
      const res = await axiosInstance.post("/ai/image/sticker", { prompt, emotion });
      return unwrap(res);
    } catch (e) {
      toast.error(errorMessage(e));
      return null;
    } finally {
      set({ isLoading: false, activeAction: null });
    }
  },

  removeBackground: async (imageUrl) => {
    set({ isLoading: true, activeAction: "remove_bg" });
    try {
      const res = await axiosInstance.post("/ai/image/remove-bg", { imageUrl });
      return unwrap(res);
    } catch (e) {
      toast.error(errorMessage(e));
      return null;
    } finally {
      set({ isLoading: false, activeAction: null });
    }
  },

  extractTasks: async (text, chatId) => {
    try {
      const res = await axiosInstance.post("/ai/productivity/tasks/extract", { text, chatId });
      const tasks = unwrap(res).tasks || [];
      if (tasks.length > 0) {
        set((s) => ({ tasks: [...tasks, ...s.tasks] }));
        toast.success(`Extracted ${tasks.length} action item(s)!`);
      }
      return tasks;
    } catch (e) {
      return [];
    }
  },

  fetchTasks: async (status) => {
    try {
      const res = await axiosInstance.get("/ai/productivity/tasks", { params: { status } });
      const tasks = unwrap(res) || [];
      set({ tasks });
      return tasks;
    } catch (e) {
      return [];
    }
  },

  updateTaskStatus: async (taskId, status) => {
    try {
      const res = await axiosInstance.patch(`/ai/productivity/tasks/${taskId}`, { status });
      const updated = unwrap(res);
      set((s) => ({
        tasks: s.tasks.map((t) => (t._id === taskId ? updated : t)),
      }));
      return updated;
    } catch (e) {
      toast.error(errorMessage(e));
      return null;
    }
  },

  checkSecurity: async (text) => {
    try {
      const res = await axiosInstance.post("/ai/security/moderate", { text });
      return unwrap(res);
    } catch (e) {
      return { safe: true };
    }
  },

  fetchDailyDigest: async () => {
    try {
      const res = await axiosInstance.get("/ai/productivity/digest");
      const digest = unwrap(res);
      set({ dailyDigest: digest });
      return digest;
    } catch (e) {
      return null;
    }
  },

  fetchUsage: async () => {
    try {
      const res = await axiosInstance.get("/ai/usage");
      const usage = unwrap(res);
      set({ usage });
      return usage;
    } catch (e) {
      return null;
    }
  },

  chatWithAi: async (message, conversationId = null) => {
    set({ isLoading: true, activeAction: "chat" });
    try {
      const res = await axiosInstance.post("/ai/chat", { message, conversationId });
      return unwrap(res);
    } catch (e) {
      toast.error(errorMessage(e));
      return null;
    } finally {
      set({ isLoading: false, activeAction: null });
    }
  },

  fetchHistory: async (conversationId) => {
    try {
      const res = await axiosInstance.get("/ai/history", { params: { conversationId } });
      const conversations = unwrap(res);
      set({ conversations });
      return conversations;
    } catch (e) {
      return [];
    }
  },

  askChatbot: async (history, { signal } = {}) => {
    const last = history?.[history.length - 1];
    if (!last || last.role !== "user" || !last.content?.trim()) {
      throw new Error("Type something first.");
    }
    if (last.content.length > AI_CHAT_MAX_LENGTH) {
      throw new Error(
        `Message must be at most ${AI_CHAT_MAX_LENGTH} characters.`,
      );
    }

    try {
      const res = await axiosInstance.post(
        "/ai/chatbot",
        { messages: history },
        { withCredentials: true, signal },
      );
      const reply = (unwrap(res).reply || "").trim();
      if (!reply) throw new Error("Empty AI response");
      return reply;
    } catch (error) {
      if (isAiAbort(error)) throw error;
      console.error("AI chatbot error:", error);
      throw new Error(errorMessage(error));
    }
  },

  clearResult: () => set({ result: null }),

  // Group & Community AI
  groupSummarize: async (messages, groupName) => {
    set({ isLoading: true, activeAction: "group_summarize" });
    try {
      const res = await axiosInstance.post("/ai/group/summarize", { messages, groupName });
      return unwrap(res);
    } catch (e) {
      toast.error(errorMessage(e));
      return null;
    } finally {
      set({ isLoading: false, activeAction: null });
    }
  },

  communityAssistant: async (query, guidelines) => {
    set({ isLoading: true, activeAction: "community_assistant" });
    try {
      const res = await axiosInstance.post("/ai/community/assistant", { query, guidelines });
      return unwrap(res).reply;
    } catch (e) {
      toast.error(errorMessage(e));
      return null;
    } finally {
      set({ isLoading: false, activeAction: null });
    }
  },

  createAnnouncement: async (topic, keyPoints) => {
    set({ isLoading: true, activeAction: "announcement" });
    try {
      const res = await axiosInstance.post("/ai/group/announcement", { topic, keyPoints });
      return unwrap(res).announcement;
    } catch (e) {
      toast.error(errorMessage(e));
      return null;
    } finally {
      set({ isLoading: false, activeAction: null });
    }
  },

  // Natural Language Search
  searchWithAi: async (query, messages) => {
    set({ isLoading: true, activeAction: "search" });
    try {
      const res = await axiosInstance.post("/ai/productivity/search", { query, messages });
      return unwrap(res).matches || [];
    } catch (e) {
      toast.error(errorMessage(e));
      return [];
    } finally {
      set({ isLoading: false, activeAction: null });
    }
  },

  // Personalization & Memory
  clearMemory: async () => {
    try {
      await axiosInstance.delete("/ai/personalization/memory");
      toast.success("AI memory and learned patterns cleared.");
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    }
  },

  updatePreferences: async (prefs) => {
    try {
      const res = await axiosInstance.patch("/ai/personalization/preferences", prefs);
      toast.success("AI preferences saved.");
      return unwrap(res);
    } catch (e) {
      toast.error(errorMessage(e));
      return null;
    }
  },

  reset: () => {
    requestSeq++;
    set({ isLoading: false, activeAction: null, result: null });
  },
}));
