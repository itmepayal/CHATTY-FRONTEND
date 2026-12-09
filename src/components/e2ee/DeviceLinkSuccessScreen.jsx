import { CheckCircle2, Loader2 } from "lucide-react";

export function DeviceLinkSuccessScreen({ onContinue }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-6 space-y-4">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-success/15 text-success">
        <CheckCircle2 className="h-9 w-9" />
      </div>
      <div className="space-y-1.5">
        <h2 className="text-xl font-semibold text-base-content">
          Device approved
        </h2>
        <p className="text-sm text-base-content/70 max-w-sm">
          This browser is now trusted and your conversations are opening automatically.
        </p>
      </div>
      {onContinue ? (
        <button
          type="button"
          onClick={onContinue}
          className="btn btn-primary btn-sm px-6"
        >
          Open chats
        </button>
      ) : (
        <div className="inline-flex items-center gap-2 text-xs text-base-content/60">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>Opening chats...</span>
        </div>
      )}
    </div>
  );
}

export default DeviceLinkSuccessScreen;
