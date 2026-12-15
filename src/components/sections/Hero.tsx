import Image from "next/image";
import Link from "next/link";
import { Container, Eyebrow, Heading } from "@/components/ui/Layout";
import { Reveal } from "@/components/ui/Reveal";
import { JoinButton } from "@/components/waitlist/JoinButton";
import { hero } from "@/content/home";
import { siteConfig } from "@/config/site";

export function Hero({ waitlistCount }: { waitlistCount: number | null }) {
  return (
    <section className="relative overflow-hidden bg-cream pt-10 pb-16 sm:pt-16 sm:pb-24">
      {/* Warm light behind the product, kept subtle. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[-18%] right-[-12%] size-[34rem] rounded-full bg-sand/12 blur-3xl"
      />
      <Container width="wide" className="relative">
        <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
          <div>
            <Reveal>
              <Eyebrow className="text-sand">{hero.eyebrow}</Eyebrow>
            </Reveal>
            <Reveal delay={80}>
              <Heading level={1} size="display" className="mt-5 text-forest">
                {hero.headlineLines.map((line) => (
                  <span key={line} className="block">
                    {line}
                  </span>
                ))}
              </Heading>
            </Reveal>
            <Reveal delay={160}>
              <p className="mt-7 max-w-lg text-base leading-relaxed text-charcoal/75 sm:text-lg">
                {hero.body}
              </p>
            </Reveal>
            <Reveal delay={240}>
              <div className="mt-9 flex flex-col items-start gap-4">
                <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
                  <Link
                    href="/reserve"
                    className="inline-flex h-13 items-center justify-center rounded-pill bg-forest px-8 text-[0.95rem] font-medium text-cream shadow-soft transition-all duration-300 ease-brand hover:bg-heritage active:scale-[0.985]"
                  >
                    {hero.primaryCta}
                  </Link>
                  <JoinButton
                    source="hero"
                    size="lg"
                    variant="secondary"
                    className="w-full sm:w-auto"
                  >
                    {hero.cta}
                  </JoinButton>
                </div>
                <p className="text-sm text-charcoal/60">{hero.microcopy}</p>
                {waitlistCount ? (
                  <p className="text-sm font-medium text-forest">
                    Join {waitlistCount.toLocaleString("en")} people waiting for
                    launch
                  </p>
                ) : null}
              </div>
            </Reveal>
          </div>

          <Reveal delay={120} className="relative">
            <div className="relative aspect-square overflow-hidden rounded-lg bg-soft-sand/40 shadow-lift">
              <Image
                src={hero.image.src}
                alt={hero.image.alt}
                fill
                priority
                sizes="(max-width: 1024px) 92vw, 46vw"
                className="object-cover"
              />
            </div>
            <p className="mt-4 font-serif text-lg text-forest/70 italic">
              {siteConfig.supportingLine}
            </p>
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
