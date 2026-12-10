import type { Metadata } from "next";
import {
  Breadcrumbs,
  SiteFooter,
  SiteHeader,
} from "../../components/site/Chrome";
import { ContactForm } from "./ContactForm";

export const metadata: Metadata = {
  title: "Contact",
  description:
    "Ask about running Consent in your AWS account, the DPDP map, or a demo. We reply by email.",
  alternates: { canonical: "/contact" },
};

export default function Contact() {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" className="page-wrap">
        <Breadcrumbs
          trail={[
            { name: "Home", href: "/" },
            { name: "Contact", href: "/contact" },
          ]}
        />
        <div className="prose">
          <h1>Contact</h1>
          <p>
            Questions about running Consent in your AWS account, the DPDP map,
            or a walkthrough? Write to us here; we reply by email. What you send
            is covered by our <a href="/privacy">privacy policy</a>.
          </p>
        </div>
        <ContactForm />
      </main>
      <SiteFooter />
    </>
  );
}
