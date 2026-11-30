export const getAiErrorMessage = (error, fallback = "AI is unavailable right now. Please try again.") => {
  const response = error?.response;
  const payload = response?.data || {};
  if (payload.code === "QUOTA_EXCEEDED") {
    const resets = payload.resetsAt ? new Date(payload.resetsAt).toLocaleDateString() : "the next billing month";
    return `Limit reached. Your AI quota resets on ${resets}.`;
  }
  if (!response) return "Cannot reach the server. Is the backend running?";
  if (response.status === 401 || response.status === 403) return "Please log in again.";
  if (response.status === 404) return "AI endpoint not found.";
  if (response.status === 429) return "Too many AI requests. Please wait a minute.";
  if (response.status >= 500) return payload.message || "The AI server encountered an error.";
  return payload.message || error?.message || fallback;
};
