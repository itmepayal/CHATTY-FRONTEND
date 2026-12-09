import { axiosInstance } from "../axios.js";

export const getMlsStatusApi = async () => {
  const res = await axiosInstance.get("/e2ee/mls/status", {
    withCredentials: true,
  });
  return res.data?.data;
};

export const uploadMlsKeyPackagesApi = async ({ deviceId, packages }) => {
  const res = await axiosInstance.post(
    "/e2ee/mls/key-packages",
    { deviceId, packages },
    { withCredentials: true },
  );
  return res.data?.data;
};

export const getMlsKeyPackageCountApi = async (deviceId) => {
  const res = await axiosInstance.get("/e2ee/mls/key-packages/count", {
    params: { deviceId },
    withCredentials: true,
  });
  return res.data?.data;
};

export const claimMlsKeyPackagesApi = async ({
  targetUserIds,
  ciphersuite,
  excludeDeviceIds,
}) => {
  const res = await axiosInstance.post(
    "/e2ee/mls/key-packages/claim",
    { targetUserIds, ciphersuite, excludeDeviceIds },
    { withCredentials: true },
  );
  return res.data?.data;
};

export const initMlsConversationApi = async ({
  conversationType,
  conversationId,
  mlsGroupId,
  senderDeviceId,
  ciphersuite,
}) => {
  const res = await axiosInstance.post(
    "/e2ee/mls/conversations/init",
    {
      conversationType,
      conversationId,
      mlsGroupId,
      senderDeviceId,
      ciphersuite,
      protocolVersion: "mls-v3",
    },
    { withCredentials: true },
  );
  return res.data?.data;
};

export const getMlsConversationStateApi = async (conversationType, conversationId) => {
  const res = await axiosInstance.get(
    `/e2ee/mls/conversations/${encodeURIComponent(conversationType)}/${encodeURIComponent(conversationId)}`,
    { withCredentials: true },
  );
  return res.data?.data;
};

export const relayMlsMessageApi = async (payload) => {
  const res = await axiosInstance.post("/e2ee/mls/messages/relay", payload, {
    withCredentials: true,
  });
  return res.data?.data;
};

export const syncMlsConversationEventsApi = async (
  mlsGroupId,
  { deviceId, afterEpoch = 0, afterSequence = 0, limit = 100 },
) => {
  const res = await axiosInstance.get(
    `/e2ee/mls/conversations/${encodeURIComponent(mlsGroupId)}/sync`,
    {
      params: { deviceId, afterEpoch, afterSequence, limit },
      withCredentials: true,
    },
  );
  return res.data?.data;
};

export const listPendingMlsWelcomesApi = async (deviceId) => {
  const res = await axiosInstance.get("/e2ee/mls/welcomes", {
    params: { deviceId },
    withCredentials: true,
  });
  return res.data?.data;
};

export const ackMlsWelcomeApi = async (welcomeId, deviceId) => {
  const res = await axiosInstance.post(
    `/e2ee/mls/welcomes/${encodeURIComponent(welcomeId)}/ack`,
    { deviceId },
    { withCredentials: true },
  );
  return res.data?.data;
};
