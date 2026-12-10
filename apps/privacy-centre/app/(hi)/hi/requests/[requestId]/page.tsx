import { connection } from "next/server";
import { notFound } from "next/navigation";
import {
  findRequest,
  sampleRequests,
} from "../../../../../lib/fixtures/requests";
import { LIVE } from "../../../../../lib/live";
import { legalDaySeconds } from "../../../../../lib/site";
import {
  LiveRequestPage,
  RequestPage,
  liveRequestMetadata,
  requestMetadata,
} from "../../../../../components/pages/RequestPage";

type Props = { params: Promise<{ requestId: string }> };

function load(requestId: string, now: Date) {
  return findRequest(sampleRequests(now, legalDaySeconds()), requestId);
}

export async function generateMetadata({ params }: Props) {
  const { requestId } = await params;
  if (LIVE) return liveRequestMetadata("hi", requestId);
  return requestMetadata("hi", load(requestId, new Date()));
}

export default async function Page({ params }: Props) {
  const { requestId } = await params;
  // Live: the citizen's browser fetches it from the data plane (never via us).
  if (LIVE) return <LiveRequestPage locale="hi" requestId={requestId} />;
  await connection();
  const now = new Date();
  const request = load(requestId, now);
  if (!request) notFound();
  return <RequestPage locale="hi" request={request} now={now} />;
}
