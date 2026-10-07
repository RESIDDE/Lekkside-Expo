import { RotateCw, TriangleAlert } from "lucide-react";

export function EventsLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="p-20 rounded-[3rem] text-center border border-slate-200 bg-white shadow-xl"
    >
      <TriangleAlert className="w-16 h-16 text-slate-300 mx-auto mb-6" />
      <p className="text-slate-900 text-xl font-display font-bold mb-2">
        We couldn't load events
      </p>
      <p className="text-slate-500 font-light mb-8">
        Check your connection and try again.
      </p>
      <button
        onClick={onRetry}
        className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-primary text-white font-bold uppercase text-xs tracking-[0.2em] shadow-md shadow-primary/20 hover:opacity-90 transition-opacity"
      >
        <RotateCw className="w-4 h-4" />
        Try again
      </button>
    </div>
  );
}
