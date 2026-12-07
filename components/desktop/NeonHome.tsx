const title = "See the market in a clearer light.";
const subtitle = "Follow the numbers. Understand the story.";
const detail = "Neon brings market data, company research, and AI into focus.";

function FallingLetters({ text, startDelay }: { text: string; startDelay: number }) {
  return (
    <span aria-label={text}>
      {Array.from(text).map((letter, index) => (
        <span
          key={`${letter}-${index}`}
          aria-hidden="true"
          className="neon-home-letter"
          style={{ animationDelay: `${startDelay + index * 6}ms` }}
        >
          {letter === " " ? "\u00a0" : letter}
        </span>
      ))}
    </span>
  );
}

export function NeonHome() {
  return (
    <section className="neon-home relative isolate min-h-[100svh] overflow-hidden bg-black text-white">
      <div
        aria-hidden="true"
        className="neon-home-image absolute inset-0 -z-10 bg-cover bg-center"
        style={{
          backgroundImage: "linear-gradient(90deg, rgb(0 0 0 / 0.12), rgb(0 0 0 / 0.18) 46%, rgb(0 0 0 / 0.66)), linear-gradient(0deg, rgb(0 0 0 / 0.58), transparent 62%), url('/images/neon-home.jpg')",
        }}
      />
      <div className="absolute inset-0 -z-[5] bg-[radial-gradient(ellipse_at_75%_80%,transparent_0%,rgb(0_0_0_/_0.16)_68%)]" aria-hidden="true" />
      <div className="absolute bottom-[clamp(3rem,9vh,7rem)] right-[clamp(1.5rem,7vw,8rem)] z-10 max-w-[min(62rem,84vw)] text-right">
        <h1 className="mb-4 text-[clamp(3rem,7.3vw,7rem)] font-semibold leading-[0.98] tracking-[-0.055em]">
          <FallingLetters text={title} startDelay={700} />
        </h1>
        <p className="mb-3 text-[clamp(1.25rem,2.25vw,2rem)] font-medium leading-tight tracking-[-0.025em]">
          <FallingLetters text={subtitle} startDelay={900} />
        </p>
        <p className="text-[clamp(1rem,1.35vw,1.25rem)] leading-relaxed text-white/75">
          <FallingLetters text={detail} startDelay={960} />
        </p>
      </div>
    </section>
  );
}
