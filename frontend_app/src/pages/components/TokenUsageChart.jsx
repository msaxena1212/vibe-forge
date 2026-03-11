import React from "react";

export const TokenUsageChart = ({
  usedTokens = 0,
  remainingTokens = 0,
}) => {
  const totalDots = usedTokens + remainingTokens;

  return (
    <div className="w-full">
      <h3 className="text-white font-semibold mb-3">
        Today Tokens
      </h3>

      {/* Dots */}
      <div
        className="grid gap-2"
        style={{
          gridTemplateColumns: `repeat(${Math.min(totalDots, 10)}, minmax(0, 1fr))`,
        }}
      >
        {Array.from({ length: totalDots }).map((_, index) => (
          <span
            key={index}
            className={`w-3 h-3 rounded-full transition-all ${
              index < usedTokens
                ? "bg-red-500/100"
                : "bg-green-500/100"
            }`}
          />
        ))}
      </div>

      {/* Info */}
      <div className="flex justify-between mt-4 text-sm">
        <span className="text-gray-400">
          Used:{" "}
          <span className="text-white font-medium">
            {usedTokens}
          </span>
        </span>

        <span className="text-gray-400">
          Remaining:{" "}
          <span className="text-white font-medium">
            {remainingTokens}
          </span>
        </span>
      </div>
    </div>
  );
};
