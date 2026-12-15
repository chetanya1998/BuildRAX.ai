import { ArrowDown, ArrowDownRight, ArrowRight, BracketsCurly, Browser, Code, Database, GitBranch, Graph, ListChecks, LockKey, Monitor, ShieldCheck, Stack } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { StartExperience } from "@/components/start/start-experience";
import { FeaturedCaseStudies } from "@/components/case-studies/study-cards";
import { FeaturedPatterns } from "@/components/system-design/featured-patterns";
import { TemplateLaunchButton } from "@/components/templates/template-launch-button";
import { Brand } from "@/components/ui/brand";
import { ButtonLink } from "@/components/ui/button";
import { AnalyticsPreference } from "@/components/analytics/product-analytics";
import type { PlanPolicy } from "@/lib/billing/plans";
import type { GenerationModelAvailability } from "@/lib/ai/model-catalog";
import { getTemplate, templates } from "@/lib/domain/templates";
import { mcpAgents } from "@/lib/mcp/architecture-server";
import { LandingHeader } from "./landing-header";
import { MarginNote } from "./margin-note";
import { AccountUsageSummary } from "@/components/ui/account-usage";
import styles from "./home.module.css";

const steps = [
  { icon: Graph, title: "Describe the system", text: "Start with a prompt or a template. Get a diagram with components, connections, and assumptions you can inspect." },
  { icon: GitBranch, title: "Refine the design", text: "Trace a request, review an assumption, or preview an AI change before applying it." },
  { icon: Code, title: "Hand it off", text: "Connect a coding agent through MCP, copy a starter prompt, or download a versioned brief." },
];

const templateIcons = [Stack, BracketsCurly, Database, GitBranch];
const connectorExample = getTemplate("event-driven");
const securityFeatures = [
  { icon: Monitor, title: "Local by default", text: "Guest drafts stay in this browser. Sign in when you want to save a project to your workspace." },
  { icon: LockKey, title: "Access you control", text: "Private projects use workspace permissions. Share a read-only link when someone needs to review a design." },
  { icon: ShieldCheck, title: "Review before applying", text: "Review suggested changes on the canvas and choose what to apply. MCP gives your agent access to the version you export." },
];

function ArchitecturePreview() {
  return <figure className={styles.preview} aria-label="Example BuildRAX architecture canvas">
    <figcaption className={styles.previewHeader}>
      <span><Graph size={18} aria-hidden="true" /> Booking platform</span>
      <span>Example architecture</span>
    </figcaption>
    <div className={styles.diagram} aria-label="The patient portal calls the Booking API, which writes to Postgres and queues reminders.">
      <div className={styles.demoNode}><Browser size={22} aria-hidden="true" /><strong>Patient portal</strong><small>Web client</small></div>
      <div className={styles.connector}><span>HTTPS</span></div>
      <div className={`${styles.demoNode} ${styles.apiNode}`}><BracketsCurly size={22} aria-hidden="true" /><strong>Booking API</strong><small>Service</small></div>
      <div className={styles.connector}><span>SQL</span></div>
      <div className={styles.demoNode}><Database size={22} aria-hidden="true" /><strong>Postgres</strong><small>Bookings</small></div>
      <div className={styles.branch}><span>Queue</span></div>
      <div className={`${styles.demoNode} ${styles.workerNode}`}><Stack size={22} aria-hidden="true" /><strong>Reminders</strong><small>Worker</small></div>
    </div>
    <div className={styles.previewFooter}>
      <ListChecks size={22} aria-hidden="true" />
      <div><strong>Implementation brief</strong><small>Flows, decisions, and open questions</small></div>
      <Code className={styles.previewCode} size={20} aria-hidden="true" />
    </div>
  </figure>;
}

export function LandingPage({ authenticated, template, pricing, models }: { authenticated: boolean; template?: string; pricing: PlanPolicy[]; models: GenerationModelAvailability }) {
  return <div className={styles.home}>
    <a href="#main" className="skip-link">Skip to content</a>
    <LandingHeader startHref="#design" />
    <main id="main">
      <section className={styles.hero} id="design">
        <MarginNote>Compose</MarginNote>
        <div className={styles.heroCopy}>
          <h1><span><span>Design the system.</span></span>{" "}<span><span>Then build it.</span></span></h1>
          <p>Describe your system. Explore the architecture, inspect each component, and hand it off to your coding agent.</p>
        </div>
        <StartExperience key={template} initialTemplate={template} authenticated={authenticated} models={models} />
        {authenticated && <AccountUsageSummary />}
      </section>

      <section className={styles.workflow} id="product" aria-labelledby="workflow-title">
        <h2 id="workflow-title">From prompt to implementation</h2>
        <div className={styles.workflowBody}>
          <div className={styles.steps}>
            {steps.map(({ icon: Icon, title, text }) => <article key={title}>
              <Icon size={22} aria-hidden="true" />
              <div><h3>{title}</h3><p>{text}</p>{title === "Hand it off" && <Link href="#mcp-connector" className={styles.textLink}>See the MCP setup <ArrowRight size={15} aria-hidden="true" /></Link>}</div>
            </article>)}
          </div>
          <ArchitecturePreview />
        </div>
      </section>

      <FeaturedPatterns />

      <section className={styles.mcpSection} id="mcp-connector" aria-labelledby="mcp-title" tabIndex={-1}>
        <div className={styles.mcpCopy}>
          <h2 id="mcp-title">MCP Connector</h2>
          <p>Give your coding agent read-only access to an exported version of your architecture, implementation brief, and canvas notes through Model Context Protocol (MCP).</p>
          <ul className={styles.mcpAgents} aria-label="Supported coding agents" role="list">
            {Object.values(mcpAgents).map(({ name }) => <li key={name}>{name}</li>)}
          </ul>
          {connectorExample && <TemplateLaunchButton template={connectorExample} label="Open example canvas" />}
        </div>
        <div className={styles.mcpInstructions}>
          <h3>Connect your agent</h3>
          <ol>
            <li><strong>Open Handoff</strong><span>On the canvas, choose Connect a coding agent.</span></li>
            <li><strong>Download the MCP server</strong><span>Select your agent and use the setup command or configuration shown. The server runs locally with Node.js.</span></li>
            <li><strong>Ask your agent to read the design</strong><span>Copy the agent prompt to share the architecture before it starts coding. Export again when the design changes.</span></li>
          </ol>
        </div>
      </section>

      <section className={styles.templateSection} id="templates" aria-labelledby="templates-title">
        <div className={styles.templateIntro}>
          <h2 id="templates-title">Start with a system you recognize.</h2>
          <p>Preview common architectures and open a walkthrough when you find one that fits.</p>
          <a className={styles.textLink} href="/templates">View all templates <ArrowRight size={16} aria-hidden="true" /></a>
        </div>
        <div className={styles.templateList}>
          {templates.slice(0, 4).map((template, index) => {
            const Icon = templateIcons[index];
            return <a href={`/templates#${template.id}`} key={template.id}>
              <Icon size={23} aria-hidden="true" />
              <div><strong>{template.name}</strong><span>{template.description}</span></div>
              <ArrowDownRight size={19} aria-hidden="true" />
            </a>;
          })}
        </div>
      </section>

      <FeaturedCaseStudies />

      <section id="security" className={styles.securitySection} aria-labelledby="security-title">
        <h2 id="security-title">You control your architecture</h2>
        <div className={styles.securityFeatures}>
          {securityFeatures.map(({ icon: Icon, title, text }) => <article key={title}>
            <Icon size={22} aria-hidden="true" />
            <h3>{title}</h3><p>{text}</p>
          </article>)}
        </div>
        <AnalyticsPreference />
      </section>

      <section id="pricing" className={styles.pricingSection} aria-labelledby="pricing-title">
        <h2 id="pricing-title">Pricing</h2>
        <p>AI generation and AI change requests each use one credit. Your balance refreshes monthly.</p>
        <div className={styles.planGrid}>
          {pricing.map((plan) => <article key={plan.id} className={styles.plan}>
            <h3>{plan.name}</h3><p className={styles.price}><strong>{plan.price}</strong><span> / month</span></p>
            <ul><li>{plan.monthlyCredits.toLocaleString("en-US")} AI credits per month</li><li>{plan.projectLimit === null ? "Unlimited saved architecture workspaces" : `${plan.projectLimit} saved architecture workspaces`}</li><li>Implementation briefs and MCP export</li></ul>
            {plan.id === "free" ? <ButtonLink href={authenticated ? "/dashboard" : "/sign-in?mode=signup"}>{authenticated ? "Open workspace" : "Create free account"}</ButtonLink> : <a className={styles.textLink} href="mailto:hello@buildrax.ai?subject=BuildRAX%20Pro%20access">Request Pro access <ArrowRight size={15} aria-hidden="true" /></a>}
          </article>)}
        </div>
      </section>

      <section className={styles.finalCall}>
        <h2>What are you building?</h2>
        <a href="#design">Design from a prompt <ArrowDown size={17} className={styles.arrowUp} aria-hidden="true" /></a>
      </section>
    </main>

    <footer className={styles.footer}>
      <Brand />
      <nav aria-label="Footer"><Link href="/how-it-works">How it works</Link><Link href="/case-studies">Case studies</Link><Link href="/system-design">System Design</Link><Link href="#security">Security &amp; privacy</Link><Link href="/dashboard">Projects</Link><a href="mailto:hello@buildrax.ai">Contact</a></nav>
      <span>© 2026 BuildRAX</span>
    </footer>
  </div>;
}
