import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Check,
  Clipboard,
  Mail,
} from "lucide-react";
import { SECTION, EASE, SUPPORT_EMAIL } from "./landingData";
import { SectionHeading } from "./LandingPrimitives";
import { customToast } from "../toast";
import { TECHNOLOGIES } from "./techStackData";

const cardVariants = {
  hidden: { opacity: 0, y: 20 },
  show: (index) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.45, ease: EASE, delay: index * 0.055 },
  }),
};

export const TechStackSection = ({ email = SUPPORT_EMAIL }) => {
  const reduceMotion = useReducedMotion();
  const [copied, setCopied] = useState(false);

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      customToast.success("Copied");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      customToast.error("Could not copy email");
    }
  };

  return (
    <section id="technology" className={`${SECTION} overflow-x-clip`}>
      <div className="mx-auto max-w-7xl">
        <SectionHeading
          eyebrow="Tech stack"
          title="Technology behind Chatty"
          sub="Built with modern technologies that power fast, reliable, secure, and real-time communication."
        />

        <motion.div
          initial={reduceMotion ? false : "hidden"}
          whileInView="show"
          viewport={{ once: true, margin: "-60px" }}
          className="mx-auto grid max-w-5xl grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
        >
          {TECHNOLOGIES.map(({ name, role, group, icon: Icon }, index) => (
            <motion.article
              key={name}
              custom={index}
              variants={reduceMotion ? undefined : cardVariants}
              whileHover={reduceMotion ? undefined : { y: -4 }}
              className="group flex min-h-32 min-w-0 items-center gap-3 rounded-2xl border border-base-300 bg-base-100 p-4 shadow-xl shadow-base-content/5 transition-colors duration-200 hover:border-primary/50 hover:shadow-primary/10 motion-reduce:transition-none sm:min-h-36 sm:gap-4 sm:p-5"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-base-300 bg-base-200 text-primary shadow-sm transition-transform duration-200 motion-safe:group-hover:scale-105 motion-reduce:transition-none sm:size-12">
                <Icon aria-hidden="true" className="size-5 sm:size-6" strokeWidth={1.8} />
              </span>
              <span className="min-w-0">
                <span className="block truncate font-bold text-base-content">{name}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-base-content/60 sm:text-sm">{role}</span>
                <span className="mt-1.5 block text-[10px] font-semibold uppercase tracking-wider text-primary/80">{group}</span>
              </span>
            </motion.article>
          ))}
        </motion.div>

        <div className="mx-auto mt-8 flex max-w-2xl flex-col items-center justify-between gap-3 rounded-2xl border border-base-300 bg-base-100 p-4 shadow-xl shadow-base-content/5 sm:mt-10 sm:flex-row sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Mail aria-hidden="true" className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">Questions or feedback?</span>
              <a
                href={`mailto:${email}`}
                aria-label={`Email Chatty at ${email}`}
                className="break-all text-sm text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
              >
                {email}
              </a>
            </span>
          </div>
          <button
            type="button"
            onClick={copyEmail}
            aria-label={copied ? "Email copied" : "Copy contact email"}
            className="btn btn-ghost btn-sm shrink-0 gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
          >
            {copied ? <Check aria-hidden="true" className="size-4" /> : <Clipboard aria-hidden="true" className="size-4" />}
            {copied ? "Copied" : "Copy email"}
          </button>
        </div>
      </div>
    </section>
  );
};
