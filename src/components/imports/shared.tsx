import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui";
import { plural } from "@/utils";

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">{label}</span>
      {children}
      {hint && (
        <span className="mt-1 block text-[0.8125rem] text-muted">{hint}</span>
      )}
    </label>
  );
}

export function GamesSkeleton() {
  return (
    <div role="status" className="space-y-2">
      <span className="sr-only">Loading games</span>
      {[0, 1, 2, 3, 4].map((item) => (
        <Skeleton key={item} className="h-14 rounded-xl" />
      ))}
    </div>
  );
}

export function CooldownNote({ seconds }: { seconds: number }) {
  return seconds ? (
    <p className="text-[0.8125rem] text-muted">
      You can try again in {plural(seconds, "second")}.
    </p>
  ) : null;
}
