import { ParsedExercise } from "@/lib/liftosaur";

export function ExerciseList({ exercises }: { exercises: ParsedExercise[] }) {
  if (exercises.length === 0) {
    return null;
  }

  return (
    <div className="card p-5">
      <span className="tag">Exercices</span>
      <div className="mt-3 space-y-4">
        {exercises.map((exercise, idx) => (
          <div key={idx} className="border-b border-gray-200 pb-3 last:border-0 last:pb-0">
            <h3 className="font-semibold">{exercise.name}</h3>
            <div className="mt-2 space-y-1">
              {exercise.sets.map((set, setIdx) => (
                <div
                  key={setIdx}
                  className="flex items-center gap-2 text-sm"
                  style={{
                    color: set.isWarmup ? "var(--muted)" : "inherit",
                  }}
                >
                  {set.isWarmup && (
                    <span className="text-xs uppercase tracking-wide" style={{ color: "var(--muted)" }}>
                      Échauffement
                    </span>
                  )}
                  <span className="font-medium">{set.reps} reps</span>
                  {set.weight && <span>· {set.weight}</span>}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
