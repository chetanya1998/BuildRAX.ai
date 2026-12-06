import { ArrowRight, FileText, GitBranch, Layers3, LockKeyhole, Monitor, ShieldCheck } from "lucide-react";
import { LandingHeader } from "@/components/landing/landing-header";
import homeStyles from "@/components/landing/home.module.css";
import { ButtonLink } from "@/components/ui/button";
import { MarginNote } from "@/components/landing/margin-note";
import styles from "./info-page.module.css";

const workflow = [
  { icon: Layers3, title: "Start with your requirements", copy: "Describe the users, the main request, and anything the system must guarantee. Add a stack or cloud provider if you’ve already chosen one." },
  { icon: GitBranch, title: "Refine the architecture", copy: "Inspect the components and the flows between them. Open Architecture overview to review assumptions, then edit the canvas as decisions change." },
  { icon: FileText, title: "Hand off a version", copy: "Use Handoff to copy a starter prompt or download the implementation brief. The brief records the architecture version and carries open questions into the coding session." },
];

const controls = [
  { icon: Monitor, title: "Local drafts", copy: "Guest canvases are saved in this browser. Download a copy if you need access on another device, or sign in and save the canvas to a workspace." },
  { icon: LockKeyhole, title: "Workspace access", copy: "Workspace membership governs access to saved projects. Use a read-only link when you want someone to see the architecture without editing it." },
  { icon: ShieldCheck, title: "Reviewable changes", copy: "Review a proposed AI change before applying it. Review findings are tied to an architecture version, so you can check which design the findings describe." },
];

export function InfoPage({ page }: { page: "how-it-works" | "security" }) {
  const security = page === "security";
  return <div className={homeStyles.home}>
    <a href="#main" className="skip-link">Skip to content</a>
    <LandingHeader />
    <main id="main" className={styles.page}>
      <section className={`${styles.hero} ${homeStyles.pageHeading}`}>
        <MarginNote>{security ? "Private" : "Workflow"}</MarginNote>
        <div>
          <h1>{security ? "Security in BuildRAX" : "From idea to editable architecture"}</h1>
          <p>{security ? "See where guest drafts are stored, how access works for saved projects, and what to review before sharing." : "Follow a system from its first prompt through the canvas to a brief your coding agent can use."}</p>
          <ButtonLink href={security ? "/sandbox" : "/#design"}>{security ? "Explore access scenarios" : "Design from a prompt"} <ArrowRight size={16} /></ButtonLink>
        </div>
        <aside className={styles.example} aria-label={security ? "Project access example" : "Example architecture workflow"}>
          <h2>{security ? "Opening a private project" : "Example · Clinic booking system"}</h2>
          <dl>
            {security ? <>
              <div><dt>Workspace member</dt><dd>Can open the project when their membership grants access.</dd></div>
              <div><dt>Outside the workspace</dt><dd>Access is denied before private project data loads.</dd></div>
              <div><dt>Read-only link</dt><dd>Viewers can inspect the shared architecture while the link is valid.</dd></div>
            </> : <>
              <div><dt>Prompt</dt><dd>Let patients book online and prevent two patients from reserving the same slot.</dd></div>
              <div><dt>Canvas</dt><dd>Patient portal → Booking API → Bookings database</dd></div>
              <div><dt>Handoff</dt><dd>Validate that two requests for the last available slot produce one booking.</dd></div>
            </>}
          </dl>
        </aside>
      </section>
      <section className={styles.guide} aria-labelledby="guide-title">
        <h2 id="guide-title">{security ? "Storage, access, and changes" : "What to do at each step"}</h2>
        <div className={styles.grid}>
          {(security ? controls : workflow).map(({ icon: Icon, title, copy }) => <article className={styles.card} key={title}><Icon size={22} aria-hidden="true" /><h3>{title}</h3><p>{copy}</p></article>)}
        </div>
      </section>
      <section className={styles.next} aria-labelledby="next-title">
        <div><h2 id="next-title">{security ? "Before you share" : "Choose your starting point"}</h2><p>{security ? "Check the architecture version and remove details you don’t want the recipient to see." : "Use a template if you already recognize the pattern, or explore how an example request moves through a system."}</p></div>
        <ButtonLink href={security ? "/#design" : "/templates"} variant="secondary">{security ? "Open the composer" : "Browse templates"} <ArrowRight size={16} /></ButtonLink>
      </section>
    </main>
  </div>;
}
