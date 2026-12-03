import Link from "next/link";
export default function NotFound() {
  return <main className="container not-found"><p className="eyebrow">NACU Unity Cup · 404</p><h1>Page not found.</h1><p>This page or published edition could not be found.</p><Link className="button button-primary" href="/">Return to the tournament</Link></main>;
}
