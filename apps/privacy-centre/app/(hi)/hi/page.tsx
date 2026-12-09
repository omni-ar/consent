import { connection } from "next/server";
import { HomePage, homeMetadata } from "../../../components/pages/HomePage";

export const metadata = homeMetadata("hi");

export default async function Page() {
  // The legal clocks depend on the time of the request.
  await connection();
  return <HomePage locale="hi" now={new Date()} />;
}
