import { connection } from "next/server";
import { notFound } from "next/navigation";
import {
  findRequest,
  sampleRequests,
} from "../../../../../lib/fixtures/requests";
import { legalDaySeconds } from "../../../../../lib/site";
import {
  RequestPage,
  requestMetadata,
} from "../../../../../components/pages/RequestPage";

type Props = { params: Promise<{ requestId: string }> };

function load(requestId: string, now: Date) {
  return findRequest(sampleRequests(now, legalDaySeconds()), requestId);
}

export async function generateMetadata({ params }: Props) {
  const { requestId } = await params;
  return requestMetadata("hi", load(requestId, new Date()));
}

export default async function Page({ params }: Props) {
  const { requestId } = await params;
  await connection();
  const now = new Date();
  const request = load(requestId, now);
  if (!request) notFound();
  return <RequestPage locale="hi" request={request} now={now} />;
}
