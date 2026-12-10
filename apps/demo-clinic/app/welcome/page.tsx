export const metadata = { title: "Welcome · Nimbus Care (fictional demo)" };

export default function Welcome() {
  const centre = process.env.PRIVACY_CENTRE_URL ?? "http://localhost:3001";
  return (
    <main>
      <p className="tag">Fictional demo company</p>
      <h1>Your account is ready</h1>
      <p className="lede">
        Your choices are recorded. You can see them, change them, or ask us to
        erase your data at any time in our Privacy Centre.
      </p>
      <p>
        <a className="button" href={centre}>
          Open the Privacy Centre
        </a>
      </p>
    </main>
  );
}
