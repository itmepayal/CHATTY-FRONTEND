import React from "react";
import { motion } from "framer-motion";

interface AdminLoadingSkeletonProps {
  rows?: number;
  cards?: number;
}

export const AdminLoadingSkeleton: React.FC<AdminLoadingSkeletonProps> = ({
  rows = 6,
  cards = 0,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.15 }}
      className="space-y-4"
    >
      {cards > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: cards }).map((_, idx) => (
            <div
              key={idx}
              className="h-24 rounded-2xl bg-base-100 border border-base-300 p-4 flex flex-col justify-between animate-pulse"
            >
              <div className="h-3 w-24 rounded bg-base-300" />
              <div className="h-7 w-16 rounded bg-base-300" />
            </div>
          ))}
        </div>
      )}
      {rows > 0 && (
        <div className="rounded-2xl bg-base-100 border border-base-300 p-4 space-y-3 animate-pulse">
          {Array.from({ length: rows }).map((_, idx) => (
            <div key={idx} className="h-10 rounded-xl bg-base-200/80 w-full" />
          ))}
        </div>
      )}
    </motion.div>
  );
};
