import React, { useState, useEffect } from "react";
import {
  CheckSquare,
  ListTodo,
  Calendar,
  Check,
  Plus,
  Clock,
  Sparkles,
} from "lucide-react";
import { useAiStore } from "../../../store/useAiStore";
import { AIPageHeader } from "../AIPageHeader";
import { AIPromptEditor } from "../AIPromptEditor";
import { PrimaryButton, SecondaryButton } from "../../chat-ui";
import { customToast as toast } from "../../toast/customToastService";

export const ProductivityScreen = ({ onBack, onInsertIntoChat }) => {
  const [inputText, setInputText] = useState("");
  const { extractTasks, tasks, fetchTasks, updateTaskStatus, isLoading } =
    useAiStore();

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const handleExtract = async () => {
    if (!inputText.trim()) {
      return toast.error("Please enter chat notes to extract tasks from.");
    }
    await extractTasks(inputText);
    setInputText("");
  };

  const handleToggleTask = async (taskId, currentStatus) => {
    const nextStatus = currentStatus === "completed" ? "pending" : "completed";
    await updateTaskStatus(taskId, nextStatus);
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <AIPageHeader
        title="AI Productivity & Tasks"
        subtitle="Action item extraction, task tracking, and temporal reminders"
        badge="Workflow"
        onBack={onBack}
      />

      <div className="flex-1 overflow-y-auto space-y-4 pr-1">
        {/* Task Extractor Input */}
        <div>
          <label className="text-xs font-semibold text-base-content/75 block mb-1.5">
            Extract Action Items from Conversation / Notes
          </label>
          <AIPromptEditor
            value={inputText}
            onChange={setInputText}
            onSubmit={handleExtract}
            loading={isLoading}
            submitLabel="Extract Action Items"
            placeholder="e.g. 'Alex will deliver the API schema by Thursday 4 PM. Sarah should review with legal before Friday.'…"
          />
        </div>

        {/* Extracted Tasks List */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-bold text-base-content/75 uppercase tracking-wider flex items-center gap-1.5">
              <ListTodo className="size-3.5 text-primary" />
              Active Action Items ({tasks.length})
            </h4>
          </div>

          {tasks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-base-300 p-6 text-center text-xs text-base-content/50">
              No tasks extracted yet. Paste a message or meeting notes above to identify action items.
            </div>
          ) : (
            <div className="space-y-2">
              {tasks.map((task) => {
                const isCompleted = task.status === "completed";
                return (
                  <div
                    key={task._id}
                    onClick={() => handleToggleTask(task._id, task.status)}
                    className={`flex items-start gap-3 p-3 rounded-xl border transition-all cursor-pointer select-none ${
                      isCompleted
                        ? "bg-base-200/40 border-base-200 opacity-60"
                        : "bg-base-100 border-base-300/80 hover:border-primary/40 shadow-2xs"
                    }`}
                  >
                    <button
                      type="button"
                      className={`flex size-5 shrink-0 items-center justify-center rounded-md border mt-0.5 transition-colors ${
                        isCompleted
                          ? "bg-primary border-primary text-primary-content"
                          : "border-base-content/30 bg-base-100"
                      }`}
                    >
                      {isCompleted && <Check className="size-3.5 stroke-[3]" />}
                    </button>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-xs sm:text-sm font-medium leading-snug ${
                          isCompleted
                            ? "line-through text-base-content/60"
                            : "text-base-content"
                        }`}
                      >
                        {task.title || task.action}
                      </p>
                      {task.dueDate && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-base-content/50 mt-1">
                          <Clock className="size-3" />
                          Due: {new Date(task.dueDate).toLocaleDateString()}
                        </span>
                      )}
                    </div>

                    {task.priority && (
                      <span
                        className={`badge badge-xs capitalize font-bold rounded-full ${
                          task.priority === "high"
                            ? "bg-error/15 text-error"
                            : "bg-base-200 text-base-content/70"
                        }`}
                      >
                        {task.priority}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProductivityScreen;
