import type { Metadata } from "next";
import { Console } from "../../components/console/Console";

export const metadata: Metadata = {
  title: "Console",
  robots: { index: false, follow: false },
};

/** The operator console. Case data is fetched by the browser from the customer's data plane. */
export default function ConsolePage() {
  return (
    <main className="page-wrap">
      <Console />
    </main>
  );
}
