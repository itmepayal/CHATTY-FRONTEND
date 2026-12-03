/** Stories arrive in backend playback order (oldest first); keep tray selection aligned with index 0. */
export const getFirstActiveStory = (stories = [], now = Date.now()) =>
  stories.find((story) => {
    if (!story) return false;
    const expiresAt = story.expiresAt ? new Date(story.expiresAt).getTime() : NaN;
    return !Number.isFinite(expiresAt) || expiresAt > now;
  }) || null;

export const getStoryThumbnailUrl = (story) => {
  if (story?.mediaType === "image") return story.mediaUrl || "";
  if (story?.mediaType === "video") return story.thumbnailUrl || "";
  return "";
};
