import Link from "next/link";
import { connection } from "next/server";
import { configuration } from "@/lib/server/config";
import { listEvents } from "@/lib/server/db";
import { todayInTimezone } from "@/lib/calendar";
import Timeline from "@/components/Timeline";
export default async function Page() {
  await connection();
  let data;
  try {
    const c = configuration();
    data = { c, events: await listEvents() };
  } catch {
    data = null;
  }
  if (!data)
    return (
      <main className="container state">
        <h1>days.</h1>
        <p>The timeline is temporarily unavailable. Please try again later.</p>
        <Link href="/">Try again</Link>
      </main>
    );
  return (
    <main className="container">
      {!data.events.length && (
        <p className="notice">No significant events have been published yet.</p>
      )}
      <Timeline
        {...data.c}
        events={data.events}
        initialToday={todayInTimezone(data.c.timezone)}
      />
    </main>
  );
}
