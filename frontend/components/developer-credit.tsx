import Link from "next/link";
import Image from "next/image";
import { developerContactLinks } from "../lib/developer-contact";

function contacts(slug?: string) {
  return slug === "unity-cup" ? developerContactLinks(process.env.NAUC_DEVELOPER_EMAIL, process.env.NAUC_DEVELOPER_WHATSAPP) : null;
}

export function DeveloperCredit({ slug }: { slug?: string }) {
  const links = contacts(slug);
  if (!links) return null;
  return <aside className="developer-credit surface" id="developer" aria-labelledby="developer-title">
    <div className="developer-credit-content">
      <Image className="developer-credit-logo" src="/ag-grid.svg" width={46} height={46} alt="AG" unoptimized/>
      <div>
        <p className="developer-credit-kicker">Meet the developer</p>
        <h2 id="developer-title">Chiagozie Stanley Nwobodo</h2>
        <p className="developer-credit-role">Software Engineer · Python, APIs, payments & web apps</p>
        <p>Enjoying the Unity Cup website? Looking for a software developer for your business or project, or know someone who is? Let’s connect.<br/><a className="developer-footer-credit" href="https://agverse.nwobodochiagoziestan.chatgpt.site" target="_blank" rel="noopener noreferrer">Explore my portfolio · AGverse</a></p>
      </div>
    </div>
    <div className="developer-credit-actions">
      <a className="button developer-contact-primary" href={links.whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp <span aria-hidden="true">↗</span></a>
      <a className="button developer-contact-secondary" href={links.email}>Email</a>
    </div>
  </aside>;
}

export function DeveloperFooterCredit({ slug }: { slug?: string }) {
  if (!contacts(slug)) return null;
  return <Link className="developer-footer-credit" href="/#developer">Developer: Chiagozie Stanley Nwobodo</Link>;
}
