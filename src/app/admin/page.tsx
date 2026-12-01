import { cookies } from "next/headers";
import { validSession, cookieName } from "@/lib/server/security";
import Admin from "./panel";
export default async function AdminPage() {
  return (
    <Admin
      authenticated={validSession((await cookies()).get(cookieName)?.value)}
    />
  );
}
