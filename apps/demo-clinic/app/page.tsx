import { connection } from "next/server";
import { consent } from "../lib/consent";
import { SignUpForm } from "./SignUpForm";

/** Nimbus Care's sign-up: an ordinary patient portal that collects consent through the SDK. */
export default async function Home() {
  await connection();
  const { server } = await consent();
  const notice = await server.notice();
  return (
    <main>
      <p className="tag">Fictional demo company</p>
      <h1>Create your Nimbus Care account</h1>
      <p className="lede">
        Video consultations with registered doctors, prescriptions and
        reminders.
      </p>
      <SignUpForm
        purposes={notice.purposes.map((p) => ({
          id: p.id,
          name: p.name.en,
          why: p.why.en,
        }))}
      />
    </main>
  );
}
