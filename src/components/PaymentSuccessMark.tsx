/** The success tick: a green disc lands, rings spread from it and the tick draws. */
export function PaymentSuccessMark() {
  return (
    <div aria-hidden="true" className="relative size-28">
      <span className="absolute inset-0 rounded-full bg-emerald-400 opacity-0 motion-safe:animate-success-ring" />
      <span className="absolute inset-0 flex items-center justify-center rounded-full bg-emerald-500 shadow-lg motion-safe:animate-success-pop">
        <svg viewBox="0 0 52 52" className="size-14" fill="none">
          <path
            d="M13 27.5 22.5 37 40 18"
            pathLength={1}
            stroke="white"
            strokeWidth={5}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="[stroke-dasharray:1] motion-safe:animate-success-tick"
          />
        </svg>
      </span>
    </div>
  );
}
