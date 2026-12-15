import Image from "next/image";
import { Container, Eyebrow, Heading, Section } from "@/components/ui/Layout";
import { Reveal } from "@/components/ui/Reveal";
import { benefits } from "@/content/home";

export function Benefits() {
  return (
    <Section tone="sand" aria-labelledby="benefits-heading">
      <Container width="wide">
        <div className="grid items-center gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20">
          <Reveal delay={100} className="order-2 lg:order-1">
            <figure className="mx-auto max-w-md lg:mx-0">
              <div className="relative aspect-[3/4] overflow-hidden rounded-lg bg-cream/60 shadow-soft ring-1 ring-forest/10">
                <Image
                  src={benefits.image.src}
                  alt={benefits.image.alt}
                  fill
                  sizes="(max-width: 1024px) 92vw, 38vw"
                  className="object-cover object-top"
                />
              </div>
              <figcaption className="mt-4 font-serif text-lg text-forest/75 italic">
                {benefits.image.caption}
              </figcaption>
            </figure>
          </Reveal>

          <div className="order-1 lg:order-2">
            <Reveal>
              <Eyebrow className="text-[#8a6428]">{benefits.eyebrow}</Eyebrow>
              <Heading
                id="benefits-heading"
                size="xl"
                className="mt-5 text-forest"
              >
                {benefits.headline}
              </Heading>
            </Reveal>

            <dl className="mt-10 grid gap-x-12 gap-y-8 sm:grid-cols-2">
              {benefits.items.map((item, index) => (
                <Reveal key={item.title} delay={index * 70}>
                  <dt className="font-serif text-xl text-forest">
                    {item.title}
                  </dt>
                  <dd className="mt-2 leading-relaxed text-charcoal/75">
                    {item.body}
                  </dd>
                </Reveal>
              ))}
            </dl>
          </div>
        </div>
      </Container>
    </Section>
  );
}
