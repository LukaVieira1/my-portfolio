import { useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "framer-motion";
import { useTranslation } from "react-i18next";
import { FiExternalLink, FiGithub } from "react-icons/fi";
import type { IProject } from "../../types";
import { assert } from "../../lib/assert";
import { coreStacksOf } from "../../lib/coreStack";
import { scrollToStep } from "../../hooks/useScrollToSection";
import { stepOf } from "../office/stations";

interface Props {
  projects: IProject[];
}

/** Legenda do projeto que está aberto no monitor do escritório; cada um ocupa um trecho do scroll. */
export function ChapterProjects({ projects }: Props) {
  assert(projects.length > 0, "projects required");

  const { t } = useTranslation();
  const ref = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  useMotionValueEvent(scrollYProgress, "change", (p) => setActive(stepOf(p, projects.length)));

  const project = projects[active];
  const kind = t(project.isPersonal ? "projects.kind.personal" : "projects.kind.professional");

  return (
    <section id="projects" ref={ref} className="relative" style={{ height: `${projects.length * 80 + 100}vh` }}>
      <div className="sticky top-20 flex h-[calc(100svh-5rem)] items-end px-5 pb-6 md:px-10 md:pb-10">
        <div className="pointer-events-auto w-full max-w-md border border-text-primary/10 bg-background/90 p-5 pr-16 backdrop-blur-md md:p-6">
          <h2 className="font-mono text-xs text-primary md:text-sm">03. {t("projects.title")}</h2>

          <AnimatePresence mode="wait" initial={false}>
            <motion.article
              key={project.title}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.18 }}
              className="mt-3 min-h-36"
            >
              <h3 className="font-display text-2xl font-extrabold tracking-tight text-text-primary md:text-3xl">
                {project.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-text-secondary">{project.description[0]}</p>
              <p className="mt-3 font-mono text-xs text-primary">
                {kind} · {coreStacksOf(project).join(" · ")}
              </p>
              <div className="mt-3 flex gap-4">
                {project.link && (
                  <a
                    href={project.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={project.title}
                    className="text-text-primary transition-colors hover:text-primary"
                  >
                    <FiExternalLink size={18} />
                  </a>
                )}
                {project.githubLink && project.isPersonal && (
                  <a
                    href={project.githubLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${project.title} — GitHub`}
                    className="text-text-primary transition-colors hover:text-primary"
                  >
                    <FiGithub size={18} />
                  </a>
                )}
              </div>
            </motion.article>
          </AnimatePresence>

          <div className="mt-2 flex">
            {projects.map((p, i) => (
              <button
                key={p.title}
                type="button"
                onClick={() => scrollToStep("projects", i, projects.length)}
                aria-label={p.title}
                aria-current={i === active}
                className="group flex-1 cursor-pointer py-3 pr-1.5"
              >
                <span
                  className={`block h-0.5 transition-colors ${
                    i === active ? "bg-primary" : "bg-text-primary/20 group-hover:bg-text-primary/50"
                  }`}
                />
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
